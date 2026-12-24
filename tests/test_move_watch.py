"""Late flights and voyages are noticed by the cloud, and the location services' trackers move only on what really happened
(services/move_watch.py, catalog/tracking.v1.json; section 7B)."""
import time, unittest, uuid

from contract.tools.validate_contract import uuid7

T0 = 1_794_200_000


def iso(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


class Watch(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Wing", "shop", "XX", "USD", now=T0); self.w = self.p.move_watch
        for f in ("lynktrace", "lynkmotion_land", "lynkguard", "lynksentry"): self.p.billing.set_plan(self.m, f, "max")

    def ev(self, type_, t=T0, **p):
        from merchant.cloud import _ts
        self.p.cloud.device_event(self.m, {"event_id": uuid7(), "type": type_, "payload": p}, now=t)

    def of(self, *t): return [e["payload"] for e in self.p.c.store.of(self.m, *t)]
    def step(self, kind, rec, who="merchant"): return self.p.tracking.view(kind, rec, who)["step"]
    def tick(self, t): self.p.flow.tick("minutely", [self.m], now=t)
    def lines(self, who): return [l for l in self.p.notifier.lines.values() if l["person"] == who and l["kind"] == "craft_late"]

    def plan(self, due): f = uuid7(); self.ev("FlightPlanFiled", flight_id=f, craft_id=str(uuid.uuid4()), kind="aircraft", deadline=iso(due)); return f

    def test_a_silent_flight_is_raised_step_by_step_and_each_step_once(self):
        f = self.plan(T0 + 3600); self.w.tell(self.m, "flight", f, desk=["u-ops"], contacts=["c-1", "c-2"])
        self.assertEqual(self.step("flight", f), "planned")
        self.tick(T0 + 3599); self.assertEqual(self.of("FlightOverdue"), [])
        self.tick(T0 + 3600); self.tick(T0 + 3700)
        self.assertEqual([(e["step"], e["late_s"]) for e in self.of("FlightOverdue")], [("ops", 0)])
        self.assertEqual(self.step("flight", f), "overdue"); self.assertEqual((len(self.lines("u-ops")), len(self.lines("c-1"))), (1, 0))
        self.tick(T0 + 3600 + 1800); self.assertEqual((len(self.lines("c-1")), len(self.lines("c-2")), len(self.lines("u-ops"))), (1, 1, 1))
        self.tick(T0 + 3600 + 3600); self.tick(T0 + 90000)
        self.assertEqual([e["step"] for e in self.of("FlightOverdue")], ["ops", "contacts", "call_rescue"]); self.assertEqual(len(self.lines("u-ops")), 2)
        self.assertEqual([a["detail"]["step"] for a in self.of("AlertSent") if a["kind"] == "flight_late"], ["ops", "contacts", "call_rescue"])
        self.assertNotIn("position", str(self.of("FlightOverdue", "AlertSent")))

    def test_a_landed_or_cancelled_flight_is_never_raised_and_a_late_landing_ends_it(self):
        a, b, c = self.plan(T0 + 60), self.plan(T0 + 60), self.plan(T0 + 60)
        self.w.state(self.m, "flight", a, "in_the_air", now=T0); self.assertEqual(self.step("flight", a), "in_the_air")
        self.w.state(self.m, "flight", a, "landed", now=T0 + 50); self.w.state(self.m, "flight", b, "cancelled", now=T0 + 50)
        self.tick(T0 + 120); self.assertEqual({e["flight_id"] for e in self.of("FlightOverdue")}, {c})
        self.w.state(self.m, "flight", c, "landed", now=T0 + 130); self.tick(T0 + 9000); self.assertEqual(len(self.of("FlightOverdue")), 1)
        self.assertEqual((self.step("flight", a), self.step("flight", b), self.step("flight", c)), ("landed", "cancelled", "landed"))
        self.assertFalse(self.w.state(self.m, "flight", a, "in_the_air"))

    def test_a_new_deadline_starts_the_watch_again_and_the_clock_missed_for_hours_loses_no_step(self):
        f = self.plan(T0 + 60); self.tick(T0 + 60)
        self.ev("FlightPlanFiled", flight_id=f, craft_id=str(uuid.uuid4()), kind="aircraft", deadline=iso(T0 + 7200)); self.tick(T0 + 7000); self.assertEqual(len(self.of("FlightOverdue")), 1)
        self.tick(T0 + 7200 + 5000); self.assertEqual([e["step"] for e in self.of("FlightOverdue")], ["ops", "ops", "contacts", "call_rescue"])

    def test_switching_the_message_off_never_hides_the_fact(self):
        self.p.flow.set_off(self.m, "flight-late-told"); f = self.plan(T0 + 60); self.w.tell(self.m, "flight", f, desk=["u-ops"]); self.tick(T0 + 60)
        self.assertEqual((len(self.of("FlightOverdue")), self.lines("u-ops"), self.step("flight", f)), (1, [], "overdue"))

    def test_a_voyage_under_way_late_and_home(self):
        v = str(uuid.uuid4()); self.w.state(self.m, "voyage", v, "planned", deadline=T0 + 600, now=T0); self.w.state(self.m, "voyage", v, "under_way", now=T0 + 10); self.w.tell(self.m, "voyage", v, desk=["u-shore"], contacts=["c-9"])
        self.tick(T0 + 600); self.tick(T0 + 600 + 3600); self.assertEqual([e["step"] for e in self.of("VoyageLate")], ["shore", "contacts"]); self.assertEqual((len(self.lines("u-shore")), len(self.lines("c-9"))), (1, 1))
        self.assertEqual(self.step("voyage", v), "overdue"); self.w.state(self.m, "voyage", v, "arrived", now=T0 + 5000); self.tick(T0 + 99999)
        self.assertEqual((self.step("voyage", v), len(self.of("VoyageLate"))), ("arrived", 2))

    def test_what_is_refused(self):
        for a in (("flight", "x", "overdue"), ("flight", "x", "flying"), ("delivery", "x", "delivered")):
            with self.assertRaises(ValueError): self.w.state(self.m, *a)
        with self.assertRaises(ValueError): self.w.state(self.m, "voyage", "x", "planned", deadline=1.5)
        with self.assertRaises(ValueError): self.w.state(self.m, "unit_service", "x", "due", deadline=5)
        with self.assertRaises(ValueError): self.w.tell(self.m, "voyage", "x", contacts=["a"] * 6)
        other = str(uuid.uuid4()); f = self.plan(T0 + 60); self.w.watch(other, T0 + 600); self.assertEqual(self.p.c.store.of(other, "FlightOverdue"), [])

    def test_a_shipment_from_ready_to_the_receivers_hands(self):
        s = uuid7(); scan = lambda step, t: self.ev("ShipmentScanned", t, shipment_id=s, scan_id=uuid7(), piece=1, step=step)
        self.ev("ShipmentCreated", shipment_id=s, carrier="partner_carrier", pieces=1); self.assertEqual(self.step("shipment", s, "customer"), "prepared")
        for i, st in enumerate(("picked_up", "at_hub", "on_the_way", "at_hub", "on_the_way", "out_for_delivery")): scan(st, T0 + 60 * (i + 1)); self.assertEqual(self.step("shipment", s, "customer"), st)
        hand = lambda a, b, t: self.ev("ShipmentHandedOver", t, shipment_id=s, handover_id=uuid7(), from_role=a, to_role=b, method="code", seal="0" * 64)
        hand("sender", "carrier", T0 + 30); self.assertEqual(self.step("shipment", s), "out_for_delivery")          # custody between carriers is not a delivery
        self.ev("ShipmentExceptionRaised", T0 + 900, shipment_id=s, exception="nobody_home", next_step="pickup_point"); self.assertEqual(self.step("shipment", s), "problem")
        scan("at_pickup_point", T0 + 1000); hand("pickup_point", "receiver", T0 + 2000)
        v = self.p.tracking.view("shipment", s, "customer"); self.assertEqual((v["step"], v["state"], v["ended"]), ("delivered", "confirmed", True)); self.assertNotIn("carrier", str(v))

    def test_a_followed_shipment_is_told_each_thing_once(self):
        s = uuid7(); self.ev("ShipmentCreated", shipment_id=s, carrier="own_rider", pieces=1); self.p.move_auto.follow(self.m, s, "push"); self.p.tracking.subscribe(self.m, "shipment", s, "push", now=T0)
        self.ev("ShipmentScanned", T0 + 60, shipment_id=s, scan_id=uuid7(), piece=1, step="on_the_way"); self.ev("ShipmentScanned", T0 + 120, shipment_id=s, scan_id=uuid7(), piece=1, step="at_pickup_point")
        self.assertEqual([e["step"] for e in self.of("TrackingUpdateSent")], ["on_the_way"]); self.assertEqual([e["what"] for e in self.of("MoveTold")], ["ready_to_collect"])

    def test_trips_rentals_incidents_and_services(self):
        u, a = str(uuid.uuid4()), str(uuid.uuid4()); t, g, r, i = uuid7(), uuid7(), uuid7(), uuid7()
        self.ev("TripStarted", trip_id=t, unit_id=u); self.assertEqual(self.step("trip", t), "started"); self.ev("TripEnded", trip_id=t, unit_id=u, distance_m=900, duration_s=60); self.assertEqual(self.step("trip", t), "completed")
        self.ev("AssetTripStarted", trip_id=g, asset_id=a); self.ev("AssetTripEnded", trip_id=g, asset_id=a, distance_m=5, duration_s=5); self.assertEqual(self.step("asset_trip", g), "completed")
        self.ev("RentalStarted", rental_id=r, asset_id=a, renter_told=True, photos=2, odometer_m=0); self.assertEqual(self.step("rental", r), "handed_over"); self.ev("RentalEnded", rental_id=r, photos=2, odometer_m=10); self.assertEqual(self.step("rental", r), "item_back")
        self.ev("SentryIncidentOpened", incident_id=i, kind="sos"); self.assertEqual(self.step("sentry_incident", i), "raised"); self.ev("SentryIncidentClosed", incident_id=i, outcome="resolved"); self.assertEqual(self.step("sentry_incident", i), "closed")
        self.p.move_auto.service_every(self.m, u, 1000); self.ev("TripEnded", T0 + 60, trip_id=uuid7(), unit_id=u, distance_m=1000, duration_s=60); self.p.flow.tick("daily", [self.m], now=T0 + 100)
        first = self.p.move_auto.service_id(self.m, u); self.assertEqual(self.step("unit_service", first), "due"); self.p.move_auto.serviced(self.m, u); self.assertEqual(self.step("unit_service", first), "completed"); self.assertNotEqual(self.p.move_auto.service_id(self.m, u), first)

    def test_each_theft_is_one_recovery_from_on_to_off(self):
        u = str(uuid.uuid4()); on = lambda v, t: self.ev("TheftModeOn", t, subject_id=u, on=v)
        on(False, T0); on(True, T0 + 1); on(True, T0 + 2); on(False, T0 + 9); on(True, T0 + 20)
        e = self.of("theft_recovery.state"); self.assertEqual([x["state"] for x in e], ["on", "off", "on"]); self.assertEqual((e[0]["recovery_id"], e[0]["recovery_id"] != e[2]["recovery_id"]), (e[1]["recovery_id"], True))
        self.assertEqual((self.step("theft_recovery", e[0]["recovery_id"]), self.step("theft_recovery", e[2]["recovery_id"])), ("closed", "started")); self.assertNotIn(u, str(e))


if __name__ == "__main__":
    unittest.main()
