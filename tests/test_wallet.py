"""The person's gift cards, store credit, scan and pay yourself and orders waiting for goods (SERVICES UPDATE 67.2). Figures worked by hand."""
import json, os, unittest, uuid
from datetime import datetime, timezone
from unittest import mock

from core import wallet as W
from core.market import product_code

T0 = datetime(2027, 1, 10, 12, tzinfo=timezone.utc).timestamp(); DAY = 86400
MILK, WINE, FIGS = "4006381333931", "5901234123457", "96385074"
MILK, WINE, FIGS = map(product_code, (MILK, WINE, FIGS))


class Wallet(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from core import regions
        from services.platform import Platform
        on = regions.enabled; q = mock.patch.object(regions, "enabled", lambda c, f: True if f == "paylinks" else on(c, f)); q.start(); self.addCleanup(q.stop)
        self.p = Platform(); self.w = self.p.wallet; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)

    def card(self, amount=5000):
        i = str(uuid.uuid4()); self.p.c.store.append(self.m, "dev-1", "GiftCardSold", {"card_id": i, "amount": amount, "currency": "KES", "method": "cash", "top_up": False}); return i
    def spend(self, card, amount): self.p.c.store.append(self.m, "dev-1", "VoucherRedeemed", {"voucher_id": card, "amount": amount, "currency": "KES", "sale_id": str(uuid.uuid4())})
    def shop(self, one_in=20):
        put = lambda name, price, code, **k: self.p.market.put(self.m, name, "fresh_food", price, ways=["pickup"], code=code, now=T0, **k)
        self.milk = put("Milk", 150, MILK); put("Wine", 1200, WINE); put("Figs", 800, FIGS, unit="kg")
        self.w.set_scan(self.m, "owner", True, one_in, age_codes=[WINE]); self.w.draw = lambda n: 1
        return self.w.start("ann", self.m, T0)

    # ---- gift cards
    def test_a_card_goes_from_the_till_to_one_person_and_on_to_another(self):
        c = self.card(); code = self.w.give_card(self.m, c, T0)
        self.assertEqual(self.w.look(code, T0), {"business": self.m, "held": 5000, "words": ""}); self.assertEqual(self.w.take("ann", code, T0)["held"], 5000)
        with self.assertRaises(KeyError): self.w.take("eve", code, T0)                       # a code works once
        with self.assertRaises(PermissionError): self.w.give_card(self.m, c, T0)
        self.spend(c, 1200); self.assertEqual(self.w.mine("ann", T0)["cards"][0]["held"], 3800)   # 5000 - 1200
        gift = self.w.send("ann", self.m, c, "Happy birthday", T0)
        self.assertEqual(self.w.look(gift, T0), {"business": self.m, "held": 3800, "words": "Happy birthday"})                # never who sent it, unless they say so
        with self.assertRaises(PermissionError): self.w.show("ann", self.m, c, T0)
        with self.assertRaises(PermissionError): self.w.take("ann", gift, T0)
        self.w.take("ben", gift, T0); self.assertEqual((self.w.mine("ann", T0)["cards"], len(self.w.mine("ben", T0)["cards"])), ([], 1))
        with self.assertRaises(KeyError): self.w.send("ann", self.m, c, now=T0)

    def test_a_gift_can_be_taken_back_and_ends_after_90_days(self):
        c = self.card(); self.w.take("ann", self.w.give_card(self.m, c, T0), T0)
        a = self.w.send("ann", self.m, c, now=T0); b = self.w.send("ann", self.m, c, now=T0)
        self.assertIsNone(self.w.look(a, T0)); self.assertIsNotNone(self.w.look(b, T0 + 90 * DAY - 1)); self.assertIsNone(self.w.look(b, T0 + 90 * DAY))
        with self.assertRaises(KeyError): self.w.take("ben", b, T0 + 90 * DAY)
        self.assertTrue(self.w.show("ann", self.m, c, T0 + 90 * DAY))                         # still ann's
        d = self.w.send("ann", self.m, c, now=T0); self.assertTrue(self.w.take_back("ann", self.m, c)); self.assertIsNone(self.w.look(d, T0))
        self.assertFalse(self.w.take_back("ann", self.m, c)); self.spend(c, 5000)
        with self.assertRaises(ValueError): self.w.send("ann", self.m, c, now=T0)

    def test_the_till_knows_the_card_and_never_blocks(self):
        c = self.card(); self.assertEqual(self.w.till_asks(self.m, c, now=T0), "yes")          # a paper card
        self.w.take("ann", self.w.give_card(self.m, c, T0), T0); code = self.w.show("ann", self.m, c, T0)
        self.assertRegex(code, r"^\d{6}$")
        self.assertEqual([self.w.till_asks(self.m, c, x, T0 + t) for x, t in ((code, 0), (code, 60), (code, 120), (None, 0))], ["yes", "yes", "please_check", "please_check"])
        self.assertEqual(self.w.till_asks(self.m, "no-such", now=T0), "please_check")
        with self.assertRaises(ValueError): self.w.give_card(self.m, "no-such", T0)

    def test_leaving_keeps_the_gifts_given(self):
        a, b = self.card(), self.card(); [self.w.take("ann", self.w.give_card(self.m, c, T0), T0) for c in (a, b)]; g = self.w.send("ann", self.m, a, now=T0)
        self.w.gone("ann"); self.assertEqual(self.w.mine("ann", T0)["cards"], []); self.assertEqual(self.w.take("ben", g, T0)["held"], 5000)
        self.assertEqual(self.w.till_asks(self.m, b, now=T0), "yes")

    # ---- scan and pay yourself
    def test_only_where_the_owner_switched_it_on(self):
        with self.assertRaises(PermissionError): self.w.start("ann", self.m, T0)
        with self.assertRaises(PermissionError): self.w.set_scan(self.m, "cashier", True)
        with self.assertRaises(ValueError): self.w.set_scan(self.m, "owner", True, 7)

    def test_a_trip_from_the_shelf_to_the_door(self):
        i = self.shop(); self.assertEqual(self.w.start("ann", self.m, T0), i); w = self.w
        self.assertEqual(w.scan("ann", i, MILK, 2000, T0)["total"], 300); b = w.scan("ann", i, WINE, now=T0); self.assertEqual((b["total"], b["waits"]), (300, [WINE]))
        w.scan("ann", i, FIGS, now=T0)
        with self.assertRaises(PermissionError): w.pay("ann", i, 300, T0)
        with self.assertRaises(PermissionError): w.staff_ok(self.m, i, WINE, "ann", now=T0)
        w.staff_ok(self.m, i, WINE, "sam", now=T0)
        with self.assertRaises(ValueError): w.staff_ok(self.m, i, FIGS, "sam", now=T0)
        w.staff_ok(self.m, i, FIGS, "sam", 750, T0); self.assertEqual(w.bag("ann", i)["total"], 2100)                         # 300 + 1200 + 0.75 x 800
        self.assertEqual(w.let_out(self.m, i, "000000", now=T0), "not_paid")
        r = w.pay("ann", i, 2100, T0); pid = self.p.checkout.ask(r["code"], now=T0)
        with self.assertRaises(PermissionError): w.back_to_shop("ann", i, T0)                 # the provider was asked
        with self.assertRaises(PermissionError): w.paid_cash(self.m, i, T0)
        self.p.checkout.provider_answer(pid, True, now=T0 + 7 * 3600); T = T0 + 7 * 3600      # a late yes still counts
        o = w.way_out("ann", i, T); self.assertFalse(o["look"]); bad = "000000" if o["code"] != "000000" else "111111"
        self.assertEqual([w.let_out(self.m, i, bad, now=T), w.let_out(self.m, i, o["code"], now=T), w.let_out(self.m, i, o["code"], now=T), w.let_out(str(uuid.uuid4()), i, o["code"], now=T)], ["wrong_code", "yes", "used", "unknown"])

    def test_a_no_leaves_the_bag_as_it_was(self):
        i = self.shop(); self.w.scan("ann", i, MILK, now=T0); r = self.w.pay("ann", i, 150, T0); pid = self.p.checkout.ask(r["code"], now=T0)
        self.p.checkout.provider_answer(pid, False, "declined", now=T0); self.w.back_to_shop("ann", i, T0); self.assertEqual(self.w.scan("ann", i, MILK, 3000, T0)["total"], 450)
        with self.assertRaises(ValueError): self.p.checkout.ask(r["code"], now=T0)            # the old link is closed
        self.w.paid_cash(self.m, i, T0); self.assertEqual(self.w.bag("ann", i)["state"], "paid")

    def test_a_changed_price_is_asked_again(self):
        i = self.shop(); self.w.scan("ann", i, MILK, 2000, T0); self.p.market.put(self.m, "Milk", "fresh_food", 170, ways=["pickup"], code=MILK, listing=self.milk, now=T0)
        self.assertEqual(self.w.pay("ann", i, 300, T0), {"ask_again": 340, "changed": [{"code": MILK, "was": 150, "now": 170}]}); self.assertEqual(self.w.pay("ann", i, 340, T0)["total"], 340)

    def test_a_free_bag_needs_no_payment_and_the_sum_is_lynkcarts_own(self):
        from core import checkout as C
        lines = [{"code": "1", "price": 1999, "qty": 1500, "staff": None}, {"code": "2", "price": 250, "qty": 3000, "staff": None}]
        self.assertEqual((W.trip(lines)["total"], C.basket_total(lines)), (3749, 3749))          # 1.5 x 19.99 = 29.985 -> 2999; 3 x 2.50 = 750
        i = self.shop(); self.p.market.put(self.m, "Leaflet", "fresh_food", 0, ways=["pickup"], code="4006381333948", now=T0)
        self.w.scan("ann", i, "4006381333948", now=T0); self.assertEqual(self.w.pay("ann", i, 0, T0), {"total": 0}); self.assertEqual(self.w.bag("ann", i)["state"], "paid")

    def test_a_drawn_trip_is_looked_at_and_an_old_one_ends(self):
        i = self.shop(5); self.w.draw = lambda n: {5: 0}[n]; self.w.scan("ann", i, MILK, now=T0); self.w.paid_cash(self.m, i, T0); o = self.w.way_out("ann", i, T0)
        self.assertTrue(o["look"]); self.assertEqual([self.w.let_out(self.m, i, o["code"], x, T0) for x in (False, True)], ["look", "yes"])
        j = self.w.start("ann", self.m, T0)
        for bad in (1500, -1000, 100000, True, "1"):
            with self.assertRaises(ValueError): self.w.scan("ann", j, MILK, bad, T0)
        with self.assertRaises(KeyError): self.w.scan("ann", j, "4000000000006", now=T0)
        with self.assertRaises(PermissionError): self.w.scan("ann", j, MILK, now=T0 + 6 * 3600)
        with self.assertRaises(KeyError): self.w.bag("eve", j)

    # ---- one place, and nothing personal in the log
    def test_what_a_person_sees(self):
        c = self.card(); self.w.take("ann", self.w.give_card(self.m, c, T0), T0); self.p.rewards.set_programme(self.m, "owner", {"points": {"every": 100, "give": 1, "months": 12}, "levels": [], "stamps": [], "rewards": [], "cashback_bp": 100, "birthday_reward": None, "club": None})
        self.p.rewards.join("ann", self.m, True, now=T0); self.p.rewards.sale(self.m, "s1", "ann", 20000, now=T0)               # 1% of 20000
        o = self.p.person_side.pre_order(self.m, "ann", "kettle", 2000, now=T0); x = self.w.mine("ann", T0)
        self.assertEqual((x["cards"], x["credit"], x["waiting"]), ([{"business": self.m, "card": c, "held": 5000, "on_its_way": False}], [{"business": self.m, "held": 200}], [{"id": o, "business": self.m, "product": "kettle", "need": 2000, "to_come": 2000, "ready": False}]))
        self.assertEqual(self.w.mine("ben", T0), {"cards": [], "credit": [], "waiting": []})
        self.assertNotIn('"ann"', json.dumps([e["payload"] for e in self.p.c.store.since(self.m, 0)]))


class Copies(unittest.TestCase):
    def test_the_device_copies_are_current(self):
        import subprocess, sys
        r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools", "wallet_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
