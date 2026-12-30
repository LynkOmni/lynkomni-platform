"""LynkQuery's desk in the cloud: facts, noted answers, wrong answers with the own page that carries them, page plans and old pages."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_desk as D  # noqa: E402
from tests.test_query import answer, platform  # noqa: E402
from tests.test_query_check import AT, LONG, SITE, T, Site, html  # noqa: E402


class Web(Site):
    """The bakery, and other websites a person listed for a page plan."""
    OTHER = {f"https://{n}.example/bread": f'<html lang="en-GB"><h1>Bread</h1><h2>Prices</h2><h2>{x}</h2><p>{LONG}</p></html>'.encode() for n, x in (("one", "Our story"), ("two", "Opening hours"), ("three", "Opening hours"))}

    def __call__(self, a):
        host = a.split("/", 3)[2]
        if host == SITE: return super().__call__(a)
        self.asked.append(a)
        if a.endswith("/robots.txt"): return {**answer(200, b"User-agent: *\nDisallow: /" if host == "shut.example" else b""), "address": a}
        return {**(answer(200, self.OTHER[a], headers={"content-type": "text/html"}) if a in self.OTHER else answer(404, b"no")), "address": a}


class Desk(unittest.TestCase):
    def setUp(self):
        self.w, self.p = Web(), platform("plus"); self.q = Q.QueryCloud(self.p, self.w); self.d = self.q.desk; self.q.add_site("m", AT); self.t, self.n = T, 0
        self.w.pages["/rye"] = html("Rye bread every morning", "Rye costs 3,000. " + LONG)

    def go(self, kind, data, role="owner", at=None):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": at or self.t, "kind": kind, "data": {"site": SITE, **data}}], self.t)[0]; return r["why"] or r["state"]

    def test_what_stands_around_a_link(self):
        """By hand: 100 letters on each side, the nearest, no half word, no contact; every other shape is refused."""
        f = lambda near, **k: self.go("links", {"of": "", "day": "2026-12-20", "rows": [["https://a.example/1", AT + "/", "bread", None, None, None, near]], **k}); got = lambda: self.d.links("m", SITE)[""]["links"][0].get("around")
        self.assertEqual(f(["We walk  to the market for", "every\nSunday.", "Food"]), "accepted"); self.assertEqual(got(), ["We walk to the market for", "every Sunday.", "Food"])
        long = " ".join(["bread"] * 40)                                       # 239 letters; the last 100 begin inside a word
        self.assertEqual(f([long, long, ""]), "accepted"); self.assertEqual([len(x) for x in got()], [95, 95, 0]); self.assertTrue(all(x == " ".join(["bread"] * 16) for x in got()[:2]))
        self.assertEqual(f(["Write to ama@bakery.example", "or call +250 788 123 456", ""]), "accepted"); self.assertIsNone(got())
        for bad in ("text", ["a", "b"], ["a", 1, "c"], ["a" * 401, "", ""]): self.assertEqual(f(bad), "fields", bad)

    def test_how_much_of_its_topic_a_page_covers(self):
        """Three listed pages: Bread and Prices stand on all three, Opening hours on two, Our story on one. The own page says bread and price, so two of three."""
        run, day, before = self.q.db.execute, "2026-12-20", "2026-11-20"; page = lambda text, st=200: (run("delete from qy_list"), run("insert into qy_list values('m',?,?,'Rye bread','The price',?,0)", (AT + "/rye", SITE, text))); cover = lambda d=day: self.d.cover("m", SITE, d)
        self.d.outline("m", "staff", SITE, "Bread", list(Web.OTHER), T); self.assertEqual(cover(), [], "not read yet"); self.run_all(); page("Rye costs 3,000."); self.assertEqual(cover(), [], "no own page is found for the word")
        run("insert into qy_shown values('m',?,?,'bread',?,50,2)", (SITE, AT + "/rye", day)); x = cover()[0]; self.assertEqual((x["word"], x["path"], x["parts"], x["was"]), ("bread", "/rye", [["bread", True], ["prices", True], ["opening hours", False]], None))
        run("insert into qy_shown values('m',?,?,'bread',?,50,2)", (SITE, AT + "/rye", before)); self.d.cover_keep("m", SITE, before); page("We are open. Opening hours: 7 to 18."); self.assertEqual([(sum(b for _, b in y["parts"]), y["was"]) for y in cover()], [(3, [2, 3])]); self.assertEqual(run("select done, parts from qy_cover").fetchall(), [(2, 3)])
        page("x" * Q.REG["search_box"]["text_max"]); self.assertEqual(cover(), [], "a text that was cut says nothing"); self.q.forget("m"); self.assertEqual(run("select count(*) from qy_cover").fetchone()[0], 0)

    def test_old_answers_that_own_pages_still_show(self):
        """Found at once in the kept texts of the pages, then with each check; gone when the page or the fact is right again."""
        put = lambda path, text: self.q.db.execute("insert or replace into qy_list values('m',?,?,'Bread','',?,0)", (AT + path, SITE, text)); put("/rye", "Rye bread: 3,500 a loaf"); put("/menu", "rye 3 500, bun 900"); put("/x", "13,500 and 3,5001")
        fact = lambda v, at=T: self.go("fact", {"name": "Price", "value": v, "source": None}, at=at); was = lambda: self.d.facts("m", SITE)[0].get("was")
        self.assertEqual(fact("3500"), "accepted"); self.assertIsNone(was()); self.assertEqual(fact("3,800", T + 1), "accepted"); self.assertEqual(was(), [{"value": "3500", "pages": ["/menu", "/rye"], "n": 2}])
        self.d.scan("m", SITE, AT + "/rye", "Rye bread: 3,800"); self.assertEqual(was(), [{"value": "3500", "pages": ["/menu"], "n": 1}]); self.assertEqual(fact("3 500", T + 2), "accepted"); self.assertIsNone(was(), "the old answer is the right one again")
        for i, v in enumerate(("1", "2", "4", "5")): fact(v, T + 3 + i)
        self.assertEqual(self.q.db.execute("select group_concat(value) from (select value from qy_fact_old order by value)").fetchone(), ("1,2,4",)); fact("5 on Sundays", T + 9); self.assertEqual(self.q.db.execute("select count(*) from qy_fact_old where value='5'").fetchone(), (0,), "the new answer holds the old one")
        self.assertEqual(self.go("fact_out", {"name": "Price"}, at=T + 10), "accepted"); self.assertEqual(self.q.db.execute("select count(*) from qy_fact_old").fetchone(), (0,))

    def note(self, said, day="2026-12-20"): return self.go("answer", {"assistant": "Helper", "question": "How much?", "day": day, "named": True, "fact": "Price", "said": said})

    def run_all(self):
        for _ in range(60): self.t += 60; self.q.check.step(self.t)

    def test_more_visits_without_a_new_page(self):
        """Worked out by hand. "bread": 1,000 shows, 700 on /, 250 on /order, 50 on /old: two pages compete. Six words near place 4 with 5 clicks in 100, and "cake" there with 2: seldom clicked."""
        from services.query_keep import _today
        F, S, day = "https://amas.example/", "amas.example", _today(T - 3 * Q.DAY); q = self.q; q.add_site("m9", F); q.db.execute("insert into qy_name(owner, site, name, mine) values('m9',?,'Ama Oven',1)", (S,))
        q.desk._shown("m9", S, [(F, "bread", day, 700, 40), (F + "order", "bread", day, 250, 5), (F + "old", "bread", day, 50, 1), (F, "ama oven", day, 500, 90), (F + "order", "ama oven", day, 500, 90), (F + "cakes", "cake", day, 1000, 20), (F, "few", day, 40, 1), (F + "order", "few", day, 40, 1)])
        q.keep._places("m9", S, [("cake", "phone", day, 40, 1000, 20), *((f"word {i}", "phone", day, 38 + i, 200, 10) for i in range(6)), ("far", "phone", day, 300, 5000, 1), ("alone", "phone", day, 12, 900, 1), ("ama oven", "phone", day, 41, 900, 0), ("cake", "computer", _today(T - 60 * Q.DAY), 90, 900, 9), ("tart", "phone", day, 120, 30, 0), ("tart", "computer", day, 40, 20, 0), ("tart", "computer", _today(T - 2 * Q.DAY), 70, 40, 0), ("pie", "phone", day, 100, 19, 0), ("pie", "computer", day, 20, 90, 0), ("bun", "phone", day, 40, 45, 0), ("bun", "computer", day, 60, 45, 0)]); q.db.commit()
        x = q.desk.chances("m9", S, _today(T)); self.assertEqual(x["clash"], [{"word": "bread", "shows": 1000, "pages": [{"path": "/", "shows": 700, "clicks": 40}, {"path": "/order", "shows": 250, "clicks": 5}]}])
        self.assertEqual(x["devices"], [{"word": "tart", "phone_x10": 120, "computer_x10": 60, "shows": 90}], "tart on a computer: (40 x 20 + 70 x 40) / 60 = 60; pie is shown too seldom, bun is only two places apart")
        self.assertEqual(x["seldom"], [{"word": "cake", "place_x10": 40, "shows": 1000, "rate_bp": 200, "usual_bp": 500, "missed": 30, "path": "/cakes"}]); q.db.execute("delete from qy_shown"); q.keep.anew("m9", S); self.assertEqual(q.desk.chances("m9", S, _today(T))["clash"], [])

    def test_words_a_page_is_shown_for_but_does_not_say(self):
        from services.query_desk import unsaid
        from services.query_keep import _today
        T1 = "Rye bread from Kigali. We bake cakes and cafés love it."
        for word, gone in (("rye bread", []), ("gluten free bread", ["gluten", "free"]), ("cake", []), ("how to bake rye bread near me", []), ("cafe kigali", []), ("breads", []), ("rye 24", [])): self.assertEqual(unsaid(word, T1), gone, word)
        self.assertEqual(unsaid("パン", "おいしいパンの店"), []); self.assertEqual(unsaid("ケーキ", "おいしいパンの店"), ["ケーキ"])
        F, S, day = "https://amas.example/", "amas.example", _today(T - 3 * Q.DAY); q = self.q; q.add_site("m8", F)
        q.desk._shown("m8", S, [(F + "rye", "gluten free bread", day, 300, 9), (F + "rye", "rye bread", day, 900, 90), (F + "x", "tart", day, 500, 5), (F + "long", "tart shop", day, 400, 5)])
        q.keep_page("m8", F + "rye", "Rye", "Rye bread", T1, False); q.keep_page("m8", F + "long", "Long", "", "a " * 3000, False)
        self.assertEqual(q.desk.chances("m8", S, _today(T))["unsaid"], [{"word": "gluten free bread", "path": "/rye", "shows": 300, "missing": ["gluten", "free"]}], "a page not read, or cut, says nothing")

    def test_another_page_is_shown_for_a_word(self):
        """By hand. "cake": /order 300 of 400 now, /cakes 200 of 250 before: another page. "rye" has no page with more than half now; "bun" is too rare before; "tart" stays."""
        from services.query_keep import _today
        F, S = "https://amas.example/", "amas.example"; q = self.q; q.add_site("m7", F); d = lambda n: _today(T - n * Q.DAY)
        q.keep._spans = lambda *a: {"now": (d(30), d(3)), "before": (d(58), d(31))}; q.google.until = lambda *a: d(2)
        q.desk._shown("m7", S, [(F + "order", "cake", d(5), 300, 5), (F + "cakes", "cake", d(5), 100, 5), (F + "cakes", "cake", d(40), 200, 5), (F + "order", "cake", d(40), 50, 5), (F + "a", "rye", d(5), 100, 1), (F + "b", "rye", d(5), 100, 1), (F + "c", "rye", d(40), 200, 1),
                                (F + "a", "bun", d(5), 200, 1), (F + "b", "bun", d(40), 99, 1), (F + "tart", "tart", d(5), 200, 1), (F + "tart", "tart", d(40), 200, 1)])
        self.assertEqual(q.desk._chances("m7", S, _today(T))["swapped"], [{"word": "cake", "now": "/order", "before": "/cakes", "shows": 400}])
        q.keep._spans = lambda *a: {"now": (d(30), d(3))}; self.assertEqual(q.desk._chances("m7", S, _today(T))["swapped"], [], "a day that was not read: nothing is said")

    def test_a_wrong_answer_is_found_on_the_own_page_and_asked_again(self):
        self.assertEqual(self.note("3000"), "not_found"); self.assertEqual(self.go("fact", {"name": "Price", "value": "3,500", "source": AT + "/rye"}), "accepted"); self.assertEqual(self.note("3 500"), "accepted"); self.assertEqual(self.d.wrong("m", SITE), [])
        self.assertEqual(self.note("3000"), "accepted"); self.q.check.start("m", "staff", SITE, self.t); self.run_all(); w = self.d.wrong("m", SITE)[0]
        self.assertEqual((w["state"], w["found_on"]), ("draft", [AT + "/rye"])); c = {"assistant": "Helper", "fact": "Price", "day": "2026-12-25"}
        self.assertEqual(self.go("corrected", c, "viewer"), "not_allowed"); self.assertEqual(self.go("corrected", c), "accepted"); self.assertEqual(self.go("corrected", c), "wrong_state"); self.assertEqual(self.d.wrong("m", SITE)[0]["again"], "2027-01-08")
        a = Q.QueryAutomations(self.p, self.q); self.assertIsNone(a.wrong_answer("m", {}, T + 13 * Q.DAY)); self.assertEqual(a.wrong_answer("m", {}, T + 14 * Q.DAY), {"ask_again": 1}); self.assertIsNone(a.wrong_answer("m", {}, T + 15 * Q.DAY), "told once")
        self.assertEqual(self.note("3,000", "2026-12-25"), "accepted"); self.assertEqual(self.d.wrong("m", SITE)[0]["state"], "still_wrong"); self.assertEqual(self.note("3.500", "2026-12-25"), "accepted"); self.assertEqual(self.d.wrong("m", SITE)[0]["state"], "right_now")
        self.assertEqual(self.go("fact", {"name": "X", "value": "1", "source": "https://other.example/"}), "not_yours"); self.assertEqual(self.go("fact", {"name": "Price", "value": "1", "source": None}, at=T - 99999), "newer_kept"); self.assertEqual(self.note("1", "2027-05-01"), "fields")

    def test_a_page_plan_reads_only_what_is_open_and_keeps_no_text(self):
        l = [*Web.OTHER, "https://shut.example/x", "https://gone.example/y"]
        for bad, why in ((l[:2], ValueError), ([*l, "https://www.google.com/search?q=x"], ValueError)):
            with self.assertRaises(why): self.d.outline("m", "staff", SITE, "Bread", bad, T)
        with self.assertRaises(PermissionError): self.d.outline("m", "viewer", SITE, "Bread", l, T)
        self.d.outline("m", "staff", SITE, "Bread", l, T); self.assertEqual(self.d.outlines("m", SITE)[0]["waiting"], 5); left = self.q.left("m", T); self.run_all(); o = self.d.outlines("m", SITE)[0]
        self.assertEqual((o["word"], o["waiting"], o["closed"], [r["lang"] for r in o["results"]]), ("bread", 0, 2, ["en"] * 3)); self.assertEqual(o["results"][0]["headings"], ["Bread", "Prices", "Our story"]); self.assertGreater(o["results"][0]["words"], 90)
        self.assertNotIn("https://shut.example/x", self.w.asked); self.assertEqual(left - self.q.left("m", T), 4, "a closed page costs nothing"); self.assertEqual(self.q.page_rows("m"), [], "other people's pages are not the business's pages"); self.assertFalse([x for x in self.q.db.iterdump() if "We bake every morning" in x])

    def test_old_pages_say_what_is_not_known(self):
        self.q.check.start("m", "staff", SITE, self.t); self.run_all(); self.assertEqual(self.go("law", {"page": AT + "/cakes", "on": True}), "accepted"); self.assertEqual(self.go("law", {"page": "https://other.example/", "on": True}), "not_yours"); r = {x["address"][len(AT):]: x for x in self.d.old_pages("m", SITE, self.t)}
        self.assertEqual(set(r), {"/", "/rye", "/cakes"}); self.assertEqual((r["/"]["changed_days"], r["/rye"]["changed_days"], r["/rye"]["linking"], r["/rye"]["sales"]), (24, None, None, None)); self.assertEqual([p for p, x in r.items() if x["law"]], ["/cakes"])
        with self.assertRaises(PermissionError): self.d.shown("m", SITE, [])
        self.q.db.execute("update qy_site set google_ref='secret://x' where owner='m'"); self.d.shown("m", SITE, [(AT + "/rye", "Rye bread", "2026-12-01", 300, 12), (AT + "/rye", "rye bread", "2026-12-01", 310, 14), ("https://other.example/", "x", "2026-12-01", 1, 1)]); x = [p for p in self.d.old_pages("m", SITE, self.t) if p["address"] == AT + "/rye"][0]; self.assertEqual((x["word"], x["shows"], x["clicks"]), ("rye bread", 310, 14))
        self.q.end_google("m", SITE, "owner"); self.assertEqual(self.q.db.execute("select count(*) from qy_shown").fetchone()[0], 0); self.q.forget("m"); self.assertFalse([t for t in D.QueryDesk.TABLES if self.q.db.execute(f"select 1 from {t} where owner='m'").fetchone()])


    def test_what_a_link_says_is_kept_without_a_contact(self):
        rows = [["https://a.example/1", AT + "/", "  Ama\u2019s\u00a0 bread "], ["https://b.example/1", AT + "/", ""], ["https://c.example/1", AT + "/", "ama@mail.example"], ["https://d.example/1", AT + "/"], ["https://e.example/1", AT + "/", "call +250 788 000 000"], ["https://f.example/1", AT + "/", "x" * 300]]
        self.assertEqual(self.go("links", {"of": "", "day": "2026-12-20", "rows": rows}), "accepted"); l = self.d.links("m", SITE)[""]["links"]
        self.assertEqual([x.get("words", "-") for x in l], ["Ama\u2019s bread", "", "-", "-", "-", "x" * 120]); self.assertEqual(self.go("links", {"of": "", "day": "2026-12-20", "rows": [["https://a.example/1", None, "x", "y"]]}), "fields")

    def test_single_links_keep_their_kind_and_their_first_day(self):
        f = lambda day, rows: self.go("links", {"of": "", "day": day, "rows": rows}); got = lambda: {x["from"][8:9]: (x.get("way"), x.get("pic"), x.get("since")) for x in self.d.links("m", SITE)[""]["links"]}; L = lambda k, *more: [f"https://{k}.example/", AT + "/", *more]
        self.assertEqual(f("2026-11-01", [L("a"), L("b", None, "nofollow", 1, "2026-05-01")]), "accepted"); self.assertEqual(got(), {"a": (None, None, None), "b": ("nofollow", True, "2026-05-01")}, "the first list says nothing about when")
        self.assertEqual(f("2026-12-01", [L("a", "x", "follow", 0, None), L("c")]), "accepted"); self.assertEqual(got(), {"a": ("follow", False, None), "c": (None, None, "2026-12-01")})
        self.assertEqual(f("2026-12-01", [L("a"), L("b"), L("d")]), "accepted"); self.assertEqual(got(), {"a": (None, None, None), "b": (None, None, "2026-05-01"), "d": (None, None, "2026-12-01")}, "a second list on one day takes the first one's place"); self.assertEqual(self.d.links("m", SITE)[""]["gone"], [])
        for bad in (["x", "loud", 0, None], ["x", None, 2, None], ["x", None, None, "yesterday"], [3], ["x", None, None, None, None, None]): self.assertEqual(f("2026-12-20", [L("a", *bad)]), "fields", bad)

    def test_wished_links_both_ways_and_links_over_time(self):
        """By hand: first list three links from two websites, second list two links from two; news.example links from the second list on."""
        W = "https://"; go, run = self.go, self.q.db.execute; put = lambda day, l, of="": go("links", {"of": of, "day": day, "rows": [[W + a, AT + "/rye" if not of else None] for a in l]})
        self.assertEqual([go("wish", {"address": W + x}) for x in ("news.example/a", "food.example", SITE, "www.google.com", "nonsense")], ["accepted", "accepted", "not_yours", "bad_address", "bad_address"]); self.assertEqual(go("wish", {"address": W + "a.example"}, role="viewer"), "not_allowed")
        self.assertEqual(put("2026-12-01", ["old.example/1", "old.example/2", "mill.example/x"]), "accepted"); self.assertEqual([w["came"] for w in self.d.wishes("m", SITE)], [None, None])
        self.assertEqual([put("2026-12-20", ["news.example/b", "mill.example/x"]), put("2026-12-20", ["r.example/1"], "good-oven.example")], ["accepted"] * 2)
        self.assertEqual([(w["host"], w["came"]) for w in self.d.wishes("m", SITE)], [("news.example", "2026-12-20"), ("food.example", None)]); self.assertEqual(self.d.link_line("m", SITE), {"": [["2026-12-01", 3, 2], ["2026-12-20", 2, 2]], "good-oven.example": [["2026-12-20", 1, 1]]})
        run("insert into qy_file(owner, site, id, address, kind, n) values('m',?,1,'https://mill.example/flour','out',2)", (SITE,)); run("insert into qy_uses(owner, site, address, files) values('m',?,?,'[1]')", (SITE, AT + "/rye")); run("insert into qy_uses(owner, site, address, files) values('m',?,?,'[1]')", (SITE, AT + "/"))
        self.assertEqual(self.d.both_ways("m", SITE), [["mill.example", 1, 2]]); self.assertEqual(go("wish_out", {"host": "food.example"}), "accepted"); self.assertEqual(put("2026-12-24", ["mill.example/x"]), "accepted"); self.assertEqual([w["came"] for w in self.d.wishes("m", SITE)], [None], "it links no more, so it is a wish again")
        self.assertEqual(go("links_out", {"of": ""}), "accepted"); self.assertEqual((self.d.link_line("m", SITE), self.d.both_ways("m", SITE)), ({"good-oven.example": [["2026-12-20", 1, 1]]}, []))

    def test_link_lists_keep_what_was_lost(self):
        self.q.check.start("m", "staff", SITE, self.t); self.run_all(); f = lambda of, day, rows, **k: self.go("links", {"of": of, "day": day, "rows": rows}, **k)
        self.assertEqual(f("", "2026-11-01", [["https://a.example/1", AT + "/rye"], ["https://b.example/1", AT + "/"]]), "accepted"); self.assertEqual(f("", "2026-12-01", [["https://a.example/1", AT + "/rye"], ["https://a.example/2", AT + "/rye"]]), "accepted"); x = self.d.links("m", SITE)[""]
        self.assertEqual((len(x["links"]), [g["from"] for g in x["gone"]]), (2, ["https://b.example/1"])); r = {p["address"][len(AT):]: p["linking"] for p in self.d.old_pages("m", SITE, self.t)}; self.assertEqual((r["/rye"], r["/cakes"]), (1, 0))
        self.assertEqual(f("", "2026-12-20", [["https://a.example/1", AT + "/rye"]]), "accepted"); self.assertEqual([g["from"] for g in self.d.links("m", SITE)[""]["gone"]], ["https://a.example/2"], "only the list before is kept")
        self.assertEqual([(x["from"][8:9] + x["from"][-1], x["last"]) for x in self.d.links("m", SITE)[""]["lost"]], [("a2", "2026-12-01"), ("b1", "2026-11-01")], "every lost link keeps its last day")
        self.assertEqual(f("Rival", "2026-12-01", [["https://a.example/1", None]]), "accepted"); self.assertEqual(f("Rival", "2026-12-01", [["https://a.example/1", AT]]), "fields"); self.assertEqual(f("", "2026-12-02", [["https://a.example/1", "https://other.example/"]]), "fields"); self.assertEqual(f("", "2026-12-24", [["https://a.example/1", None]], role="viewer"), "not_allowed")
        self.assertEqual(self.go("links_out", {"of": ""}), "accepted"); self.assertEqual(self.go("links_out", {"of": ""}), "not_found"); self.assertEqual(list(self.d.links("m", SITE)), ["Rival"])


if __name__ == "__main__": unittest.main()
