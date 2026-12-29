"""LynkQuery's text drafts, composed reports and server logs in the cloud, on made-up businesses."""
import gzip
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_partners as P, query_write as W  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S = 1798156800, "bakery.example"      # 25 December 2026
PLAN = {"word": "rye bread", "lang": "en", "parts": ["Prices", "Opening hours"], "words_low": 400, "words_high": 700, "facts": [{"name": "Price", "value": "999"}]}


class Base(unittest.TestCase):
    def setUp(self):
        self.p = platform("pro"); self.q = Q.QueryCloud(self.p, lambda a: None); self.q.add_site("m", f"https://{S}"); self.n = 0

    def go(self, kind, role="owner", **d):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": T, "kind": kind, "data": {"site": S, **d}}], T)[0]; return r["why"] or r["state"]


class Write(Base):
    def test_only_what_the_facts_hold_stays(self):
        F = [{"name": "Price of rye", "value": "3,500"}, {"name": "Open", "value": "07:00 to 19:00"}, {"name": "Our page", "value": "https://bakery.example/rye"}]
        t = "Our rye costs 3500. We bake 40 loaves! Open 07:00 to 19:00.\n\nCall us at ama@bakery.example. See https://bakery.example/rye. Best 10 in town?"
        self.assertEqual(W.honest(t, F, "best 10 bakeries"), ("Our rye costs 3500. Open 07:00 to 19:00.\n\nSee https://bakery.example/rye. Best 10 in town?", ["We bake 40 loaves!", "Call us at ama@bakery.example."]))
        self.assertEqual(W.honest("\u4fa1\u683c\u306f500\u5186\u3067\u3059\u3002\u6bce\u671d\u713c\u304d\u307e\u3059\u3002", F, "x"), ("\u6bce\u671d\u713c\u304d\u307e\u3059\u3002", ["\u4fa1\u683c\u306f500\u5186\u3067\u3059\u3002"]))

    def test_a_draft_uses_the_business_own_facts_and_the_plan(self):
        seen = []
        class Pen(P.SandboxTextWriter):
            def write(self, task): seen.append(task); return {"ok": True, "text": "Rye costs 3,500. It won 7 prizes."}
        w = self.q.write
        with self.assertRaises(LookupError): w.draft("m", "owner", S, PLAN, T)
        w.writer = Pen(); self.go("fact", name="Price", value="3,500", source=f"https://{S}/rye"); self.go("fact", name="Secret", value="1", source=None)
        d = w.draft("m", "staff", S, PLAN, T); self.assertEqual((d["text"], d["out"]), ("Rye costs 3,500.", ["It won 7 prizes."])); self.assertEqual(seen[0]["facts"], [{"name": "Price", "value": "3,500"}], "never what the device sent, never a fact no page shows")
        for role, plan, e in (("viewer", PLAN, PermissionError), ("owner", {**PLAN, "parts": []}, ValueError), ("owner", {**PLAN, "word": " "}, ValueError)):
            with self.assertRaises(e): w.draft("m", role, S, plan, T)
        with self.assertRaises(LookupError): self.q.write.draft("other", "owner", S, PLAN, T)
        self.assertEqual(self.q.reported("m", T), 1); self.q.db.execute("update qy_reported set n=?", (Q.REG["plans"]["pro"]["reports"],))
        with self.assertRaises(ValueError): w.draft("m", "owner", S, PLAN, T)
        w.draft("m", "owner", S, PLAN, T + 8 * Q.DAY)                                                  # a new month

    def test_reports_each_month_once_for_a_person(self):
        self.assertEqual([self.go("sheet", name=n, note="", parts=p, monthly=m) for n, p, m in (("Hill", ["visits", "news"], True), ("Mine", ["goals"], False), ("x", ["sites"], True), ("x", [], True), ("x", ["news", "news"], True), (" ", ["news"], True))], ["accepted"] * 2 + ["not_complete"] * 4)
        a = Q.QueryAutomations(self.p, self.q); self.assertEqual(len(a.own_reports("m", {}, T)["drafts"]), 1); self.assertIsNone(a.own_reports("m", {}, T + 60)); d = self.q.drafts("m")[0]; self.assertEqual((d["kind"], d["name"], d["month"], d["parts"]), ("own_report", "Hill", "2026-11", ["visits", "news"])); self.assertTrue(a.own_reports("m", {}, T + 8 * Q.DAY))
        self.assertEqual([self.go("sheet_out", name=n) for n in ("Hill", "Hill")], ["accepted", "not_found"])


