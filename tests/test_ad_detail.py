"""Results by age, gender, device and hour, how far a video was watched, how a platform judges an ad, the days a sale counts, and bidding for profit (ADS
piece 7; improvements 179 to 182 and 222; task ADS-47). Every expected figure is worked by hand."""
from core import ad_choices as C, ad_detail as D
from tests.test_ad_steady import HOUR, Steady as Base

SALE = {"value": 4_000, "goods": 1_800, "delivery": 300, "fees": 100, "tax": 200}                                                          # leaves $16.00
DEAR = {**SALE, "goods": 2_600}                                                                                                            # leaves $8.00


class Detail(Base):
    def setUp(self): super().setUp(); self.d = self.x.detail; self.no = 0
    def sell(self, i, k, n, money=SALE, state="confirmed", say=True):
        for _ in range(n): self.no += 1; self.x.order("m1", f"s{self.no}", f"{i}.{k}", state, money)
        if say: self.there(i, k)["results"] += n; self.there(i, k)["claimed"] += n

    # ---- 179
    def test_parts_add_up_and_nothing_is_worked_out_in_a_platforms_place(self):
        """$100.00 and 40 results are $2.50 each; women $30.00 for 20 = $1.50, men $60.00 for 9 = $6.67, more than twice; $10.00 and 11 are nowhere."""
        self.assertEqual(D.parts("gender", {"women": [3_000, 20], "men": [6_000, 9], "martians": [500, 1]}, 10_000, 40), {"rows": [["men", 6_000, 9, 667, True], ["women", 3_000, 20, 150, False]], "rest": [1_000, 11]})
        x = D.parts("age", {"18-24": [900, 3], "65+": [100, 0], "17": [5, 5]}, 1_000, 3); self.assertEqual(x, {"rows": [["18-24", 900, "few", None, False], ["65+", 100, 0, None, False]], "rest": [0, None]})     # three people of one age are not shown, and cannot be worked out
        x = D.parts("hour", {"9": [2_600, 0], "10": [100, None], "25": [1, 1]}, 5_000, 20); self.assertEqual(x["rows"], [["9", 2_600, 0, None, True], ["10", 100, None, None, False]]); self.assertEqual(x["rest"], [2_300, None])       # ten times $2.50 spent and nothing came
    def test_the_page_gets_what_each_platform_says_and_its_last_word_when_it_is_down(self):
        i, _, _ = self.go(["meta_feed", "google_search"], "sales"); m, g = self.x.world["meta"], self.x.world["google"]; self.there(i, "meta").update(spent=2_000, results=10, claimed=10, seen=499)
        m.more = lambda ref: {"device": {"phone": [1_500, 9], "tv": [500, 1]}, "video": [1_000, 600, 400, 350, 300], "judged": {"fit": 2, "pull": 1}}; self.x.look(i); r = self.d.says("una", i)
        self.assertEqual(r["meta"]["device"], {"rows": [["phone", 1_500, 9, 167, False], ["tv", 500, 1, 500, True]], "rest": [0, 0]}); self.assertEqual(r["meta"]["video"], {"of": [10_000, 6_000, 4_000, 3_500, 3_000], "left": 0})
        self.assertEqual((r["meta"]["judged"], r["meta"]["counts"], r["google"]), ("few", [7, 1], {"late": False, "counts": [30, 1], "asked": None}))
        self.there(i, "meta")["seen"] = 500; self.x.look(i); m.down = True; r = self.d.says("una", i)["meta"]; self.assertTrue(r["late"]); self.assertEqual((r["judged"], r["device"]["rows"][0][1]), ([["pull", 1], ["fit", 2]], 1_500))
        self.assertNotIn("lynkomni", self.d.says("una", i)); self.assertRaises(PermissionError, self.d.says, "nia", i)

    # ---- 180 and 181
    def test_a_video_that_cannot_be_is_not_shown(self):
        self.assertEqual(D.video([3, 2, 2, 1, 0]), {"of": [10_000, 6_667, 6_667, 3_333, 0], "left": 0}); self.assertEqual(D.video([100, 90, 40, 39, 39])["left"], 1); self.assertIsNone(D.video([5, 5, 5, 5, 5])["left"])
        for bad in (None, [], [0, 0, 0, 0, 0], [10, 5, 6, 1, 1], [10, 5]): self.assertIsNone(D.video(bad))
        self.assertIsNone(D.judged("tiktok", {"fit": 1}, 9_999)); self.assertEqual(D.judged("google", {"page": 1, "fit": 3, "pull": 9}, None), [["page", 1], ["fit", 3]]); self.assertIsNone(D.judged("meta", {}, 900))

    # ---- 182
    def test_other_days_count_from_now_on_and_no_old_report_changes(self):
        """Facebook knows of ten sales: six within 7 days of a click, two after 8 to 28 days, two only seen the same day. 7 and 1: eight. 28 and 0: eight others. 1 and 0: two."""
        i, _, _ = self.go(["meta_feed"], "sales"); m, ref = self.x.world["meta"], self.x.camps[i]["refs"]["meta"]; m.sells(ref, [[0, None], [1, None], [2, 0], [3, None], [6, None], [7, None], [8, None], [28, None], [None, 0], [None, 1]]); self.there(i, "meta")["spent"] = 1_000
        self.x.day(i, 100); before = self.x.results("una", 100, 100); self.assertEqual(before["total"], [1_000, 8, 125])
        self.assertEqual(self.d.count("una", i, "meta", 1, 0, 101), ""); self.assertEqual(self.there(i, "meta")["results"], 2); self.x.day(i, 101); self.assertEqual(self.x.results("una", 100, 100), before); self.assertEqual(self.x.results("una", 101, 101)["total"][1], 0)
        m.sells(ref, [[0, None], [5, None]]); self.x.day(i, 102); self.assertEqual(self.x.results("una", 102, 102)["total"][1], 1); self.assertEqual(self.x.results("una", 100, 102)["total"][1], 9)       # of two new sales one came within a day
        self.assertEqual(self.d.count("una", i, "meta", 28, 0, 103), ""); self.x.day(i, 103); self.assertEqual(self.x.results("una", 100, 103)["total"][1], 9); self.assertEqual(self.x.camps[i]["notes"], [])     # nothing is called a correction
        self.assertEqual([self.d.counted("una", *d)["meta"] for d in ((90, 100), (100, 102), (101, 101), (103, 120), (90, 103))], [[[7, 1]], [[7, 1], [1, 0]], [[1, 0]], [[28, 0]], [[7, 1], [1, 0], [28, 0]]])
        self.assertEqual(self.d.count("una", i, "meta", 28, 0), "same"); self.assertRaises(ValueError, self.d.count, "una", i, "meta", 14, 0); self.assertRaises(ValueError, self.d.count, "una", i, "meta", 7, 7); self.assertEqual(self.x.control.undo("una", self.x.control.history("una", i)[0]["n"]), "never")
    def test_a_lost_answer_never_mixes_two_ways_of_counting(self):
        i, _, _ = self.go(["meta_feed", "google_search"], "sales"); m, ref = self.x.world["meta"], self.x.camps[i]["refs"]["meta"]; m.sells(ref, [[0, None], [5, None], [20, None]]); self.x.day(i, 100); m.lose_answers = 1
        self.assertEqual(self.d.count("una", i, "meta", 1, 0, 101), "waits"); self.assertEqual(self.there(i, "meta")["results"], 1)                                  # it did the work and the answer got lost: its new figure is not taken for a loss
        self.assertEqual((self.x.camps[i]["seen"]["meta"]["results"], self.x.camps[i]["seen"]["meta"]["late"]), (2, True)); self.assertEqual(self.d.says("una", i)["meta"]["asked"], [1, 0])
        self.x.day(i, 101); self.assertEqual((self.x.camps[i]["seen"]["meta"]["results"], self.d.days(i, "meta"), self.x.camps[i]["notes"]), (2, [1, 0], []))
        self.assertEqual(self.d.alike("una", i, 102), {"meta": "", "google": ""}); self.assertEqual((self.d.days(i, "meta"), self.d.days(i, "google"), self.d.alike("una", i)), ([7, 1], [7, 1], {}))
        self.x.control.roles["nia2"] = "maker"; self.p.ad_sales.team("nia2", "m1"); self.assertRaises(PermissionError, self.d.count, "nia2", i, "meta", 7, 1)

    # ---- 222
    def test_what_a_sale_leaves_and_what_the_ad_may_have_of_it(self):
        o = lambda n, m=SALE, s="confirmed": [{"state": s, **m}] * n  # noqa: E731
        self.assertIsNone(D.margin(o(9))); self.assertEqual(D.margin(o(10)), [16_000, 10]); self.assertEqual(D.margin([*o(20, DEAR), *o(50)]), [16_000, 20]); self.assertEqual(D.margin([*o(5, {**SALE, "tax": None}), *o(10)]), [16_000, 10])
        self.assertEqual(D.margin([*o(2, s="returned"), *o(10)]), [15_200, 10])                                                                # two came back: $4.00 of delivery and fees each were still paid
        self.assertEqual([D.aim(*a) for a in (([32_000, 20], 50, 20, 20), ([32_000, 20], 50, 10, 20), ([32_000, 20], 50, 4, 9), ([32_000, 20], 100, 30, 20), ([32_000, 20], 50, 0, 12), ([-1, 20], 50, 9, 9), (None, 50, 9, 9))], [800, 400, 800, 1_600, 1, 0, None])
        self.assertEqual([D.moves(*a) for a in ((None, 5), (100, 110), (100, 111), (100, 89), (100, 90), (100, 100), (None, None))], [True, False, True, True, False, False, False])
        self.assertEqual(C.money_wrong({"goal": "sales", "bid": {"how": "profit", "n": 100}}, 9_999), []); self.assertEqual([C.money_wrong({"goal": g, "bid": {"how": "profit", "n": n}}, 9_999) for g, n in (("sales", 0), ("sales", 101), ("visits", 50))], [["bid"]] * 3)
    def test_it_starts_without_a_target_and_gets_one_when_enough_was_sold(self):
        i, bad, _ = self.go(["meta_feed"], "sales", bid={"how": "profit", "n": 50}); self.assertEqual(bad, []); self.assertNotIn("bid", self.advert(i, "meta")); self.sell(i, "meta", 9); self.x.day(i, 100); self.assertNotIn("bid", self.advert(i, "meta"))
        self.assertEqual(self.d.aim("una", i), {"left": None, "sales": 0, "aims": {}}); self.sell(i, "meta", 1); self.x.day(i, 101); self.assertEqual(self.advert(i, "meta")["bid"], {"how": "each", "n": 800}); self.assertEqual(self.d.aim("una", i), {"left": 1_600, "sales": 10, "aims": {"meta": 800}})
        j, _, _ = self.go(["meta_feed"], "sales", bid={"how": "profit", "n": 25}); self.assertEqual(self.there(j, "meta")["sent"][0]["bid"]["n"], 400)                    # a new ad of the same shop learns from the others at once
        self.assertEqual(self.x.steady.bid("una", i, {"how": "profit", "n": 40}), ""); self.assertEqual(self.advert(i, "meta")["bid"]["n"], 640); self.x.steady.bid("una", i); self.x.steady.now("una", i); self.assertNotIn("bid", self.advert(i, "meta")); self.assertEqual(self.d.aim("una", i)["aims"], {})
        self.assertRaises(ValueError, self.x.steady.bid, "una", self.go(["meta_feed"])[0], {"how": "profit", "n": 50})
    def test_an_ad_whose_sales_leave_nothing_rests_and_the_owner_may_let_it_run(self):
        i, _, _ = self.go(["meta_feed"], "sales", bid={"how": "profit", "n": 50}); self.sell(i, "meta", 20, {**SALE, "goods": 3_400}); self.x.day(i, 100); self.assertEqual((self.x.camps[i]["why"], self.there(i, "meta")["limit"]), (["no_profit"], self.there(i, "meta")["spent"]))
        for n in range(1, 21): self.x.order("m1", f"s{n}", f"{i}.meta", money={"goods": 1_800})                                                       # the costs are put right in the books
        self.x.day(i, 101); self.assertEqual((self.x.camps[i]["why"], self.advert(i, "meta")["bid"]["n"]), ([], 800)); self.sell(i, "meta", 20, {**SALE, "goods": 3_400}); self.x.day(i, 102); self.assertEqual(self.x.run_anyway("una", i, "no_profit"), ""); self.x.day(i, 103); self.assertEqual(self.x.camps[i]["why"], [])
    def test_the_hourly_run_follows_costs_put_right_in_the_books(self):
        i, _, _ = self.go(["meta_feed"], "sales", bid={"how": "profit", "n": 50}); self.sell(i, "meta", 20); run = lambda at: [r for r in self.tick(at=at) if r["automation"] == "ads-profit-target"]  # noqa: E731
        r = run(1_800_000_000)[0]; self.assertEqual(r["campaigns"], [{"campaign": i, "targets": {"meta": 800}, "rests": False}]); self.assertEqual(self.advert(i, "meta")["bid"]["n"], 800); self.assertEqual(run(1_800_003_600), [])
        for n in range(1, 21): self.x.order("m1", f"s{n}", f"{i}.meta", money={"goods": 3_400})
        self.assertEqual(run(1_800_007_200)[0]["campaigns"], [{"campaign": i, "targets": {}, "rests": True}]); self.assertEqual(run(1_800_010_800), [])
    def test_ads_47_the_target_follows_the_costs_and_the_budget_holds(self):
        """ADS-47. $2,000.00 for 30 days at Facebook and Google. A sale leaves $16.00, half of it is for the ad: $8.00. From day 11 the goods cost $8.00 more: a
        sale leaves $8.00, so the target goes to $4.00 as the latest 20 sales become the new ones. Google says two sales for each one that came: half
        of it there. Each day a platform sells as many as its target allows for its day's money."""
        i, bad, _ = self.go(["meta_feed", "google_search"], "sales", total=200_000, bid={"how": "profit", "n": 50}); self.assertEqual(bad, []); c, seen = self.x.camps[i], {}
        for day in range(100, 130):
            self.now += 24 * HOUR
            for k in ("meta", "google"):
                t = self.there(i, k); a = t["sent"][0].get("bid", {}).get("n", 800); n = 3_000 // (a * (1 if k == "meta" else 2)); t["spent"] = min(t["limit"], t["spent"] + 3_000)
                self.sell(i, k, n, SALE if day < 110 else DEAR, say=False); t["results"] += n * (1 if k == "meta" else 2); t["claimed"] = t["results"]
            self.x.day(i, day); self.x.steady.run(); seen[day] = {k: self.advert(i, k).get("bid", {}).get("n") for k in ("meta", "google")}
            self.assertLessEqual(sum(self.there(i, k)["limit"] for k in ("meta", "google")), 200_000); self.assertLessEqual(sum(self.there(i, k)["spent"] for k in ("meta", "google")), 200_000)
        self.assertEqual((seen[109], seen[129]), ({"meta": 800, "google": 400}, {"meta": 400, "google": 200}))
        low = [seen[d]["meta"] for d in range(109, 130)]; self.assertEqual(low, sorted(low, reverse=True)); self.assertLessEqual(next(d for d in seen if seen[d]["meta"] == 400), 115)                   # only downwards, and there within five days
        self.assertEqual(c["whole"], 200_000)


for n in [n for n in dir(Base) if n.startswith("test_")]:
    if n not in Detail.__dict__: setattr(Detail, n, None)
