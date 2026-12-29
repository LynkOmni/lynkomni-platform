"""An offer two shops make together, in one LynkMarket basket (SAVER everywhere, part 5). Every figure is worked by hand beside it."""
import os, unittest, uuid
from unittest import mock

from core import saver_areas

T0, AREA = 1_800_000_000, "market.basket"


class Joint(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.j, self.t = self.p.market, self.p.saver_joint, self.p.saver_tool; self.t.tier = lambda m, a: "max"; self.m, self.n = str(uuid.uuid4()), str(uuid.uuid4())
        for x in (self.m, self.n):
            self.p.business.create(x, "Shop", "shop", "XX", "USD", now=T0); self.p.shared.set_role(x, "ana", "manager", "boss"); self.k.set_shop(x, returns={"days": 14, "who_pays": "buyer"})
        q = mock.patch.dict(saver_areas.REGISTER["law_checked"], {self.p.c.profile(self.m)["country"]: [AREA]}); q.start(); self.addCleanup(q.stop)
        self.a, self.b = (self.k.put(self.m, n, "pantry", p, on_hand_milli=9000, now=T0) for n, p in (("Rice", 3000), ("Oil", 2000))); self.c = self.k.put(self.n, "Fruit", "pantry", 1000, on_hand_milli=9000, now=T0)
        day = self.t.day(self.m, T0 - 40 * 86400); self.o = self.j.propose(self.m, "ana", "Kivu Street", AREA, [[2, 500], [3, 1000]], [self.n], day)["offer"]
        for x in (self.m, self.n): self.assertEqual(self.j.answer(x, "ana", self.o, True, 50, day), "")

    def basket(self, *ids): return {"items": [{"listing": x, "qty_milli": 1000} for x in ids], "way": "pickup"}
    def shops(self): return {self.m: self.basket(self.a, self.b), self.n: self.basket(self.c)}
    def done(self, m, o, t=T0):
        for x in ("accepted", "ready"): self.k.shop_moves(m, o, x, now=t)
        self.assertTrue(self.k.hand_over(m, o, self.k.hand_code("b1", o), now=t)["ok"])

    def test_both_shops_give_their_own_part_and_a_return_is_one_shop_s_matter(self):
        q = self.k.together(self.shops(), T0); self.assertEqual((q["shops"][self.m]["total"], q["shops"][self.n]["total"], q["saver"]["count"], q["saver"]["percent"]), (4500, 900, 3, 10))   # 60.00 less 10%
        self.assertEqual(self.k.order_together("b1", self.shops(), "cash", {self.m: 5000, self.n: 1000}, "t1", T0)["refused"], "price_changed"); self.assertEqual(self.k.orders, {})
        r = self.k.order_together("b1", self.shops(), "cash", {self.m: 4500, self.n: 900}, "t1", T0)["orders"]; again = self.k.order_together("b1", self.shops(), "cash", {self.m: 4500, self.n: 900}, "t1", T0)["orders"]
        self.assertEqual([r[m]["order"] for m in r], [again[m]["order"] for m in r]); self.assertEqual(len(self.k.orders), 2)
        self.assertEqual([x["amount"] for _, x in self.p.seller_bill.l.items() if x["seller"] == self.m], [9])     # 0.5% of 18.00: the dearest thing (30.00) is left out
        self.assertNotIn(self.c, str(self.p.c.store.of(self.m, "SaverGiven", "MarketOrderPlaced"))); o = r[self.m]["order"]; self.done(self.m, o)
        i = self.k.ask_return("b1", o, self.b, T0)
        for to in ("accepted", "back"): self.k.move_return(self.m, i, to, now=T0)
        back = [x["amount"] for x in self.k.backs.values()]; self.assertEqual(back, [1650])   # 45.00 was paid; rice with one other thing at 5% off is 28.50
        self.assertEqual(self.j.look(self.n, "ana")[0]["given"], 100)        # the other shop keeps what it was paid

    def test_one_shop_alone_or_without_its_yes_pays_its_own_price(self):
        self.assertIsNone(self.k.together({self.m: self.basket(self.a, self.b)}, T0)["saver"]); self.j.answer(self.n, "ana", self.o, False, 0, "2027-01-01")
        q = self.k.together(self.shops(), T0); self.assertEqual((q["saver"], q["shops"][self.m]["total"], q["shops"][self.n]["total"]), (None, 5000, 1000))


if __name__ == "__main__": unittest.main()
