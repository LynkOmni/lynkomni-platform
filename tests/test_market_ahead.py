"""Ordering an item before it is on sale on LynkMarket (services/market_ahead.py)."""
import os
import unittest
import uuid

T0, D = 1_800_000_000, 86400


class Ahead(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.a = self.p.market, self.p.market_ahead; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0); self.n = 0
        self.tea = self.k.put(self.m, "Tea", "pantry", 1000, on_hand_milli=3000, now=T0); self.day = self.a._today(self.m, T0); self.a.set_day(self.m, self.tea, self.day + 5, now=T0)

    def buy(self, who, total, q=1, now=T0): self.n += 1; return self.k.order(who, self.m, [{"listing": self.tea, "qty_milli": q * 1000}], "pickup", "cash", total, f"k{self.n}", now=now)

    def test_it_cannot_be_bought_before_the_day_only_ordered_ahead(self):
        self.assertEqual(self.buy("ana", 1000), {"refused": "not_yet", "day": self.day + 5, "listing": self.tea}); self.assertEqual(self.a.order("ana", self.tea, 1000, 900, now=T0)["refused"], "price_changed")
        i = self.a.order("ana", self.tea, 1000, 1000, now=T0)["id"]; self.assertEqual(self.a.order("ana", self.tea, 2000, 1000, now=T0)["id"], i); self.assertEqual(self.a.desk(self.m), [{"listing": self.tea, "day": self.day + 5, "people": 1, "qty_milli": 2000}])
        self.assertNotIn("ana", str([e["payload"] for e in self.p.c.store.since(0) if "PreOrder" in e["type"]]) if hasattr(self.p.c.store, "since") else "")

    def test_who_asked_first_is_served_first_at_the_price_they_saw(self):
        self.a.order("ana", self.tea, 2000, 1000, now=T0); self.a.order("ben", self.tea, 2000, 1000, now=T0 + 1); self.k.put(self.m, "Tea", "pantry", 1500, listing=self.tea, on_hand_milli=3000, now=T0 + 2); t = T0 + 5 * D; self.a.tick(t)
        self.assertEqual([self.a.mine(w)[0]["state"] for w in ("ana", "ben")], ["here", "waiting"]); self.assertEqual(self.buy("ben", 3000, 2, t)["refused"], "out_of_stock"); self.assertEqual(self.buy("cy", 1500, 1, t)["total"], 1500)
        self.assertEqual(self.buy("ana", 2000, 2, t)["total"], 2000); self.assertEqual(self.a.mine("ana"), [])

    def test_what_nobody_fetches_goes_to_the_next(self):
        self.a.order("ana", self.tea, 3000, 1000, now=T0); self.a.order("ben", self.tea, 1000, 1000, now=T0 + 1); t = T0 + 5 * D; self.a.tick(t); self.a.tick(t + 3 * D); self.assertEqual((self.a.mine("ana"), self.a.mine("ben")[0]["state"]), ([], "here"))

    def test_the_shop_moves_the_day_and_everybody_waiting_is_told(self):
        i = self.a.order("ana", self.tea, 1000, 1000, now=T0)["id"]; self.a.set_day(self.m, self.tea, self.day + 9, now=T0)
        self.assertEqual(sum(e["type"] == "PreOrderDayMoved" for e in self.p.c.store.of(self.m, "PreOrderDayMoved")), 1); self.a.set_day(self.m, self.tea, self.day, now=T0); self.assertEqual(self.a.mine("ana")[0]["state"], "here")
        with self.assertRaises(ValueError): self.a.let_go("ben", i)
        self.a.let_go("ana", i, now=T0); self.assertEqual(self.a.mine("ana"), [])
        for d, role in ((self.day + 400, "owner"), (self.day + 2, "cashier")):
            with self.assertRaises(ValueError): self.a.set_day(self.m, self.tea, d, role=role, now=T0)


if __name__ == "__main__":
    unittest.main()
