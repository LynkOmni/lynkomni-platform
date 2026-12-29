"""LynkAPI for the location services, LynkSchool and LynkProperty (services/move_api.py): real answers through LynkDev's one door. Figures by hand."""
import json
import unittest

from contract.tools.validate_contract import uuid7
from core import developers as D
from tests.test_api_routes import Base, Shape, T

U = lambda: str(uuid7())                                                           # noqa: E731


def fill(t):
    """One of each kind of record of these services, as the devices and the cloud write them."""
    p, m = t.p, t.biz
    for f, tier in (("lynkmotion_land", "max"), ("lynkmotion_sea", "max"), ("lynkmotion_air", "max"), ("lynktrace", "max"), ("lynkguard", "max"), ("lynksentry", "max"), ("lynkschool", "max"), ("lynkproperty", "max")):
        p.billing.set_plan(m, f, tier)
    a = lambda ty, x, ts="2027-01-15T07:00:00Z": p.c.store.append(m, "till", ty, x, ts=ts)      # noqa: E731
    x = {k: p.location.add_unit(m, "asset", k, now=T)["unit"] for k in ("vehicle", "vessel", "aircraft")}
    x["ship"], x["trip"], x["voyage"], x["flight"], x["alert"], x["sos"], x["inc"], x["quiet"] = (U() for _ in range(8))
    a("ShipmentCreated", {"shipment_id": x["ship"], "carrier": "own_rider", "pieces": 2})
    a("ShipmentScanned", {"shipment_id": x["ship"], "scan_id": U(), "piece": 1, "step": "on_the_way"}, "2027-01-15T07:10:00Z")
    a("ShipmentHandedOver", {"shipment_id": x["ship"], "handover_id": U(), "from_role": "sender", "to_role": "rider", "method": "pin", "seal": "a" * 64}, "2027-01-15T07:05:00Z")
    a("TripStarted", {"trip_id": x["trip"], "unit_id": x["vehicle"]}); a("TripEnded", {"trip_id": x["trip"], "unit_id": x["vehicle"], "distance_m": 12_400, "duration_s": 1500}, "2027-01-15T07:25:00Z")
    a("VoyageStarted", {"voyage_id": x["voyage"], "vessel_id": x["vessel"], "deadline": "2027-01-15T12:00:00Z"})
    a("FlightPlanFiled", {"flight_id": x["flight"], "craft_id": x["aircraft"], "kind": "aircraft", "deadline": "2027-01-15T12:00:00Z"})
    for i, k in ((x["alert"], "towed"), (x["sos"], "sos")):
        a("ProtectionAlertRaised", {"alert_id": i, "subject_id": x["vehicle"], "alert": k, "level": "urgent"})
    a("SentryIncidentOpened", {"incident_id": x["inc"], "alert_id": x["alert"], "kind": "theft"}); a("SentryIncidentOpened", {"incident_id": x["quiet"], "alert_id": x["sos"], "kind": "sos"})
    a("TheftModeOn", {"subject_id": x["vehicle"], "on": True})
    a("ClassSynced", {"class": "4A", "learners": 31}); a("FeeInvoiced", {"invoice_id": U(), "amount": 45_000, "currency": "RWF"})
    for mark in ("present", "present", "late", "absent"):
        a("RegisterMarked", {"class": "4A", "learner": U(), "mark": mark})
    p.property.report(m, "job1", "flat-3", "gas", now=T); p.property.bill(m, "lease1", "tenant1", "2027-02-01", True)
    for scope, row in HELD.items():
        p.api_held.put(m, scope, T, [{**row, "id": x["vehicle"]} if scope.startswith("guard") else row])
    return x


