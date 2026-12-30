"""Goals, bids, how often one person sees an ad, and letting a platform learn (ADS piece 4; improvements 172 to 176 and 221). Worked by hand."""
from core import ad_choices as C, ad_campaign as K, ad_formats as F
from tests.test_ad_automations import World as Base
from tests.test_ad_who import PHOTO, TALL

NEW = ("watch", "follow", "profile", "calls", "event", "app_back")
HOUR = 3600


class Steady(Base):
    def setUp(self): super().setUp(); self.now = 1_000_000_000; self.x.steady.clock = lambda: self.now
    def go(self, formats, goal="visits", total=60_000, brief=PHOTO, **more):
        return self.x.campaign("una", {"name": "Bread", "goal": goal, "total": total, "start": 100, "end": 106, "groups": [{"formats": formats, "weight": 1, "hours": [], "who": {"countries": ["RW"]}}], **more}, brief, today=100)
    def there(self, i, k): return self.x.world[k].camps[self.x.camps[i]["refs"][k]]
    def advert(self, i, k): return self.there(i, k)["sent"][0]
    def results(self, i, k, n): self.there(i, k)["results"] = n; self.x.look(i)

    # ---- 172 and 173
    def test_new_goals_go_only_where_the_platform_has_them(self):
        self.assertEqual(C.problems(), [])
        for g in NEW: self.assertIn(g, F.R["goals"]); self.assertEqual(C.way("lynkomni", f"goal_{g}"), ["no", "platform"])               # LynkOmni's own places keep their own goals
        # By hand from the register: who has "followers"?
        has = lambda g: sorted(p for p in C.R["platforms"] if not C.misses(p, {"countries": ["RW"], **C.money({"goal": g})}, g))  # noqa: E731
        self.assertEqual(has("follow"), ["linkedin", "meta", "tiktok", "x"]); self.assertEqual(has("calls"), ["google", "meta", "snapchat"]); self.assertEqual(has("event"), ["meta"]); self.assertEqual(has("app_back"), ["meta", "x"])
        self.x.connect("una", "tiktok", "a-t"); i, bad, left = self.go(["meta_feed", "google_search"], "follow"); self.assertEqual((bad, sorted(self.x.camps[i]["refs"])), ([], ["meta"])); self.assertEqual(left, {"google_search": [["who", "goal_follow", "unknown"]]})
        self.assertEqual(self.advert(i, "meta")["goal"], "follow"); self.assertNotIn("goal_follow", self.advert(i, "meta")["who"])
        i, bad, _ = self.go(["google_search"], "event"); self.assertIsNone(i); self.assertEqual(bad, [[0, "who", "choice", "google", "goal_event", "unknown"]])

    # ---- 174
    def test_a_bid_in_plain_words_in_the_accounts_own_money(self):
        """A target cost of $1.50 is 150 cents. In an account of 1,400 francs for a dollar it is 2,100 francs; $0.99 at the most is 1,386."""
        self.x.orgs["m1"]["accounts"]["meta"]["rate"] = [1_400, 100]
        i, bad, _ = self.go(["meta_feed", "google_search"], bid={"how": "each", "n": 150}); self.assertEqual(bad, []); self.assertEqual((self.advert(i, "meta")["bid"], self.advert(i, "google")["bid"]), ({"how": "each", "n": 2_100}, {"how": "each", "n": 150}))
        self.assertEqual(C.hints("meta", {"countries": ["RW"], "bid_each": 150}, "visits"), ["bid_each"])                                 # aimed at, never promised
        i, bad, _ = self.go(["meta_feed"], bid={"how": "top", "n": 99}); self.assertEqual(self.advert(i, "meta")["bid"], {"how": "top", "n": 1_386}); self.assertEqual(C.hints("meta", {"countries": ["RW"], "bid_top": 99}, "visits"), [])
        i, bad, _ = self.go(["meta_feed"], "sales", bid={"how": "back", "n": 400}); self.assertEqual(self.advert(i, "meta")["bid"], {"how": "back", "n": 400})      # per cent, not money
        self.assertNotIn("bid", self.advert(self.go(["meta_feed"])[0], "meta")); self.assertNotIn("bid", self.advert(self.go(["meta_feed"], bid={"how": "most"})[0], "meta"))
        self.assertEqual(self.go(["meta_feed"], bid={"how": "back", "n": 400})[1], [[0, "who", "choice", "meta", "bid_back", "goal"]])        # a visit has no value to give back
        for bid in ({"how": "each", "n": 0}, {"how": "top", "n": 60_001}, {"how": "back", "n": 9}, {"how": "each", "n": 1.5}, {"how": "win", "n": 5}): self.assertIn([-1, "bid", "bid"], self.go(["meta_feed"], "sales", bid=bid)[1])
        self.assertEqual(self.go(["tiktok_feed"], bid={"how": "top", "n": 50})[0], None)

    # ---- 175
    def test_how_often_only_where_it_can_be_kept(self):
        i, bad, left = self.go(["meta_feed", "google_search"], "seen", often={"times": 2, "days": 7}); self.assertEqual(self.advert(i, "meta")["often"], {"times": 2, "days": 7}); self.assertNotIn("often", self.advert(i, "meta")["who"])
        self.assertEqual(self.go(["meta_feed"], "sales", often={"times": 2, "days": 7})[1], [[0, "who", "choice", "meta", "often", "goal"]])
        for o in ({"times": 0, "days": 7}, {"times": 21, "days": 1}, {"times": 2, "days": 3}): self.assertIn([-1, "often", "often"], self.go(["meta_feed"], "seen", often=o)[1])
        self.assertEqual(C.way("lynkomni", "often"), ["no", "platform"])                                                                 # nobody is followed on LynkOmni

    # ---- 176
    def test_learning_is_counted_from_the_start_or_the_last_big_change(self):
        """Meta: 50 results in 7 days. 12 after three days: 38 to go. Nine days and 49: too few. 50: done."""
        i, _, _ = self.go(["meta_feed", "google_search", "microsoft_search"]); s = self.x.steady; self.assertEqual(s.learning(i), {"meta": ["learning", 50], "google": ["learning", 50]})       # Microsoft names no number, so nothing is said
        self.now += 3 * 24 * HOUR; self.results(i, "meta", 12); self.assertEqual(s.learning(i)["meta"], ["learning", 38])
        self.now += 6 * 24 * HOUR; self.results(i, "meta", 49); self.assertEqual(s.learning(i)["meta"], ["few", 1]); self.results(i, "meta", 50); self.assertEqual(s.learning(i)["meta"], ["done", 0])
        self.assertEqual(s.warns("una", i), {"meta": 50}); self.assertEqual(s.bid("una", i, {"how": "most"}, {"times": 1, "days": 7}), {k: [["often", "goal" if k != "microsoft" else "unknown"]] for k in ("meta", "google", "microsoft")})
        self.assertEqual(s.bid("una", i, {"how": "each", "n": 200}), ""); self.assertEqual(s.learning(i)["meta"], ["learning", 50])         # it starts again from here
        self.assertEqual(self.advert(i, "meta")["bid"], {"how": "each", "n": 200})

    # ---- 221
    def test_changes_that_start_learning_again_go_together_once_a_day(self):
        i, _, _ = self.go(["meta_feed"], bid={"how": "each", "n": 200}); s, m = self.x.steady, self.x.world["meta"]; self.now += HOUR; self.results(i, "meta", 5); asked = m.asked
        self.assertEqual(s.bid("una", i, {"how": "each", "n": 250}), ""); self.now += HOUR; self.assertEqual(s.bid("una", i, {"how": "each", "n": 300}), "")
        self.assertEqual(self.advert(i, "meta")["bid"]["n"], 200); self.assertEqual(m.asked, asked); self.assertEqual(s.waiting(i), {"meta": 1_000_000_000 + 24 * HOUR})
        self.now = 1_000_000_000 + 24 * HOUR - 1; self.assertEqual(s.run(), []); self.now += 1; self.assertEqual(s.run(), [i])
        self.assertEqual((self.advert(i, "meta")["bid"]["n"], m.asked - asked, s.waiting(i)), (300, 1, {}))                             # two changes, one request
        self.results(i, "meta", 9); self.assertEqual(s.learning(i)["meta"], ["learning", 46])                                             # 9 - 5 = 4 since then
        s.bid("una", i, {"how": "each", "n": 310}); self.assertEqual(self.advert(i, "meta")["bid"]["n"], 300); self.assertEqual(s.now("una", i), ""); self.assertEqual(self.advert(i, "meta")["bid"]["n"], 310); self.assertEqual(s.now("una", i), "nothing")

    def test_what_costs_less_or_leaves_a_place_never_waits(self):
        i, _, _ = self.go(["meta_feed"], bid={"how": "each", "n": 200}); s = self.x.steady; self.now += HOUR; self.results(i, "meta", 5)
        s.bid("una", i, {"how": "each", "n": 250}); self.assertTrue(s.waiting(i)); s.bid("una", i, {"how": "each", "n": 150}); self.assertEqual((self.advert(i, "meta")["bid"]["n"], s.waiting(i)), (150, {}))
        a = {"countries": ["RW", "KE"]}; row = {"kind": "city", "cc": "RW", "name": "Huye"}
        self.assertEqual([C.leaves(a, b) for b in ({"countries": ["RW"]}, {**a, "places_out": [row]}, {"countries": ["RW", "KE", "UG"]}, a)], [True, True, False, False])
        each = lambda n: {"bid": {"how": "each", "n": n}}; back = lambda n: {"bid": {"how": "back", "n": n}}; often = lambda n, d=7: {"often": {"times": n, "days": d}}  # noqa: E731
        self.assertEqual([C.cheaper(*x) for x in ((each(5), each(4)), (each(4), each(5)), (back(200), back(300)), (back(300), back(200)), ({}, each(9)), (each(9), {}), (often(3), often(2)), (often(2), often(3)), (often(2), {}), (often(7), often(1, 1)))], [True, False, True, False, True, False, True, False, False, False])
        s.bid("una", i, {"how": "each", "n": 250}); self.x.stop("una", i); self.assertEqual(self.there(i, "meta")["limit"], 0); self.assertEqual(s.run(), []); self.assertEqual(s.hold, {})

    def test_a_kept_audience_that_changes_waits_too(self):
        A = self.x.audiences; a = A.save("una", "Town", {"countries": ["RW"]}); i, bad, _ = self.x.campaign("una", {"name": "Bread", "goal": "visits", "total": 60_000, "start": 100, "end": 106, "groups": [{"formats": ["meta_feed"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}, "aud": a}]}, PHOTO, today=100)
        self.assertEqual(bad, []); self.now += HOUR; self.results(i, "meta", 5); self.assertEqual(A.change("una", a, {"countries": ["RW", "KE"]}, [i]), ""); self.assertEqual(self.advert(i, "meta")["who"]["countries"], ["RW"])
        self.assertEqual(A.change("una", a, {"countries": ["KE"]}, [i]), ""); self.assertEqual(self.advert(i, "meta")["who"]["countries"], ["KE"]); self.assertEqual(self.x.steady.waiting(i), {})

    def test_a_much_higher_budget_waits_and_a_lower_one_never(self):
        """$600 and 20 per cent: $720 goes at once, $720.01 waits; the business's own limit is looked at again when it goes."""
        i, _, _ = self.go(["meta_feed"]); s, c = self.x.steady, self.x.control; self.now += HOUR; self.results(i, "meta", 5)
        self.assertEqual(c.budget("una", i, 72_001), ""); self.assertEqual((self.x.camps[i]["whole"], self.there(i, "meta")["limit"], s.waiting(i)), (60_000, 60_000, {"budget": 1_000_000_000 + 24 * HOUR}))
        self.assertEqual(c.budget("una", i, 60_000), ""); self.assertEqual(s.waiting(i), {}); self.assertEqual(c.budget("una", i, 60_000), "same")
        self.assertEqual(c.budget("una", i, 72_000), ""); self.assertEqual(self.there(i, "meta")["limit"], 72_000); c.budget("una", i, 100_000); self.assertEqual(c.budget("una", i, 50_000), ""); self.assertEqual((self.there(i, "meta")["limit"], s.waiting(i)), (50_000, {}))
        c.budget("una", i, 90_000); self.x.orgs["m1"]["limit"] = 60_000 + 20_000; self.now += 24 * HOUR; s.run(); self.assertEqual(self.x.camps[i]["whole"], 50_000); self.assertEqual(self.x.camps[i]["notes"][-1], {"what": "budget_not_raised", "why": "ceiling"})
        self.x.orgs["m1"]["limit"] = None; c.budget("una", i, 90_000); s.run(); self.assertEqual(self.there(i, "meta")["limit"], 90_000)

    def test_a_platform_that_cannot_keep_to_the_new_bid_stops_only_after_a_yes(self):
        self.x.connect("una", "tiktok", "a-t"); i, bad, _ = self.go(["meta_feed", "tiktok_feed"], "sales", brief={**TALL, "files": [*PHOTO["files"], {"id": "v", "w": 1080, "h": 1920, "ms": 9_000}]}); self.assertEqual(bad, []); s = self.x.steady
        no = {"tiktok": [["bid_top", "platform"]]}; self.assertEqual(s.bid("una", i, {"how": "top", "n": 90}), no); self.assertNotIn("bid", self.advert(i, "meta")); self.assertEqual(self.x.camps[i].get("bid"), None)
        self.assertEqual(s.bid("una", i, {"how": "top", "n": 90}, yes=["tiktok"]), ""); self.assertEqual((self.there(i, "tiktok")["limit"], self.there(i, "meta")["limit"]), (0, 60_000)); self.assertEqual(s.bid("una", i, {"how": "top", "n": 90}), "same")
        self.x.control.roles["nia2"] = "maker"; self.p.ad_sales.team("nia2", "m1"); self.assertRaises(PermissionError, s.bid, "nia2", i, None); self.assertRaises(PermissionError, s.now, "nia", i)

    def test_the_hourly_run_sends_them(self):
        i, _, _ = self.go(["meta_feed"], bid={"how": "each", "n": 200}); self.now += HOUR; self.results(i, "meta", 5); self.x.steady.bid("una", i, {"how": "each", "n": 250}); self.now += 23 * HOUR
        r = next(r for r in self.tick() if r["automation"] == "ads-changes-together"); self.assertEqual(self.advert(i, "meta")["bid"]["n"], 250); self.assertEqual(r["campaigns"], [i])


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Steady, n, None)                                                        # the base's own tests run in their own file
