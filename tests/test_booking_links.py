"""LynkBooking with LynkCart (section 8, link booking-checkout): a held booking paid by several people, or by someone else. Every figure
is worked by hand in the comment beside it."""
import os, unittest
from uuid import uuid4

from contract.tools.validate_contract import uuid7

from services import tracking as T
from services.platform import Platform

T0 = T.epoch("2026-12-01T10:00:00Z"); H = 3600


class Links(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        self.p = Platform(); self.m, self.b = str(uuid4()), uuid7(); self.l, self.co = self.p.booking_links, self.p.checkout
        self.p.business.create(self.m, "Hotel", "shop", "US", "USD", now=T0)
        self.done = []
        def confirm(m, b):
            self.done.append(b)
            self.p.cloud.event(m, "BookingConfirmed", {"booking_id": b, "kind": "stay", "place_id": str(uuid4()), "starts_at": "2026-12-10T15:00:00Z", "minutes": 1200, "guests": 3, "source": "own_link", "total": 6500, "currency": "USD"}, now=T0 + 9)
        self.l.paid_in_full = confirm

    def paid(self): return [(e["payload"]["part"], e["payload"]["amount"]) for e in self.p.c.store.of(self.m, "BookingPaid")]

    def pay(self, code, member=None, at=T0 + 60):
        return self.co.provider_answer(self.co.ask(code, member=member, now=at), True, reference=f"SBX-{at}", now=at + 1)

    def test_three_people_pay_65_00_and_the_booking_is_told_once_at_the_end(self):
        got = self.l.make(self.m, self.b, 6500, T0 + 24 * H, "desk", people=["a", "b", "c"], now=T0)
        self.pay(got["code"], "a"); self.pay(got["code"], "b", T0 + 70)
        self.assertEqual(self.done, []); self.assertEqual(self.paid(), [])                   # two of three: nothing is booked
        self.assertEqual(self.l.state(self.m, self.b)["paid"], 4334)                         # 6500/3 = 2166 and 2 over: 2167 + 2167
        self.pay(got["code"], "c", T0 + 80)
        self.assertEqual(self.done, [self.b])
        self.assertEqual(self.paid(), [("deposit", 2167), ("deposit", 2167), ("balance", 2166)])   # together 6500
        self.l.tick(T0 + 25 * H); self.assertEqual(self.l.state(self.m, self.b)["back"], 0)

    def test_someone_else_pays_it_all(self):
        got = self.l.make(self.m, self.b, 6500, T0 + H, "desk", now=T0); self.pay(got["code"])
        self.assertEqual(self.paid(), [("full", 6500)])
        with self.assertRaises(ValueError): self.co.ask(got["code"], now=T0 + 90)            # nothing is due any more

    def test_the_place_goes_when_time_is_over_and_what_was_paid_is_owed_back(self):
        got = self.l.make(self.m, self.b, 6500, T0 + H, "desk", people=["a", "b"], now=T0)
        late = self.co.ask(got["code"], member="b", now=T0 + 50 * 60); self.pay(got["code"], "a")
        self.assertEqual(self.l.tick(T0 + H), [{"merchant": self.m, "booking": self.b, "refund_due": 3250}]); self.assertEqual(self.l.tick(T0 + H + 1), [])
        self.assertEqual(self.co.state(got["link"], T0 + H), "stopped")
        with self.assertRaises(ValueError): self.co.ask(got["code"], member="b", now=T0 + H + 5)
        self.co.provider_answer(late, True, reference="SBX-LATE", now=T0 + H + 9)                   # already on its way when the time ended
        self.assertEqual(self.l.state(self.m, self.b)["back"], 6500); self.assertEqual((self.done, self.paid()), ([], []))

    def test_one_link_at_a_time_only_while_kept_and_no_code_or_person_in_an_event(self):
        with self.assertRaises(ValueError): self.l.make(self.m, self.b, 6500, T0, "desk", now=T0)
        got = self.l.make(self.m, self.b, 6500, T0 + H, "desk", people=["ana", "ben"], now=T0)
        with self.assertRaises(ValueError): self.l.make(self.m, self.b, 6500, T0 + H, "desk", now=T0 + 1)
        text = str(self.p.c.store.since(self.m, 0)); self.assertNotIn(got["code"], text); self.assertNotIn("ana", text)


if __name__ == "__main__": unittest.main()
