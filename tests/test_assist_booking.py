"""LynkAssist and LynkChat with LynkBooking (section 8; services/assist_booking.py, services/office_chat.py): it finds and suggests, waits for a yes, and shows the cost with the question."""
import json

from services import assist_register as AR
from services.assist_booking import BOOKING_ACTIONS, BookingAssist
from tests._signup import confirm_contacts
from tests.test_booking_automations import Base, D, H, T0

ROW = lambda n, total, cur="USD": {"listing": n, "name": n.title(), "total": total, "currency": cur, "date": "2026-12-20", "customer": "someone else"}


class Desk:
    def __init__(s): s.rows, s.cancelled = [ROW("lakeview", 13000), ROW("hilltop", 8400)], []
    def find(s, service, ask): return s.rows
    def plan(s, parts, ask): return s.rows[: len(parts)]
    def cancel(s, m, b, who): s.cancelled.append(b); return {"back_minor": 5000}


class Assist(Base):
    def setUp(self):
        super().setUp(); a = self.p.account; self.who = a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True)["person"]; confirm_contacts(a, self.who, T0)
        a.finish_sign_up(self.who, "pk-1", "Grace's phone", "pii_1", "pii_2", password="river stones under moonlight", now=T0)
        self.desk = Desk(); self.x = BookingAssist(a, self.b, self.desk)
        self.book("b1", T0 + 3 * D); self.b.bind(self.who, self.m, "b1"); self.ev("BookingPaid", "b1", part="full", amount=5000, currency="USD", provider_reference="p")

    def do(self, action, **k): return self.x.do(self.who, action, now=T0, **k)

    def test_the_register_decides(self):
        for a in BOOKING_ACTIONS: self.assertEqual((AR.ACTIONS[a]["status"], AR.ACTIONS[a]["roles"]), ("built", ["person"]), a)
        self.assertEqual([AR.ACTIONS[a]["class"] for a in BOOKING_ACTIONS], ["A", "A", "B", "B"])

    def test_finding_and_planning_hold_nothing_and_are_kept_nowhere(self):
        r = self.do("booking_find", service="hotel", date="2026-12-20", guests=2, nights=2)["result"]
        self.assertEqual((r["booked"], len(r["places"])), (False, 2)); self.assertNotIn("customer", json.dumps(r))
        p = self.do("booking_plan", parts=["hotel", "tour"], date="2026-12-20", most=20000, currency="USD")["result"]
        self.assertEqual((p["totals"], p["inside"]), ({"USD": 21400}, False))                     # 130.00 + 84.00 = 214.00, over 200.00
        self.desk.rows = [ROW("a", 100), ROW("b", 200, "EUR")]
        p = self.do("booking_plan", parts=["hotel", "tour"], date="2026-12-20", most=20000, currency="USD")["result"]
        self.assertEqual((p["totals"], p["inside"]), ({"USD": 100, "EUR": 200}, False), "two currencies are never added, so it is never said to fit")
        self.assertEqual([e["result"] for e in self.x.everything_done(self.who)], [{"places": 2}] * 3)
        for bad in (dict(service="spaceship", date="2026-12-20"), dict(service="hotel", date="2026-12-01"), dict(service="hotel", date="2026-12-20", guests=21)):
            with self.assertRaises(ValueError): self.do("booking_find", **bad)

    def test_cancelling_shows_the_cost_with_the_question_and_waits(self):
        self.b.fee = lambda m, b: 1500
        r = self.do("booking_cancel", merchant=self.m, booking="b1")
        self.assertEqual((r["needs"], r["preview"]), ("confirm", {"fee_minor": 1500, "currency": "USD", "back_minor": 3500})); self.assertEqual(self.desk.cancelled, [])
        self.do("booking_cancel", merchant=self.m, booking="b1", confirmed=True); self.assertEqual(self.desk.cancelled, ["b1"])

    def test_moving_only_to_a_free_time_and_only_your_own(self):
        moved = []; self.b.options = lambda *a: [{"id": "o1"}]; self.b.mover = lambda m, b, o: moved.append(o) or True
        self.assertEqual(self.do("booking_move", merchant=self.m, booking="b1", option="o1")["needs"], "confirm"); self.assertEqual(moved, [])
        self.assertTrue(self.do("booking_move", merchant=self.m, booking="b1", option="o1", confirmed=True)["result"]["moved"])
        with self.assertRaises(ValueError): self.do("booking_move", merchant=self.m, booking="b1", option="o7", confirmed=True)
        self.book("b2", T0 + D)
        with self.assertRaises(ValueError): self.do("booking_cancel", merchant=self.m, booking="b2", confirmed=True)
        self.b.fee = lambda m, b: 1
        with self.assertRaises(ValueError): self.do("booking_move", merchant=self.m, booking="b1", option="o1", confirmed=True)


class ChatCard(Base):
    def test_a_booking_card_for_its_own_customer_opens_the_booking_page(self):
        oc = self.p.office_chat; self.book("b1", T0 + D, customer=None); conv = oc.open(self.m)
        c = oc.card(self.m, conv, "booking", "b1")
        self.assertEqual((c["body"]["to_pay_minor"], c["body"]["state"], sorted(c["actions"])), (5000, "confirmed", ["cancel", "move"]))
        self.assertEqual(oc.act(self.m, conv, "booking", "b1", "move"), {"opens": "lynkbooking", "booking": "b1", "step": "move"})
        self.ev("BookingCancelled", "b1", by="customer", fee=0, currency="USD")
        self.assertEqual(oc.card(self.m, conv, "booking", "b1")["actions"], [])
        with self.assertRaises(PermissionError): oc.act(self.m, conv, "booking", "b1", "move")
        with self.assertRaises(ValueError): oc.card(self.m2, oc.open(self.m2), "booking", "b1")


for _n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Assist, _n, None)
