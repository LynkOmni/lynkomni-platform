"""The shop's own side of LynkMarket (section 7): its desk and its figures. Every figure is worked by hand beside it."""
import json, unittest
from core import market as M
from tests.test_market_care import Care, D, H, T0

DAY0 = T0 // D * D                                            # the start of the first day


class Desk(Care):
    def test_the_desk_says_what_waits_on_the_shop_and_never_who_bought(self):
        a = self.bought(upto="on_the_way", buyer="buyer-one"); self.k.order("buyer-two", self.m, [{"listing": self.oil, "qty_milli": 1000}], "pickup", "cash", 50000, "z", now=T0 + 5); done = self.bought(buyer="buyer-one")
        self.k.report("buyer-one", done, "damaged", [self.oil], "refund", "The bottle leaked.", T0 + H); self.k.ask_return("buyer-one", done, self.rice, T0 + H); self.k.review("buyer-one", done, self.oil, 2, "Leaks.", T0 + H)
        d = self.k.desk(self.m, T0 + H); self.assertEqual(d["waiting"], 3)                                                   # one new order, one problem, one return
        self.assertEqual([(o["step"], o["next"]) for o in d["orders"]], [("placed", ["accepted", "refused"]), ("on_the_way", ["hand_over", "failed"]), ("received", [])]); self.assertEqual(d["orders"][0]["answer_by"], T0 + 5 + H)
        p = d["problems"][0]; self.assertEqual((p["most"], p["items"], p["text"], p["answer_by"]), (50000, ["Oil"], "The bottle leaked.", T0 + 49 * H)); self.assertEqual(d["returns"][0]["next"], ["accepted", "refused"]); self.assertEqual(d["reviews"][0]["stars"], 2)
        self.k.offer(self.m, p["id"], "refund", 50000, T0 + 2 * H); self.assertEqual([(x["amount"], x["state"], x["by_hand"]) for x in self.k.desk(self.m)["owed"]], [(50000, "due", False)])
        self.assertNotIn("buyer-", json.dumps(self.k.desk(self.m))); self.assertNotIn(a, [None])
        with self.assertRaises(ValueError): self.k.desk("somebody-else")

    def test_the_platforms_clock_ends_an_order_the_shop_never_answered(self):
        o = self.k.order("b1", self.m, [{"listing": self.oil, "qty_milli": 1000}], "pickup", "cash", 50000, "q", now=T0)["order"]
        self.p.flow.tick("hourly", [self.m], T0 + 2 * H); self.assertEqual(self.k.orders[o]["step"], "placed"); self.p.flow.tick("minutely", [self.m], T0 + 60 * M.ORDERS["answer_minutes"]); self.assertEqual(self.k.orders[o]["step"], "lapsed")


