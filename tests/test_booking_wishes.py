"""A price of its own and a look at the place first (services/booking_wishes.py). Figures by hand: a hall is 60.00 an hour, so four hours are 240.00; its own price for this party is 200.00."""
import json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import bookings as B  # noqa: E402
from tests.test_bookings_cloud import Base  # noqa: E402

D = 86400


class Wishes(Base):
    def setUp(self):
        super().setUp(); self.n = 0; u = self.ok(self.m, "unit", place=self.place, name="Hall", kind="space", fits=80)["id"]
        self.hall = self.ok(self.m, "service", place=self.place, name="Hall", way="thing", kind="space", price=6000, currency="USD", more={"per": "hour", "minutes": 60, "step": 30, "needs": [[u]], "late_bp": 5000, "rule": "standard", "cash": False, "approve": True})["id"]; self.at = B.at("2027-02-10", 1080, "America/New_York")
    def ask(self, **x): return {"service": self.hall, "kind": "price", "start": self.at, "minutes": 240, "guests": 60, "words": "A wedding. Call me on +1 212 555 0100", "key": "a", **x}
    def one(self, who="cu1"): return self.ok(who, "wishes")["wishes"][-1]
    def pay(self, code): self.n += 1; C = self.p.checkout; C.provider_answer(C.ask(code, now=self.t + 5), True, reference=f"W-{self.n}", now=self.t + 6)

    def test_a_price_of_its_own_is_held_and_paid_like_any_order(self):
        w = self.ok("cu1", "wish", **self.ask())["wish"]; self.assertEqual(self.ok("cu1", "wish", **self.ask())["wish"], w, "pressed twice"); self.assertEqual(self.do("cu1", "wish", **self.ask(key="b"))["why"], "same"); self.assertIn(self.m, [x for k, x in self.sent if k == "booking_guest_needs"])
        self.ok("cu2", "price", service=self.hall, ask={"start": self.at, "minutes": 60, "guests": 5}); x, = self.ok("dee", "wishes", desk=True)["wishes"]; self.assertTrue(x["free"]); self.assertEqual(x["state"], "asked")
        self.assertEqual(self.do("cu1", "wish_yes", wish=w, total=20000)["why"], "not_allowed"); self.assertEqual(self.do("dee", "wish_yes", wish=w, total=0)["why"], "not_whole"); self.ok("dee", "wish_yes", wish=w, total=20000, words="With the kitchen."); self.assertEqual(self.do("dee", "wish_no", wish=w)["why"], "state")
        x = self.one(); self.assertEqual((x["state"], x["total"], x["order"], x["word"], x["until"]), ("offered", 20000, w, "With the kitchen.", self.t + 2 * D)); self.assertEqual(self.ok("cu2", "price", service=self.hall, ask={"start": self.at, "minutes": 60, "guests": 5})["why_not"], "full", "held for the two days")
        p = self.ok("cu1", "order_pay", order=w); self.assertEqual(p["amount"], 20000); self.assertEqual(self.do("cu2", "order_pay", order=w)["why"], "none"); self.pay(p["pay"]); self.assertEqual(self.one()["state"], "booked"); b = self.ok("cu1", "mine")["bookings"][-1]; self.assertEqual((b["state"], b["quote"]["total"]), ("confirmed", 20000), "the yes was given before")
        self.assertEqual(self.ok("cu1", "cost", order=w)["fee"], 0); self.assertNotIn("wedding", json.dumps(self.log(), default=str)); self.t = self.at + 31 * D; self.b.tick(self.t); self.assertEqual(self.b.wishes.w.items(), [])

    def test_nobody_paid_and_the_time_is_free_again(self):
        w = self.ok("cu1", "wish", **self.ask())["wish"]; self.ok("dee", "wish_yes", wish=w, total=20000); self.t += 2 * D + 1; self.b.tick(self.t); self.assertEqual(self.one()["state"], "ended"); self.assertIsNone(self.ok("cu2", "price", service=self.hall, ask={"start": self.at, "minutes": 60, "guests": 5})["why_not"]); self.assertEqual(self.do("cu1", "order_pay", order=w)["why"], "hold_over")

    def test_a_look_first_is_free_and_has_a_ticket(self):
        w = self.ok("cu1", "wish", **self.ask(kind="visit", minutes=0, start=self.at - 5 * D))["wish"]; self.ok("dee", "wish_yes", wish=w); b, = self.ok("cu1", "mine")["bookings"]; self.assertEqual((b["state"], b["quote"]["total"], b["to"] - b["from"]), ("confirmed", 0, 1800)); self.assertEqual(self.one()["state"], "booked"); self.assertTrue(self.ok("cu1", "ticket", booking=b["id"])["code"]); self.assertEqual(self.ok("cu1", "order_cancel", order=w, back=0)["fee"], 0); self.assertEqual(self.one()["state"], "cancelled")

    def test_what_is_refused(self):
        self.assertEqual(self.do("cu1", "wish", **self.ask(service=self.cut))["why"], "no_service"); self.assertEqual(self.do("cu1", "wish", **self.ask(guests=500))["why"], "full"); self.assertEqual(self.do("cu1", "wish", **self.ask(start=self.t - 5))["why"], "past"); w = self.ok("cu1", "wish", **self.ask())["wish"]
        self.assertEqual(self.do("cu2", "wish_off", wish=w)["why"], "none"); self.ok("cu1", "wish_off", wish=w); self.assertEqual(self.do("dee", "wish_yes", wish=w, total=5)["why"], "state"); w = self.ok("cu1", "wish", **self.ask(key="c"))["wish"]; self.ok("cu2", "hold", service=self.hall, ask={"start": self.at, "minutes": 60, "guests": 5}); self.assertFalse(self.ok("dee", "wishes", desk=True)["wishes"][0]["free"]); self.assertEqual(self.do("dee", "wish_yes", wish=w, total=20000)["why"], "full"); self.ok("dee", "wish_no", wish=w, words="Sorry, taken."); self.assertEqual((self.one()["state"], self.one()["word"]), ("no", "Sorry, taken."))


if __name__ == "__main__": unittest.main()
