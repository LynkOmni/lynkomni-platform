"""The cover, a lender and a gift beside a journey (services/line_trips.py on services/booking_money.py). Worked by hand: there and back are 10,000; the cover is a twentieth, 500."""
import unittest

from tests.test_line_trips import D, TripBase


class Beside(TripBase):
    def setUp(self):
        super().setUp(); self.act("max", "add_trip", [{"route": self.route, "vehicle": self.mid, "driver": "Eric", "date": "2026-12-20", "minute": 600}]); a = list(self.e().s["trips"])[-1]; b = self.go(self.north, "2026-12-21", 600)
        self.i = self.order(self.leg(a), self.leg(b))["trip"]; self.M = self.p.bookings.money
    def ask(self, op, **a): return self.one("cu1", f"trip_{op}", trip=self.i, **a)
    def got(self, op, **a): r = self.ask(op, **a); self.assertTrue(r["ok"], (op, r)); return r
    def it(self): return self.trips()[0]

    def test_the_cover_is_paid_with_the_journey_and_is_no_money_of_the_company(self):
        w = self.got("ways"); self.assertEqual((w["cover"]["price"], w["plans"][0]["each"]), (500, 3334)); self.assertEqual(self.ask("cover", price=499)["why"], "changed"); self.got("cover", price=500); p = self.got("pay"); self.assertEqual(p["amount"], 10500); self.money(p["pay"])
        x = self.it(); self.assertEqual((x["state"], x["cover"]["state"]), ("confirmed", "asked")); self.assertEqual(self.books()["1010"], 10000); self.assertEqual(self.due_back(), 0)
        self.M.cover_answer("lntrip", self.m, self.i, True); c = self.got("cost"); self.assertEqual((c["fee"], c["back"]), (0, 10000)); self.got("cancel", back=10000); self.assertEqual((self.it()["cover"]["state"], self.it()["cover"]["back"]), ("ended", 500))

    def test_a_lender_pays_both_ways_or_none(self):
        self.assertEqual(self.ask("lend", plan="parts3")["why"], "consent"); self.got("lend", plan="parts3", yes=True); self.assertEqual(self.ask("pay")["why"], "lender_asked"); self.t += 3600; self.assertEqual(self.it()["state"], "held", "kept while the lender decides")
        self.assertTrue(self.M.loan_answer("lntrip", self.m, self.i, True, "LEND-1", self.t)["ok"]); self.assertEqual((self.it()["state"], self.it()["loan"]["state"]), ("confirmed", "yes"))

    def test_a_lender_who_is_too_late(self):
        self.got("lend", plan="parts6", yes=True); self.t += 3 * 3600; self.assertEqual(self.M.loan_answer("lntrip", self.m, self.i, True, "LEND-2", self.t)["why"], "hold_over"); self.assertEqual(self.M.card("lntrip", self.m, self.i)["loan"]["state"], "late")

    def test_a_gift_pays_part_and_comes_back_as_a_gift(self):
        b = self.p.bookings; b.t = self.t; e = b.engine(self.m); g = e.plus.gift(7000, "RWF", 30, "GIFTONE"); e.plus.gift_paid(g["id"], 7000, "cash:1"); b.more.put(self.m, e.s["plus"]); self.assertEqual(self.one("cu1", "trip_gift_worth", business=self.m, code="gift-one", currency="RWF")["amount"], 7000)
        r = self.got("order_gift", code="giftone"); self.assertEqual((r["paid"], r["left"], self.it()["state"]), (7000, 0, "held")); p = self.got("pay"); self.assertEqual(p["amount"], 3000); self.money(p["pay"]); self.assertEqual(self.it()["state"], "confirmed")
        self.got("cancel", back=10000); q = self.got("gift_return")["gifts"][0]; self.assertEqual((q["amount"], self.due_back()), (7000, 3000), "the card's part waits for the payment partner"); self.assertEqual(self.ask("gift_return")["why"], "nothing_owed")

    def test_somebody_else_never_sees_it(self): self.assertEqual({self.one("cu2", f"trip_{o}", trip=self.i, price=500, plan="parts3", yes=True, code="X")["why"] for o in ("ways", "cover", "lend", "order_gift", "gift_return")}, {"none"})


del TripBase
if __name__ == "__main__": unittest.main()
