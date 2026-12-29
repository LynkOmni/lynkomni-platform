"""LynkSaver on LynkOmni's own other prices (SAVER everywhere, part 3). Every expected figure is worked by hand beside it."""
import random, unittest

from core import saver_own as W


class Own(unittest.TestCase):
    def test_everything_is_closed_until_its_price_check(self):
        self.assertEqual([k for k in W.OWN if W.is_open(k)], ["plans"]); self.assertTrue(all(v.get("waits") for k, v in W.OWN.items() if not v["open"]))
        r = W.several("dev_apis", [{"id": x, "price": 1000} for x in "abc"]); self.assertEqual((r["pay"], r["open"]), (3000, False)); self.assertEqual(W.extra_units(60, 100)["pay"], 6000)
        with self.assertRaises(ValueError): W.several("plans", [])

    def test_ad_places_never_touch_outside_money_or_the_floor(self):
        """Three own places at 100.00: 10% off = 270.00; the outside platform's 500.00 is paid in full. With a floor of 95.00 each the
        highest way of counting is one at its full price and two at the floor: 100.00 + 95.00 + 95.00 = 290.00."""
        own = [{"id": x, "price": 10000} for x in "abc"]; r = W.several("ads_places", own + [{"id": "outside", "price": 50000, "own": False}], practice=True); self.assertEqual((r["pay"], r["count"]), (77000, 3))
        self.assertEqual(W.several("ads_places", [{**x, "floor": 9500} for x in own], practice=True)["pay"], 29000)

    def test_the_bigger_discount_wins_on_apis(self):
        """20% of the Business plan is more than 10% for three: 3 x 8.00 = 24.00."""
        self.assertEqual(W.several("dev_apis", [{"id": x, "price": 1000, "deal": 2000} for x in "abc"], practice=True)["pay"], 2400)

    def test_extra_units_and_the_next_plan(self):
        """60 at 1.00: 9 in full, 15 at 5% off, 25 at 10% off, 11 at 15% off = 9 + 14.25 + 22.50 + 9.35 = 55.10. The next plan costs 57.00 more: never below it."""
        self.assertEqual(W.extra_units(60, 100, practice=True)["pay"], 5510); self.assertEqual(W.extra_units(60, 100, 5700, practice=True)["pay"], 5700); self.assertEqual(W.extra_units(60, 100, 9000, practice=True)["pay"], 5510); self.assertEqual(W.extra_units(9, 100, practice=True)["saved"], 0)

    def test_featured_jobs(self):
        """Five at 5.00: 10% off = 22.50; two: nothing."""
        self.assertEqual([W.several("jobs_featured", [{"id": str(i), "price": 500} for i in range(n)], practice=True)["pay"] for n in (2, 5)], [1000, 2250])

    def test_one_more_never_makes_all_cheaper(self):
        r = random.Random(7)
        for _ in range(4000):
            e, a = r.randrange(1, 9000), None; last = 0
            for n in range(0, 70, r.randrange(1, 7)): p = W.extra_units(n, e, a, practice=True); self.assertGreaterEqual(p["pay"], last); self.assertLessEqual(p["pay"], p["normal"]); last = p["pay"]


if __name__ == "__main__": unittest.main()