class Logs(Base):
    def setUp(self):
        super().setUp(); self.q.db.execute("update qy_site set proven=1"); self.l = self.q.logs; self.key = self.l.make_key("m", "owner", "Ama", S, T)
        self.q.db.execute("insert into qy_robot values('Googlebot',?,?)", (T, json.dumps(["192.0.2.0/27", "2001:db8::/64"])))

    def line(self, ip, ua, path="/", st=200, day="25/Dec/2026"): return f'{ip} - - [{day}:10:00:00 +0000] "GET {path} HTTP/1.1" {st} 10 "-" "{ua}"'

    def test_the_key(self):
        self.assertNotIn(self.key, "".join(str(r) for r in self.q.db.execute("select * from qy_log_key"))); self.assertIsNone(self.l.receive("lqlog_wrong", b"x", now=T)); self.assertIsNone(self.l.receive("", b"x", now=T))
        for role, who in (("manager", "Joel"), ("owner", "LynkAssist")):
            with self.assertRaises(PermissionError): self.l.make_key("m", role, who, S, T)
        new = self.l.make_key("m", "owner", "Ama", S, T); self.assertIsNone(self.l.receive(self.key, b"x", now=T), "the old key is over"); self.assertEqual(self.l.receive(new, b"rubbish", now=T), {"lines": 0, "robots": 0}); self.l.end_key("m", "owner", S); self.assertIsNone(self.l.receive(new, b"y", now=T))

    def test_only_totals_of_robots_and_each_batch_once(self):
        G, body = "x Googlebot/2.1", None; L = self.line
        body = "\n".join([L("192.0.2.5", G, "/cakes/a?x=1"), L("2001:db8::1", G, "/cakes/b", 404), L("9.9.9.9", G), L("8.8.8.8", "GPTBot/1.2", "/rye"), L("7.7.7.7", "Mozilla/5.0", "/private/ama"), "rubbish", L("192.0.2.5", G, day="01/Dec/2026"), L("192.0.2.5", G, day="31/Foo/2026")]).encode()
        self.assertEqual(self.l.receive(self.key, gzip.compress(body), "gzip", T), {"lines": 7, "robots": 5}, "an old line is not a live one"); self.assertEqual(self.l.receive(self.key, body, now=T), {"lines": 0, "robots": 0}, "the same batch again")
        self.assertEqual(self.l.result("m", S, T), [{"name": "Googlebot", "real": 3, "fake": 1, "unchecked": 0, "wasted": 2}, {"name": "GPTBot", "real": 0, "fake": 0, "unchecked": 1, "wasted": 0}])
        kept = "".join(str(r) for t in self.l.TABLES for r in self.q.db.execute(f"select * from {t}")); self.assertFalse([x for x in ("192.0.2.5", "7.7.7.7", "private", "/cakes/a") if x in kept])
        with self.assertRaises(ValueError): self.l.receive(self.key, b"x" * (Q.REG["logs"]["batch_bytes"] + 1), now=T)
        self.q.forget("m"); self.assertEqual(self.q.db.execute("select count(*) from qy_robot_day").fetchone()[0], 0)

    def test_behind_another_server_nothing_is_called_false(self):
        self.l.receive(self.key, "\n".join([self.line("9.9.9.9", "Googlebot/2.1", "/", 404)] * 3).encode(), now=T); self.assertEqual(self.l.result("m", S, T), [{"name": "Googlebot", "real": 0, "fake": 0, "unchecked": 3, "wasted": 3}])

    def test_a_monthly_report_holds_the_month_that_ended_and_never_changes(self):
        """December 2026, by hand: search 7 + 4, social 5 = 16 visits; /rye 11, / 5; one visit on 30 November and nine on 1 January are not in it."""
        run = self.q.db.execute; run("delete from qy_visit"); run("delete from qy_word"); run("delete from qy_place"); run("delete from qy_run")
        for day, page, src, n in (("2026-11-30", "/", "search", 1), ("2026-12-01", "/rye", "search", 7), ("2026-12-31", "/rye", "search", 4), ("2026-12-31", "/", "social", 5), ("2026-12-31", "/", "inside", 0), ("2027-01-01", "/", "search", 9)): run("insert into qy_visit values('m',?,?,?,?,'phone',?,?)", (S, day, page, src, n + 1, n))
        for w, day, x, shows in (("rye", "2026-12-20", 50, 10), ("rye", "2026-12-31", 31, 10), ("rye", "2027-01-01", 10, 10), ("roll", "2026-11-02", 80, 99), ("bun", "2027-01-01", 20, 5)): run("insert or ignore into qy_word values('m',?,?,1)", (S, w)); run("insert into qy_place values('m',?,?,'phone',?,?,?,1)", (S, w, day, x, shows))
        jan = 1798761600                                                                                       # 1 January 2027, 00:00 in UTC
        for ended, health in ((jan - 9 * Q.DAY, 61), (jan - 1, 74), (jan, 90)): run("insert into qy_run(owner, site, began, ended, most, health) values('m',?,1,?,9,?)", (S, ended, health))
        want = {"visits": 16, "sources": [["search", 11], ["social", 5]], "pages": [["/rye", 11], ["/", 5]], "places": [["rye", 31], ["bun", None], ["roll", 80]], "health": 74}
        self.go("sheet", name="Hill", note="", parts=["visits"], monthly=True); a = Q.QueryAutomations(self.p, self.q); a.own_reports("m", {}, jan + 7200); d = next(x for x in self.q.draft_cards("m", 9) if x["month"] == "2026-12" and x["kind"] == "own_report"); self.assertEqual(d["figs"], {S: want})
        run("update qy_visit set visits=99"); self.assertEqual(next(x for x in self.q.draft_cards("m", 9) if x["id"] == d["id"])["figs"], {S: want}, "what comes later changes no old report")
        run("delete from qy_visit"); self.assertIsNone(self.q.keep.month_figures("m", S, "2026-12")["visits"], "nothing counted is no data, not zero")


if __name__ == "__main__":
    unittest.main()
