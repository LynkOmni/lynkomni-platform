"""Changing ads that run, many at once, put away, figures, the report by email and a preview (LynkAds, EVERY OPTION piece 2). Worked by hand."""
from core import ad_change as G, ad_detail as D
from tests.test_ad_steady import Steady as Base

WORDS = {"text": ["Fresh bread"], "headline": ["Bread"], "description": ["Baked at six"], "long_headline": ["Bread at six"]}
PIC = {"files": [{"id": "a", "w": 2160, "h": 2160}, {"id": "b", "w": 2160, "h": 2700}, {"id": "s", "w": 2160, "h": 3840, "ms": 20_000}], "words": WORDS, "products": []}
PAGE = "https://bakery.example/bread"


class Change(Base):
    def ad(self, formats=("meta_feed", "google_search"), total=60_000, end=106): return self.x.campaign("una", {"name": "Bread", "goal": "visits", "total": total, "start": 100, "end": end, "groups": [{"formats": list(formats), "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}, PIC, PAGE, today=100, now=100 * 86_400)[0]
    def sent(self, i, k): return self.there(i, k)["sent"][0]
    def words(self, text): return {**PIC, "words": {**WORDS, "text": [text]}}

    def test_the_sums_by_hand(self):
        self.assertEqual(G.problems(), [])
        # 12,345 cents and 10% more: 1,234.5 rounds up to 1,235. 33% less of 1,000 is 670.
        self.assertEqual((G.amount("up", 10, 12_345), G.amount("down", 33, 1_000), G.amount("add", 500, 1_000), G.amount("less", 500, 1_000)), (13_580, 670, 1_500, 500))
        # 610 of 41,200 pressed it: 1.48%. 8,450 cents for 41,200 times seen is 205 cents for a thousand.
        self.assertEqual((G.rate(610, 41_200), G.thousand(8_450, 41_200), G.rate(None, 5), G.thousand(5, 0)), (148, 205, None, None))
        self.assertEqual(G.swap_all({"text": ["Old bread, old  bread"], "headline": ["old"]}, "old", ""), {"text": ["Old bread, bread"], "headline": []})
        self.assertEqual([G.last_wrong(100, 106, n, 103) for n in (106, 102, 103, 465, 466)], ["same", "past", "", "", "longest"])                       # 366 days in all, the first one counted
        # day 4 is Monday 5 January 1970; day 31 is 1 February
        self.assertEqual([G.mail_due("week", 3, 4), G.mail_due("week", 4, 10), G.mail_due("week", 4, 11), G.mail_due("month", 30, 31), G.mail_due("month", 31, 58)], [True, False, True, True, False])

    def test_new_words_go_everywhere_or_nowhere(self):
        i = self.ad(); self.assertEqual(self.x.changes.change("una", i, self.words("Warm bread"), today=101), []); self.now += 2 * 86_400; self.x.steady.run(); self.assertEqual((self.sent(i, "meta")["words"]["text"], self.x.camps[i]["brief"]["words"]["text"]), (["Warm bread"], ["Warm bread"]))
        bad = self.x.changes.change("una", i, {**PIC, "words": {**WORDS, "headline": [], "long_headline": [], "description": []}}, today=101); self.assertIn("google", [e[2] for e in bad]); self.assertEqual(self.x.camps[i]["brief"]["words"]["headline"], ["Bread"])
        self.assertEqual([h["what"] for h in self.x.control.history("una", i)][0], "words"); self.assertNotIn("Warm", repr([e for e in self.x.p.c.store.since(0)] if hasattr(self.x.p.c.store, "since") else ""))

    def test_a_new_last_day(self):
        i = self.ad(); self.assertEqual(self.x.changes.change("una", i, last=99, today=101), [[-1, "last", "past"]]); self.assertEqual(self.x.changes.change("una", i, last=110, today=101), []); self.assertEqual((self.x.camps[i]["end"], self.sent(i, "meta")["days"]), (110, [100, 110]))

    def test_one_word_in_many_ads_first_shown_then_done(self):
        a, b, c = self.ad(), self.ad(), self.ad(); self.x.changes.change("una", b, self.words("Cake"), today=101); see = self.x.changes.replace("una", "Fresh", "Warm", [a, b, c]); self.assertEqual((sorted(see), see[a][1]["text"], see[a][2]), (sorted([a, c]), ["Warm bread"], [])); self.assertEqual(self.x.camps[a]["brief"]["words"]["text"], ["Fresh bread"])
        self.x.changes.replace("una", "Fresh", "Warm", [a, b, c], go=True, today=101); self.assertEqual([self.x.camps[x]["brief"]["words"]["text"] for x in (a, b, c)], [["Warm bread"], ["Cake"], ["Warm bread"]]); self.assertRaises(ValueError, self.x.changes.replace, "una", " ", "x", [a])

    def test_many_budgets(self):
        a, b = self.ad(total=60_000), self.ad(total=200); see = self.x.changes.many("una", [a, b], "down", 60); self.assertEqual(see, {a: [60_000, 24_000, ""], b: [200, 80, "least"]}); self.assertEqual(self.x.camps[a]["whole"], 60_000)
        self.x.changes.many("una", [a, b], "down", 60, go=True); self.assertEqual((self.x.camps[a]["whole"], self.x.camps[b]["whole"]), (24_000, 200)); self.assertRaises(ValueError, self.x.changes.many, "una", [a], "down", 91)

    def test_put_away_and_figures(self):
        i = self.ad(("meta_feed",)); self.assertEqual(self.x.changes.put_away("una", [i]), []); self.there(i, "meta").update(spent=5_000, results=10, seen=20_000, clicks=300); self.x.day(i, 101)
        self.x.changes.choose("una", ["rate", "spent", "thousand", "moon"]); self.assertEqual(self.x.changes.table("una", "platform", 100, 101), {"meta": [150, 5_000, 250]}); self.x.stop("una", i); self.assertEqual(self.x.changes.put_away("una", [i]), [i]); self.assertEqual(self.x.changes.put_away("una", [i], False), [i])

    def test_what_a_platform_says_by_place_and_by_search(self):
        r = D.parts("search", {"fresh bread": [300, 6], "call 0788 123 456": [200, 1]}, 600, 8); self.assertEqual((r["rows"], r["rest"]), ([["fresh bread", 300, 6, 50, False]], [300, 2]))
        self.assertEqual([D.known("shown", x) for x in ("meta:instagram/stories", "meta:instagram", "meta:instagram/moon", "moon")], [True, True, False, False]); self.assertEqual([D.known("country", x) for x in ("RW", "rw")], [True, False])

    def test_the_report_by_email_goes_to_the_team_only(self):
        self.assertEqual(self.x.changes.mail("una", "week", ["zed"]), ["team"]); self.assertEqual(self.x.changes.mail("una", "day", []), ["every", "nobody"]); i = self.ad(("meta_feed",)); self.assertEqual(self.x.changes.mail("una", "week", ["una"]), [])
        org = self.x._org("una"); self.x.changes.mails[org]["last"] = 101; self.assertEqual(self.x.changes.mail_day(org, 102), [])                                       # a new week, and no ad ran in it; self.x.changes.mails[org]["last"] = 101; self.x.day(i, 103); self.assertEqual(self.x.changes.mail_day(org, 110), ["una"]); self.assertEqual(self.x.changes.mail_day(org, 110), []); self.x.changes.mail("una", None); self.assertEqual(self.x.changes.mail_day(org, 200), [])

    def test_a_search_is_left_out_and_a_test_with_one_place_less(self):
        i, bad, _ = self.x.campaign("una", {"name": "Bread", "goal": "visits", "total": 60_000, "start": 100, "end": 106, "groups": [{"formats": ["meta_feed", "google_search"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}, PIC, PAGE, today=100, now=100 * 86_400, extras={"g_words": ["fresh bread"]}); self.assertEqual(bad, [])
        self.assertEqual([self.x.changes.leave_word("una", i, k, "bread jobs") for k in ("google", "google", "meta")], ["", "", "words"]); self.assertEqual(self.sent(i, "google")["extras"], {"g_words": ["fresh bread"], "g_words_no": ["bread jobs"]})
        c = {"name": "Bread", "goal": "visits", "total": 60_000, "start": 100, "end": 113, "groups": [{"formats": ["meta_feed"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}; t, bad = self.x.test("una", c, {"brief": PIC}, {"brief": PIC, "without": {"meta": ["meta:instagram"]}}, 14, today=100)
        self.assertEqual((bad, self.x.tests[t]["part"]), ([], "places")); a, b = self.x.tests[t]["arms"]; self.assertEqual(("without" in self.sent(a, "meta"), self.sent(b, "meta")["without"]), (False, ["meta:instagram"]))

    def test_a_test_of_two_bids_and_of_two_photos(self):
        c = {"name": "Bread", "goal": "visits", "total": 60_000, "start": 100, "end": 113, "groups": [{"formats": ["meta_feed"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}
        t, bad = self.x.test("una", c, {"brief": PIC, "bid": {"how": "each", "n": 100}}, {"brief": PIC, "bid": {"how": "each", "n": 200}}, 14, today=100); self.assertEqual(bad, []); self.assertEqual(self.x.tests[t]["part"], "bid"); i, j = self.x.tests[t]["arms"]; self.assertEqual((self.sent(i, "meta")["bid"]["n"], self.sent(j, "meta")["bid"]["n"]), (100, 200))
        self.assertEqual(self.x.changes.change("una", i, self.words("x"), today=101), [[-1, "words", "held"]]); two = {**PIC, "files": [{**PIC["files"][0], "id": "z"}, *PIC["files"][1:]]}; t, bad = self.x.test("una", c, {"brief": PIC}, {"brief": two}, 14, today=100); self.assertEqual((bad, self.x.tests[t]["part"]), ([], "files"))


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Change, n, None)
