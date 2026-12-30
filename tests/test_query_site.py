"""LynkQuery on the customer's own website, on made-up websites: page speed as totals, approved words for the website's script, old addresses
watched after a move, listings against the business's facts, and the agency's free check."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q  # noqa: E402
from services.query_site import level, look, within  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S, F, B = 1798156800, "bakery.example", "https://bakery.example/", "Mozilla/5.0"
PAGE = "<html><head><title>Hi</title></head><body><h1>Hi</h1><p>%s</p></body></html>"


def got(address, status=200, hops=(), body="", loop=False, robots="User-agent: *\nAllow: /"): return {"address": address, "status": status, "hops": [{"from": "x", "status": h} for h in hops], "headers": {"content-type": "text/html"}, "body": body.encode(), "ms": 100, "loop": loop}


class Site(unittest.TestCase):
    def setUp(self):
        self.web, self.p, self.n = {}, platform("pro"), 0
        self.q = Q.QueryCloud(self.p, lambda a: got(a, 404) if a.endswith("/robots.txt") and a not in self.web else self.web.get(a, got(a, 404))); self.s = self.q.site
        self.q.add_site("m", F); self.q.db.execute("update qy_site set proven=1"); self.key = self.q.switch_on("m", S, "owner", T)

    def go(self, kind, role="owner", who="Ama", now=T, **d):
        self.n += 1; r = self.q.keep.apply("m", who, role, "phone", [{"seq": self.n, "at": now, "kind": kind, "data": {"site": S, **d}}], now)[0]; return r["why"] or r["state"]

    def run_all(self, now):
        for i in range(40): self.q.check.step(now + i * 30)

    def test_a_change_for_some_days_only(self):
        """By hand, today is day 0: a title for good; then one for days 2 to 4. Day 0 and 1 the first, 2 to 4 the second, from 5 on the first again. Undone, the second never comes, and the first stays."""
        x = {"page": F + "rye", "check": "title"}; day = lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T + n * Q.DAY)); said = lambda n: self.s.shown(self.key, T + n * Q.DAY).get("/rye", {}).get("title")
        def live(to, **days): self.go("fix", before="Rye", after=to, **x); self.go("fix_move", to="approved", who="Joel", **x); return self.go("fix_move", to="live", who="Joel", **days, **x)
        self.assertEqual(live("Fresh rye"), "accepted"); self.assertEqual(said(0), "Fresh rye")
        for bad in ({"from": day(-1)}, {"until": day(-1)}, {"from": day(4), "until": day(2)}, {"from": "2026-13-01"}, {"until": day(400)}, {"from": 5}): self.assertEqual(live("Sale", **bad), "not_complete", bad)
        self.assertEqual(self.go("fix_move", to="live", who="Joel", **{"from": day(2), "until": day(4)}, **x), "accepted"); self.assertEqual([said(n) for n in range(7)], ["Fresh rye"] * 2 + ["Sale"] * 3 + ["Fresh rye"] * 2)
        f = self.s.fixes("m", S)[-1]; self.assertEqual((f["from"], f["until"], f["live_at"]), (day(2), day(4), T - T % Q.DAY + 2 * Q.DAY)); self.assertEqual(self.go("fix_move", to="undone", who="Joel", now=T + Q.DAY, **x), "accepted"); self.assertEqual([said(n) for n in range(5)], ["Fresh rye"] * 5)
        # over: the first is the one to undo again, and a new draft can be written
        self.assertEqual(live("Sale", until=day(1)), "accepted"); self.assertEqual((said(1), said(2)), ("Sale", "Fresh rye")); self.assertEqual(self.go("fix_move", to="undone", who="Joel", now=T + 3 * Q.DAY, **x), "accepted"); self.assertEqual([y["state"] for y in self.s.fixes("m", S)], ["undone", "undone", "live"]); self.assertIsNone(said(3))

    def test_speed_is_a_total_and_too_few_say_nothing(self):
        o = "https://bakery.example"; send = lambda b, origin=o: self.s.speed(self.key, origin, B, json.dumps(b).encode(), T); one = {"page": "/rye", "kind_of_device": "phone", "shown": 1900, "answered": 90, "jumped": 0}
        send(one); self.assertEqual(self.q.db.execute("select count(*) from qy_speed").fetchone()[0], 0, "a page nobody opened")
        self.q.count(self.key, o, B, json.dumps({"page": "/rye", "kind_of_source": "search", "kind_of_device": "phone", "first": True}).encode(), T)
        for _ in range(15): send(one)
        for _ in range(4): send({**one, "shown": 6000})
        self.assertEqual(self.s.speeds("m", S, T), []); send({**one, "shown": 6000}); r = self.s.speeds("m", S, T)
        self.assertEqual(r, [{"page": p, "visits": 20, "shown": {"within": 2000, "level": "good"}, "answered": {"within": 100, "level": "good"}, "jumped": {"within": 10, "level": "good"}} for p in ("", "/rye")])
        for bad in ({**one, "name": "Ama"}, {**one, "kind_of_device": "watch"}, {**one, "page": "x"}, {**one, "shown": 1.5, "answered": True, "jumped": -1}): send(bad)
        send(one, "https://else.example"); self.assertEqual(self.q.db.execute("select sum(n) from qy_speed").fetchone()[0], 60)
        self.assertEqual([level("shown", 4001), level("answered", 201), within("shown", {1000: 14, 2500: 1, 5000: 5})], ["slow", "middle", 2500])

    def test_speed_month_by_month_and_by_device(self):
        """By hand: December 15 phones within 2.5 s and 5 within 5 s, so three of four within 2.5 s; November 20 within 1 s; October only 19; June is too long ago."""
        put = lambda day, dev, step, n: self.q.db.execute("insert into qy_speed values('m',?,?,'/',?,'shown',?,?)", (S, day, dev, step, n)); day = "2026-12-25"
        for x in (("2026-12-01", "phone", 2500, 15), ("2026-12-25", "phone", 5000, 5), ("2026-12-26", "phone", 60000, 99), ("2026-11-30", "computer", 1000, 20), ("2026-10-31", "phone", 1000, 19), ("2026-06-30", "phone", 1000, 50)): put(*x)
        a, b = {"within": 2500, "level": "good"}, {"within": 1000, "level": "good"}
        self.assertEqual(self.s.pace("m", S, day), {"months": [["2026-12", 20, a, None, None], ["2026-11", 20, b, None, None]], "devices": [["computer", 20, b, None, None], ["phone", 20, a, None, None]]})
        self.assertEqual([r[0] for r in self.s.pace("m", S, "2026-11-30")["months"]], ["2026-11", "2026-06"])

    def test_the_script_shows_only_what_was_approved_and_put_live(self):
        x = dict(page=F + "rye", check="title"); draft = {**x, "before": "Rye", "after": "Fresh rye in Kigali"}
        self.assertEqual([self.go("fix", role="viewer", **draft), self.go("fix", who="Keza", role="staff", **draft), self.go("fix", **draft), self.go("fix", **{**draft, "check": "script"}), self.go("fix", **{**draft, "check": "description", "after": "x" * 601}), self.go("fix", **{**draft, "page": "https://else.example/"})], ["not_allowed", "accepted", "already_done", "not_complete", "not_complete", "not_yours"])
        self.assertEqual([self.go("fix_move", to="live", **x), self.go("fix_move", role="staff", to="approved", **x), self.go("fix_move", to="approved", **x)], ["wrong_state", "not_allowed", "accepted"]); self.assertEqual(self.s.shown(self.key), {})
        self.assertEqual(self.go("fix_move", to="live", **x), "accepted"); self.assertEqual(self.s.shown(self.key), {"/rye": {"title": "Fresh rye in Kigali"}}); self.assertIsNone(self.s.shown("nobody"))
        self.assertEqual(self.go("fix_move", to="undone", now=T + 91 * Q.DAY, **x), "wrong_state"); self.assertEqual(self.go("fix_move", to="undone", **x), "accepted"); self.assertEqual(self.s.shown(self.key), {})
        self.assertEqual([self.go("fix", **draft), self.go("fix_move", to="refused", **x), self.go("fix_move", to="refused", reason="No", **x)], ["accepted", "needs_reason", "accepted"])
        self.s.others = lambda o, w: True; self.go("fix", **draft); self.assertEqual([self.go("fix_move", to="approved", **x), self.go("fix_move", who="Joel", role="manager", to="approved", **x)], ["same_person", "accepted"])
        self.assertEqual([f["state"] for f in self.s.fixes("m", S)], ["undone", "refused", "approved"]); self.go("fix", assist=True, **{**draft, "page": F}); self.assertEqual(self.s.fixes("m", S)[-1]["by"], "LynkAssist")

    def test_page_data_and_links_go_the_same_way_as_a_title(self):
        def live(**x): return [self.go("fix", **x), *(self.go("fix_move", to=t, page=x["page"], check=x["check"]) for t in ("approved", "live"))]
        R, ok = F + "rye", ["accepted"] * 3; data = json.dumps({"@context": "https://schema.org", "@type": "Product", "name": "Rye"}); L = lambda *l: json.dumps(l)
        for part, bad in (("data", "[]"), ("data", "<script>"), ("data", json.dumps({"@context": "https://else.example", "@type": "Product"})), ("link", L()), ("link", L(["tea", "https://else.example/"])), ("link", L([" ", F])), ("link", L(["x" * 121, F])), ("link", L(*[["tea", F]] * 6)), ("link", L(["tea", "javascript:alert(1)"]))):
            self.assertEqual(self.go("fix", page=R, check=part, before="", after=bad), "not_complete", bad)
        one, two = L(["tea", F + "tea"]), L(["tea", F + "tea"], ["cakes", F + "cakes"]); self.assertEqual([live(page=R, check="data", before="", after=data), live(page=R, check="link", before="", after=one)], [ok, ok]); self.assertEqual(self.s.shown(self.key), {"/rye": {"data": data, "link": one}})
        self.assertEqual(live(page=R, check="link", before=one, after=two), ok); self.assertEqual(self.s.shown(self.key)["/rye"]["link"], two); undo = lambda: self.go("fix_move", to="undone", page=R, check="link")
        self.assertEqual(undo(), "accepted"); self.assertEqual(self.s.shown(self.key)["/rye"]["link"], one, "one step back, the earlier link stays"); self.assertEqual(undo(), "accepted"); self.assertEqual(self.s.shown(self.key), {"/rye": {"data": data}})

    def test_sentences_go_the_same_way_and_stay_off_versions_left_out(self):
        def live(**x): return [self.go("fix", check="text", page=F + "rye", **x), *(self.go("fix_move", to=t, page=F + "rye", check="text") for t in ("approved", "live"))]
        L, ok = lambda *l: json.dumps([list(x) for x in l]), ["accepted"] * 3
        for bad in ("{}", L(), L(("Hi", "Hey")), L(("Same", "Same")), L(("Two  blanks", "x")), L(("Twice", "a"), ("Twice", "b")), L(("x" * 1001, "y")), L(("Good day", "y" * 1001)), L(*((f"Line {i}", "x") for i in range(21))), json.dumps([["Good day", 3]])): self.assertEqual(self.go("fix", check="text", page=F + "rye", before="", after=bad), "not_complete", bad[:60])
        one, two = L(("We open at six.", "We open at five.")), L(("We open at six.", "We open at five."), ("Closed in May.", "")); self.assertEqual([live(before="", after=one), live(before=one, after=two)], [ok, ok]); self.assertEqual(self.s.shown(self.key), {"/rye": {"text": two}})
        base = {"leave": [], "most": None, "every": "week"}; self.assertEqual(self.go("scope", **base, apart=["a b"]), "not_complete"); self.assertEqual(self.go("scope", **base, apart=["colour", "size*"]), "accepted"); self.assertEqual(self.s.shown(self.key), {"/rye": {"text": two}, "?": ["colour", "size*"]})
        undo = lambda: self.go("fix_move", to="undone", page=F + "rye", check="text"); self.assertEqual(undo(), "accepted"); self.assertEqual(self.s.shown(self.key)["/rye"]["text"], one, "one step back"); self.assertEqual(undo(), "accepted"); self.assertEqual(self.s.shown(self.key), {}, "without a change there is nothing to stay away from")

    def test_lynkassist_drafts_only_what_is_true_and_fits(self):
        from services import query_partners as P
        class Pen(P.SandboxTextWriter):
            says = None
            def line(self, task): return {"ok": True, "text": self.says} if self.says else super().line(task)
        pen = Pen(); face = lambda path, title, h1, **x: {"address": F + path, "title": title, "desc": "", "h1": h1, "lang": "en", "status": 200, "hops": 0, "hidden": False, **x}
        self.s.faces("m", S, [face("rye", "Rye", "Dark rye bread baked in Kigali"), face("tea", "Tea", "Tea and cake every day"), face("gone", "Gone", "Gone away now it is", hidden=True)])
        ask = lambda path, part="title", **k: self.go("fix_ask", page=F + path, check=part, **k); self.assertEqual(ask("rye"), "no_door"); self.q.write.writer = pen
        self.assertEqual([ask("gone"), ask("rye", "search"), ask("rye", role="viewer"), ask("rye", who="LynkAssist")], ["not_found", "not_complete", "not_allowed", "not_allowed"])
        for lie in ("Rye bread, 50 years of baking in Kigali", "Short", "Dark rye bread baked in Kigali " * 3): pen.says = lie; self.assertEqual(ask("rye"), "not_clear", lie)
        pen.says = None; self.assertEqual([ask("rye"), ask("rye")], ["accepted", "already_done"]); self.assertEqual([(f["after"], f["by"], f["state"]) for f in self.s.fixes("m", S)], [("Dark rye bread baked in Kigali", "LynkAssist", "draft")])
        for n, (path, i) in enumerate((("rye", "title_short"), ("tea", "title_short"), ("tea", "slow"), ("gone", "title_short"))): self.q.db.execute("insert into qy_found(owner, site, page, id, about, level, state, place) values('m',?,?,?,'{}','low','open',?)", (S, F + path, i, n))
        self.assertEqual([self.s.propose("m", T), self.s.propose("m", T + 7 * Q.DAY)], [1, 0]); self.go("fix_move", page=F + "tea", check="title", to="refused", reason="No"); self.assertEqual([self.s.propose("m", T + 8 * Q.DAY), self.s.propose("m", T + 100 * Q.DAY)], [0, 1], "a refused one is left alone for 90 days")
        # a page whose word is seen often but clicked rarely gets a draft too, without any finding
        self.s.faces("m", S, [face("cake", "Cake", "Cakes for every birthday and day")]); from services.query_keep import _today
        t = T + 200 * Q.DAY; self.q.db.execute("insert or replace into qy_known values('m',?,'chances',?,?)", (S, _today(t), json.dumps({"clash": [], "seldom": [{"path": "/cake"}, {"path": None}]}))); self.q.db.execute("delete from qy_found"); self.assertEqual(self.s.propose("m", t), 1); self.assertIn((F + "cake", "draft"), [(f["page"], f["state"]) for f in self.s.fixes("m", S)])
        r = self.q.draft_rows("m"); self.assertEqual((r[0]["id"], r[0]["kind"], r[0]["page"], r[0]["becomes"]), ("page 1", "title", F + "rye", "Dark rye bread baked in Kigali"))

    def test_old_addresses_are_watched_and_told_once(self):
        a = lambda **x: got(F + "new", **x); self.assertEqual([look("o", F + "new", y) for y in (a(hops=(301,)), a(hops=(302,)), a(hops=(301, 301)), a(), got(F, hops=(301,)), a(status=404, hops=(301,)), a(loop=True, status=301), None)], ["right", "for_now", "long_way", "still_there", "elsewhere", "broken", "broken", "closed"])
        self.assertEqual([self.go("moved", pairs=p) for p in ([[F + "a", F + "new"], [F + "b", F + "new"]], [], [["https://else.example/", F]], [[F, F]])], ["accepted", "too_many", "not_yours", "not_yours"])
        self.web[F + "a"] = got(F + "new", hops=(301,)); self.assertEqual(self.s.day("m", T), 2); self.run_all(T); self.assertEqual({m["old"]: m["state"] for m in self.s.moves("m", S)}, {F + "a": "right", F + "b": "broken"})
        self.assertEqual([self.s.news("m"), self.s.news("m")], [[{"website": S, "address": F + "b", "state": "broken"}], []]); self.assertEqual(self.s.day("m", T + 3 * Q.DAY), 0, "once a week"); self.assertEqual(self.s.day("m", T + 8 * Q.DAY), 2); self.assertEqual(self.s.moves("m", S)[0]["until"], "2027-03-25")
        self.q.db.execute("delete from qy_wait"); self.assertEqual(self.s.day("m", T + 91 * Q.DAY), 0, "ninety days are over")
        told = Q.QueryAutomations(self.p, self.q); self.q.db.execute("update qy_moved_to set told=null"); self.assertEqual(told.site_day("m", {}, T)["lost"][0]["state"], "broken")

    def test_listings_against_the_facts(self):
        A = "https://map.example/bakery"; self.go("fact", name="Price", value="3,500", source=None); self.go("fact", name="Opens", value="07:00", source=None); self.web[A] = got(A, body=PAGE % "Rye 3500, opens 08:00")
        self.assertEqual([self.go("listing", address=x) for x in (A, F + "x", "https://www.google.com/maps/x", "nonsense")], ["accepted", "bad_address", "engine", "bad_address"]); self.run_all(T)
        self.assertEqual(self.s.listings("m", S), [{"address": A, "state": "read", "missing": ["Opens"], "day": "2026-12-25"}]); self.assertEqual(self.q.db.execute("select count(*) from qy_page where address=?", (A,)).fetchone()[0], 0, "somebody else's page is not kept")
        self.web["https://map.example/robots.txt"] = got("r", body="User-agent: *\nDisallow: /"); self.q.db.execute("delete from qy_robots"); self.s.day("m", T + 8 * Q.DAY); self.run_all(T + 8 * Q.DAY); self.assertEqual(self.s.listings("m", S)[0]["state"], "not_read"); self.assertEqual([self.go("listing_out", address=A), self.go("listing_out", address=A)], ["accepted", "not_found"])

    def test_any_website_looked_at_once(self):
        """By hand: the front page leads to 25 own pages, so it and nineteen of them are read; a website that says no is not read at all."""
        W = "https://client.example/"; self.web[W] = got(W, body="<html><head><title>Hi</title></head><body>" + "".join(f'<a href="/p{i}">page {i}</a>' for i in range(25)) + '<a href="/s?x=1">s</a><a href="https://else.example/">e</a></body></html>')
        for i in range(25): self.web[f"{W}p{i}"] = got(f"{W}p{i}", body=PAGE % f"words {i}")
        self.web["https://no.example/robots.txt"] = got("r", body="User-agent: *\nDisallow: /")
        self.assertEqual([self.go("lookat", address=x) for x in ("client.example/deep?x=1", "no.example", F, "https://www.google.com/", "nonsense", "x.example:81", "https://a@b.example/")], ["accepted", "accepted", "already_done", "engine", "bad_address", "bad_address", "bad_address"]); self.assertEqual(self.go("lookat", role="viewer", address="a.example"), "not_allowed")
        self.assertEqual(self.s.lookats("m", S)[0]["state"], "waiting")
        for i in range(120): self.q.check.step(T + i * 30)
        a, b = self.s.lookats("m", S); self.assertEqual((a["host"], a["of"], a["read"], a["state"], b["host"], b["state"], b["health"]), ("client.example", 20, 20, "done", "no.example", "closed", None)); self.assertTrue(0 < a["health"] < 100); self.assertEqual(a["found"][0][1], 20)
        self.assertEqual(self.q.sites("m"), [S]); self.assertNotIn("words 3", json.dumps(self.q.db.execute("select * from qy_lookat_page").fetchall()))
        self.assertEqual([self.go("lookat", address="no.example", off=True), self.go("lookat", address="no.example", off=True)], ["accepted", "not_found"]); self.s.tidy(T + 31 * Q.DAY); self.assertEqual((self.s.lookats("m", S), self.q.db.execute("select count(*) from qy_lookat_page").fetchone()[0]), ([], 0))

    def test_boards_for_the_team(self):
        put = lambda **d: self.go("board", **d); k = self.q.keep; self.assertEqual([put(name="Monday", cards=["three", "health"]), put(name="Monday", cards=["goals"], who="Keza", role="staff"), put(name="", cards=["three"]), put(name="x", cards=[]), put(name="x", cards=["no"]), put(name="x", cards=["three"], role="viewer")], ["accepted", "accepted", "not_complete", "not_complete", "not_complete", "not_allowed"])
        self.assertEqual(k.boards("m"), [{"name": "Monday", "cards": ["goals"], "by": "Keza"}]); self.assertEqual([put(name=f"b{i}", cards=["three"]) for i in range(10)], ["accepted"] * 9 + ["plan_limit"]); self.assertEqual([self.go("board_out", name="Monday"), self.go("board_out", name="Monday")], ["accepted", "not_found"]); self.assertEqual(k.home("m", "Ama"), [], "nobody's own Home changes")

    def test_the_free_check_gives_one_answer_and_keeps_nobody(self):
        ask = lambda a, lang="fr", origin="https://bakery.example": self.s.ask(self.key, origin, B, json.dumps({"address": a, "lang": lang}).encode(), T); self.web["https://shop.example/"] = got("https://shop.example/", body=PAGE % "x")
        self.assertIsNone(ask("shop.example", origin="https://else.example")); self.assertEqual([ask(a)["state"] for a in ("https://www.google.com/search", "localhost", "ftp://a.example")], ["bad_address"] * 3)
        r = ask("https://shop.example/"); self.assertEqual(r["state"], "wait"); self.assertEqual(self.s.answer(r["ticket"], T), {"state": "wait"}); self.assertEqual(ask("https://shop.example/")["state"], "later")
        self.assertNotIn(r["ticket"], json.dumps(self.q.db.execute("select * from qy_door").fetchall())); self.run_all(T); x = self.s.answer(r["ticket"], T)
        self.assertEqual((x["state"], len(x["first"])), ("done", 5)); self.assertTrue(0 < x["health"] < 100 and x["found"] > 5); en = json.load(open(os.path.join(ROOT, "web", "querychecks", "strings.en.json"), encoding="utf-8")); self.assertNotIn(x["first"][0]["says"], en.values(), "in the visitor's language")
        self.assertIsNone(self.s.answer(r["ticket"], T), "once"); self.assertEqual(self.q.db.execute("select count(*) from qy_door").fetchone()[0], 0); self.assertEqual(self.s.asked("m", "2026-12-01", "2026-12-31"), 1)
        self.q.db.execute("update qy_door_day set n=200"); self.assertEqual(ask("https://shop.example/")["state"], "later"); self.q.forget("m"); self.assertEqual(sum(self.q.db.execute(f"select count(*) from {t}").fetchone()[0] for t in self.s.TABLES), 0)


if __name__ == "__main__":
    unittest.main()
