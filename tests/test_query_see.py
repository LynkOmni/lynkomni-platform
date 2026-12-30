"""LynkQuery's whole picture in the cloud, on made-up websites: ways as totals, all websites at a glance, how assistants speak of a business,
the robots' own published addresses, and telling search engines."""
import time, json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q
from services import query_check as C, query_ask as A, query_partners as P  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S, F = 1798156800, "bakery.example", "https://bakery.example/"


def page(path, title="A", **x): return {"address": F + path, "title": title, "desc": "", "h1": "", "mark": "m", "hidden": False, "status": 200, "hops": 0, **x}



def K_day(t): return Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t - 2 * 86400))
def day(n): return Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T - n * 86400))


class See(unittest.TestCase):
    def setUp(self):
        self.web, self.p = {}, platform("pro"); self.q = Q.QueryCloud(self.p, lambda a: self.web.get(a)); self.s = self.q.see; self.q.add_site("m", F); self.n = 0

    def go(self, kind, role="owner", **d):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": T, "kind": kind, "data": {"site": S, **d}}], T)[0]; return r["why"] or r["state"]

    def test_a_website_with_its_subdomains(self):
        """bakery.example, shop.bakery.example and notbakery.example: only the first two belong together; blog. is linked to on 4 pages, www. is the same website."""
        run, day = self.q.db.execute, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T)); own = ["bakery.example", "notbakery.example", "shop.bakery.example"]
        self.assertIsNone(self.s.kin("m", S, [S], day)); self.q.add_site("m", "https://shop.bakery.example/"); self.q.add_site("m", "https://notbakery.example/")
        for site, path, st in ((S, "", 200), (S, "menu", 200), (S, "x", 404), ("shop." + S, "menu", 200)): run("insert into qy_page(owner, site, address, seen_at, answer) values('m',?,?,1,?)", (site, f"https://{site}/{path}", json.dumps({"status": st})))
        for site, d, n in ((S, day, 5), ("shop." + S, day, 7), ("shop." + S, "2020-01-01", 90)): run("insert into qy_visit values('m',?,?,'/menu','search','phone',?,?)", (site, d, n, n))
        for a, n in (("https://blog.bakery.example/a", 4), ("https://blog.bakery.example/b", 2), ("https://www.bakery.example/", 9), ("https://shop.bakery.example/", 9), ("https://notbakery.example/", 9), ("https://other.example/", 9)): run("insert into qy_file(owner, site, kind, address, n) values('m',?,'out',?,?)", (S, a, n))
        want = {"base": S, "sites": [{"site": S, "pages": 2, "visits": 5, "fix": 0}, {"site": "shop." + S, "pages": 1, "visits": 7, "fix": 0}], "found": [{"host": "blog.bakery.example", "pages": 4}]}
        self.assertEqual(self.s.kin("m", S, own, day), want); self.assertEqual(self.s.kin("m", "shop." + S, own, day), want); self.assertIsNone(self.s.kin("m", "notbakery.example", own, day))

    def test_filters_kept_under_a_name(self):
        good = dict(list="words", name=" Cakes ", set={"fifind": "cake", "filow": "500"})
        for bad in (dict(good, list="secret"), dict(good, set={}), dict(good, set={"plstep": "1"}), dict(good, set={"fifind": "x" * 121}), dict(good, set={"fifind": 5}), dict(good, name=" "), dict(good, name="x" * 41), dict(good, set="x")): self.assertEqual(self.go("view", **bad), "not_complete")
        self.assertEqual(self.go("view", role="viewer", **good), "not_allowed"); self.assertEqual(self.go("view", **good), "accepted"); self.assertEqual(self.go("view", **{**good, "set": {"fifind": "tart"}}), "accepted")
        self.assertEqual(self.s.views("m", S), [{"list": "words", "name": "Cakes", "set": {"fifind": "tart"}}]); self.assertEqual(self.go("view_out", list="places", name="Cakes"), "not_found"); self.assertEqual(self.go("view_out", list="words", name="Cakes"), "accepted"); self.assertEqual(self.s.views("m", S), [])

    def test_what_newly_fits_a_kept_filter_is_told_once_a_week(self):
        """By hand: first cake and tart; a week later tart and roll: one came (roll), one went (cake). In between nothing is compared."""
        week = 7 * 86_400; at = lambda kind, now, role="owner", **d: self.q.keep.apply("m", "Ama", role, "phone", [{"seq": now * 10 + len(kind), "at": now, "kind": kind, "data": {"site": S, "list": "words", "name": "Cakes", **d}}], now)[0]; ok = lambda x: x["why"] or x["state"]; seen = lambda: self.s.views("m", S)[0].get("seen")
        self.assertEqual(ok(at("view_tell", T, on=True, keys=[])), "not_found"); at("view", T + 1, set={"fifind": "a"}); self.assertEqual(ok(at("view_seen", T + 2, keys=[])), "not_found", "nobody asked to be told")
        self.assertEqual(ok(at("view_tell", T + 3, "viewer", on=True, keys=[])), "not_allowed"); self.assertEqual(ok(at("view_tell", T + 4, on=True, keys=["x"] * 501)), "too_many"); self.assertEqual(ok(at("view_tell", T + 5, on=True, keys=[5])), "not_complete")
        self.assertEqual(ok(at("view_tell", T + 6, on=True, keys=["tart", "cake", "cake"])), "accepted"); self.assertEqual((seen()["was"], seen()["came_n"], seen()["gone_n"]), ("", 0, 0))
        self.assertEqual(ok(at("view_seen", T + 7, keys=["roll"])), "accepted"); self.assertEqual(seen()["was"], "", "a week has not passed")
        at("view_seen", T + week + 8, keys=["tart", "roll"]); x = seen(); self.assertEqual((x["came"], x["gone"], x["came_n"], x["gone_n"]), (["roll"], ["cake"], 1, 1)); at("view_seen", T + week + 9, keys=[]); self.assertEqual(seen(), x, "a second device in the same week changes nothing")
        at("view", T + week + 10, set={"fifind": "a"}); self.assertEqual(seen(), x); at("view", T + week + 11, set={"fifind": "b"}); self.assertIsNone(seen(), "other filters start anew")
        at("view_tell", T + week + 12, on=True, keys=["a"]); at("view_tell", T + week + 13, on=False); self.assertIsNone(seen()); at("view_tell", T + week + 14, on=True, keys=["a"]); at("view_out", T + week + 15); self.assertEqual(self.q.db.execute("select count(*) from qy_view_seen").fetchone()[0], 0)

    def test_ways_are_totals_of_single_steps(self):
        self.q.db.execute("update qy_site set proven=1"); key = self.q.switch_on("m", S, "owner", T); origin = "https://bakery.example"
        def send(b): self.q.count(key, origin, "Mozilla/5.0", json.dumps(b).encode(), T)
        base = {"kind_of_source": "website", "kind_of_device": "phone"}
        send({**base, "page": "/", "first": True})
        for _ in range(5): send({**base, "page": "/rye", "first": False, "before": "/"})
        for _ in range(4): send({**base, "page": "/", "first": False, "before": "/rye?name=x"})
        send({**base, "page": "/rye", "first": False, "before": "/never-seen"}); send({**base, "page": "/rye", "first": True, "before": "/"}); send({**base, "page": "/rye", "first": False, "before": 5}); send({**base, "page": "/x", "first": False, "before": "/", "email": "a"})
        day = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T)); self.assertEqual(self.s.ways("m", S, day, day), [{"from": "/", "to": "/rye", "n": 5}], "four are not shown, and a page nobody opened cannot be a start")
        self.assertEqual(self.q.db.execute("select sum(n) from qy_way").fetchone()[0], 9)
        self.assertEqual(self.s.flow("m", S, day, day), {"views": 13, "visits": 2, "pages": [["/rye", 8, 1, 4], ["/", 5, 1, 5]]}); self.assertIsNone(self.s.flow("other", S, day, day)); self.assertIsNone(self.s.flow("m", S, "2020-01-01", "2020-01-02"))

    def test_a_change_tried_on_half_of_the_alike_pages(self):
        """By hand: 24 pages, 10 visits each before; the changed ones get 15 (+50%), the others 10; both halves have twelve pages, so the difference is exactly 50%."""
        import datetime as dt
        day = lambda n: (dt.datetime.fromtimestamp(T, dt.timezone.utc).date() - dt.timedelta(days=n)).isoformat()
        db = self.s.q.db; put = lambda path, n, back: db.execute("insert into qy_visit(owner, site, day, page, source, device, visits, views) values('m',?,?,?,'search','phone',?,?)", (S, day(back), path, n, n)); go = self.go
        go("bunch", name="Cakes", begins=["/c/"]); P = [f"/c/{i:02d}" for i in range(24)]
        for p in P: put(p, 10, 3)
        put("/else", 99, 3); today = day(0); self.assertEqual(self.s.halves("m", S, today), {"Cakes": [[p, 10] for p in P]}); a, b = P[::2], P[1::2]
        bad = [("half", dict(name="Cakes", change=a[:9], leave=b)), ("half", dict(name="Cakes", change=a, leave=a)), ("half", dict(name="Cakes", change=[*a, "/else"], leave=b)), ("half", dict(name="Cakes", change="x", leave=b))]
        self.assertEqual([go(k, **d) for k, d in bad], ["not_complete"] * 4); self.assertEqual([go("half", name="No", change=a, leave=b), go("half", role="viewer", name="Cakes", change=a, leave=b), go("half", name="Cakes", change=[], leave=[])], ["not_found", "not_allowed", "not_found"])
        self.assertEqual([go("half", name="Cakes", change=a, leave=b), go("half", name="Cakes", change=a, leave=b)], ["accepted", "already_done"])
        for p in P: put(p, 15 if p in a else 10, -5)
        at = lambda n: T + n * 86400; self.assertEqual([self.s.prove_halves("m", S, at(27)), self.s.prove_halves("m", S, at(28)), self.s.prove_halves("m", S, at(29))], [0, 1, 0])
        r = self.s.tries("m", S)[0]; self.assertEqual((r["day"], r["change"], r["answer"], r["low"], r["high"]), (today, a, "worked", 50, 50))
        self.assertEqual(go("half", name="Cakes", change=a, leave=b), "accepted", "a new one after the answer"); self.assertEqual(go("bunch_out", name="Cakes"), "accepted"); self.assertEqual(self.s.tries("m", S), [])

    def test_how_important_a_word_is(self):
        self.go("follow", words=["rye bread"]); self.assertEqual([self.go("matter", word="Rye  bread", level="more"), self.go("matter", word="no", level="more"), self.go("matter", word="rye bread", level="high"), self.go("matter", role="viewer", word="rye bread", level="less")], ["accepted", "not_found", "not_complete", "not_allowed"])
        self.assertEqual(self.s.matters("m", S), {"rye bread": "more"}); self.assertEqual(self.go("matter", word="rye bread", level="usual"), "accepted"); self.assertEqual(self.s.matters("m", S), {})

    def test_figures_a_business_wants_to_be_told_about(self):
        W = lambda **d: self.go("watching", **d); self.assertEqual([W(what="health", way="below", least=70), W(what="health", way="near", least=1), W(what="x", way="below", least=1), W(what="visits", way="above", least=-1), W(what="visits", way="above", least=None), W(role="viewer", what="sites", way="below", least=3)], ["accepted", "not_complete", "not_complete", "not_complete", "not_found", "not_allowed"])
        got = lambda: self.s.watched("m", S)[0]; self.assertEqual((got()["value"], got()["since"]), (None, None), "no check yet, so nothing is passed")
        def health(n, t): self.q.db.execute("insert into qy_run(owner, site, began, ended, health) values('m',?,?,?,?)", (S, t, t, n)); self.s.watch_day("m", t); return got()["value"], got()["since"]
        self.assertEqual(health(80, T), (80, None)); a = health(60, T + 86400); self.assertEqual(a[0], 60); self.assertTrue(a[1]); self.assertEqual(health(50, T + 5 * 86400), (50, a[1]), "told once, by the first day"); self.assertEqual(health(90, T + 6 * 86400), (90, None)); b = health(69, T + 7 * 86400)[1]; self.assertGreater(b, a[1]); self.assertEqual(W(what="health", way="below", least=None), "accepted"); self.assertEqual(self.s.watched("m", S), [])

    def test_round_numbers_of_visits_are_told_once(self):
        """By hand: 4 visits a day are 112 in 28 days (100 reached at the start), 10 a day are 280 (250), falling and coming back tells nothing again."""
        D, run = 86400, self.q.db.execute; day = lambda n: time.strftime("%Y-%m-%d", time.gmtime(T + n * D)); names = [r[1] for r in run("pragma table_info(qy_visit)")]; self.assertIn("source", names)
        def visits(a, b, n, source="direct"): run("delete from qy_visit where owner='m' and day between ? and ? and source=?", (day(a), day(b), source)); [run(f"insert into qy_visit({', '.join(names)}) values({', '.join('?' * len(names))})", [{"owner": "m", "site": S, "day": day(x), "source": source, "visits": n}.get(c, 0 if c in ("engaged",) else "") for c in names]) for x in range(a, b + 1)]
        run("delete from qy_visit"); visits(-20, -1, 50); self.s.watch_day("m", T); self.assertEqual(self.s.rounds("m", S), [], "fewer than 28 days are no figure")
        visits(-40, -1, 4); self.s.watch_day("m", T); self.assertEqual(self.s.rounds("m", S), [["visits", 100, day(-1), 1]], "what was there at the start is kept as such")
        visits(0, 27, 10); self.s.watch_day("m", T + 28 * D); self.assertEqual(self.s.rounds("m", S)[0], ["visits", 250, day(27), 0]); visits(28, 55, 1); self.s.watch_day("m", T + 56 * D); visits(56, 83, 10); self.s.watch_day("m", T + 84 * D); self.assertEqual(len(self.s.rounds("m", S)), 2, "told once")
        visits(56, 83, 10, "search"); self.s.watch_day("m", T + 84 * D); self.assertEqual(sorted(self.s.rounds("m", S))[:2], [["search", 250, day(83), 0], ["visits", 100, day(-1), 1]]); self.assertEqual(self.s.rounds("m", S)[0][:2], ["visits", 500])

    def test_labels_that_fill_themselves(self):
        """By hand: rye bread has 900 searches and place 4, cheap rye 100 and place 9, oat cake 600 and no place."""
        k, run = self.q.keep, self.q.db.execute; self.go("follow", words=["rye bread", "cheap rye", "oat cake"]); day = K_day(T)
        [run("insert into qy_fig values('m',?,'planner',?,?,'')", (w, day, n)) for w, n in (("rye bread", 900), ("cheap rye", 100), ("oat cake", 600))]; k._places("m", S, [("rye bread", "phone", day, 40, 10, 1), ("cheap rye", "phone", day, 90, 10, 1)])
        [run("insert into qy_shown(owner, site, day, page, word, shows, clicks) values('m',?,?,?,?,10,1)", (S, day, f"https://{S}{p}", w)) for p, w in (("/rye", "rye bread"), ("/cakes", "cheap rye"))]
        rule = lambda tag="R", **d: self.go("tagrule", tag=tag, rule={"has": [], "least": None, "first": None, "begins": "", **d}); got = lambda tag="R": sorted(w for w, l in k.tags("m", S).items() if tag in l)
        self.assertEqual([rule(), rule(first=7), rule(least=0), rule(begins="rye"), rule(tag=" ")], ["not_complete"] * 5)
        for d, want in (({"has": ["rye"]}, ["cheap rye", "rye bread"]), ({"least": 600}, ["oat cake", "rye bread"]), ({"first": 3}, []), ({"first": 10}, ["cheap rye", "rye bread"]), ({"begins": "/ry"}, ["rye bread"]), ({"has": ["rye"], "least": 200}, ["rye bread"])): self.assertEqual(rule(**d), "accepted"); self.assertEqual(got(), want, d)
        self.assertEqual(self.go("tag", word="oat cake", tag="R", on=True), "by_rule"); run("update qy_fig set value=300 where word='cheap rye'"); k.fill_day("m"); self.assertEqual(got(), ["cheap rye", "rye bread"], "the next day it is given by itself"); self.assertEqual(k.label_rules("m", S)[0]["n"], 2)
        # taken over to another website of the same business
        O = "second.example"; self.q.add_site("m", "https://" + O); self.go("tag", word="oat cake", tag="By hand", on=True); self.go("bunch", name="Bread", begins=["/rye"]); self.go("follow", site=O, words=["oat cake", "rye bread"])
        self.assertEqual([self.go("carry", site=O, **{"from": S}), self.go("carry", **{"from": S}), self.go("carry", role="viewer", site=O, **{"from": S})], ["accepted", "not_complete", "not_allowed"]); self.assertEqual(k.tags("m", O), {"oat cake": ["By hand"], "rye bread": ["R"]}); self.assertEqual(run("select name, begins from qy_bunch where site=?", (O,)).fetchall(), [("Bread", '["/rye"]')])
        self.assertEqual(self.go("tagrule", tag="R", rule=None), "accepted"); self.assertEqual(got(), []); self.assertEqual(k.tags("m", O)["rye bread"], ["R"])

    def test_words_of_all_websites_and_what_visits_would_cost(self):
        """By hand. bakery: rye bread place 4 with 30 visits, oat cake place 9 with 5, plain bun nowhere. second: rye bread place 7 with 12.
        Places: (40+90)/2 = 65. Cost: rye 30 x 20..50 = 600..1500, oat cake 5 x 10 = 50..50; bun has a price but no visits, cheap rye visits but no price."""
        k, run, O, day = self.q.keep, self.q.db.execute, "second.example", K_day(T); today = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T)); self.go("follow", words=["rye bread", "oat cake", "plain bun"]); self.assertIsNone(self.s.across("m", [S], today)); self.q.add_site("m", "https://" + O); self.go("follow", site=O, words=["rye bread"])
        k._places("m", S, [("rye bread", "phone", day, 40, 100, 30), ("oat cake", "phone", day, 90, 50, 5), ("cheap rye", "phone", day, 20, 40, 7)]); k._places("m", O, [("rye bread", "phone", day, 70, 60, 12)]); self.assertIsNone(self.s.ad_value("m", S, today))
        [run("insert into qy_price values('m',?,?,?,?,?,null)", x) for x in (("rye bread", "", day, 40, 20), ("rye bread", "rw", day, 50, None), ("oat cake", "", day, 10, None), ("plain bun", "", day, 90, 80))]
        a = self.s.across("m", {S, O}, today)
        self.assertEqual(a, {"sites": [{"site": S, "words": 3, "placed": 2, "place": 65, "visits": 35}, {"site": O, "words": 1, "placed": 1, "place": 70, "visits": 12}], "all": 4, "rows": [[S, "rye bread", 40, None, 30], [O, "rye bread", 70, None, 12], [S, "oat cake", 90, None, 5], [S, "plain bun", None, None, 0]], "twice": {"all": 1, "rows": [["rye bread", [[S, 40], [O, 70]]]]}})
        self.assertEqual(self.s.ad_value("m", S, today), {"visits": 35, "of": 42, "low": 650, "high": 1550, "words": 2, "rows": [["rye bread", 30, 600, 1500], ["oat cake", 5, 50, 50]]})

    def test_a_word_removed_by_mistake_comes_back(self):
        k, d = self.q.keep, self.q.db; self.go("follow", words=["rye bread", "oat cake"]); self.go("tag", word="rye bread", tag="By hand", on=True); self.go("tagrule", tag="Rye", rule={"has": ["rye"], "least": None, "first": None, "begins": ""}); self.go("aim", word="rye bread", page="/rye")
        self.assertEqual(self.go("unfollow", word="rye bread"), "accepted"); self.assertEqual(k.let_go("m", S, T), [{"word": "rye bread", "day": "2026-12-25", "tags": ["By hand"], "aim": "/rye"}]); self.assertEqual(k.let_go("m", S, T + 31 * Q.DAY), [], "after 30 days")
        self.assertEqual([self.go("refollow", word="rye bread", role="viewer"), self.go("refollow", word="bun"), self.go("refollow", word="rye bread"), self.go("refollow", word="rye bread")], ["not_allowed", "not_found", "accepted", "not_found"])
        self.assertEqual(sorted(k.tags("m", S)["rye bread"]), ["By hand", "Rye"]); self.assertEqual(self.s.aims("m", S), {"rye bread": "/rye"}); self.assertEqual(k.let_go("m", S, T), [])
        self.go("unfollow", word="oat cake"); self.go("follow", words=["oat cake"]); self.assertEqual(k.let_go("m", S, T), [], "followed again by hand")
        self.go("unfollow", word="oat cake"); self.q.tidy_all(T + 31 * Q.DAY); self.assertEqual(d.execute("select count(*) from qy_letgo").fetchone()[0], 0)

    def test_the_text_of_a_page_before_and_after_its_last_change(self):
        at, keep = F + "rye", self.q._keep_page; self.q.db.execute("insert into qy_web(owner, site, address, path, title) values('m',?,?,'/rye','Rye')", (S, at)); text = lambda: self.s._page("m", S, at, "/rye", lambda n: day(n), False)["text"]
        keep("m", at, "Rye", "", "One loaf costs 3,200.", False, T - Q.DAY); keep("m", at, "Rye", "", "One loaf costs 3,200.", False, T - Q.DAY); self.assertIsNone(text(), "read again, nothing changed")
        keep("m", at, "Rye", "", "One loaf costs 3,500.", False, T); self.assertEqual(text(), {"day": day(0), "was": "One loaf costs 3,200.", "now": "One loaf costs 3,500."}); keep("m", at, "Rye", "", "One loaf costs 3,500.", False, T + Q.DAY); self.assertEqual(text()["day"], day(0))
        self.q.tidy_all(T + 181 * Q.DAY); self.assertIsNone(text(), "after 180 days"); keep("m", at, "Rye", "", "Now 3,600.", False, T); keep("m", at, "Rye", "", "Hidden", True, T); self.assertEqual(self.q.db.execute("select count(*) from qy_was").fetchone()[0], 0, "a hidden page keeps no text")

    def test_own_groups_of_pages(self):
        """Cakes = /cakes and /easter; worked out by hand. A page counts once in a group and may stand in two."""
        db, day = self.q.db, lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T - n * 86400))
        bad = [dict(name=" ", begins=["/a"]), dict(name="A", begins=[]), dict(name="A", begins="/a"), dict(name="A", begins=["cakes"]), dict(name="A", begins=["/a b"]), dict(name="A", begins=["/" + "x" * 200]), dict(name="x" * 41, begins=["/a"]), dict(name="A", begins=[f"/{i}" for i in range(21)]), dict(name="A", begins=[5])]
        self.assertEqual({self.go("bunch", **b) for b in bad}, {"not_complete"}); self.assertEqual(self.go("bunch", role="viewer", name="A", begins=["/a"]), "not_allowed"); self.assertEqual(self.s.bunches("m", S, day(0)), [])
        self.assertEqual([self.go("bunch", name="Cakes", begins=["/cakes", "/easter", "/cakes/rye"]), self.go("bunch", name="Rye", begins=["/cakes/rye"])], ["accepted"] * 2)
        for path, status in (("", 200), ("cakes", 200), ("cakes/rye", 200), ("easter", 200), ("cakes/old", 404)): db.execute("insert into qy_page(owner, site, address, answer) values('m',?,?,?)", (S, F + path, json.dumps({"status": status})))
        put = lambda page, n, d: db.execute("insert into qy_visit(owner, site, day, page, source, device, visits) values('m',?,?,?,'search','phone',?)", (S, day(d), page, n))
        put("/cakes", 7, 0); put("/cakes/rye", 5, 27); put("/easter", 3, 28); put("/", 50, 1)
        db.execute("insert into qy_found values('m',?,?,'title_missing','{}','high',0,0,'open',0,0,null)", (S, F + "cakes/rye")); db.execute("insert into qy_found values('m',?,?,'title_missing','{}','high',0,0,'fixed',0,0,null)", (S, F + "easter"))
        want = [{"name": "Cakes", "begins": ["/cakes", "/easter", "/cakes/rye"], "pages": 3, "visits": 12, "before": None, "search": None, "faults": 1, "month": 7, "health": 75}, {"name": "Rye", "begins": ["/cakes/rye"], "pages": 1, "visits": 5, "before": None, "search": None, "faults": 1, "month": 0, "health": 50}]          # 20 checks asked in Cakes and 10 in Rye, one heavy fault takes 5
        for p in ("/cakes", "/cakes/rye", "/"): db.execute("insert into qy_weight values('m',?,?,10,1)", (S, p))
        self.assertEqual(self.s.bunches("m", S, day(0)), want, "counting began 28 days ago, so nothing is said of the days before"); put("/", 1, 56); self.assertEqual([x["before"] for x in self.s.bunches("m", S, day(0))], [3, 0])
        def goal(**d): self.n += 1; r = self.q.keep.apply("m", "Ama", "owner", "phone", [{"seq": self.n, "at": T, "kind": "goal", "data": {"site": S, "by_day": "2027-01-31", "kind": "group", **d}}], T)[0]; return r["why"] or r["state"]
        self.assertEqual([goal(word="Cakes", target=7), goal(word="Rye", target=1), goal(word="No", target=5), goal(word=5, target=5), goal(word=None, target=5)], ["accepted"] * 2 + ["not_found"] * 3)
        self.assertEqual([(g["word"], g["now_x10"], g["state"]) for g in self.q.keep.goals("m", T)], [("Cakes", 70, "reached"), ("Rye", 0, "going")], "of 12 visits, 7 are in December")
        self.s.q.keep._spans = lambda *a: {"now": (day(29), day(2))}; db.execute("insert into qy_shown(owner, site, page, word, day, shows, clicks) values('m',?,?,'cake',?,90,9)", (S, F + "cakes", day(3))); self.assertEqual([x["search"] for x in self.s.bunches("m", S, day(0))], [9, 0]); del self.s.q.keep._spans
        db.execute("insert into qy_own(owner, site, address, path, day, what, was, now) values('m',?,?,'/easter',?,'title_changed','A','B')", (S, F + "easter", day(2))); one = self.s.table("m", "staff", S, ["group:Cakes"], T); m = one[0]["more"]; self.assertEqual((len(one), one[0]["kind"], one[0]["name"], one[0]["begins"]), (1, "group", "Cakes", ["/cakes", "/easter", "/cakes/rye"]))
        self.assertEqual((m["pages"], m["words"], m["months"], m["sources"]), ([["/cakes", 7, 0], ["/cakes/rye", 5, 0], ["/easter", 0, 3]], [["cake", 90, 9, 0]], [["2026-11", 8], ["2026-12", 7]], [["search", 12]]), "by hand: 7, 5 and 3 visits")
        self.assertEqual((m["found"], [c["path"] for c in m["changes"]]), ([], ["/easter"])); self.assertEqual([x["kind"] for x in self.s.table("m", "staff", S, ["group:Cakes", "group:none"], T)], ["group", "word"]); self.assertIsNone(self.s.table("m", "staff", S, ["group:Cakes", "/"], T)[0]["more"])
        with self.assertRaises(PermissionError): self.s.table("m", "client", S, ["group:Cakes"], T)
        for i in range(18): self.assertEqual(self.go("bunch", name=f"g{i}", begins=["/"]), "accepted")
        self.assertEqual([self.go("bunch", name="one more", begins=["/"]), self.go("bunch", name="Rye", begins=["/easter"]), self.go("bunch_out", name="no"), self.go("bunch_out", name="Cakes")], ["plan_limit", "accepted", "not_found", "accepted"]); self.assertEqual(next(x for x in self.s.bunches("m", S, day(0)) if x["name"] == "Rye")["begins"], ["/easter"])
        self.assertEqual([g["word"] for g in self.q.keep.goals("m", T)], ["Rye"], "the goal goes with its group"); self.q.forget("m"); self.assertEqual(db.execute("select count(*) from qy_bunch").fetchone(), (0,))

    def test_single_pages_new_names_and_labels_of_a_file(self):
        """By hand: the group holds /cakes and what begins so, /easter alone, and not /cakes/old. Visits: 7 + 3, not 5 (left out) and not 2 (/easter/2)."""
        k, db, day = self.q.keep, self.q.db.execute, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T))
        self.assertEqual([C.in_group(["/cakes", "=/easter", "-/cakes/old"], p) for p in ("/cakes", "/cakes/rye", "/easter", "/easter/2", "/cakes/old/1")], [True, True, True, False, False])
        self.assertEqual({self.go("bunch", name="A", begins=b) for b in (["-/a"], ["=a"], ["=-/a"], ["=="], [""])}, {"not_complete"}); self.assertEqual(self.go("bunch", name="Cakes", begins=["/cakes", "=/easter", "-/cakes/old"]), "accepted")
        for p, n in (("/cakes", 7), ("/cakes/old", 5), ("/easter", 3), ("/easter/2", 2)): db("insert into qy_visit(owner, site, day, page, source, device, visits) values('m',?,?,?,'search','phone',?)", (S, day, p, n))
        self.assertEqual(self.s.bunches("m", S, day)[0]["visits"], 10); self.assertEqual(self.s.table("m", "staff", S, ["group:Cakes"], T)[0]["more"]["pages"], [["/cakes", 7, None], ["/easter", 3, None]])
        # a new name, with everything that hangs on it
        new = lambda what="bunch", role="staff", **d: self.go("rename", role=role, what=what, **d); self.n += 1; k.apply("m", "Ama", "owner", "phone", [{"seq": self.n, "at": T, "kind": "goal", "data": {"site": S, "by_day": "2027-01-31", "kind": "group", "word": "Cakes", "target": 9}}], T); self.go("limit", places=3, part="Cakes", least=5); self.go("rule", part="group:Cakes", how="say", words="Order")
        self.assertEqual([new(role="viewer", **{"from": "Cakes", "to": "Sweet"}), new(**{"from": "No", "to": "Sweet"}), new(**{"from": "Cakes", "to": " "}), new(**{"from": "Cakes", "to": "x" * 41}), new(what="page", **{"from": "Cakes", "to": "B"}), new(**{"from": "Cakes", "to": " Sweet  things "}), new(**{"from": "Sweet things", "to": "Sweet things"})], ["not_allowed", "not_found", "not_complete", "not_complete", "not_complete", "accepted", "already_done"])
        self.assertEqual([x["name"] for x in self.s.bunches("m", S, day)], ["Sweet things"]); self.assertEqual([(g["word"], g["now_x10"]) for g in k.goals("m", T)], [("Sweet things", 100)]); self.assertEqual(db("select part from qy_limit").fetchall(), [("Sweet things",)]); self.assertEqual(db("select part from qy_rule").fetchall(), [("group:Sweet things",)])
        self.go("follow", words=["rye bread", "oat cake"]); self.go("tag", word="rye bread", tag="Bread", on=True); self.go("tagrule", tag="Oat", rule={"has": ["oat"], "least": None, "first": None, "begins": ""}); self.go("view", list="words", name="Mine", set={"fitag": "Bread", "fifind": "Bread"})
        self.assertEqual([new("tag", **{"from": "Bread", "to": "Oat"}), new("tag", **{"from": "Bread", "to": "Loaves"}), new("tag", **{"from": "Oat", "to": "Oats"})], ["already_done", "accepted", "accepted"]); self.assertEqual(k.tags("m", S), {"rye bread": ["Loaves"], "oat cake": ["Oats"]}); self.assertEqual(k.label_rules("m", S)[0]["tag"], "Oats")
        self.assertEqual(json.loads(db("select chosen from qy_view").fetchone()[0]), {"fitag": "Loaves", "fifind": "Bread"}, "a typed word is not a label")
        # labels in a file: only for followed words, never for one with a rule
        self.assertEqual([self.go("tags", rows=r) for r in ([], [["rye bread"]], [["rye bread", ["x" * 41]]], [["rye bread", [5]]])], ["not_complete"] * 4); self.assertEqual(self.go("tags", rows=[["Rye  Bread", ["Shop", "Oats"]], ["never followed", ["Lost"]]]), "accepted"); self.assertEqual(k.tags("m", S)["rye bread"], ["Loaves", "Shop"])
        self.assertEqual(self.go("tags", rows=[["rye bread", [f"t{i}" for i in range(50)]]]), "plan_limit"); self.assertEqual(k.tags("m", S)["rye bread"], ["Loaves", "Shop"], "all or nothing")

    def test_the_own_pages_as_plain_text(self):
        """The most visited page first; a page hidden from search is not in it, and what does not fit is counted."""
        k, db = self.q.keep_page, self.q.db.execute; k("m", F, "Ama's Bread", "", "Fresh bread in Kigali.", False, T); k("m", F + "rye", "Rye [new]", "", "Rye bread. " * 40, False, T); k("m", F + "secret", "Secret", "", "x", True, T)
        db("insert into qy_visit(owner, site, day, page, source, device, visits) values('m',?,'2026-12-20','/rye','search','phone',9)", (S,)); self.q.asks._name("m", {"site": S, "name": "Ama's", "mine": True}, T, T)
        x, y = self.s.table("m", "staff", S, ["plain:short", "plain:full"], T); self.assertEqual((x["kind"], x["n"], x["of"]), ("plain", 2, 2)); self.assertTrue(x["text"].startswith(f"# Ama's\n\n> Fresh bread in Kigali.\n\n## Pages\n\n- [Rye (new)]({F}rye): Rye bread. Rye bread."), x["text"][:200]); self.assertIn(f" …\n- [Ama's Bread]({F}): Fresh bread in Kigali.\n", x["text"]); self.assertNotIn("Secret", x["text"] + y["text"])
        self.assertIn(f"# Rye [new]\n\n{F}rye\n\nRye bread.", y["text"]); T_, old = Q.REG["table"], Q.REG["table"]["plain_letters"]; T_["plain_letters"] = 300
        try: z = self.s.table("m", "staff", S, ["plain:full"], T)[0]; self.assertEqual((z["n"], z["of"]), (0, 2))
        finally: T_["plain_letters"] = old
        with self.assertRaises(PermissionError): self.s.table("m", "client", S, ["plain:short"], T)

    def test_pages_that_slowly_lose_visits(self):
        """Four stretches of 28 whole days, the oldest first; today never counts. Worked out by hand."""
        db, day = self.q.db.execute, lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T - n * 86400)); F4 = lambda: self.s._fading("m", S, day(0))
        put = lambda page, *v, back=0: [db("insert into qy_visit(owner, site, day, page, source, device, visits) values('m',?,?,?,'search','phone',?)", (S, day(back + 28 * (3 - i) + 5), page, n)) for i, n in enumerate(v) if n]
        self.assertIsNone(F4()); put("/a", 40, 30, 20, 10); put("/b", 40, 30, 31, 10); put("/c", 19, 10, 5, 1); put("/d", 100, 90, 80, 71); put("/e", 100, 90, 80, 70); put("/gone", 90, 60, 30, 10); put("/g", 20, 5, 1, 0)
        self.assertIsNone(F4(), "the first days were not counted"); db("insert into qy_visit(owner, site, day, page, source, device, visits) values('m',?,?,'/z','search','phone',1)", (S, day(112))); db("insert into qy_visit(owner, site, day, page, source, device, visits) values('m',?,?,'/a','search','phone',500)", (S, day(0)))
        db("insert into qy_page(owner, site, address, answer) values('m',?,?,?)", (S, F + "gone", json.dumps({"status": 404}))); db("insert into qy_inside values('m',?,?,?,'our a')", (S, F, F + "a"))
        for w, d, n in (("oat", 3, 2), ("oat", 40, 9), ("bun", 3, 5), ("bun", 40, 6), ("new", 3, 4)): db("insert into qy_shown(owner, site, page, word, day, shows, clicks) values('m',?,?,?,?,50,?)", (S, F + "a", w, day(d), n))
        none = {"links": [], "words": []}; self.assertEqual(F4(), {"all": 3, "rows": [["/a", [40, 30, 20, 10], {"links": [["/", "our a"]], "words": [["oat", 2, 9]]}], ["/e", [100, 90, 80, 70], none], ["/g", [20, 5, 1, 0], none]]}, "b rose once, c is small, d fell by 29 of 100, gone is gone")
        db("insert into qy_visit(owner, site, day, page, source, device, visits) values('m',?,?,'/z','search','phone',1)", (S, day(364 + 112))); put("/e", 50, 40, 30, 20, back=364); put("/a", 40, 30, 50, 20, back=364); self.assertEqual([r[0] for r in F4()["rows"]], ["/a", "/g"], "e falls every year at this time")
        self.q.rest.unsure = lambda a, b: [a]; self.assertIsNone(F4()); del self.q.rest.unsure

    def test_notes_and_words_are_checked(self):
        self.assertEqual([self.go("mark", day=d, text=x) for d, x in (("2026-12-20", "New oven"), ("2099-01-01", "x"), ("2026-13-01", "x"), ("2026-12-20", " "), ("2026-12-20", "x" * 121))], ["accepted"] + ["not_complete"] * 4)
        self.assertEqual(self.s.marks("m", S), [{"day": "2026-12-20", "text": "New oven"}]); self.assertEqual([self.go("mark_out", day="2026-12-20", text=x) for x in ("no", "New oven")], ["not_found", "accepted"])
        self.assertEqual([self.go("tone", word="fresh", good=True), self.go("tone", word="fresh", good=1), self.go("tone", role="viewer", word="x", good=True), self.go("announce", role="staff", on=True)], ["accepted", "not_complete", "not_allowed", "not_allowed"])

    def test_a_page_planned_moved_finished_and_taken_out(self):
        d = {"site": S, "word": "Rye  Bread", "month": "2027-02", "page": ""}; get = lambda: [tuple(x.values()) for x in self.s.writing("m", S)]
        for bad in ({"month": "2027-13"}, {"month": "2026-11"}, {"month": "2029-01"}, {"month": 5}, {"word": "a@b.example"}, {"word": ""}, {"page": "rye"}, {"page": "/" + "x" * 300}, {"page": None}): self.assertEqual(self.go("writing", **{**d, **bad}), "not_complete", bad)
        self.assertEqual(self.go("writing", **d), "accepted"); self.assertEqual(self.go("writing", **{**d, "month": "2027-01", "page": "/rye", "who": "Somebody else"}), "accepted"); self.assertEqual([x[:3] for x in get()], [("rye bread", "2027-01", "/rye")]); self.assertNotEqual(get()[0][3], "Somebody else", "who it is comes from the session")
        done = lambda: self.q.db.execute("select done from qy_writing").fetchone()[0]; d1 = done(); self.assertRegex(d1, r"^\d{4}-\d\d-\d\d$"); self.go("writing", **{**d, "month": "2027-03", "page": "/rye"}); self.assertEqual(done(), d1); self.go("writing", **{**d, "month": "2027-03", "page": ""}); self.assertIsNone(done())
        self.assertEqual([self.go("writing_out", site=S, word="rye bread"), self.go("writing_out", site=S, word="rye bread")], ["accepted", "not_found"]); self.assertEqual(get(), [])

    def test_every_website_in_one_row_without_guessing(self):
        self.q.add_site("m", "https://empty.example"); ins = lambda day, n: self.q.db.execute("insert into qy_visit values('m',?,?,'/','search','phone',?,?)", (S, day, n, n))
        ins("2026-12-24", 30); ins("2026-11-27", 7); ins("2026-11-26", 9); ins("2026-12-25", 99)
        self.go("follow", words=["rye", "cake", "tea"]); self.q.db.execute("update qy_site set google_ref='secret://x' where site=?", (S,))
        self.q.keep.places("m", S, [("rye", "phone", "2026-11-20", 90, 10, 1), ("rye", "phone", "2026-12-20", 30, 10, 1), ("cake", "phone", "2026-11-20", 20, 10, 1), ("cake", "phone", "2026-12-20", 49, 10, 1), ("tea", "phone", "2026-12-20", 49, 10, 1)])
        self.assertEqual(self.s.overview("m", T), [{"site": S, "health": None, "visits": 129, "before": 16, "up": 1, "down": 0}, {"site": "empty.example", "health": None, "visits": None, "before": None, "up": 0, "down": 0}], "28 days with today, as on every other card, and 2.9 places are not three")

    def test_tone_in_sentences_that_name_the_business(self):
        m, g, b = ["Ama's Bread"], ["friendly", "fresh"], ["slow"]
        for text, want in (("Ama's Bread is friendly. Good Oven is slow.", "good"), ("Ama's Bread is unfriendly.", "none"), ("Ama's Bread is slow but fresh.", "both"), ("Friendly people. Ama's Bread is slow!", "bad")): self.assertEqual(A.tone(text, m, g, b), want, text)
        self.assertEqual(A.tone("\u30a2\u30de\u306e\u30d1\u30f3\u306f\u65b0\u9bae\u3067\u3059\u3002", ["\u30a2\u30de"], ["\u65b0\u9bae"], []), "good", "words written together are found")
        self.assertEqual(A.names_in("Bread in Kigalitown", ["Kigali"]), [])
        class One(P.SandboxAnswerSource):
            def ask(s, a, ref, q): return {"ok": True, "text": "Ama's Bread is fresh.", "cited": []}
        self.q.asks.source = One(); self.go("name", name="Ama's Bread", mine=True); self.go("tone", word="fresh", good=True)
        for i in range(5): self.go("question", question=f"Q{i}", fact=None)
        self.q.asks.connect("m", "owner", "Ama", "sample-a", "secret://k", 100, True, T); self.q.asks.step("m", T, 4); self.assertIsNone(self.q.asks.result("m", S, T)["tone"], "four are too few"); self.q.asks.step("m", T); self.assertEqual(self.q.asks.result("m", S, T)["tone"], {"good": 5, "bad": 0, "both": 0, "none": 0})

    def test_ad_results_and_what_is_known_of_a_link(self):
        ok = dict(day="2026-12-24", clicks=210, cost=25_400, orders=7, expected=240); self.assertEqual([self.go("ad_result", **{**ok, **x}) for x in ({}, {"expected": None}, {"orders": 211}, {"clicks": 0}, {"cost": 1.5}, {"day": "2099-01-01"}, {"clicks": True})], ["accepted"] * 2 + ["not_complete"] * 5); self.assertEqual(self.s.ad_results("m", S)[0], ok)
        self.go("follow", words=["rye"]); db = self.q.db; db.executemany("insert into qy_open_link values(?,?,?,?,?,1,1,?)", [(S, a, f"https://{a}/", F, c, g) for a, c, g in (("news.example", 1, None), ("map.example", 0, None), ("old.example", 1, 5), ("dull.example", 1, None))])
        db.execute("insert into qy_open_title values('rye','map.example','Rye','x')"); db.execute("insert into qy_band(host, month, band) values('news.example','2026-11',1000)")
        self.assertEqual(self.s.link_facts("m", S), [{"site": "dull.example", "popular": False, "topic": False, "counts": True}, {"site": "map.example", "popular": False, "topic": True, "counts": False}, {"site": "news.example", "popular": True, "topic": False, "counts": True}])

    def test_a_test_website_beside_the_live_one(self):
        """By hand: / is the same; /rye has another title; /cakes only live; /new only on the test website, which one search engine may show."""
        self.q.add_site("m", "https://try.example"); put = lambda w, path, **k: self.q.db.execute("insert into qy_print values('m',?,?,?)", (w, f"https://{w}{path}", json.dumps({"status": 200, "hops": 0, "hidden": True, "title": "T", "desc": "", "h1": "H", "words": 100, **k})))
        put(S, "/"); put(S, "/rye", title="Rye"); put(S, "/cakes"); put(S, "/old", hops=1); put("try.example", "/", words=130); put("try.example", "/rye/", title="Rye bread"); put("try.example", "/new", hidden=False)
        look = lambda l, role="staff": self.q.see.table("m", role, S, l, T)
        self.assertEqual(look(["beside:try.example"]), [{"line": "beside:try.example", "kind": "beside", "site": "try.example", "pages": [3, 3], "live": [1, ["/cakes"]], "test": [1, ["/new"]], "differ": [1, [["/rye", [["title", "Rye", "Rye bread"]]]]], "open": 1}])
        with self.assertRaises(ValueError): look(["beside:" + S])
        with self.assertRaises(LookupError): look(["beside:not-mine.example"])
        with self.assertRaises(PermissionError): look(["beside:try.example"], "client")

    def test_a_page_beside_another_only_from_what_was_read(self):
        db, pair = self.q.db.execute, lambda a, b, role="staff": self.q.see.pair("m", role, S, a, b); H = f"https://{S}"
        for p, t in (("/rye", "Rye bread"), ("/", "Bakery")): db("insert into qy_face values('m',?,?,?,'',?,'en')", (S, H + p, t, t))
        db("insert into qy_list values('m',?,?,'Rye bread','Rye bread · Prices','long text',1)", (H + "/rye", S)); db("insert into qy_print values('m',?,?,?)", (S, H + "/rye", json.dumps({"words": 320})))
        db("insert into qy_watch values('m',?,'good.example','https://good.example/rye')", (S,)); db("insert into qy_seen values('m','https://good.example/rye','2026-12-20',?)", (json.dumps({"title": "Rye", "heads": ["Our rye"], "words": 410}),)); db("insert into qy_seen values('m','https://else.example/','2026-12-20','{}')")
        db("insert into qy_outline(owner, site, word, place, address, asked, state, heads, words, country) values('m',?,'rye',0,'https://plan.example/r',?,'read','[\"How\"]',55,'')", (S, T))
        self.assertEqual(pair("/rye", "https://good.example/rye"), {"mine": {"address": H + "/rye", "own": True, "title": "Rye bread", "heads": ["Rye bread", "Prices"], "words": 320, "day": None, "per": None, "video": None}, "other": {"address": "https://good.example/rye", "own": False, "title": "Rye", "heads": ["Our rye"], "words": 410, "day": "2026-12-20", "per": None, "video": None}})
        self.assertEqual(pair("/rye", "/")["other"], {"address": H + "/", "own": True, "title": "Bakery", "heads": ["Bakery"], "words": None, "day": None, "per": None, "video": None}); self.assertEqual([pair("/", "https://plan.example/r")["other"][k] for k in ("title", "heads", "words")], [None, ["How"], 55])
        for a, b in (("/rye", "https://else.example/"), ("/none", "/"), ("/rye", "https://never.example/")):
            with self.assertRaises(LookupError): pair(a, b)
        for bad in (("/rye", "/rye"), ("/rye", ""), ("/rye", None)):
            with self.assertRaises(ValueError): pair(*bad)
        with self.assertRaises(PermissionError): pair("/rye", "/", "client")

    def test_everything_about_one_word(self):
        """24 December 2026. November: phone 5.0 of 10 and computer 2.0 of 30 = 2.75, half up 2.8; December: phone 3.1 (10), computer 4.0 (10) = 3.55, half up 3.6; one day without a place still counts what was shown."""
        db = self.q.db.execute; put = lambda d, dev, x, n, c: db("insert into qy_place values('m',?,'plain loaf',?,?,?,?,?)", (S, dev, d, x, n, c)); T0 = T
        for r in (("2026-11-25", "phone", 50, 10, 1), ("2026-11-25", "computer", 20, 30, 2), ("2026-12-20", "phone", 31, 10, 4), ("2026-12-20", "computer", 40, 10, 0), ("2026-12-21", "phone", None, 5, 0)): put(*r)
        for p, d, n, c in (("/loaf", "2026-12-20", 15, 4), ("/loaf", "2026-11-10", 9, 2), ("/old", "2026-11-10", 30, 6), ("/far", "2026-09-01", 9, 9)): db("insert into qy_shown values('m',?,?,'plain loaf',?,?,?)", (S, f"https://{S}{p}", d, n, c))
        r = self.q.see.table("m", "staff", S, ["Plain  Loaf"], T0)[0]; self.assertEqual(r["more"], {"months": [["2026-11", 28, 40, 3], ["2026-12", 36, 25, 4]], "pages": [{"path": "/old", "shows": 0, "clicks": 0, "before": 6}, {"path": "/loaf", "shows": 15, "clicks": 4, "before": 2}], "devices": {"computer": 40, "phone": 31}})
        self.assertNotIn("more", self.q.see.table("m", "staff", S, ["plain loaf", "tea"], T0)[0]); self.assertEqual(self.q.see.table("m", "staff", S, ["never seen"], T0)[0]["more"], {"months": [], "pages": [], "devices": {}})

    def test_many_pages_and_words_side_by_side(self):
        """24 December 2026. /rye: 5 visits yesterday, 7 thirty days ago; a word brings 3 of 40 shows."""
        import datetime as dt
        db, day = self.q.db.execute, lambda n: (dt.date(2026, 12, 25) - dt.timedelta(days=n)).isoformat(); see = self.q.see; ask = lambda *l, role="staff": see.table("m", role, S, list(l), T)
        blank = ask("/rye")[0]; self.assertEqual((blank["status"], blank["visits"], blank["fix"], blank["clicks"]), (None, None, None, None), "nothing is known yet, and nothing is called zero")
        for p, st in (("rye", 200), ("gone", 404)): db("insert or replace into qy_page(owner, site, address, answer, seen_at) values('m',?,?,?,?)", (S, F + p, json.dumps({"status": st}), T))
        db("insert into qy_face values('m',?,?,'Rye bread','','','en')", (S, F + "rye")); db("insert into qy_found values('m',?,?,'title_short','{}','low',0,0,'open',0,0,null)", (S, F + "rye")); db("insert into qy_found values('m',?,?,'hidden_from_search','{}','high',0,0,'aside',0,0,null)", (S, F + "rye"))
        for n, v in ((1, 5), (30, 7), (60, 100)): db("insert into qy_visit values('m',?,?,'/rye','search','phone',?,?)", (S, day(n), v, v))
        db("insert into qy_shown(owner, site, day, word, page, shows, clicks) values('m',?,?,'rye bread',?,40,3)", (S, day(1), F + "rye"))
        for n, x10 in ((1, 31), (40, 52)): db("insert into qy_place values('m',?,'rye bread','phone',?,?,40,3)", (S, day(n), x10))
        r = ask("/rye", f"https://www.{S}/rye", S + "/gone", "https://other.example/rye", " Rye   BREAD ", "/rye", "", "ama@home.example", "Oats")
        self.assertEqual([x["kind"] for x in r], ["page", "page", "page", "other", "word", "other", "word"], "in the order asked, each line once"); a = {k: r[0][k] for k in ("path", "status", "hidden", "title", "visits", "before", "fix", "shows", "clicks")}
        self.assertEqual(a, {"path": "/rye", "status": 200, "hidden": True, "title": "Rye bread", "visits": 5, "before": 7, "fix": 1, "shows": 40, "clicks": 3}); self.assertEqual({k: r[1][k] for k in a}, a); self.assertEqual((r[2]["status"], r[2]["visits"]), (404, 0))
        self.assertEqual([r[4][k] for k in ("word", "now", "before", "shows", "clicks")], ["rye bread", 31, 52, 40, 3]); self.assertEqual([r[6][k] for k in ("word", "now", "clicks")], ["oats", None, None])
        # the same page asked for alone brings everything that is known about it, and only then
        self.assertNotIn("more", r[0]); lone = ask("/rye")[0]["more"]; self.assertEqual((lone["links"], lone["share"], lone["outside"]), (None, None, None)); self.assertEqual(lone["words"], [{"word": "rye bread", "shows": 40, "clicks": 3, "before": 0, "place_x10": 31}]); self.assertEqual(lone["sources"], [["search", 5]])
        db("insert into qy_web values('m',?,?,'/rye',4,2,'Rye bread','About rye','','Rye for friends',?)", (S, F + "rye", F + "p.jpg")); db("insert into qy_web values('m',?,?,'/x',1,1,'X','','','',?)", (S, F + "x", F + "p.jpg")); db("insert into qy_own(owner, site, address, path, day, what, was, now) values('m',?,?,'/rye',?,'title_changed','Rye','Rye bread')", (S, F + "rye", day(3)))
        db("insert into qy_rule(id, owner, site, part, how, words, at, seen) values(1,'m',?,'','say','Kigali',0,1)", (S,)); db("insert into qy_rulehit values('m',?,1,?,1)", (S, F + "rye")); db("insert into qy_inside values('m',?,?,?,'rye bread')", (S, F + "cakes", F + "rye")); db("update qy_found set about=? where id='title_short'", (json.dumps({"id": "title_short", "level": "low", "page": F + "rye", "count": 1, "group": "titles"}),))
        db("insert into qy_linklist(owner, site, of, day) values('m',?,'',?)", (S, day(1))); [db("insert into qy_link(owner, site, of, address, target, last_day) values('m',?,'',?,?,?)", (S, a, F + "rye", d)) for a, d in (("https://one.example/a", day(1)), ("https://one.example/b", day(1)), ("https://old.example/a", day(9)))]
        self.assertEqual(ask("https://www.one.example/", "none.example", "one.example/a"), [{"line": "https://www.one.example/", "kind": "site", "site": "one.example", "band": None, "links": 2}, {"line": "none.example", "kind": "site", "site": "none.example", "band": None, "links": 0}, {"line": "one.example/a", "kind": "other"}])
        m = ask("/rye")[0]["more"]; self.assertEqual((m["links"], m["taps"], m["outside"], m["named"], m["rules"], [f["id"] for f in m["found"]]), (4, 2, 1, ["/cakes"], [{"how": "say", "words": "Kigali"}], ["title_short"])); self.assertEqual(m["changes"], [{"day": day(3), "what": "title_changed", "was": "Rye", "now": "Rye bread"}])
        self.assertEqual(m["share"], {"path": "/rye", "title": "Rye bread", "text": "Rye for friends", "own_title": False, "own_text": True, "picture": F + "p.jpg", "visits": 0, "same": 2})
        for l, why in (((), "too_few"), (("a",) * 5 + tuple(f"w{i}" for i in range(1000)), "too_many"), ((5,), "not_complete")):
            with self.assertRaises(ValueError) as e: ask(*l)
            self.assertEqual(str(e.exception), why)
        self.assertTrue(ask("/rye", role="viewer")); self.assertRaises(PermissionError, ask, "/rye", role="client")

    def test_pages_built_alike_and_pages_in_other_languages(self):
        from services.query_check import alike_built
        shop = tuple(f"div.a{i}" for i in "bcdefghijk"); near = shop[:-1] + ("ul.z",); blog = ("article", "h1", "p.lead"); g = dict(alike_built([(f"p{i}", shop) for i in range(4)] + [("p9", near), ("b1", blog), ("b2", blog), ("thin", ("div",))]))
        self.assertEqual({g[f"p{i}"] for i in range(4)} | {g["p9"]}, {g["p1"]}, "nine parts of eleven are the same"); self.assertNotEqual(g["b1"], g["p1"]); self.assertNotIn("thin", g)
        db, C = self.q.db.execute, self.q.check; [db("insert into qy_build values('m',?,?,?,?)", (S, F + x, "/" + x, n)) for x, n in (("a", 1), ("b", 1), ("c", 1), ("d", 1), ("e", 1), ("x", 2), ("y", 2))]
        found = lambda x, i, st="open": db("insert into qy_found values('m',?,?,?,'{}','high',0,0,?,0,0,null)", (S, F + x, i, st)); [found(x, "h1_missing") for x in "abcd"]; [found(x, "title_long") for x in "abc"]; [found(x, "text_thin", "fixed") for x in "abcde"]
        r = C.builds("m", S, {"/b": 7, "/a": 2}); self.assertEqual((r["all"], r["rows"][0]["n"], r["rows"][0]["visits"], r["rows"][0]["pages"][:2], r["rows"][0]["faults"]), (1, 5, 9, ["/b", "/a"], [["h1_missing", 4]]), "a fault on four fifths of the group, mended ones not counted, and two pages are no group")
        self.assertIsNone(C.tongues("m", S, {})); name = lambda a, l, x: db("insert into qy_tongue values('m',?,?,?,?)", (S, F + a, l, F + x)); [db("insert into qy_web(owner, site, address) values('m',?,?)", (S, F + x)) for x in ("en", "fr", "de", "it", "en2", "fr2")]
        for a in ("en", "fr"): name(a, "en", "en"); name(a, "fr", "fr"); name(a, "de", "de")
        name("de", "de", "de")
        for a in ("en2", "fr2"): name(a, "en", "en2"); name(a, "fr", "fr2")
        r = C.tongues("m", S, {}); self.assertEqual((r["all"], r["broken"], r["langs"]), (2, 1, [["en", 2], ["fr", 2], ["de", 1]])); self.assertEqual(r["rows"][0], [["de", "/de", False], ["en", "/en", True], ["fr", "/fr", True]], "the German page names nobody back")

    def test_days_on_which_words_were_added_or_removed(self):
        self.go("follow", words=["rye", "oats"]); self.go("unfollow", word="oats"); self.assertEqual(self.q.keep.word_days("m", S, "2000-01-01"), [[Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T)), 2, 1]]); self.go("follow", words=["rye"]); self.assertEqual(self.q.keep.word_days("m", S, "2000-01-01")[0][1:], [2, 1], "a word that was there already is not added again")
        self.assertEqual(self.q.keep.word_days("m", S, "2999-01-01"), [])

    def test_how_fast_pages_answer_and_what_robots_read(self):
        db, C = self.q.db.execute, self.q.check; self.assertIsNone(C.answers("m", S)); self.assertIsNone(self.q.logs.parts("m", S, day(28)))
        for i, ms in enumerate((90, 200, 201, 700, 1500, 1501)): db("insert into qy_web(owner, site, address, path) values('m',?,?,?)", (S, F + f"a/{i}", f"/a/{i}")); db("insert into qy_ms values('m',?,?,?)", (S, F + f"a/{i}", ms))
        db("insert into qy_ms values('m',?,?,9000)", (S, F + "gone")); r = C.answers("m", S); self.assertEqual((r["all"], r["ranges"], r["slow"]), (6, [2, 1, 1, 1, 1], [["/a/5", 1501], ["/a/4", 1500], ["/a/3", 700], ["/a/2", 201]]), "a page that is gone does not count, and a page within the first range is not called slow")
        for robot, part, kind, waste, n in (("Googlebot", "/a", "real", 0, 7), ("bingbot", "/a", "unchecked", 1, 2), ("Googlebot", "/a", "fake", 0, 50), ("GPTBot", "/a", "real", 0, 90), ("Googlebot", "/b", "real", 0, 8)): db("insert into qy_robot_day values('m',?,?,?,?,?,?,?)", (S, day(2), robot, part, kind, waste, n))
        db("insert into qy_robot_day values('m',?,?,'Googlebot','/old','real',0,99)", (S, day(40))); self.assertEqual(self.q.logs.parts("m", S, day(28)), {"all": 2, "rows": [["/a", 9, 2, 6], ["/b", 8, 0, 0]]}, "no false robot, no robot of an AI company, nothing older")

    def test_the_counter_at_another_address(self):
        q = self.q; q.db.execute("insert into qy_key(owner, site, site_key) values('m',?,'k1')", (S,)); q.db.execute("insert into qy_site(owner, site) values('m','two.example')"); see = lambda host, n=1, ua="Mozilla/5.0": [q.count("k1", host, ua, json.dumps({"page": "/a", "kind_of_source": "direct", "kind_of_device": "phone", "first": True}).encode(), now=T) for _ in range(n)]
        for h in ("https://www.copy-shop.example", "https://" + "test." + S, "http://localhost:3000", "https://10.0.0.1", "https://a-b.translate.goog", "https://two.example", "https://x.two.example", "null", ""): see(h, 6)
        see("https://few.example", 4); see("https://robot.example", 9, "Googlebot/2.1"); self.assertEqual(q.elsewhere("m", S, day(28)), {"all": 1, "rows": [["copy-shop.example", K_day(T + 2 * 86400), 6]]}); self.assertEqual(q.db.execute("select count(*) from qy_visit").fetchone()[0], 0, "a copy's visits are never the business's own")
        see("https://flood.example", 5000); self.assertLess(dict((h, n) for h, _, n in q.elsewhere("m", S, day(28))["rows"])["flood.example"], 4000); [see(f"https://h{i}.example") for i in range(40)]; self.assertLessEqual(q.db.execute("select count(distinct host) from qy_elsewhere").fetchone()[0], 20)

    def test_how_many_words_one_website_may_take(self):
        k = self.q.keep; self.assertEqual(self.go("cap", most=2, role="staff"), "not_allowed"); self.assertEqual([self.go("cap", most=x) for x in (0, True, "3")], ["not_complete"] * 3); self.assertEqual(self.go("cap", most=2), "accepted")
        self.assertEqual(self.go("follow", words=["rye", "oats", "tea"]), "accepted"); self.assertEqual(sorted(x["word"] for x in k.words("m")), ["oats", "rye"]); self.assertEqual(self.go("follow", words=["tea"]), "site_full"); self.go("unfollow", word="oats"); self.go("follow", words=["tea"]); self.assertEqual(self.go("refollow", word="oats"), "site_full")
        self.assertEqual(self.go("cap", most=None), "accepted"); self.assertIsNone(k.cap("m", S)); self.assertEqual(self.go("refollow", word="oats"), "accepted")

    def test_visits_from_searches_with_the_own_name(self):
        k, db = self.q.keep, self.q.db.execute; k._spans = lambda *a: {"now": (day(29), day(2)), "2026-11": ("2026-11-01", "2026-11-30")}; put = lambda w, d, n: db("insert into qy_place values('m',?,?,'phone',?,10,5,?)", (S, w, d, n))
        put("amas bread kigali", day(3), 7); put("rye bread", day(3), 20); put("amasbread", day(4), 2); put("rye", day(40), 90); r = k.name_visits("m", S, day(0), ["Amas Bread"])
        self.assertEqual((r["now"], r["before"], r["months"][0][0]), ([7, 22], None, "2026-11"), "a word that only looks like the name does not count as it"); k._spans = lambda *a: {}; self.assertIsNone(k.name_visits("m", S, day(0), ["Amas Bread"]))

    def test_robots_published_addresses(self):
        L = Q.REG["logs"]["lists"]; ok = lambda x: {"status": 200, "body": json.dumps(x).encode()}
        self.web[L["Googlebot"]] = ok({"prefixes": [{"ipv4Prefix": "192.0.2.0/27"}, {"ipv6Prefix": "2001:db8::/64"}, {"ipv4Prefix": "rubbish"}]}); self.web[L["bingbot"]] = ok({"prefixes": [{"ipv4Prefix": "0.0.0.0/0"}]}); self.web[L["GPTBot"]] = ok([1]); self.web[L["CCBot"]] = {"status": 200, "body": b"<html>"}
        self.assertEqual(self.s.robot_lists(T), 1); self.assertEqual(self.s.robots(T), {"Googlebot": ["192.0.2.0/27", "2001:db8::/64"]}, "a list that holds everyone proves nothing")
        self.web[L["Googlebot"]] = {"status": 500, "body": b""}; self.s.robot_lists(T + Q.DAY); self.assertIn("Googlebot", self.s.robots(T + 30 * Q.DAY)); self.assertEqual(self.s.robots(T + 31 * Q.DAY), {}, "an old list accuses nobody")
        for u in L.values(): self.assertTrue(u.startswith("https://"))

    def test_search_engines_hear_only_of_changes_and_only_when_switched_on(self):
        e = self.s.engines = P.SandboxTellEngines(); see = lambda *l: self.s.pages_seen("m", S, l)
        see(page("a"), page("b"), page("c")); see(page("a", "New"), page("b"), page("c")); self.assertEqual(self.s.tell("m", T), {}, "off")
        self.go("announce", on=True); k = self.s.tell_state("m", S)["key"]; self.assertRegex(k, r"^[0-9a-f]{32}$")
        see(page("a", "New"), page("b", "B2"), page("c", status=410), page("d"), page("e", status=500), page("f", hidden=True), page("g", hops=1)); self.assertEqual(self.s.tell_state("m", S)["waiting"], 3)
        self.assertEqual(self.s.tell("m", T), {}); self.assertEqual(self.s.tell_state("m", S)["state"], "no_file"); self.web[f"{F}{k}.txt"] = {"status": 200, "body": f"{k}\n".encode()}
        self.assertEqual(self.s.tell("m", T), {S: 3}); self.assertEqual(e.got, [(S, [F + "b", F + "c", F + "d"])]); self.assertEqual(self.s.tell("m", T), {}); self.assertEqual(self.s.tell_state("m", S)["state"], "")
        see(page("b", status=503)); self.assertEqual(self.s.tell_state("m", S)["waiting"], 0, "a website that is down has not changed"); self.go("announce", on=False); see(page("a", "Z")); self.assertEqual(self.s.tell_state("m", S)["waiting"], 0)
        self.q.forget("m"); self.assertEqual(sum(self.q.db.execute(f"select count(*) from {t}").fetchone()[0] for t in self.s.TABLES), 0)


if __name__ == "__main__":
    unittest.main()