HELD = {"school:timetable.read": {"id": "4A.0.2", "group": "4A", "subject": "Maths", "room": "R1", "weekday": 0, "period": 2},
        "school:marks.read": {"id": "w1", "group": "4A", "subject": "Maths", "term": "t1", "most_points": 20, "marked": 4, "waiting": 27, "average_bp": None},
        "property:properties.read": {"id": "p1", "kind": "homes", "country": "RW", "currency": "RWF", "units": 6, "free": 1},
        "property:units.read": {"id": "u1", "place": "p1", "kind": "flat", "area": 54, "status": "let", "free_from": None},
        "guard:rules.read": {"id": "", "moved_m": 100, "from_minute": 360, "until_minute": 1320, "has_area": False}}


class Doors(Base):
    biz = "0190a000-0000-7000-8000-0000000000a1"

    def setUp(self):
        super().setUp()
        self.x = fill(self)
        self.own = self.d.create_app(self.biz, "Ours", [s for s in self.scopes if s.split(":")[0] in ("motion-land", "motion-sea", "motion-air", "school", "trace")], own_business=self.biz, now=T)
        self.mine = self.d.new_key(self.own, self.biz, "live", token="x", now=T)["key"]

    def one(self, scope, key=None):
        r = self.ok(scope, key=key)["records"]
        self.assertEqual(len(r), 1, (scope, r))
        return r[0]

    def test_a_shipment_is_as_far_as_its_last_box(self):
        s = self.one("trace:shipments.read")
        self.assertEqual((s["pieces"], s["scanned"], s["step"], s["problems"], s["delivered_at"]), (2, 1, "created", 0, None))
        store = self.p.c.store
        store.append(self.biz, "till", "ShipmentScanned", {"shipment_id": self.x["ship"], "scan_id": U(), "piece": 2, "step": "at_hub"}, ts="2027-01-15T07:20:00Z")
        self.assertEqual(self.one("trace:shipments.read")["step"], "at_hub")
        h = self.one("trace:proof.read")["hand_overs"]
        self.assertEqual([(x["giver"], x["taker"], x["how"], x["at"]) for x in h], [("sender", "rider", "pin", 1_799_996_700)])

    def test_a_shipment_from_outside_once(self):
        b = {"carrier": "own_rider", "pieces": 3, "promised_at": 4_000_000_000}
        s = self.ok("trace:shipments.write", "POST", body=b)
        self.assertEqual((s["pieces"], s["step"], s["promised_at"], s["is_late"]), (3, "created", 4_000_000_000, False))
        self.assertEqual(self.ok("trace:shipments.read", tail=f"/{s['id']}"), s)
        for bad in ({"pieces": 0}, {"order": "12"}):
            self.assertEqual(self.ask("trace:shipments.write", "POST", body={**b, **bad})[0], 422)
        self.assertEqual(self.ask("trace:shipments.write", "POST", body={**b, "carrier": "drone"})[0], 422)

    def test_units_trips_and_what_is_lent_out(self):
        u, tr = self.one("motion-land:units.read"), self.one("motion-land:trips.read")
        self.assertEqual((u["kind"], u["on_trip"], u["lent_out"], u["service_due"]), ("vehicle", False, False, False))
        self.assertEqual((tr["distance_m"], tr["duration_s"], tr["ended_at"] - tr["started_at"]), (12_400, 1500, 1500))
        self.p.move_auto.service_every(self.biz, u["id"], 10_000); self.p.move_auto.rent(self.biz, u["id"], T + 9000, "push")
        self.p.c.store.append(self.biz, "till", "TripStarted", {"trip_id": U(), "unit_id": u["id"]})
        u = self.one("motion-land:units.read")
        self.assertEqual((u["on_trip"], u["lent_out"]), (True, True))
        self.assertTrue(self.one("motion-sea:voyages.read")["state"] == "left")
        self.assertEqual(self.one("motion-air:flights.read")["state"], "planned")

    def test_a_workers_phone_is_in_no_answer(self):
        w = self.p.location.add_unit(self.biz, "worker", "person", now=T)["unit"]; tid = U()
        self.p.c.store.append(self.biz, "till", "TripStarted", {"trip_id": tid, "unit_id": w})
        for s in ("motion-land:units.read", "motion-land:trips.read", "guard:assets.read"):
            self.assertNotIn(w, json.dumps(self.ok(s)))

    def test_a_place_only_for_the_own_app_never_while_lent_and_every_look_is_written_down(self):
        v, L = self.x["vehicle"], self.p.location
        self.assertEqual(self.ask("motion-land:places.read", tail=f"/{v}")[0], 403)                      # another company's app, although every yes was given
        import time
        now = int(time.time()); L.add_device(self.biz, v, "t1")
        L.receive(self.biz, "t1", [{"device": "t1", "seq": 1, "t": now - 60, "lat": -1_283_200, "lon": 36_821_900, "acc_m": 8}])
        r = self.ok("motion-land:places.read", tail=f"/{v}", key=self.mine)
        self.assertEqual((r["latitude_udeg"], r["longitude_udeg"], r["accuracy_m"], r["at"]), (-1_283_200, 36_821_900, 8, now - 60))
        self.assertEqual([x["viewer"] for x in L.looks(self.biz, "owner", v)], ["api"])
        self.assertNotIn("1283200", json.dumps([e["payload"] for e in self.p.c.store.since(self.biz, 0)]))
        self.assertEqual(self.ask("motion-land:places.read", key=self.mine)[0], 422)                     # one unit at a time
        self.assertEqual(self.ask("motion-sea:places.read", tail=f"/{v}", key=self.mine)[0], 404)
        self.p.move_auto.rent(self.biz, v, T + 9000, "push")
        self.assertEqual(self.ask("motion-land:places.read", tail=f"/{v}", key=self.mine)[0], 403)

    def test_a_call_for_help_is_in_no_answer(self):
        self.assertEqual(self.one("sentry:alerts.read")["alert"], "towed")
        self.assertEqual(self.one("sentry:incidents.read")["kind"], "theft")
        store = self.p.c.store
        store.append(self.biz, "till", "ProtectionAlertCleared", {"alert_id": self.x["sos"], "by": "system"}); store.append(self.biz, "till", "SentryIncidentClosed", {"incident_id": self.x["quiet"], "outcome": "resolved"})
        both = json.dumps([self.ok("sentry:alerts.read"), self.ok("sentry:incidents.read")])
        self.assertNotIn(self.x["sos"], both); self.assertNotIn(self.x["quiet"], both)
        self.assertEqual({a["kind"]: a["stolen"] for a in self.ok("guard:assets.read")["records"]}, {"vehicle": True, "vessel": False, "aircraft": False})

    def test_a_notice_says_which_record_and_a_call_for_help_never_goes_out(self):
        kinds = ["TripStarted", "TripEnded", "ProtectionAlertRaised", "ProtectionAlertCleared", "SentryIncidentOpened", "VoyageStarted", "ShipmentScanned"]
        self.d.add_endpoint(self.app, "dev", "live", "https://hooks.example.com/x", kinds, now=T)
        w = self.p.location.add_unit(self.biz, "worker", "person", now=T)["unit"]
        fresh = {k: U() for k in ("sos", "inc", "tow", "trip", "hers")}
        a = lambda ty, x: self.p.c.store.append(self.biz, "till", ty, x)                              # noqa: E731
        a("ProtectionAlertRaised", {"alert_id": fresh["sos"], "subject_id": w, "alert": "sos", "level": "urgent"}); a("SentryIncidentOpened", {"incident_id": fresh["inc"], "alert_id": fresh["sos"], "kind": "sos"})
        a("ProtectionAlertCleared", {"alert_id": fresh["sos"], "by": "system"}); a("ProtectionAlertRaised", {"alert_id": fresh["tow"], "subject_id": self.x["vehicle"], "alert": "towed", "level": "urgent"})
        a("TripStarted", {"trip_id": fresh["hers"], "unit_id": w}); a("TripStarted", {"trip_id": fresh["trip"], "unit_id": self.x["vehicle"]})
        self.d.follow(self.biz, now=T)
        new = [json.loads(r[0]) for r in self.p.c.store.db.execute("select body from dv_sends order by rowid").fetchall()]
        self.assertEqual([(n["type"], n["record"]["id"]) for n in new if n["record"]["id"] in fresh.values()], [("ProtectionAlertRaised", fresh["tow"]), ("TripStarted", fresh["trip"])])

    def test_a_school_only_for_its_own_app_and_never_a_learner(self):
        self.assertEqual(self.ask("school:attendance.read")[0], 403)
        r = self.one("school:attendance.read", key=self.mine)
        self.assertEqual((r["group"], r["present"], r["late"], r["absent"], r["excused"]), ("4A", 2, 1, 1, 0))
        self.assertEqual(self.one("school:classes.read", key=self.mine)["learners"], 31)
        self.assertEqual(self.one("school:fees.read", key=self.mine)["amount_minor"], 45_000)

    def test_a_repair_from_outside_tells_the_house(self):
        self.assertEqual((self.one("property:repairs.read")["haste"], self.one("property:leases.read")["open"]), ("urgent", True))
        self.assertNotIn("tenant1", json.dumps(self.ok("property:leases.read")))
        r = self.ok("property:repairs.write", "POST", body={"place": "flat-4", "kind": "plumbing"})
        self.assertEqual((r["state"], r["haste"], len(self.ok("property:repairs.read")["records"])), ("received", "normal", 2))

    def test_the_own_apps_answers_have_exactly_their_fields(self):
        for s, want in Shape.F["gives"].items():
            if D.own_only(s):
                r = self.ok(s, tail=f"/{self.x['vehicle' if 'land' in s else 'vessel' if 'sea' in s else 'aircraft']}", key=self.mine) if "places" in s else self.one(s, key=self.mine)
                self.assertEqual(set(r), set(want), s)
                for k, kind in want.items():
                    self.assertTrue(Shape.fits(None, kind, r[k]), (s, k, r[k]))

    def test_what_a_service_hands_in_is_whole_newer_and_without_a_name(self):
        h, row = self.p.api_held, HELD["property:units.read"]
        self.assertFalse(h.put(self.biz, "property:units.read", T - 1, []))                              # an older list, late from a device without internet
        self.assertEqual(self.one("property:units.read"), row)
        for bad in ({**row, "tenant": "Ana"}, {k: v for k, v in row.items() if k != "area"}, {**row, "area": 5.5}, {**row, "status": "x" * 81}):
            with self.assertRaises(ValueError):
                h.put(self.biz, "property:units.read", T + 1, [bad])
        with self.assertRaises(ValueError):
            h.put(self.biz, "property:units.read", T + 1, [row, row])
        with self.assertRaises(ValueError):
            h.put(self.biz, "crm:contacts.read", T + 1, [])
        self.assertTrue(h.put(self.biz, "property:units.read", T + 1, []))
        self.assertEqual(self.ok("property:units.read")["records"], [])
        self.assertEqual(self.one("guard:rules.read")["moved_m"], 100)
        self.p.location.remove_unit(self.biz, "owner", self.x["vehicle"], now=T)
        self.assertEqual(self.ok("guard:rules.read")["records"], [])                                     # the rules of a unit go with it

    def test_another_business_sees_nothing(self):
        for s in self.scopes:
            if s.split(":")[0] in ("motion-land", "motion-sea", "motion-air", "trace", "guard", "sentry", "property") and s.endswith(".read") and "places" not in s and "passes" not in s:
                self.d.allow("m2", self.app, [s], "m2", now=T)
                self.assertEqual(self.ok(s, m="m2")["records"], [], s)


if __name__ == "__main__":
    unittest.main()
