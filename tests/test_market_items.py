"""The shop's own items on LynkMarket: one, many and changes to many (services/market_items.py)."""
import os
import unittest
import uuid

T0 = 1_800_000_000


class Items(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.i = self.p.market, self.p.market_items; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)
        self.a, self.b, self.c = (r["listing"] for r in self.i.put_many(self.m, [{"name": n, "category": "pantry", "price": p, "on_hand_milli": 5000} for n, p in (("Tea", 1000), ("Rice", 500), ("Salt", 1))], now=T0))

    def price(self, x): return self.k.listings[x]["price"]

    def test_good_rows_are_kept_and_each_other_row_says_why(self):
        out = self.i.put_many(self.m, [{"name": "Oil", "category": "pantry", "price": 700}, {"name": "", "category": "pantry", "price": 0}, {"name": "oil", "category": "pantry", "price": 700}, {"name": "Beer", "category": "alcohol", "price": 300}], now=T0)
        self.assertIn("listing", out[0]); self.assertEqual([x.get("why") for x in out[1:]], [["name", "price"], ["double"], ["not_here"]]); self.assertEqual(len(self.i.mine(self.m)), 4)
        with self.assertRaises(PermissionError): self.i.put_many(self.m, [], role="cashier")
        with self.assertRaises(ValueError): self.i.put_many(self.m, [{}] * 501)

    def test_a_change_to_many_is_shown_first_and_undone_in_one_step(self):
        ids, up = [self.a, self.b, self.c], {"what": "percent", "by": 10}; seen = self.i.change(self.m, ids, up, now=T0); self.assertEqual(([r["now"]["price"] for r in seen["rows"]], seen["same"]), ([1100, 550], 1)); self.assertEqual(self.price(self.a), 1000)
        d = self.i.change(self.m, ids, up, sure=True, now=T0 + 5); self.assertEqual((self.price(self.a), self.price(self.b), self.price(self.c)), (1100, 550, 1)); self.assertEqual(self.k.listings[self.a]["prices"][-1][1], 1000)
        self.k.put(self.m, "Rice", "pantry", 600, listing=self.b, on_hand_milli=5000, now=T0 + 9); self.assertEqual(self.i.undo(self.m, d["id"], now=T0 + 60), 1); self.assertEqual((self.price(self.a), self.price(self.b)), (1000, 600))
        with self.assertRaises(ValueError): self.i.undo(self.m, d["id"], now=T0 + 61)

    def test_stock_and_sale_for_many_and_nobody_elses(self):
        d = self.i.change(self.m, [self.a, self.b], {"what": "stock", "by": 0}, sure=True, now=T0); self.assertFalse(self.k.listings[self.a]["in_stock"]); self.i.undo(self.m, d["id"], now=T0 + 1); self.assertTrue(self.k.listings[self.a]["in_stock"])
        d = self.i.change(self.m, [self.a], {"what": "off"}, sure=True, now=T0); self.assertFalse(self.k.listings[self.a]["live"]); self.i.change(self.m, [self.a], {"what": "amount", "by": 5}, sure=True, now=T0 + 2); self.assertFalse(self.k.listings[self.a]["live"])
        with self.assertRaises(ValueError): self.i.undo(self.m, d["id"], now=T0 + 31 * 60)
        other = str(uuid.uuid4()); self.p.business.create(other, "Other", "shop", "KE", "KES", now=T0)
        with self.assertRaises(ValueError): self.i.change(other, [self.a], {"what": "on"}, sure=True, now=T0)


if __name__ == "__main__":
    unittest.main()
