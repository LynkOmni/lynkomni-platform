"""The cover, a lender and a gift beside a rented car (services/live_desk.py on services/booking_money.py). Worked by hand: 3 days at 30,000 are 90,000; the cover is a twentieth, 4,500."""
import unittest

from tests.test_rentals_cloud import D, RULES, Base


class Beside(Base):
    def setUp(self): super().setUp(); self.act("max", "set_rules", [{**RULES, "cancel_free_h": 96}, {"car": 21}]); self.o = self.hold(start=5 * D)["order"]; self.M = self.p.bookings.money; self.n = 0
    def go(self, op, **a): return self.ok("cu1", op, order=self.o, **a)
    def one(self): return next(r for r in self.mine() if r["id"] == self.o)
    def pays(self, code): self.n += 1; C = self.p.checkout; C.provider_answer(C.ask(code, now=self.t + 5), True, reference=f"CAR-{self.n}", now=self.t + 6)

    def test_the_insurers_price_never_reaches_the_business(self):
        self.assertEqual(self.go("ways")["cover"]["price"], 4500); self.go("cover", price=4500); p = self.go("pay"); self.assertEqual(p["amount"], 94500); self.pays(p["pay"]); x = self.one(); self.assertEqual((x["state"], x["cover"]["state"], sum(y["amount"] for y in x["paid"])), ("confirmed", "asked", 90000))
        self.assertEqual(self.books(), {"1010": 90000, "2500": -90000}); self.assertEqual([y["amount"] for t, y in self.log() if t == "BookingPaid"], [90000]); self.M.cover_answer("rn", self.m, self.o, True)
        self.t += D; self.assertEqual(self.go("cost")["fee"], 0); self.go("cancel", back=90000); self.assertEqual((self.one()["cover"]["state"], self.one()["cover"]["back"]), ("ended", 4500))

    def test_a_lender_pays_the_business(self):
        self.go("lend", plan="parts3", yes=True); self.assertEqual(self.do("cu1", "pay", order=self.o)["why"], "lender_asked"); self.t += 3600; self.assertEqual(self.one()["state"], "held", "kept while the lender decides"); self.assertTrue(self.M.loan_answer("rn", self.m, self.o, True, "LEND-1", self.t)["ok"]); self.assertEqual((self.one()["state"], self.one()["loan"]["state"]), ("confirmed", "yes")); self.assertEqual(self.books(), {"1010": 90000, "2500": -90000})

    def test_a_gift_pays_and_comes_back_as_a_gift(self):
        b = self.p.bookings; b.t = self.t; e = b.engine(self.m); g = e.plus.gift(100000, "RWF", 30, "GIFTONE"); e.plus.gift_paid(g["id"], 100000, "cash:1"); b.more.put(self.m, e.s["plus"]); self.assertEqual(self.ok("cu1", "gift_worth", code="gift-one", currency="RWF")["amount"], 100000)
        r = self.go("order_gift", code="giftone"); self.assertEqual((r["paid"], r["left"], self.one()["state"]), (90000, 10000, "confirmed")); self.assertEqual(self.ok("cu1", "gift_worth", code=r["gift"], currency="RWF")["amount"], 10000); self.assertEqual(self.do("cu1", "gift_worth", code="giftone", currency="RWF")["why"], "no_gift"); self.assertEqual({k: v for k, v in self.books().items() if k in ("2200", "2500")}["2500"], -90000)
        self.go("cancel", back=90000); q = self.go("gift_return")["gifts"][0]; self.assertEqual(q["amount"], 90000); self.assertEqual(self.ok("cu1", "gift_worth", code=q["code"], currency="RWF")["amount"], 90000); self.assertNotIn("2500", self.books()); self.assertEqual(self.do("cu1", "gift_return", order=self.o)["why"], "nothing_owed"); self.assertEqual(self.s.owed(self.m), [])

    def test_paid_later_is_due_before_free_cancelling_ends(self):
        shop = {"there": False, "quick": False, "low_deposit": 0, "protect": {"glass": None, "full": None}, "extras": [], "codes": {}, "models": {}, "where": {}}; self.act("max", "set_rules", [{**RULES, "cancel_free_h": 24}, {"car": 21}]); self.act("max", "set_shop", [shop]); o = self.hold("cu2", start=9 * D)["order"]; bk = lambda **a: self.do("cu2", "book", order=o, **a); self.assertEqual(bk(later=True)["why"], "pay_first", "the business does not offer it")
        self.act("max", "set_shop", [{**shop, "later": True}]); self.assertEqual(bk()["why"], "pay_first", "nor at the desk"); self.assertTrue(bk(later=True)["ok"]); x = lambda: next(iter(self.mine("cu2")), None); self.assertEqual((x()["state"], x()["pay_by"] - self.t), ("confirmed", 6 * D), "nine days less one free and two before it")
        f = x()["ask"]["from"]; near = {"from": self.t + 2 * D, "to": self.t + 5 * D}; self.assertEqual(self.do("cu2", "change", order=o, ask=near)["why"], "pay_first", "too near to pay later"); self.t += 5 * D + 60; self.s.tick(self.t); self.assertEqual([k for k, w in self.sent if w == "cu2" and k == "booking_pay_by"], ["booking_pay_by"]);
        p = self.ok("cu2", "pay", order=o); self.pays(p["pay"]); self.assertNotIn("pay_by", x()); self.t += 2 * D; self.s.tick(self.t); self.assertEqual(x()["state"], "confirmed"); b = self.hold("cu3", start=12 * D)["order"]; self.ok("cu3", "book", order=b, later=True); self.t += 3 * D; self.s.tick(self.t); self.assertEqual([y["owed_back"] for y in self.mine("cu3")], [], "nothing was paid and nothing is owed"); self.assertEqual(f, x()["ask"]["from"])


del Base
if __name__ == "__main__": unittest.main()
