"""What LynkBooking, LynkHR and LynkStock tell a health place by themselves (services/health_links.py). Invented people and figures;
every expected figure is worked by hand beside it (TST-001)."""
import datetime
import json
import os
import time
import unittest

os.environ["LYNK_MODE"] = "sandbox"

from contract.tools.validate_contract import uuid7
from tests.test_health_automations import Case, D, H, T0


def iso(t):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


class Links(Case):
    def setUp(self):
        super().setUp()
        self.l, self.room, self.cust = self.p.health_links, uuid7(), uuid7()
        for x in ("booking-health", "hr-health", "stock-health"):
            self.p.shared.set_link("m-clinic", x, True, "own")
        self.l.pair(self.place, "own", "booking_place", self.room)
        self.l.pair(self.place, "rex", "customer", self.cust, self.ann)

    def ev(self, type_, **d):
        self.p.c.store.append("m-clinic", "server", type_, d)

    def book(self, at, cust=None, room=None, kind="appointment"):
        b = uuid7()
        self.ev("BookingConfirmed", booking_id=b, kind=kind, place_id=room or self.room, starts_at=iso(at), minutes=20, guests=1, source="own_link", total=0, currency="RWF", **({"customer_id": cust or self.cust}))
        return b

    def made(self):
        return [f["ref"] for f in self.a._facts(self.place, "BookingMade")]

    def test_an_appointment_reaches_the_person_and_a_missed_one_the_nurse(self):
        when = T0 + 2 * D
        self.a.fact(self.place, "DateDue", "v1", T0, who=self.ref(self.ann), at=when)
        b = self.book(when)
        self.assertEqual([(t["what"], t["record"], t["at"]) for t in self.told("appointment")], [("appointment", self.ref(self.ann), when)])
        self.clock(now=when - D)
        self.assertEqual(len(self.told("appointment")), 2)                                              # made, and a day before
        self.now = when + H
        self.ev("BookingNoShow", booking_id=b, fee=0, currency="RWF")
        self.assertEqual(len(self.told("appointment_missed")), 1)
        self.clock(now=when + D + 2 * H)
        self.assertEqual([t["p"] for t in self.tasks("missed_visit")], [self.ann], "a date was due, so the visit was important")

    def test_a_visit_called_off_is_never_reminded_and_only_the_customers_place_is_offered(self):
        self.a.fact(self.place, "WaitingForPlace", "w1", T0, who=self.ref(self.ben), since=1)
        a, b = self.book(T0 + 3 * D), self.book(T0 + 3 * D)
        n = len(self.told("appointment"))
        self.ev("BookingCancelled", booking_id=a, by="business", fee=0, currency="RWF")
        self.clock()
        self.assertEqual(self.told("place_offered"), [], "the place closed that hour itself")
        self.ev("BookingCancelled", booking_id=b, by="customer", fee=0, currency="RWF")
        self.clock(now=T0 + H)
        self.assertEqual([t["record"] for t in self.told("place_offered")], [self.ref(self.ben)])
        self.clock(now=T0 + 2 * D)
        self.assertEqual((len(self.told("appointment")), self.made()), (n, []))

    def test_what_is_not_paired_or_is_no_appointment_is_left_alone(self):
        self.book(T0 + D, room=uuid7())
        self.book(T0 + D, kind="table")
        self.assertEqual(self.made(), [])
        self.book(T0 + D, cust=uuid7())
        self.assertEqual((len(self.made()), self.told("appointment")), (1, []), "nobody chose a way for this customer yet")

    def test_nothing_passes_before_the_owner_says_so_or_after_it_is_switched_off(self):
        self.p.shared.set_link("m-clinic", "booking-health", False, "own")
        self.book(T0 + D)
        self.assertEqual(self.made(), [])
        self.assertEqual(self.l.db.execute("select count(*) from hl_in").fetchone()[0], 0)

    def test_only_the_right_people_pair_and_only_what_exists(self):
        with self.assertRaises(PermissionError):
            self.l.pair(self.place, "nia", "booking_place", uuid7())
        with self.assertRaises(KeyError):
            self.l.pair(self.place, "rex", "customer", uuid7(), "d1-P999")
        with self.assertRaises(KeyError):
            self.l.pair(self.place, "own", "staff", uuid7(), "nobody")
        with self.assertRaises(ValueError):
            self.l.pair(self.place, "own", "illness", "x", "y")
        self.l.unpair(self.place, "own", "booking_place", self.room)
        self.book(T0 + D)
        self.assertEqual(self.made(), [])

    def test_an_absence_asks_for_cover_and_never_says_why(self):
        nia, r = uuid7(), uuid7()
        self.l.pair(self.place, "own", "staff", nia, "nia")
        self.ev("LeaveRequested", request_id=r, staff_id=nia, kind="sick", half_days=4, first_day="2027-03-10", last_day="2027-03-11")
        self.assertEqual(self.tasks("find_cover"), [], "asked is not approved")
        self.ev("LeaveAnswered", request_id=r, answer="approved", by="own")
        t, = self.tasks("find_cover")
        self.assertNotIn("bookings", t)
        kept = str(self.l.db.execute("select * from hl_leave").fetchall()) + str(self.l.db.execute("select * from hl_in").fetchall()) + json.dumps(t) + json.dumps(self.a._facts(self.place, "StaffAbsent"))
        self.assertNotIn("sick", kept)
        self.ev("LeaveCancelled", request_id=r)
        self.assertEqual((self.tasks("find_cover"), self.a._facts(self.place, "StaffAbsent")), ([], []))

    def test_goods_that_are_medicines_wait_to_be_counted(self):
        a, b, soap = uuid7(), uuid7(), uuid7()
        self.l.pair(self.place, "own", "item", a, "Sample A")
        self.l.pair(self.place, "own", "item", b, "Sample B")
        line = lambda p, q: {"product_id": p, "quantity_milli": q}
        self.ev("StockReceived", stock_receipt_id=uuid7(), lines=[line(a, 40_000), line(b, 1_500), line(soap, 9_000)])
        t, = self.tasks("receive_stock", "pia")
        self.assertEqual((t["lines"], t["unclear"]), ([{"item": "Sample A", "qty": 40}], 1), "one and a half packs is never rounded; soap is no medicine")
        self.ev("StockReceived", stock_receipt_id=uuid7(), lines=[line(soap, 9_000)])
        self.assertEqual(len(self.tasks("receive_stock", "pia")), 1)
        self.assertNotIn("Sample A", str(self.l.db.execute("select * from hl_pairs").fetchall()))

    def test_a_failure_never_stops_the_other_service_and_is_tried_again(self):
        real, self.a.fact = self.a.fact, None
        try:
            with self.assertLogs("lynkomni.health", "ERROR"):
                self.book(T0 + D)
        finally:
            self.a.fact = real
        self.assertEqual(self.made(), [])
        self.clock("minutely", T0 + 60)
        self.assertEqual(len(self.made()), 1)
        self.clock("minutely", T0 + 120)
        self.assertEqual(self.l.db.execute("select count(*) from hl_in").fetchone()[0], 0)
        self.assertEqual(len(self.told("appointment")), 1)


    def test_a_booking_that_failed_and_was_then_called_off_is_not_left_standing(self):
        real, self.a.fact = self.a.fact, None
        try:
            with self.assertLogs("lynkomni.health", "ERROR"):
                b = self.book(T0 + D)
                self.ev("BookingCancelled", booking_id=b, by="business", fee=0, currency="RWF")
        finally:
            self.a.fact = real
        self.clock("minutely", T0 + 60)
        self.assertEqual(self.made(), [], "made first, called off second, whatever failed in between")

    def test_one_visit_is_reminded_by_one_service(self):
        a, b = self.book(T0 + D), self.book(T0 + D, cust=uuid7())
        self.assertEqual((self.l.reminds("m-clinic", a), self.l.reminds("m-clinic", b)), (True, False), "the second chose no way with the clinic")

    # ---- the page where the links are switched and matched
    def one(self, by="own", now=None):
        return self.l.overview(self.place, by, now or self.now)

    def test_only_the_owner_switches_and_each_role_sees_its_own_part(self):
        self.assertEqual(self.one()["links"], [{"id": x, "on": True} for x in ("booking-health", "hr-health", "stock-health")])
        self.l.switch(self.place, "own", "hr-health", False)
        self.assertFalse(self.p.shared.link_on("m-clinic", "hr-health"), "the same switch as on the owner's page of consents")
        for by in ("rex", "nia", "pia"):
            with self.assertRaises(PermissionError):
                self.l.switch(self.place, by, "hr-health", True)
        with self.assertRaises(ValueError):
            self.l.switch(self.place, "own", "proj-acc", True)
        self.assertEqual({d["kind"] for d in self.one()["done"]}, {"booking_place", "customer"})
        self.assertEqual({d["kind"] for d in self.one("rex")["done"]}, {"customer"}, "reception matches people only")
        self.assertEqual(self.one("pia")["done"], [], "the pharmacist matches medicines only")
        with self.assertRaises(PermissionError):
            self.one("stranger")

    def test_an_appointment_waits_for_its_match_and_then_comes_in(self):
        room, cust, when = uuid7(), uuid7(), T0 + 3 * D
        self.book(when, room=room, cust=cust)
        self.book(when + H, room=room, cust=cust)
        w, = self.one()["open"]
        self.assertEqual((w["kind"], w["theirs"], w["n"]), ("booking_place", room, 2))
        self.assertEqual(self.made(), [])
        self.l.pair(self.place, "own", "booking_place", room, now=self.now)
        self.assertEqual(len(self.made()), 2)
        w, = self.one("rex")["open"]
        self.assertEqual((w["kind"], w["theirs"], w["starts"], w["n"]), ("customer", cust, when, 2), "now reception is asked who it is")
        self.assertEqual(self.told("appointment"), [])
        self.now += 60                                                                                  # a minute later at the desk
        self.l.pair(self.place, "rex", "customer", cust, self.ann, now=self.now)
        self.assertEqual(sorted(t["at"] for t in self.told("appointment") if t["record"] == self.ref(self.ann)), [when, when + H])
        self.assertEqual((len(self.made()), self.one()["open"]), (2, []), "still two visits, not four")

    def test_what_was_called_off_or_is_past_no_longer_waits(self):
        cust = uuid7()
        b = self.book(T0 + D, cust=cust)
        self.book(T0 - H, cust=cust)
        self.assertEqual([w["n"] for w in self.one("rex")["open"]], [1], "yesterday's booking needs no reminder")
        self.ev("BookingCancelled", booking_id=b, by="customer", fee=0, currency="RWF")
        self.assertEqual(self.one("rex")["open"], [])
        self.book(T0 + 40 * D, cust=cust)
        self.clock("minutely", T0 + 30 * D + 60)
        self.assertEqual(self.one("rex")["open"], [], "after 30 days nobody is asked any more")

    def test_goods_and_colleagues_have_their_names_and_not_ours_ends_the_question(self):
        soap, pills = uuid7(), uuid7()
        for p, n in ((soap, "Hand soap"), (pills, "Sample A 500")):
            self.ev("ProductCreated", product_id=p, name=n, unit="each", price=100, currency="RWF", track_stock=True)
        got = lambda: self.ev("StockReceived", stock_receipt_id=uuid7(), lines=[{"product_id": soap, "quantity_milli": 9_000}, {"product_id": pills, "quantity_milli": 40_000}])
        got()
        self.assertEqual({w["name"] for w in self.one("pia")["open"]}, {"Hand soap", "Sample A 500"})
        self.l.not_ours(self.place, "pia", "item", soap)
        self.l.pair(self.place, "pia", "item", pills, "Sample A", now=self.now)
        t, = self.tasks("receive_stock", "pia")
        self.assertEqual(t["lines"], [{"item": "Sample A", "qty": 40}])
        got()
        self.assertEqual(self.one()["open"], [])
        self.assertEqual(self.l.db.execute("select count(*) from hl_later").fetchone()[0], 0, "what is nobody's is not kept")
        self.assertIn({"kind": "item", "theirs": soap, "name": "Hand soap", "ours": None}, self.one()["done"])
        self.l.unpair(self.place, "own", "item", soap)
        got()
        self.assertEqual([w["name"] for w in self.one()["open"]], ["Hand soap"], "taken back: asked again")
        with self.assertRaises(ValueError):
            self.l.not_ours(self.place, "own", "customer", uuid7())

    def test_an_absence_waits_for_its_match_too(self):
        sid = self.p.hr.add("m-clinic", "own", "permanent", "2026-01-05", "Nia K.")
        staff, r = self.p.hr.staff[sid]["uuid"], uuid7()
        self.ev("LeaveRequested", request_id=r, staff_id=staff, kind="sick", half_days=4, first_day="2027-03-10", last_day="2027-03-11")
        self.assertEqual(self.one()["open"], [])
        self.ev("LeaveAnswered", request_id=r, answer="approved", by="own")
        w, = self.one()["open"]
        self.assertEqual((w["kind"], w["name"]), ("staff", "Nia K."))
        self.assertNotIn("sick", str([self.l.db.execute(f"select * from {x}").fetchall() for x in ("hl_in", "hl_later", "hl_leave")]))
        self.l.pair(self.place, "own", "staff", staff, "nia", now=self.now)
        self.assertEqual(len(self.tasks("find_cover")), 1)

    def test_an_erased_person_is_no_longer_matched(self):
        self.l._erased(self.place, {self.ann})
        self.assertEqual([d["kind"] for d in self.one()["done"]], ["booking_place"])


del Case
if __name__ == "__main__":
    unittest.main()
