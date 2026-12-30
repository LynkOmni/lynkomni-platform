"""The cover, a lender and a gift beside places at an event (services/shows.py on services/booking_money.py). Worked by hand: three places are 16,000; the cover is a twentieth, 800."""
import unittest

from tests.test_shows_cloud import H, T0, Base


class Beside(Base):
    def setUp(self): super().setUp(); self.far = self.event("Far concert", T0 + 200 * H); self.o = self.hold(v=self.far, n=3)["order"]; self.M = self.p.bookings.money
    def go(self, op, o=None, **a): return self.ok("cu1", op, order=o or self.o, **a)
    def one(self, o=None): return next(x for x in self.mine() if x["id"] == (o or self.o))
    def pays(self, code): self.k += 1; C = self.p.checkout; C.provider_answer(C.ask(code, now=self.t + 5), True, reference=f"SHOW-{self.k}", now=self.t + 6)

    def test_tickets_that_cannot_be_given_back_and_an_insurer_who_pays(self):
        w = self.go("ways"); self.assertEqual((w["cover"]["price"], w["plans"][0]["each"]), (800, 5334)); self.go("cover", price=800); p = self.go("pay"); self.assertEqual(p["amount"], 16800); self.pays(p["pay"]); self.assertEqual((self.one()["state"], self.one()["cover"]["state"], self.one()["owed"]), ("booked", "asked", 0)); self.assertEqual(self.books(), {"1010": 16000, "2500": -16000})
        self.assertEqual(self.do("cu1", "cost", order=self.o)["why"], "too_late", "not before the insurer said yes"); self.M.cover_answer("sw", self.m, self.o, True); self.assertEqual([self.go("cost")[k] for k in ("fee", "back", "helps")], [16000, 0, 16000]); self.assertEqual(self.do("cu1", "cancel", order=self.o)["why"], "too_late", "only with the price that was seen")
        self.go("cancel", fee=16000); x = self.one(); self.assertEqual((x["state"], x["owed"], x["cover"]["state"], x["cover"]["claim"]), ("off", 0, "claimed", 16000)); self.assertEqual(self.e().seats(self.far), [], "the places are free again"); self.assertEqual(self.books(), {"1010": 16000, "4000": -16000}, "the house keeps its price"); self.assertEqual([y["fee"] for t, y in self.log() if t == "BookingCancelled"], [16000])

    def test_in_the_last_two_days_nobody_helps(self):
        self.go("cover", price=800); self.pays(self.go("pay")["pay"]); self.M.cover_answer("sw", self.m, self.o, True); self.t = T0 + 153 * H; self.assertEqual(self.do("cu1", "cost", order=self.o)["why"], "too_late")
        self.act("max", "off", [self.far]); self.assertEqual((self.one()["owed"], self.one()["cover"]["back"]), (16000, 800), "the house itself cancelled: everything back")

    def test_no_cover_where_it_could_never_pay(self):
        a = self.hold(n=1)["order"]; self.assertIsNone(self.go("ways", a)["cover"], "it begins in 34 hours"); v = self.event("Easy", T0 + 300 * H, back_h=24); self.assertIsNone(self.go("ways", self.hold(v=v, n=1)["order"])["cover"], "free until a day before anyway")

    def test_a_lender_has_a_quarter_of_an_hour(self):
        self.go("lend", plan="parts3", yes=True); self.t += 800; self.assertEqual(self.one()["state"], "held"); self.assertTrue(self.M.loan_answer("sw", self.m, self.o, True, "LEND-1", self.t)["ok"]); self.assertEqual((self.one()["state"], self.one()["loan"]["state"]), ("booked", "yes"))
        b = self.hold(v=self.far, n=1)["order"]; self.go("lend", b, plan="parts3", yes=True); self.t += 901; self.assertEqual(self.M.loan_answer("sw", self.m, b, True, "LEND-2", self.t)["why"], "hold_over")

    def test_a_gift_pays_and_comes_back_as_a_gift(self):
        b = self.p.bookings; b.t = self.t; e = b.engine(self.m); g = e.plus.gift(20000, "RWF", 30, "GIFTONE"); e.plus.gift_paid(g["id"], 20000, "cash:1"); b.more.put(self.m, e.s["plus"]); r = self.go("order_gift", code="giftone"); self.assertEqual((r["paid"], r["left"], self.one()["state"]), (16000, 4000, "booked"))
        self.act("max", "off", [self.far]); self.assertEqual((self.one()["owed"], self.one()["gift"]), (16000, 16000)); q = self.go("gift_return")["gifts"][0]; self.assertEqual((q["amount"], self.do("cu1", "gift_return", order=self.o)["why"]), (16000, "nothing_owed")); self.assertNotIn("2500", self.books())


del Base
if __name__ == "__main__": unittest.main()
