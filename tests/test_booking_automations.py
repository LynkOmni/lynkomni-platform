"""LynkBooking's automations of build section 8 (services/booking_automations.py). Every expected figure is worked by hand beside it."""
import json, os, sys, time, unittest
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from contract.tools.validate_contract import uuid4  # noqa: E402
from services.platform import Platform  # noqa: E402

T0 = 1796720400                                                              # 8 December 2026, 09:00 UTC, a Tuesday
H, D = 3600, 86400
stamp = lambda t: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


class Base(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform(); self.b = self.p.booking_auto; self.f = self.p.flow; self.place = uuid4(); self.m = uuid4(); self.m2 = uuid4()
        for m in (self.m, self.m2): self.p.register(m, "US")
        self.sent = []
        real = self.p.notifier.notify
        self.p.notifier.notify = lambda kid, person, *a, **k: (self.sent.append((kid, person)), real(kid, person, *a, **k))[1]

    def book(self, bid, start, minutes=60, m=None, kind="appointment", customer="rec1", total=5000):
        self.p.c.store.append(m or self.m, "server", "BookingConfirmed", {"booking_id": bid, "kind": kind, "place_id": self.place, "starts_at": stamp(start), "minutes": minutes,
                              "guests": 1, "source": "lynkbooking", "total": total, "currency": "USD", **({"customer_id": customer} if customer else {})})

    def ev(self, type_, bid, m=None, **p): self.p.c.store.append(m or self.m, "server", type_, {"booking_id": bid, **p})


class Reminder(Base):
    def test_once_the_day_before_and_yes_says_i_am_coming(self):
        self.book("b1", T0 + 30 * H)
        self.assertEqual(self.f.tick("hourly", [self.m], now=T0), [], "30 hours before is too early")
        self.f.tick("hourly", [self.m], now=T0 + 7 * H)                       # 23 hours before
        self.f.tick("hourly", [self.m], now=T0 + 8 * H)
        self.assertEqual([k for k, _ in self.sent].count("booking_reminder"), 1)
        out = self.p.message_desk.reply_text("rec1", self.m, "yes", T0 + 9 * H)
        self.assertEqual(out["result"], "coming"); self.assertTrue(self.b.bk.get(f"{self.m}|b1")["coming"])

    def test_a_booking_that_moved_is_reminded_of_at_its_new_time(self):
        self.book("b1", T0 + 30 * H, 90); self.ev("BookingRescheduled", "b1", starts_at=stamp(T0 + 100 * H), by="customer")
        self.assertEqual(self.f.tick("hourly", [self.m], now=T0 + 7 * H), [], "23 hours before the old time")
        self.f.tick("hourly", [self.m], now=T0 + 77 * H)                      # 23 hours before the new one
        self.assertEqual([k for k, _ in self.sent].count("booking_reminder"), 1)
        r = self.b.bk.get(f"{self.m}|b1"); self.assertEqual((r["from"], r["to"]), (T0 + 100 * H, T0 + 100 * H + 90 * 60))

    def test_nobody_is_reminded_of_a_cancelled_booking(self):
        self.book("b1", T0 + 20 * H); self.ev("BookingCancelled", "b1", by="customer", fee=0, currency="USD")
        self.assertEqual(self.f.tick("hourly", [self.m], now=T0), [])


class PriceAlert(Base):
    ASK = {"date": "2026-12-20", "nights": 2, "guests": 2}

    def test_told_once_at_the_price_they_set(self):
        price = {"total": 13000, "currency": "USD"}; self.b.quote = lambda l, a: dict(price)
        with self.assertRaises(PermissionError): self.b.follow("ann", "lakeview", self.ASK, 12000, "USD")
        self.p.billing.set_plan("ann", "lynkbooking", "plus")
        a = self.b.follow("ann", "lakeview", self.ASK, 12000, "USD")
        self.assertEqual(self.b.follow("ann", "lakeview", self.ASK, 11000, "USD"), a, "the same place and nights is one alert")
        self.assertEqual(self.f.tick("hourly", ["ann"], now=T0), [])
        price["total"] = 11000
        self.assertEqual(self.f.tick("hourly", ["ann"], now=T0 + H)[0]["told"], 1)
        price["total"] = 9000
        self.assertEqual(self.f.tick("hourly", ["ann"], now=T0 + 2 * H), [], "told once only")
        self.assertEqual(self.sent, [("booking_price_fell", "ann")])

    def test_another_currency_and_a_past_day_never_tell(self):
        self.p.billing.set_plan("ann", "lynkbooking", "plus"); self.b.follow("ann", "x", self.ASK, 12000, "USD")
        self.b.quote = lambda l, a: {"total": 100, "currency": "EUR"}
        self.assertEqual(self.f.tick("hourly", ["ann"], now=T0), [])
        self.b.quote = lambda l, a: {"total": 100, "currency": "USD"}
        self.assertEqual(self.f.tick("hourly", ["ann"], now=T0 + 13 * D), [])
        self.assertEqual(self.b.alerts.items()[0][1]["state"], "over")


class Disruption(Base):
    def journey(self):
        """Bus 10:00 to 12:30, a walk at 14:00, a room from 15:00 to 11:00 the next day, dinner at 19:00: three businesses' records, one person."""
        self.book("bus", T0 + H, 150, kind="transport"); self.book("walk", T0 + 5 * H, 120, m=self.m2, kind="tour")
        self.book("room", T0 + 6 * H, 1200, m=self.m2, kind="stay"); self.book("dinner", T0 + 10 * H, 90, m=self.m2, kind="table")
        self.ev("BookingPaid", "bus", part="full", amount=5000, currency="USD", provider_reference="p1")
        for m, b in ((self.m, "bus"), (self.m2, "walk"), (self.m2, "room"), (self.m2, "dinner")): self.b.bind("ann", m, b)

    def test_a_late_bus_breaks_only_what_cannot_be_reached(self):
        self.journey(); moved = []
        self.b.options = lambda m, b, free: [{"id": f"o{i}", "starts_at": stamp(free + i * H), "more": 0} for i in range(5)]
        self.b.mover = lambda m, b, o: moved.append((b, o)) or True
        out = self.b.late("ann", self.m, "bus", 120, now=T0 + 2 * H)          # ends 12:30 + 2 h = 14:30, and 30 minutes to go on: free from 15:00
        t = self.b.trip("ann", out[0]["trip"])
        self.assertEqual([(x["booking"], x["short_min"], len(x["options"])) for x in t["parts"]], [("walk", 60, 3)])   # 15:00 - 14:00 = 60; at most 3 options
        self.assertEqual(t["refund_due"], 0, "a late part is still given")
        self.assertEqual(moved, [], "nothing moves by itself")
        with self.assertRaises(KeyError): self.b.choose("bob", t["id"], "walk", "o1")
        with self.assertRaises(ValueError): self.b.choose("ann", t["id"], "walk", "o9")
        self.assertEqual(self.b.choose("ann", t["id"], "walk", "o1"), "moved"); self.assertEqual(self.b.choose("ann", t["id"], "walk", "o2"), "moved")
        self.assertEqual(moved, [("walk", "o1")], "one choice, moved once")

    def test_a_cancelled_bus_names_the_rest_and_the_money_due(self):
        self.journey(); self.ev("BookingCancelled", "bus", by="business", fee=0, currency="USD")
        d = self.f.drafts("ann")[0]["did"]; t = self.b.trip("ann", d["trip"])
        self.assertEqual(([x["booking"] for x in t["parts"]], t["refund_due"]), (["walk", "dinner"], 5000), "the room is kept; the bus was paid and is not given")
        self.assertIn(("booking_trip_changed", "ann"), self.sent)

    def test_a_part_that_costs_to_move_shows_the_cost_and_no_free_times(self):
        self.journey(); self.b.fee = lambda m, b: 1500; self.b.options = lambda *a: [{"id": "o", "starts_at": "", "more": 0}]
        t = self.b.trip("ann", self.b.late("ann", self.m, "bus", 120, now=T0)[0]["trip"])
        self.assertEqual((t["parts"][0]["fee_minor"], t["parts"][0]["options"]), (1500, []))

    def test_a_person_who_cancels_themselves_is_not_disturbed(self):
        self.journey(); self.ev("BookingCancelled", "bus", by="customer", fee=0, currency="USD")
        self.assertEqual(self.f.drafts("ann"), [])


class Queue(Base):
    def test_a_booked_time_is_called_at_its_time_and_once(self):
        from dv.box import LocalRejection, LynkDVBox
        from people.keeper import QueueKeeper
        q, boss, dev = self.p.queue, uuid4(), uuid4()
        self.p.billing.set_plan(self.m, "lynkqueue", "pro"); q.add_manager(self.m, boss)
        qp = q.add_place(self.m, boss, country="US", tz="UTC", now=T0); sec = q._sections(qp)[0]["code"]
        self.b.link_queue(self.m, boss, self.place, qp, sec)
        with self.assertRaises(PermissionError): self.b.link_queue(self.m, "nobody", self.place, qp, sec)
        self.book("off", T0 + H); self.f.set_on(self.m, "queue-appointments")
        self.book("b1", T0 + H); self.book("b2", T0 + 2 * H); self.book("b3", T0 + 30 * H); self.book("tour", T0 + H, kind="tour")
        self.ev("BookingCancelled", "b2", by="customer", fee=0, currency="USD")
        pack = q.add_device(self.m, qp, dev, "reception", boss, now=T0)
        self.assertEqual(q.pack(dev, now=T0)["appointments"], [{"booking": "b1", "section": sec, "minute": 600}], "10:00 is minute 600; off, cancelled, tomorrow and a tour stay out")
        k = QueueKeeper(LynkDVBox(self.m, qp, dev, boss, "manager", now=datetime.fromtimestamp(T0, tz=timezone.utc)), q.pack(dev, now=T0))
        t = k.issue_booked("b1"); self.assertEqual(k.tickets[t["ticket_id"]]["appointment"], 600)
        for again in ("b1", "b3"):
            with self.assertRaises(LocalRejection): k.issue_booked(again)
        self.assertNotIn("rec1", json.dumps(pack) + json.dumps(q.pack(dev, now=T0)), "no customer on the device")


class Survey(Base):
    def test_only_a_guest_who_came_is_asked_and_only_after_the_visit(self):
        self.p.billing.set_plan(self.m, "lynksurvey", "max"); asked = []
        self.p.survey.ask_after = lambda m, service, person=None, now=None, **k: asked.append((service, person)) or {"survey_id": "s"}
        self.f.set_on(self.m, "survey-after-stay")
        self.book("b1", T0 + H); self.book("b2", T0 + H, customer="rec2"); self.ev("BookingCheckedIn", "b1")
        self.f.tick("hourly", [self.m], now=T0 + H + 1800); self.assertEqual(asked, [])
        self.f.tick("hourly", [self.m], now=T0 + 2 * H + 1); self.f.tick("hourly", [self.m], now=T0 + 4 * H)
        self.assertEqual(asked, [("booking", "rec1")])


class HeldMoney(Base):
    def test_a_person_confirms_and_only_the_provider_charges(self):
        self.b.held(self.m, "h1", 20000, "USD", T0 + 5 * D)
        with self.assertRaises(ValueError): self.b.service_given(self.m, "h1", 20001, now=T0)
        did = self.b.service_given(self.m, "h1", 12500, now=T0)[0]
        self.assertEqual((did["charge_minor"], did["back_minor"]), (12500, 7500))                 # 200.00 - 125.00 = 75.00 goes free
        d = self.f.drafts(self.m)[0]["id"]; asked = []
        with self.assertRaises(PermissionError): self.b.confirm_charge(self.m, d, "o1", "owner", now=T0)
        self.b.capture = asked.append
        with self.assertRaises(PermissionError): self.b.confirm_charge(self.m, d, "s1", "staff", now=T0)
        self.assertEqual(self.b.confirm_charge(self.m, d, "o1", "owner", now=T0), "sent")
        self.assertEqual((len(asked), asked[0]["charge"], self.b.holds.get(f"{self.m}|h1")["state"]), (1, 12500, "sent"), "sent is not charged")
        self.assertEqual([self.b.capture_answer(self.m, "h1", True), self.b.capture_answer(self.m, "h1", False)], ["charged", "charged"])

    def test_a_hold_that_ended_charges_nothing(self):
        self.b.held(self.m, "h1", 20000, "USD", T0 + D); self.b.capture = lambda h: self.fail("asked the provider")
        self.b.service_given(self.m, "h1", 20000, now=T0)
        self.assertEqual(self.b.confirm_charge(self.m, self.f.drafts(self.m)[0]["id"], "o1", "owner", now=T0 + D), "expired")


class Quiet(Base):
    def test_no_event_carries_a_person(self):
        self.book("b1", T0 + 20 * H, customer=None); self.b.bind("ann-secret", self.m, "b1"); self.f.tick("hourly", [self.m], now=T0)
        rows = [e for e in self.p.c.store.since(self.m, 0) if e["type"] != "BookingConfirmed"]
        self.assertNotIn("ann-secret", json.dumps([e["payload"] for e in rows]))


if __name__ == "__main__":
    unittest.main()
