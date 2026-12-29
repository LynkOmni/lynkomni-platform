"""Selling to buyers in other countries on LynkMarket (LynkMarket options, piece 12): one full amount before paying, import costs of the
partner included, nothing at the door, and nothing sold before the partner is signed in both countries. Figures are worked by hand."""
import os
import unittest
import unittest.mock as mock
import uuid

from core import market_abroad as MA
from core import regions

T0 = 1_790_000_000


class Abroad(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.a = self.p.market, self.p.market_abroad; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)
        self.shirt = self.k.put(self.m, "Shirt", "fashion", 5000, on_hand_milli=9000, ways=["pickup", "delivery"], now=T0); self.tea = self.k.put(self.m, "Tea", "pantry", 500, on_hand_milli=9000, now=T0)
        self.items = [{"listing": self.shirt, "qty_milli": 2000}]

    def ready(self):
        self.a.set_countries(self.m, [{"to": "FR", "fee": 1500, "more": 500, "days": [6, 12]}]); self.a.set_facts(self.m, self.shirt, {"what": "Cotton shirt", "origin": "KE", "grams": 600, "code": "6105.10"})

    def test_a_shop_prepares_everything_and_a_wrong_row_changes_nothing(self):
        self.assertEqual(self.a.set_countries(self.m, [{"to": "FR", "fee": 1, "more": 0, "days": [1, 2]}, {"to": "KE", "fee": 1, "more": 0, "days": [1, 2]}])["why"], [None, "country"]); self.assertEqual(self.a.quote(self.m, self.items, "FR", now=T0), {"why": "not_there"})
        self.assertEqual(self.a.set_facts(self.m, self.tea, {"what": "Tea", "origin": "KE", "grams": 100})["why"], ["kind"]); self.ready(); self.assertEqual(self.a.quote(self.m, [*self.items, {"listing": self.tea, "qty_milli": 1000}], "FR", now=T0), {"why": "not_these", "items": [self.tea]})
        with self.assertRaises(PermissionError): self.a.set_countries(self.m, [], role="cashier")

    def test_nothing_is_sold_abroad_before_the_partner_is_signed(self):
        self.ready()
        with mock.patch.dict(os.environ, {"LYNK_MODE": "live"}): self.assertFalse(regions.enabled("KE", "market_abroad")); self.assertEqual(self.a.quote(self.m, self.items, "FR", now=T0), {"why": "coming_soon"})

    def test_the_buyer_pays_one_full_amount_and_the_import_costs_are_never_the_shops(self):
        self.ready(); q = self.a.quote(self.m, self.items, "FR", now=T0)
        # goods 2 x 5 000 = 10 000; 1 200 g = the first kilogram and one more: 1 500 + 500 = 2 000; duty 5% = 500; tax 15% of 12 500 = 1 875; clearance 1% = 100
        self.assertEqual([q[n] for n in ("goods", "delivery", "duty", "tax", "clearance", "import", "total")], [10000, 2000, 500, 1875, 100, 2475, 14475]); self.assertEqual((q["currency"], q["days"]), ("KES", [6, 12]))
        order = lambda pay, seen, key, t=T0, items=self.items: self.k.order("b1", self.m, items, "delivery", pay, seen, key, abroad=q["id"], now=t)
        self.assertEqual(order("cash", 14475, "a")["refused"], "cash_not_here"); self.assertEqual(order("online", 12000, "b")["total"], 14475); self.assertEqual(order("online", 14475, "c", T0 + 31 * 60)["refused"], "ask_again"); self.assertEqual(order("online", 14475, "d", items=[{"listing": self.shirt, "qty_milli": 1000}])["refused"], "ask_again")
        v = order("online", 14475, "e"); o = v["order"]; self.assertEqual((v["total"], v["import"], v["abroad"]["to"]), (14475, 2475, "FR")); self.k.provider_answer(v["payment"], True, "PSP-9", now=T0 + 5); self.assertEqual(self.a.partner.owes, {})
        self.k.shop_moves(self.m, o, "accepted", now=T0 + 9, minutes=30); self.k.shop_moves(self.m, o, "ready", now=T0 + 60); self.k.shop_moves(self.m, o, "on_the_way", now=T0 + 90); self.assertEqual(self.a.partner.owes, {o: q["id"]})
        self.k.hand_over(self.m, o, self.k.hand_code("b1", o), now=T0 + 99); got = {}
        for e in self.p.c.store.of(self.m, "journal.posted"):
            if e["payload"]["kind"] == "market_sale":
                for a, d, c in e["payload"]["lines"]: got[a] = got.get(a, 0) + d - c
        self.assertEqual((got["1010"], sum(got.values())), (12000, 0))                                        # 14 475 less the partner's 2 475

    def test_nothing_that_did_not_arrive_costs_the_buyer_anything(self):
        self.ready(); q = self.a.quote(self.m, self.items, "FR", now=T0); v = self.k.order("b1", self.m, self.items, "delivery", "online", 14475, "k", abroad=q["id"], now=T0); self.k.provider_answer(v["payment"], True, "PSP-8", now=T0)
        self.k.shop_moves(self.m, v["order"], "refused", reason="out_of_stock", now=T0 + 9); self.assertEqual(self.k.view("b1", v["order"])["owed_back"], 14475); self.assertEqual(self.a.partner.owes, {})


if __name__ == "__main__":
    unittest.main()
