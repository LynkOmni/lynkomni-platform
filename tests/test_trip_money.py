"""The cover, a lender and a gift beside a journey (services/line_trips.py on services/booking_money.py). Worked by hand: there and back are 10,000; as a fixed ticket 9,000, and its cover is
a twentieth, 450."""
import unittest

from tests.test_line_trips import D, TripBase


class Beside(TripBase):
    def setUp(self):
        super().setUp(); self.act("max", "add_trip", [{"route": self.route, "vehicle": self.mid, "driver": "Eric", "date": "2026-12-20", "minute": 600}]); a = list(self.e().s["trips"])[-1]; b = self.go(self.north, "2026-12-21", 600)
        self.legs = self.leg(a), self.leg(b); self.i = self.order(*self.legs)["trip"]; self.M = self.p.bookings.money
    def ask(self, op, **a): return self.one("cu1", f"trip_{op}", trip=self.i, **a)
    def got(self, op, **a): r = self.ask(op, **a); self.assertTrue(r["ok"], (op, r)); return r
    def it(self): return self.trips()[0]

    def test_the_cover_is_paid_with_the_journey_and_is_no_money_of_the_company(self):
        self.assertIsNone(self.got("ways")["cover"], "a ticket that can be given back for nothing until the evening before needs no cover"); self.i = self.order(*self.legs, kind="low")["trip"]
        w = self.got("ways"); self.assertEqual((w["cover"]["price"], w["plans"][0]["each"]), (450, 3000)); self.assertEqual(self.ask("cover", price=449)["why"], "changed"); self.got("cover", price=450); p = self.got("pay"); self.assertEqual(p["amount"], 9450); self.money(p["pay"])
        it = lambda: next(x for x in self.trips() if x["id"] == self.i); self.assertEqual((it()["state"], it()["cover"]["state"]), ("confirmed", "asked")); self.assertEqual(self.books()["1010"], 9000); self.assertEqual(self.due_back(), 0)
        self.M.cover_answer("lntrip", self.m, self.i, True); c = self.got("cost"); self.assertEqual((c["fee"], c["back"], c["helps"]), (9000, 0, 9000)); self.got("cancel", back=0); self.assertEqual((it()["cover"]["state"], it()["cover"]["claim"]), ("claimed", 9000))

    def test_a_company_that_cancels_gives_the_cover_back_too(self):
        self.i = self.order(*self.legs, kind="low")["trip"]; self.got("cover", price=450); self.money(self.got("pay")["pay"]); self.M.cover_answer("lntrip", self.m, self.i, True); st = lambda: self.M.card("lntrip", self.m, self.i)["cover"]
        go = lambda n: [self.act("max", *x) for x in (("cancel_trip", [self.legs[n]["trip"]]), ("cancel", [next(i for i, t in self.e().s["tickets"].items() if t["trip"] == self.legs[n]["trip"] and t["state"] == "live" and self.e().order(t["order"])["state"] == "confirmed")]))]
        go(0); self.assertEqual(st()["state"], "on", "the way back still stands"); go(1); self.assertEqual((st()["state"], st()["back"]), ("ended", 450))

    def test_a_lender_pays_both_ways_or_none(self):
        self.assertEqual(self.ask("lend", plan="parts3")["why"], "consent"); self.got("lend", plan="parts3", yes=True); self.assertEqual(self.ask("pay")["why"], "lender_asked"); self.t += 3600; self.assertEqual(self.it()["state"], "held", "kept while the lender decides")
        self.assertTrue(self.M.loan_answer("lntrip", self.m, self.i, True, "LEND-1", self.t)["ok"]); self.assertEqual((self.it()["state"], self.it()["loan"]["state"]), ("confirmed", "yes"))

    def test_a_lender_who_is_too_late(self):
        self.got("lend", plan="parts6", yes=True); self.t += 3 * 3600; self.assertEqual(self.M.loan_answer("lntrip", self.m, self.i, True, "LEND-2", self.t)["why"], "hold_over"); self.assertEqual(self.M.card("lntrip", self.m, self.i)["loan"]["state"], "late")

    def test_a_gift_pays_part_and_comes_back_as_a_gift(self):
        b = self.p.bookings; b.t = self.t; e = b.engine(self.m); g = e.plus.gift(7000, "RWF", 30, "GIFTONE"); e.plus.gift_paid(g["id"], 7000, "cash:1"); b.more.put(self.m, e.s["plus"]); self.assertEqual(self.one("cu1", "trip_gift_worth", business=self.m, code="gift-one", currency="RWF")["amount"], 7000)
        r = self.got("order_gift", code="giftone"); self.assertEqual((r["paid"], r["left"], self.it()["state"]), (7000, 0, "held")); p = self.got("pay"); self.assertEqual(p["amount"], 3000); self.money(p["pay"]); self.assertEqual(self.it()["state"], "confirmed")
        self.got("cancel", back=10000); q = self.got("gift_return")["gifts"][0]; self.assertEqual((q["amount"], self.due_back()), (7000, 3000), "the card's part waits for the payment partner"); self.assertEqual(self.ask("gift_return")["why"], "nothing_owed")

    def test_paid_later_or_it_ends_and_costs_nothing(self):
        self.assertEqual(self.ask("later")["why"], "pay_first", "the company does not offer it")
        for r in (self.route, self.north): self.act("max", "set_offer", [r, {"kinds": {"low": -1000, "free": 1500}, "facts": [], "later": True}])
        r = self.got("later"); self.assertEqual((r["state"], self.it()["pay_by"]), ("confirmed", r["pay_by"])); self.assertEqual(self.ask("change", leg=0, to={"trip": self.legs[0]["trip"], "from": 0, "to": 1})["why"], "pay_first"); self.assertEqual(self.ask("add", adds={"big": 1})["why"], "pay_first")
        b = self.order(*self.legs, who="cu2")["trip"]; self.yes("cu2", "trip_later", trip=b); self.t = r["pay_by"] - 3600; self.s.tick(self.t); p = self.got("pay"); self.assertEqual(p["until"], r["pay_by"]); self.money(p["pay"]); self.assertNotIn("pay_by", self.it()); self.t = r["pay_by"] + 60; self.s.tick(self.t)
        self.assertEqual(self.it()["state"], "confirmed"); self.assertEqual([x for x in self.trips("cu2") if x["state"] == "confirmed"], []); self.assertEqual(self.due_back(), 0)
        c = self.order(self.legs[0], who="cu3", kind="low")["trip"]; self.assertEqual(self.one("cu3", "trip_later", trip=c)["why"], "pay_first", "a fixed ticket is paid now")

    def test_somebody_else_never_sees_it(self): self.assertEqual({self.one("cu2", f"trip_{o}", trip=self.i, price=500, plan="parts3", yes=True, code="X")["why"] for o in ("ways", "cover", "lend", "order_gift", "gift_return")}, {"none"})


del TripBase
if __name__ == "__main__": unittest.main()
