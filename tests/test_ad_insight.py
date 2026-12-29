"""What is left, why it changed, and the way from seen to ordered (LynkAds; build section 12). Worked by hand."""
import unittest

from core import ad_insight as N
from tests.test_ad_automations import T0, World as Base

D = T0 // 86400


class Sums(unittest.TestCase):
    def test_the_most_sales_is_not_the_most_left(self):
        o = lambda by, v, g, d=300, f=100, t=0, s="confirmed": {"by": by, "state": s, "value": v, "goods": g, "delivery": d, "fees": f, "tax": t}  # noqa: E731
        # A sells $100 of goods that cost $80, B $60 that cost $20; both adverts cost $10
        rows = N.left([o("a", 5000, 4000), o("a", 5000, 4000), o("b", 6000, 2000), o("b", 6000, 2000, s="returned"), o("", 9999, 0)], {"a": 1000, "b": 1000})
        self.assertEqual(rows, {"a": [2, 10_000, 8_800, 200, 0], "b": [1, 6_000, 2_800, 2_200, 0]}); self.assertEqual(N.best(rows), ["b", "a"])      # the returned one still cost its $4 of delivery and fees
        self.assertEqual(N.left([o("a", 5000, None)], {"a": 0})["a"], [1, 5000, 400, 4600, 1])

    def test_money_or_price(self):
        # $100 brought 50; $200 now bring 80: at the old price 100, so 50 more by money and 20 fewer because a result got dearer
        w = N.why({"meta": [10_000, 50]}, {"meta": [20_000, 80]}); self.assertEqual(w, {"change": 30, "money": 50, "price": -20, "top": "meta"}); self.assertEqual(N.says(w, 50), [["money", 50], ["price", -20]])
        self.assertEqual(N.why({}, {"x": [500, 7]}), {"change": 7, "money": 7, "price": 0, "top": "x"}); self.assertEqual(N.says(N.why({"x": [1000, 100]}, {"x": [1010, 101]}), 100), [])
        self.assertEqual(N.of_ten_thousand(1, 3), 3333); self.assertIsNone(N.of_ten_thousand(1, 0)); self.assertEqual(N.path({"a": {"seen": 9, "clicks": 2}, "b": {"seen": None, "clicks": 1}}), (9, 3, ["b"]))


class World(Base):
    def test_by_campaign_from_the_shops_own_orders(self):
        x = self.x; c = f"{self.i}.google"; x.order("m1", "o1", c, money={"value": 5000, "goods": 2000}); self.assertEqual(x.left("una")[0][1:], [1, 5000, 2000, 3000, 1])
        x.order("m1", "o1", c, money={"delivery": 300, "fees": 100, "tax": 0}); self.assertEqual(x.left("una")[0][1:], [1, 5000, 2400, 2600, 0]); x.order("m1", "o1", c, "returned"); self.assertEqual(x.left("una")[0][1:], [0, 0, 400, -400, 0])
        with self.assertRaises(ValueError): x.order("m1", "o2", c, money={"value": 1.5})
        with self.assertRaises(ValueError): x.order("m1", "o2", c, money={"name": 5})

    def test_why_and_the_way(self):
        g = next(iter(self.x.world["google"].camps.values()))
        for d, (s, n) in enumerate([(100, 5), (200, 10), (400, 18), (600, 26)]): g.update(spent=s, results=n); self.x.day(self.i, D + d)
        w = self.x.why("una", D + 2, D + 3); self.assertEqual((w["change"], w["money"], w["price"]), (6, 10, -4))                     # $2 brought 10, $4 brought 16
        g.update(seen=1000, clicks=40); self.x.look(self.i); self.x.order("m1", "o1", f"{self.i}.google"); self.assertEqual(self.x.path("una", self.i), [1000, 40, 1, ["microsoft"]])


if __name__ == "__main__": unittest.main()