class Figures(Care):
    def see(self, n, day, listing=None, who="v"): [self.k.saw(listing or self.rice, f"{who}{i}", DAY0 + day * D + 60) for i in range(n)]
    def row(self, day, listing=None): return next(r for r in self.k.figures(self.m, DAY0 + day * D + 90)["items"] if r["listing"] == (listing or self.rice))

    def test_a_visit_counts_once_a_day_and_its_mark_goes_with_the_day(self):
        self.see(8, 0); self.see(8, 0); self.assertEqual(self.row(0)["seen"], 8); self.see(3, 1); self.assertEqual(self.row(1)["seen"], 11)                          # 8 + 3
        self.assertNotIn("v0", json.dumps([str(k) for k in self.k.today])); self.k.tick(DAY0 + 2 * D); self.assertEqual(self.k.today, {}); self.assertEqual(self.row(2)["seen"], 11)

    def test_too_few_is_said_as_too_few(self):
        self.see(4, 0); r = self.row(0); self.assertEqual((r["seen"], r["seen_change"], r["per_hundred"]), (None, None, None)); self.see(5, 0); self.assertEqual(self.row(0)["seen"], 5)
        self.see(9, 0, self.oil); self.see(2, 28, self.oil); r = self.row(28, self.oil); self.assertEqual((r["seen"], r["seen_change"]), (None, None))                   # a change would give the 2 away

    def test_the_last_days_against_the_days_before(self):
        self.see(10, 0); self.see(13, 28); r = self.row(28); self.assertEqual((r["seen"], r["seen_change"]), (13, 30))                                                  # 13 against 10: 30 in a hundred more
        self.assertEqual(self.row(27)["seen"], 10); self.assertEqual(self.row(56)["seen_change"], -100)                                                                 # nobody now, 13 before

    def test_bought_is_what_was_not_given_up(self):
        self.see(40, 0)
        for i in range(3): self.bought(buyer=f"b{i}", upto="accepted")
        x = self.k.order("b9", self.m, [{"listing": self.rice, "qty_milli": 1000}], "pickup", "cash", 30000, "c", now=T0)["order"]; self.k.cancel("b9", x, T0)
        r = self.row(0); self.assertEqual((r["orders"], r["qty_milli"], r["money"], r["per_hundred"]), (3, 6000, 180000, 75))                                           # 3 x 2 x 300.00; 3 of 40 visits = 7.5 in a hundred
        self.assertEqual(self.k.figures(self.m, DAY0 + 90)["items"][0]["listing"], self.rice)                                                                            # rice 1,800.00 before oil 1,500.00

    def test_words_show_only_from_five_visits_and_never_a_contact(self):
        look = lambda q, n, day=0: [self.k.looked_for(q, [self.rice, self.oil], f"w{i}", DAY0 + day * D) for i in range(n)]
        look("Rice 5KG!", 4); f = self.k.figures(self.m, DAY0); self.assertEqual((f["words"], f["few_words"]), ([], True)); self.assertNotIn("rice", json.dumps(list(self.k.words.values())))
        look("rice 5kg", 1, 1); self.assertEqual(self.k.figures(self.m, DAY0 + D)["words"], [{"word": "rice 5kg", "visits": 5}])                                         # 4 + 1
        look("0788 123 456", 9); look("me@shop.example", 9); look("x" * 61, 9); self.assertEqual(len(self.k.figures(self.m, DAY0 + D)["words"]), 1)
        other = "m2"; self.p.business.create(other, "Other", "shop", "XX", "USD", now=T0); self.assertEqual(self.k.figures(other, DAY0 + D), {"days": 28, "standing": [{"kind": k, "n": None, "of": None} for k in ("late", "refused", "problem")], "items": [], "words": [], "few_words": False, "add_words": []})
        self.assertEqual(self.k.figures(self.m, DAY0 + 29 * D)["words"], [])                                                                                             # 28 days later it is gone

    def test_help_with_an_item_comes_from_its_own_facts_and_changes_nothing(self):
        kinds = lambda day=0, listing=None: [c["kind"] for c in self.row(day, listing)["coach"]]
        before = json.dumps(self.k.listings[self.rice], default=str); self.assertIn("no_picture", kinds()); self.assertLessEqual(len(kinds()), M.COACH["most"])
        for b in ("b1", "b2", "b3"): self.k.report(b, self.bought(buyer=b), "damaged", [self.oil], "refund", "Leaks.", T0 + H)
        self.assertEqual(self.row(0, self.oil)["coach"][0], {"kind": "problem", "what": "damaged", "n": 3}); self.assertNotIn("problem", kinds()); self.assertNotIn("problem", kinds(40, self.oil))   # 28 days later it is past
        o = self.bought(buyer="b1"); self.k.report("b1", o, "wrong_item", [self.rice], "refund", "", T0 + H); self.assertNotIn("problem", kinds())                          # one buyer is not a pattern
        [self.k.looked_for("basmati", [self.rice], f"w{i}", DAY0) for i in range(5)]; self.assertEqual(self.k.figures(self.m, DAY0)["add_words"], ["basmati"])
        self.k.put(self.m, "Rice", "pantry", 30000, on_hand_milli=0, listing=self.rice, now=T0); self.assertEqual(kinds()[0], "out_of_stock"); self.k.take_down(self.m, self.rice); self.assertEqual(kinds(), [])
        self.assertEqual(json.loads(before)["price"], 30000)

    def test_a_price_that_moved_and_the_stars_of_these_days(self):
        self.k.put(self.m, "Rice", "pantry", 33000, on_hand_milli=9000, listing=self.rice, now=T0 + D); r = self.row(1); self.assertEqual((r["price"], r["price_was"]), (33000, 30000)); self.assertIsNone(self.row(40)["price_was"])
        for i, n in enumerate((5, 4, 4, 3, 5)): self.k.review(f"b{i}", self.bought(buyer=f"b{i}", total=81500, items=[{"listing": self.oil, "qty_milli": 1000}, {"listing": self.stew, "qty_milli": 3000}]), self.oil, n, now=T0 + 1); q = self.row(0, self.oil); self.assertEqual(q["stars"], None if i < 4 else 42)   # 21 / 5 = 4.2
        self.assertEqual(q["reviews"], 5)


for c in (Desk, Figures):
    for n in dir(Care):
        if n.startswith("test_"): setattr(c, n, None)          # the rules of Care run once, in their own file

del Care, c
if __name__ == "__main__": unittest.main()
