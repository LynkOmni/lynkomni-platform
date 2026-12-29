"""A shop's offers, codes and prices for larger numbers on LynkMarket: what comes off, what stays true, and what is given back."""
import os
import unittest
import uuid

T0 = 1_800_000_000
D = 86400


class Offers(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.o = self.p.market, self.p.market_offers; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0 - 60 * D)
        self.p.business.db.execute("update biz set username='shop' where lynkoid=?", (self.m,)); self.k.set_shop(self.m, returns={"days": 30, "who_pays": "shop"}, regular_off_bps=500)
        put = lambda n, c, p: self.k.put(self.m, n, c, p, on_hand_milli=50_000, now=T0 - 60 * D)
        self.tea, self.cup = put("Tea", "pantry", 1000), put("Cup", "home_and_kitchen" if "home_and_kitchen" in __import__("core.market", fromlist=["x"]).MARKET["categories"] else "fashion", 3000)

    def items(self, tea=0, cup=0): return [{"listing": i, "qty_milli": n * 1000} for i, n in ((self.tea, tea), (self.cup, cup)) if n]

    def make(self, kind, now=T0, days=10, **m): return self.o.make(self.m, {"kind": kind, "from": now, "to": now + days * D, **m}, now=now)

    def quote(self, now=T0, **m):
        code, buyer = m.pop("code", None), m.pop("buyer", None); return self.k.quote(self.m, self.items(**m), "pickup", now=now, code=code, buyer=buyer)

    def buy(self, now=T0, key="k", buyer="ana", code=None, **m):
        q = self.quote(now, code=code, buyer=buyer, **m); o = self.k.order(buyer, self.m, self.items(**m), "pickup", "cash", q["total"], key, now=now, code=code)["order"]
        for to in ("accepted", "ready"): self.k.shop_moves(self.m, o, to, now=now)
        self.k.hand_over(self.m, o, self.k.hand_code(buyer, o), now=now); return o

    def test_the_best_mix_comes_off_and_the_order_keeps_it(self):
        self.make("n_pay", n=2, pay=1, skus=[self.tea]); self.make("percent", bp=1000)
        q = self.quote(tea=3, cup=1); self.assertEqual((q["goods"], q["off"], q["total"]), (4600, 1400, 4600))       # one tea free, a tenth off the third tea and the cup
        o = self.buy(tea=3, cup=1); self.assertEqual(self.k.orders[o]["total"], 4600); d = self.o.desk(self.m, T0); self.assertEqual([(x["orders"], x["off"]) for x in d], [(1, 400), (1, 1000)])

    def test_money_back_is_never_more_than_was_paid(self):
        self.make("percent", bp=2000); o = self.buy(cup=1); r = self.k.ask_return("ana", o, self.cup, now=T0 + D); self.k.move_return(self.m, r, "accepted", now=T0 + D)
        self.assertEqual(self.k.backs[self.k.move_return(self.m, r, "back", now=T0 + 2 * D)]["amount"], 2400)

    def test_a_code_says_why_it_does_nothing_and_counts_once_for_each_buyer(self):
        i = self.make("amount", off=500, skus=[self.cup], code="cup-500", once=True, most=2); self.assertEqual(self.quote(cup=1)["total"], 3000)
        for code, want in (("CUP 500", ("ok", 2500)), ("CUP501", ("unknown", 3000))): q = self.quote(cup=1, code=code); self.assertEqual((q["code"], q["total"]), want)
        self.assertEqual(self.quote(tea=1, code="CUP500")["code"], "not_these"); self.buy(cup=1, code="CUP500"); self.assertEqual(self.quote(cup=1, code="CUP500", buyer="ana")["code"], "used_before")
        self.assertEqual(self.quote(cup=1, code="CUP500", buyer="ben")["code"], "ok"); self.buy(cup=1, code="CUP500", buyer="ben", key="b"); self.assertEqual(self.quote(cup=1, code="CUP500", buyer="cy")["code"], "used_up")
        self.assertEqual(self.o.public(self.m, T0), []); self.assertEqual(self.o.desk(self.m, T0)[0]["orders"], 2)       # a code is shown to nobody but the shop
        with self.assertRaises(ValueError): self.make("percent", bp=1000, code="CUP500")
        self.o.end(self.m, i, now=T0 + D); self.assertEqual(self.quote(cup=1, code="CUP500", buyer="di", now=T0 + D)["code"], "over")

    def test_the_price_before_is_the_lowest_of_thirty_days(self):
        self.k.put(self.m, "Tea", "pantry", 2000, listing=self.tea, on_hand_milli=5000, now=T0 - 5 * D)                  # doubled just before the offer
        self.make("percent", bp=4000, skus=[self.tea]); self.assertEqual(self.o.shown(self.tea, T0), {"price": 1200, "before": None, "off_bp": 0}); self.assertEqual(self.o.page(T0), [])
        self.make("percent", bp=2500, skus=[self.cup]); self.assertEqual(self.o.page(T0), [{"listing": self.cup, "price": 2250, "before": 3000, "off_bp": 2500}])
        i = self.o.desk(self.m, T0)[0]["id"]; self.o.end(self.m, i, now=T0 + 2 * D); self.make("percent", bp=2000, skus=[self.cup], now=T0 + 3 * D); self.assertIsNone(self.o.shown(self.cup, T0 + 3 * D)["before"])      # it was 22.50 two days ago

    def test_prices_for_larger_numbers_and_what_the_offer_would_cost(self):
        self.o.set_steps(self.m, self.tea, [{"from": 10, "price": 900}]); self.assertEqual((self.quote(tea=9)["total"], self.quote(tea=10)["total"]), (9000, 9000))
        with self.assertRaises(ValueError): self.o.set_steps(self.m, self.tea, [{"from": 10, "price": 1000}])
        self.buy(tea=2); self.buy(cup=1, key="c"); self.assertEqual(self.o.would_cost(self.m, {"kind": "n_pay", "n": 2, "pay": 1}, T0), {"orders": 2, "touched": 1, "sales": 5000, "off": 1000})
        self.k.put(self.m, "Tea", "pantry", 850, listing=self.tea, on_hand_milli=5000, now=T0); self.assertNotIn("steps", self.k.listings[self.tea])

    def test_a_regular_order_takes_the_lower_of_both_and_only_an_owner_or_manager_makes_offers(self):
        ask = lambda: self.k.quote(self.m, self.items(tea=2), "pickup", now=T0, _off=500)["total"]; self.assertEqual(ask(), 1900); self.make("percent", bp=1000); self.assertEqual(ask(), 1800)
        for bad, why in (({"kind": "percent", "bp": 1000}, "days"), ({"kind": "percent", "bp": 50, "from": T0, "to": T0 + D}, "percent")):
            with self.assertRaises(ValueError) as e: self.o.make(self.m, bad, now=T0)
            self.assertEqual(str(e.exception), why)
        with self.assertRaises(ValueError): self.o.make(self.m, {"kind": "percent", "bp": 1000, "from": T0, "to": T0 + D}, role="cashier", now=T0)
