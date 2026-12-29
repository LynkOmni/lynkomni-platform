"""What a shop says goes well together on LynkMarket (services/market_helps.py)."""
import os
import unittest
import uuid

T0 = 1_800_000_000


class Helps(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.h = self.p.market, self.p.market_helps; self.m, self.other = str(uuid.uuid4()), str(uuid.uuid4())
        for i, n in ((self.m, "Shop"), (self.other, "Other")): self.p.business.create(i, n, "shop", "XX", "USD", now=T0)
        self.tea, self.cup = [self.k.put(self.m, n, "pantry", 1000, on_hand_milli=5000, now=T0) for n in ("Tea", "Cup")]; self.theirs = self.k.put(self.other, "Milk", "pantry", 1000, now=T0)

    def test_the_shop_says_it_and_only_for_its_own_items(self):
        self.h.set_goes(self.m, self.tea, [self.cup]); self.assertEqual((self.h.goes(self.tea), self.h.goes(self.cup), self.h.goes("nothing")), ([self.cup], [], []))
        for ids, role in (([self.theirs], "owner"), ([self.tea], "owner"), ([self.cup], "cashier")):
            with self.assertRaises(ValueError): self.h.set_goes(self.m, self.tea, ids, role=role)
        with self.assertRaises(ValueError): self.h.set_goes(self.other, self.tea, [])

    def test_it_stays_when_the_item_changes_and_hides_what_cannot_be_bought(self):
        self.h.set_goes(self.m, self.tea, [self.cup]); self.k.put(self.m, "Green tea", "pantry", 1200, listing=self.tea, on_hand_milli=5000, now=T0 + 5); self.assertEqual(self.h.goes(self.tea), [self.cup])
        self.k.take_down(self.m, self.cup); self.assertEqual(self.h.goes(self.tea), []); self.h.set_goes(self.m, self.tea, []); self.assertEqual(self.h.goes(self.tea), [])

    def test_every_size_and_colour_carries_it(self):
        g = self.k.put_choices(self.m, "Shirt", "fashion", ["size"], [{"pick": {"size": x}, "price": 2000} for x in ("M", "L")], now=T0); rows = [i for i, x in self.k.listings.items() if x.get("group") == g]
        self.h.set_goes(self.m, rows[0], [self.cup]); self.assertEqual([self.h.goes(i) for i in rows], [[self.cup]] * 2)
        with self.assertRaises(ValueError): self.h.set_goes(self.m, rows[0], [rows[1]])


if __name__ == "__main__":
    unittest.main()
