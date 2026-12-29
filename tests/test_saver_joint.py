"""Offers several shops make together (SAVER everywhere, part 5). Every figure is worked by hand beside it."""
import unittest
from unittest import mock

from core import saver_areas, saver_tool as R
from services.platform import Platform

AREA, D1, D40 = "lynkcheckout.basket", "2027-01-01", "2027-02-15"


class Joint(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.j, self.t = self.p.saver_joint, self.p.saver_tool
        for m, land in (("bread", "US"), ("fruit", "US"), ("books", "US"), ("dubai", "AE")): self.p.register(m, land); self.p.shared.set_role(m, "ana", "manager", "boss"); self.p.shared.set_role(m, "cy", "staff", "boss")
        q = mock.patch.dict(saver_areas.REGISTER["law_checked"], {"US": [AREA], "AE": [AREA]}); q.start(); self.addCleanup(q.stop)
        self.tiers = {m: "max" for m in ("bread", "fruit", "books", "dubai")}; self.t.tier = lambda m, a: self.tiers[m]

    def offer(self, shops=("fruit",), steps=((2, 500), (3, 1000))): return self.j.propose("bread", "ana", "Kivu Street", AREA, steps, shops, D1)
    def yes(self, id_, *shops, day=D1): return [self.j.answer(m, "ana", id_, True, 50, day) for m in shops]   # Max pays 0.5%

    def basket(self): return {"bread": [{"id": "a", "price": 3000}, {"id": "b", "price": 2000}], "fruit": [{"id": "a", "price": 1000}]}

    def test_every_shop_says_its_own_yes(self):
        id_ = self.offer()["offer"]; self.assertIsNone(self.j.quote(id_, self.basket(), D1))
        self.assertEqual(self.yes(id_, "bread"), [""]); self.assertFalse(self.j.on(id_)); self.assertIsNone(self.j.quote(id_, self.basket(), D1))
        self.assertEqual((self.j.answer("fruit", "cy", id_, True, 50, D1), self.j.answer("fruit", "ana", id_, True, 40, D1), self.j.answer("books", "ana", id_, True, 50, D1)), ("not_allowed", "see_cut", "no_such_offer"))
        self.yes(id_, "fruit"); self.assertTrue(self.j.on(id_)); self.j.answer("bread", "ana", id_, False, 0, D1); self.assertIsNone(self.j.quote(id_, self.basket(), D1))

    def test_who_may_not_make_one(self):
        self.tiers["bread"] = "pro"; self.assertEqual(self.offer()["why"], ["plan_joint"]); self.tiers["bread"] = "max"
        self.assertEqual((self.offer(("dubai",))["why"], self.offer(())["why"]), (["other_currency"], ["two_shops"]))
        id_ = self.offer()["offer"]; self.tiers["fruit"] = "plus"; self.assertEqual(self.j.answer("fruit", "ana", id_, True, 50, D1), "plan_joint")

    def test_each_shop_gives_on_its_own_part_only(self):
        id_ = self.offer()["offer"]; self.yes(id_, "bread", "fruit")
        q = self.j.quote(id_, self.basket(), D40)                              # three things: 60.00 less 10% = 54.00
        a, b = q["parts"]["bread"], q["parts"]["fruit"]
        self.assertEqual((q["count"], q["pay"], q["percent"], a["pay"], b["pay"]), (3, 5400, 10, 4500, 900))
        self.assertEqual((a["cut"], b["cut"]), (9, 4))                        # 0.5% of 18.00 without the dearest thing (30.00), and 0.5% of 9.00 rounded down
        self.assertEqual(sum(x["cut"] for x in self.j.quote(id_, self.basket(), D1)["parts"].values()), 0)   # the first 30 days
        self.assertIsNone(self.j.quote(id_, {"bread": self.basket()["bread"]}, D40)); self.assertEqual(sorted(self.j.quote(id_, {**self.basket(), "books": [{"id": "z", "price": 900}]}, D40)["parts"]), ["bread", "fruit"])

    def test_a_sale_counts_once_and_a_shop_sees_only_its_own(self):
        id_ = self.offer()["offer"]; self.yes(id_, "bread", "fruit"); q = self.j.quote(id_, self.basket(), D40)
        for _ in range(2): self.j.sold("s1", self.basket(), q, D40, True)
        me = self.j.look("fruit", "ana")[0]; self.assertEqual((me["sales"], me["given"], me["share"]), (1, 100, 4)); self.assertEqual(self.j.look("fruit", "cy"), [])
        self.assertEqual([x["amount"] for _, x in self.p.seller_bill.l.items() if x["seller"] == "bread"], [9]); self.assertNotIn("fruit", str(self.p.c.store.of("bread", "SaverGiven")))

    def test_what_comes_back_is_the_shop_s_own_matter(self):
        id_ = self.offer()["offer"]; self.yes(id_, "bread", "fruit"); q = self.j.quote(id_, self.basket(), D40); self.j.sold("s1", self.basket(), q, D40, False)
        r = self.j.give_back(id_, "s1", "bread", ["b"], D40)                  # two things left, 5%: bread keeps 28.50 of its 45.00
        self.assertEqual((r["refund"], r["pay"]), (1650, 2850)); self.assertEqual(self.j.look("fruit", "ana")[0]["given"], 100)
        r = self.j.give_back(id_, "s1", "bread", ["a"], D40); self.assertEqual((r["refund"], r["pay"]), (2850, 0)); self.assertEqual(self.j.look("bread", "ana")[0]["share"], 0)
        with self.assertRaises(ValueError): self.j.give_back(id_, "s1", "bread", ["a"], D40)

    def test_never_below_a_shop_s_own_cost(self):
        id_ = self.offer()["offer"]; self.yes(id_, "bread", "fruit"); b = self.basket(); b["fruit"][0]["cost"] = 990
        self.assertGreaterEqual(self.j.quote(id_, b, D40)["parts"]["fruit"]["pay"] - self.j.quote(id_, b, D40)["parts"]["fruit"]["cut"], 990)


if __name__ == "__main__": unittest.main()
