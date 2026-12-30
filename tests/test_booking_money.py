"""The cover, the lender, a gift and paying later beside a booking (services/booking_money.py). Every figure is worked by hand beside it."""
import json, unittest

from tests.test_booking_orders import D, H, T0, Orders as Base


class Money(Base):
    def setUp(self):
        super().setUp(); self.o = self.ok("cu1", "order", list=[self.ask(0), self.ask(1)], key="k")["order"]; self.M = self.b.money               # 2 x 2 x 3,000 = 12,000
    def mine(self, who="cu1"): return next(x for x in self.ok(who, "mine")["orders"] if x["id"] == self.o)
    def go(self, op, **a): return self.ok("cu1", op, order=self.o, **a)

    def test_the_cover_is_paid_with_it_and_pays_what_the_business_keeps(self):
        w = self.go("ways")["cover"]; self.assertEqual((w["price"], w["most"]), (600, 12000)); self.assertEqual(self.do("cu1", "cover", order=self.o, price=1)["why"], "changed"); self.go("cover", price=600)
        p = self.go("order_pay"); self.assertEqual(p["amount"], 12600); self.pay(p["pay"]); self.assertEqual((self.state(), self.mine()["cover"]["state"]), (["confirmed"] * 2, "asked"))
        self.assertEqual([x["amount"] for t, x in self.log() if t == "BookingPaid"], [6000, 6000], "the cover is no money of the business"); self.assertTrue(self.M.cover_answer("order", self.m, self.o, True)["ok"])
        self.t = T0 + 8 * D - H; c = self.go("cost"); self.assertEqual((c["fee"], c["helps"]), (3000, 3000))  # half of the first day
        self.assertNotIn("insurer", json.dumps(self.log(), default=str))

    def test_free_within_two_weeks_gives_the_cover_back_and_a_fee_is_claimed(self):
        self.go("cover", price=600); self.pay(self.go("order_pay")["pay"]); self.M.cover_answer("order", self.m, self.o, True); self.go("order_cancel", back=12000); self.assertEqual((self.mine()["cover"]["state"], self.mine()["cover"]["back"]), ("ended", 600)); (x,) = self.M.owed(); self.assertEqual(x["amount"], 600); self.assertTrue(self.M.refunded(x["key"], "R1")["ok"]); self.assertEqual(self.M.owed(), [])
        fixed = self.ok(self.m, "service", place=self.place, name="Lake", way="tickets", kind="tour", price=3000, currency="USD", more={"cash": False, "rule": "fixed", "late_bp": 10000, "no_show_bp": 10000})["id"]; day = self.ok(self.m, "session", service=fixed, **{"from": T0 + 10 * D, "minutes": 60, "room": 9})["id"]
        self.o = self.ok("cu1", "order", list=[{"service": fixed, "ask": {"session": day, "guests": 2}}], key="f")["order"]; self.go("cover", price=300); self.pay(self.go("order_pay")["pay"]); self.M.cover_answer("order", self.m, self.o, True)
        c = self.go("cost"); self.assertEqual((c["fee"], c["helps"], c["back"]), (6000, 6000, 0)); self.go("order_cancel", back=0); self.assertEqual((self.mine()["cover"]["state"], self.mine()["cover"]["claim"]), ("claimed", 6000)); self.M.claim_answer("order", self.m, self.o, True); self.assertEqual(self.mine()["cover"]["state"], "settled")

    def test_the_insurer_says_no_and_its_price_is_owed(self):
        self.go("cover", price=600); self.go("cover", price=None); self.assertEqual(self.go("order_pay")["amount"], 12000); self.go("cover", price=600); p = self.go("order_pay"); self.assertEqual(p["amount"], 12600); self.pay(p["pay"]); self.M.cover_answer("order", self.m, self.o, False); self.assertEqual(self.mine()["cover"]["state"], "refused"); self.assertEqual([x["amount"] for x in self.M.owed()], [600]); self.assertEqual(self.state(), ["confirmed"] * 2)

    def test_the_lender_decides_and_pays_the_business(self):
        self.assertEqual([(p["n"], p["each"], p["total"]) for p in self.go("ways")["plans"]], [(3, 4000, 12000), (6, 2080, 12480), (12, 1090, 13080)]); self.assertEqual(self.do("cu1", "lend", order=self.o, plan="parts6")["why"], "consent"); self.go("lend", plan="parts6", yes=True)
        self.assertEqual((self.mine()["loan"]["state"], self.state()), ("asked", ["held"] * 2)); self.assertEqual(self.do("cu1", "order_pay", order=self.o)["why"], "lender_asked")
        self.assertTrue(self.M.loan_answer("order", self.m, self.o, True, "LEND-1", self.t + 60)["ok"]); self.assertEqual((self.state(), self.mine()["loan"]["state"]), (["confirmed"] * 2, "yes")); self.assertEqual([x["amount"] for t, x in self.log() if t == "BookingPaid"], [6000, 6000])

    def test_a_no_leaves_other_ways_and_a_late_yes_does_nothing(self):
        self.go("lend", plan="parts3", yes=True); self.M.loan_answer("order", self.m, self.o, False, "", self.t); self.assertEqual(self.go("order_pay")["amount"], 12000); self.assertEqual(self.mine()["loan"]["state"], "no")
        self.go("lend", plan="parts3", yes=True); self.assertEqual(self.M.loan_answer("order", self.m, self.o, True, "LEND-2", self.t + 5 * D)["why"], "hold_over"); self.t += 5 * D; self.assertEqual((self.mine()["loan"]["state"], self.state()), ("late", ["released"] * 2) if self.state() else ("late", []))

    def test_a_gift_pays_what_it_can_and_the_rest_stays_on_a_new_code(self):
        def gift(n): g = self.ok(self.m, "gift_sell", amount=n, days=30); self.ok(self.m, "gift_cash", gift=g["id"], amount=n, ref=f"gift-{n}"); return g["gift_code"]
        a, b = gift(5000), gift(9000); self.assertEqual(self.ok("cu1", "gift_worth", code=a, currency="USD")["amount"], 5000); self.assertEqual(self.do("cu1", "gift_worth", code="NOPE", currency="USD")["why"], "no_gift")
        self.assertEqual(self.go("order_gift", code=a), {"ok": True, "paid": 5000, "left": 0}); self.assertEqual(self.do("cu1", "gift_worth", code=a, currency="USD")["why"], "no_gift")
        r = self.go("order_gift", code=b); self.assertEqual((r["paid"], r["left"], self.state()), (7000, 2000, ["confirmed"] * 2)); self.assertEqual(self.ok("cu1", "gift_worth", code=r["gift"], currency="USD")["amount"], 2000)
        self.go("order_cancel", back=12000); g = self.go("gift_return")["gifts"]; self.assertEqual(sum(x["amount"] for x in g), 12000); self.assertEqual(self.do("cu1", "gift_return", order=self.o)["why"], "nothing_owed")

    def test_nothing_today_and_due_a_day_before_free_cancelling_ends(self):
        self.assertEqual(self.do("cu1", "order_book", order=self.o, later=True)["why"], "too_near"); free = self.ok(self.m, "service", place=self.place, name="Park", way="tickets", kind="tour", price=3000, currency="USD", more={"cash": False, "rule": "flexible"})["id"]; day = self.ok(self.m, "session", service=free, **{"from": T0 + 10 * D, "minutes": 60, "room": 9})["id"]; self.ok(self.m, "page", service=free, page={"svc": "tour", "later": True}); self.assertEqual(self.do(self.m, "page", service=self.tour, page={"svc": "tour", "later": 3})["why"], "page")
        self.o = self.ok("cu2", "order", list=[{"service": free, "ask": {"session": day, "guests": 2}}], key="l")["order"]; self.ok("cu2", "order_book", order=self.o, later=True); self.assertEqual(self.state("cu2"), ["confirmed"])


for _n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Money, _n, None)          # those are run in their own file
del Base
if __name__ == "__main__": unittest.main()
