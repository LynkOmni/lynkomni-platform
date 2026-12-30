"""LynkQuery's start: old figures from another tool, and links found in a free public copy of the web, read file by file."""
import gzip
import io
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_partners as P, query_start as B  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S = 1798156800, "bakery.example"
pack = P.pack


class Copy(P.PublicCopy):
    def __init__(self, **files): self.id, self.f, self.opened = "C1", files, []
    def latest(self): return {"id": self.id, "day": "2026-12-10"}
    def files(self, copy): return sorted(self.f)
    def open(self, copy, name): self.opened.append(name); return io.BytesIO(self.f[name])


class Start(unittest.TestCase):
    def setUp(self):
        self.q = Q.QueryCloud(platform("pro")); self.b, self.n = self.q.begin, 0; self.q.add_site("m", f"https://{S}")

    def go(self, _kind, role="owner", owner="m", **d):
        self.n += 1; r = self.q.keep.apply(owner, "Ama", role, "phone", [{"seq": self.n, "at": T, "kind": _kind, "data": {"site": S, **d}}], T)[0]; return r["why"] or r["state"]

    def read(self, copy):
        self.b.copy = copy
        for i in range(20):
            if not self.b.step(T + i): break
        return self.b.report("m", S)

    def test_what_chatgpt_says_about_the_business(self):
        """By hand: all mentions and clicks first, then topics with their number; anything else is refused."""
        good = [["*", 130, 17], ["Fresh bread", 58, None]]; go = lambda rows, day="2026-12-01": self.go("cites", site=S, kind="chat", day=day, rows=rows)
        self.assertEqual(go(good), "accepted"); self.assertEqual(self.b.cites("m", S), [{"kind": "chat", "day": "2026-12-01", "rows": good}]); self.assertEqual(go([["*", 3, 900]], "2026-12-02"), "accepted")
        for bad in ([["Fresh bread", 58, None]], [["*", 130, None]], [["*", 130, 17], ["Bread", 5, 2]], [["*", 130, 17], ["a@b.example", 5, None]], [["*", -1, 0]], [["*", 1, 1]] + [[f"t{i}", 1, None] for i in range(21)]): self.assertEqual(go(bad), "not_complete", bad)

    def test_own_pages_in_microsofts_ai_answers(self):
        go = lambda kind="search", day="2026-12-01", rows=(["Rye  Bread", 12, 240],), **x: self.go("cites", kind=kind, day=day, rows=[list(r) for r in rows], **x)
        self.assertEqual(go(role="viewer"), "not_allowed"); self.assertEqual([go(rows=r) for r in ((), (["a", 1],), (["a", -1, None],), (["a", 1, 10001],), (["ama@x.example", 1, None],), (["Rye", 1, None], ["rye", 2, None]))] + [go("page", rows=(["https://x.example/a", 1, None],)), go("page", rows=(["/a?b=1", 1, None],)), go("day", rows=(["2999-01-01", 1, None],)), go("other"), go(day="2999-01-01")], ["not_complete"] * 11)
        self.assertEqual([go(), go(day="2026-11-01"), go("page", rows=(["/rye", 7, None],)), go("day", rows=(["2026-12-01", 3, None], ["2026-12-02", 4, None])), go("day", rows=(["2026-12-02", 5, None], ["2026-12-03", 6, None]))], ["accepted"] * 5)
        l = self.b.cites("m", S); self.assertEqual([(x["kind"], x["day"]) for x in l], [("day", "2026-12-03"), ("page", "2026-12-01"), ("search", "2026-12-01"), ("search", "2026-11-01")]); self.assertEqual(l[0]["rows"], [["2026-12-03", 6, None], ["2026-12-02", 5, None], ["2026-12-01", 3, None]], "a newer file of days adds to the older one"); self.assertEqual(l[2]["rows"], [["rye bread", 12, 240]])
        [go(day=f"2026-10-{i:02d}") for i in range(1, 20)]; self.assertEqual(sum(x["kind"] == "search" for x in self.b.cites("m", S)), 13); self.assertEqual([self.go("cites_out", kind="page", day="2026-12-01") for _ in "ab"], ["accepted", "not_found"]); self.q.forget("m"); self.assertEqual(self.b.cites("m", S), [])

    def test_own_pages_in_googles_ai_answers(self):
        """Times shown and clicks; more clicks than times shown is not a figure. Kept beside Microsoft's, never mixed with them."""
        go = lambda kind, rows, day="2026-12-01": self.go("cites", kind=kind, day=day, rows=rows); self.assertEqual([go("gpage", [["/rye", 5, 6]]), go("gpage", [["rye", 5, 1]]), go("gday", [["2026-12", 5, 1]]), go("gday", [["2026-12-01", 5, -1]]), go("gland", [["ama@x.example", 5, 1]]), go("gdev", [["+250 788 000 000", 5, 1]])], ["not_complete"] * 6); self.assertEqual([go("gland", [["RW", 9, 1], ["Unknown Region", 2, 0]]), go("gdev", [["phone", 9, 1]])], ["accepted"] * 2)
        self.assertEqual([go("gpage", [["/rye", 50_000, 20_000]]), go("page", [["/rye", 7, None]]), go("gday", [["2026-12-01", 30, 1], ["2026-12-02", 40, None]]), go("gday", [["2026-12-02", 44, 2]])], ["accepted"] * 4)
        l = {x["kind"]: x for x in self.b.cites("m", S)}; self.assertEqual(l["gday"]["rows"], [["2026-12-02", 44, 2], ["2026-12-01", 30, 1]]); self.assertEqual((l["gpage"]["rows"], l["page"]["rows"]), ([["/rye", 50_000, 20_000]], [["/rye", 7, None]])); self.assertEqual([self.go("cites_out", kind="gpage", day="2026-12-01") for _ in "ab"], ["accepted", "not_found"]); self.assertEqual(len(self.b.cites("m", S)), 4)

    def test_a_sellers_own_figures_from_amazon(self):
        row = ["Rye  Bread", 900, 80, 9, 2, 30]; go = lambda day="2026-12-19", rows=(row,), **x: self.go("stall", day=day, rows=[list(r) for r in rows], **x)
        for bad in (dict(day="2027-01-01"), dict(day="x"), dict(rows=[]), dict(rows=[row[:5]]), dict(rows=[["", 1, 1, 1, 1, 1]]), dict(rows=[["a", 1, 1, 1, 3, 2]]), dict(rows=[["a", 1.5, 1, 1, 1, 1]]), dict(rows=[row, ["rye bread", 1, 1, 1, 1, 1]]), dict(rows=[[f"w {i}", 1, 0, 0, 0, 0] for i in range(1001)])): self.assertEqual(go(**bad), "not_complete", str(bad)[:60])
        self.assertEqual(go(role="viewer"), "not_allowed"); self.assertEqual([go(), go("2026-12-12")], ["accepted"] * 2); self.assertEqual(self.b.stall("m", S), [{"day": "2026-12-19", "rows": [["rye bread", 900, 80, 9, 2, 30]]}, {"day": "2026-12-12", "rows": [["rye bread", 900, 80, 9, 2, 30]]}])
        for i in range(1, 14): go(f"2025-01-{i:02d}")
        self.assertEqual(len(self.b.stall("m", S)), 13); self.assertEqual([self.go("stall_out", day=d) for d in ("2026-12-19", "2026-12-19")], ["accepted", "not_found"]); self.q.forget("m"); self.assertEqual(self.b.stall("m", S), [])

    def test_old_figures(self):
        row = ["Rye Bread", "", "2025-03-31", 124]; self.assertEqual(self.go("history", tool="Rank  Book", kind="place", rows=[row]), "accepted"); self.assertEqual(self.go("history", tool="Rank Book", kind="place", rows=[["rye bread", "", "2025-03-31", 90], ["cake", "RW", "2025-04-30", 10]]), "accepted")
        self.assertEqual(self.b.history("m", S), [{"tool": "Rank Book", "kind": "place", "rows": [{"word": "cake", "country": "RW", "day": "2025-04-30", "value": 10}, {"word": "rye bread", "country": "", "day": "2025-03-31", "value": 90}]}])
        for bad in (["rye", "", "2025-03-31", 9], ["rye", "", "2025-03-31", 2001], ["rye", "", "2025-03-31", 12.5], ["rye", "rwa", "2025-03-31", 10], ["rye", "", "2027-03-31", 10], ["rye", "", "31.3.2025", 10], ["a@b.example", "", "2025-03-31", 10]): self.assertEqual(self.go("history", tool="X", kind="place", rows=[row, bad]), "not_complete", bad)
        self.assertEqual(len(self.b.history("m", S)), 1, "a refused list leaves nothing behind"); self.assertEqual(self.go("history", "viewer", tool="X", kind="place", rows=[row]), "not_allowed"); self.assertEqual(self.go("history", owner="other", tool="X", kind="place", rows=[row]), "not_found")
        self.assertEqual([self.go("history", tool=f"T{i}", kind="place", rows=[row]) for i in range(10)], ["accepted"] * 9 + ["plan_limit"]); self.assertEqual(self.go("history_out", tool="T1", kind="place"), "accepted"); self.assertEqual(self.go("history_out", tool="T1", kind="place"), "not_found")
        self.go("history_out", tool="T2", kind="place"); old = ["/Rye", "", "2025-03-31", 40]; self.assertEqual(self.go("history", tool="Rank Book", kind="visits", rows=[old, ["/", "", "2025-03-31", 0]]), "accepted")
        self.assertEqual([x["rows"][0]["word"] for x in self.b.history("m", S) if x["kind"] == "visits"], ["/"]); self.assertIn("/Rye", str(self.b.history("m", S)), "a page keeps its capitals")
        for bad in ("rye", "/a/ama@b.example", "/rye?x=1", "", 5): self.assertEqual(self.go("history", tool="Rank Book", kind="visits", rows=[[bad, "", "2025-03-31", 4]]), "not_complete")

    def test_a_season_from_old_figures_tools_never_mixed(self):
        self.go("follow", words=["cake"]); rows = [["cake", "", f"{y}-{m:02d}-01", 900 if m == 12 else 100] for y in (2024, 2025) for m in range(1, 13)]; october = T - 70 * Q.DAY
        self.go("history", tool="A", kind="searches", rows=rows[:12]); self.go("history", tool="B", kind="searches", rows=rows[12:]); self.assertEqual(self.q.keep.seasons("m", october), [], "half from one tool and half from another is not two years")
        self.go("history", tool="A", kind="searches", rows=rows[12:]); self.assertEqual(self.q.keep.seasons("m", october), [{"word": "cake", "peak": 12}])

    def test_links_from_the_copy(self):
        self.go("rival", address="https://oven.example"); self.go("rival", address="https://sun.example"); self.go("follow", words=["rye bread"])
        a = pack("https://news.example/a", "Rye bread, warm", [f"https://www.{S}/rye#top", {"path": "A@/href", "url": f"//{S}/", "rel": "nofollow"}, {"path": "IMG@/src", "url": f"https://{S}/x.png"}, "/own"]) + pack("https://hidden.example/", "Rye bread", [f"https://{S}/"], status="404") + pack(f"https://shop.{S}/", "x", [f"https://{S}/"])
        b = pack("https://both.example/", "x", ["https://oven.example/", "https://sun.example/"]) + pack("https://one.example/", "x", ["https://oven.example/"]) + pack(f"https://{S}/", "Rye bread", [f"https://{S}/rye"]); r = self.read(Copy(a=a, b=b))
        self.assertEqual((r["sites"], r["lost"], r["wait"], r["day"]), ([{"site": "news.example", "links": 2, "more": False}, {"site": f"shop.{S}", "links": 1, "more": False}], [], False, "2026-12-10")); self.assertEqual(r["rivals"], [{"rival": "oven.example", "sites": 2}, {"rival": "sun.example", "sites": 1}]); self.assertEqual(r["gap"], [{"site": "both.example", "rivals": ["oven.example", "sun.example"]}])
        self.assertEqual({x["site"] for x in r["titles"]}, {"news.example", S, "hidden.example"}); self.assertEqual(self.q.db.execute("select counts from qy_open_link where to_address=?", (f"https://{S}/",)).fetchall()[0], (0,), "a link that asks not to be counted")
        self.assertEqual(self.b.step(T), 0, "the same copy is never read twice")
        # the next copy: the page of news is there without one link; shop's page is not in it and says nothing; a new website waited for it
        self.go("rival", address="https://late.example"); self.assertIsNone(next(x for x in self.b.report("m", S)["rivals"] if x["rival"] == "late.example")["sites"])
        c = Copy(a=pack("https://news.example/a", "x", ["https://late.example/"])); c.id = "C2"; r = self.read(c); self.assertEqual((r["sites"], r["lost"]), ([{"site": f"shop.{S}", "links": 1, "more": False}], ["news.example"])); self.assertEqual({x["rival"]: x["sites"] for x in r["rivals"]}, {"late.example": 1, "oven.example": 2, "sun.example": 1})
        c = Copy(a=pack("https://news.example/a", "x", [f"https://{S}/rye"])); c.id = "C3"; self.assertEqual(self.read(c)["lost"], [], "a link that came back")
        self.q.forget("m"); self.assertEqual([self.q.db.execute(f"select count(*) from {t}").fetchone()[0] for t in ("qy_open_link", "qy_open_want", "qy_history")], [0, 0, 0])

    def test_broken_files_join_nothing(self):
        whole = pack("https://news.example/", "x", [f"https://{S}/"]); far = b"WARC/1.0\r\nWARC-Type: metadata\r\nWARC-Target-URI: https://z.example/\r\nContent-Length: 9999\r\n\r\nshort"
        for bad in (whole + pack("https://b.example/", "x", [])[:-20], whole + gzip.compress(far), whole + gzip.compress(b"<html>not a copy</html>"), whole + b"rubbish"):
            self.setUp(); r = self.read(c := Copy(a=bad, b=pack("https://ok.example/", "x", [f"https://{S}/"]))); self.assertEqual([x["site"] for x in r["sites"]], ["ok.example"]); self.assertEqual(c.opened.count("a"), 3); self.assertEqual(self.q.db.execute("select state from qy_open_file where name='a'").fetchone()[0], "broken")

    def test_limits(self):
        many = b"".join(pack(f"https://news.example/{i}", "x", [f"https://{S}/"]) for i in range(80)) + pack("https://big.example/", "x" * 9_000_000, [f"https://{S}/"]) + pack("https://last.example/", "x", [f"https://{S}/"]); r = self.read(Copy(a=many))
        self.assertEqual(r["sites"], [{"site": "news.example", "links": 50, "more": True}, {"site": "last.example", "links": 1, "more": False}])

    def test_named_without_a_link(self):
        self.go("name", name="Hill Bread", mine=True); self.go("name", name="Oven", mine=False)
        r = self.read(Copy(a=pack("https://trip.example/a", "A morning at Hill Bread!", []) + pack("https://fan.example/", "Hill Bread is good", [f"https://{S}/"]) + pack("https://other.example/", "The Oven", []) + pack(f"https://{S}/", "Hill Bread", [])))
        self.assertEqual(r["mentions"], [{"site": "trip.example", "title": "A morning at Hill Bread!", "address": "https://trip.example/a"}])

    def test_rising_in_two_sources(self):
        self.go("follow", words=["sourdough", "cake"]); put = lambda w, ago, n: self.q.db.execute("insert into qy_find values('m',?,?,?,1,?)", (S, B._today(T - ago * Q.DAY), w, n))
        for i in range(12):
            for w in ("sourdough", "cake"): put(w, i * 7 + 3, 25 if i < 2 else 10)
        self.assertEqual(self.b.week("m", T), [], "one source is not enough"); self.b.topics = P.SandboxTopicInterest(); self.assertEqual(self.b.week("m", T), ["sourdough"]); self.assertEqual(self.b.risen("m", S)[0]["sources"], [{"source": "search_box", "ratio_pct": 250}, {"source": "wikipedia", "ratio_pct": 280}])
        self.assertEqual(self.b.week("m", T + 60 * Q.DAY), [], "an old sign goes"); self.assertEqual(self.b.risen("m", S), [])

    def test_who_said_no(self):
        self.assertEqual([self.go("no_letter", host=h) for h in ("www.News.example", "a@b.example", "nope")], ["accepted", "bad_address", "bad_address"]); self.assertEqual(self.b.said_no("m"), ["news.example"]); self.assertEqual(self.b.said_no("other"), [])

    def test_links_inside_by_the_words_a_page_is_found_for(self):
        F = f"https://{S}"; db, c = self.q.db, self.q.check; day = B._today(T - 3 * Q.DAY); self.q.google.until = lambda *a: B._today(T - Q.DAY)
        for p, x in (("/rye", "All about it"), ("/tips", "Our Rye Bread, warm: how to keep it"), ("/linked", "rye bread here"), ("/near", "rye breadcrumbs")): self.q.keep_page("m", F + p, p, "", x, False); db.execute("insert or replace into qy_uses values('m',?,?,1,'[]',?,null)", (S, F + p, json.dumps([[F + "/rye/", "x", ""]] if p == "/linked" else [])))
        self.q.desk._shown("m", S, [(F + "/rye", "rye bread", day, 300, 30), (F + "/rye", "warm", day, 900, 90), (F + "/rye", "keep it", day, 19, 1)])
        self.assertEqual(c.inside("m", S), []); self.assertEqual(c.inside("m", S, B._today(T)), [{"from": F + "/tips", "to": F + "/rye", "words": "rye bread"}], "one word alone, a rare one, a linked page and a part of a longer word do not count")

    def test_links_inside(self):
        web = {f"https://{S}/": '<title>Start here</title><p>We bake rye bread and <a href="/cakes">x</a> <a href="/rye">y</a></p>', f"https://{S}/rye": "<title>Rye bread | Bakery</title><p>Ask for birthday cakes</p>", f"https://{S}/cakes": '<title>Birthday cakes - Bakery</title><p>with rye bread</p>'}
        from tests.test_query import answer
        self.q.visit = lambda a: {**(answer(200, web[a].encode(), headers={"content-type": "text/html"}) if a in web else answer(404)), "address": a}; t = T
        for _ in range(2):
            self.q.check.start("m", "owner", S, t)
            for _ in range(40): t += 60; self.q.check.step(t)
        self.assertEqual(self.q.check.inside("m", S), [{"from": f"https://{S}/cakes", "to": f"https://{S}/rye", "words": "rye bread"}, {"from": f"https://{S}/rye", "to": f"https://{S}/cakes", "words": "birthday cakes"}])

    def test_the_own_account_day_by_day(self):
        self.q.db.execute("update qy_site set google_ref='secret://x'"); self.q.keep.places("m", S, [("rye", "phone", "2026-12-23", 20, 300, 9), ("rye", "computer", "2026-12-23", 60, 100, 1), ("rye", "phone", "2026-12-24", 25, 10, 1)])
        self.assertEqual(self.b.history("m", S), [{"tool": "", "kind": "place", "rows": [{"word": "rye", "country": "", "day": "2026-12-23", "value": 30}, {"word": "rye", "country": "", "day": "2026-12-24", "value": 25}]}])
        self.q.end_google("m", S, "owner"); self.assertEqual(self.b.history("m", S), [], "it goes with the connection")

    def test_a_move_is_told_once(self):
        self.go("follow", words=["rye"]); self.q.db.execute("update qy_site set google_ref='secret://x'"); a = Q.QueryAutomations(self.q.p, self.q); day = 0
        def seen(x10): nonlocal day; day += 1; self.q.keep.places("m", S, [("rye", "phone", f"2026-12-{day:02d}", x10, 100, 1)]); return a.place_moves("m", {}, T)
        self.assertEqual([seen(x) for x in (50, 79, 80, 80, 60, 50)], [None, None, {"words": ["rye"]}, None, None, {"words": ["rye"]}], "small steps add up until the limit is reached")
        self.assertEqual([self.go("limit", places=n) for n in (10, 0, 51)], ["accepted", "not_complete", "not_complete"]); self.assertIsNone(seen(149)); self.assertEqual(seen(150), {"words": ["rye"]}); self.q.end_google("m", S, "owner"); self.assertEqual(self.q.db.execute("select count(*) from qy_seat").fetchone()[0], 0)

    def test_labels_and_countries(self):
        self.go("follow", words=["rye"]); self.assertEqual([self.go("tag", word=w, tag=t, on=o) for w, t, o in (("Rye", "Loaves", True), ("rye", " ", True), ("cake", "x", True), ("rye", "y" * 41, True))], ["accepted", "not_complete", "not_found", "not_complete"]); self.assertEqual(self.q.keep.tags("m", S), {"rye": ["Loaves"]})
        self.assertEqual([self.go("figures", source="planner_file", country=c, rows=[["rye", n, "2026-12-01"]]) for c, n in (("RW", 90), ("KE", 40), ("rwanda", 1))], ["accepted", "accepted", "not_complete"]); self.go("figures", source="planner_file", rows=[["rye", 500, "2026-12-01"]])
        self.assertEqual([(f.get("country"), f["value"]) for f in self.q.keep.figures("m", "rye")], [(None, 500), ("KE", 40), ("RW", 90)]); self.go("tag", word="rye", tag="Loaves", on=False); self.assertEqual(self.q.keep.tags("m", S), {})

    def test_the_sandbox_and_no_source(self):
        self.assertIsNone(self.b.report("m", S)); self.assertEqual(self.b.step(T), 0); r = self.read(P.SandboxPublicCopy()); self.assertEqual([x["site"] for x in r["sites"]], ["city-news.example"]); self.assertEqual(Q.QueryAutomations(None, self.q).open_copy("m", {}, T), None)


if __name__ == "__main__":
    unittest.main()
