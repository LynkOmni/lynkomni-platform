"""Who a booking is for (services/booking_people.py): only what the service asks for, read by the person and by the business's desks, never in the booking or an event, and gone in time."""
import json
import unittest

from tests.test_bookings_cloud import D, H, T0, Base
from tests.test_line_trips import TripBase

MARIA = {"given": "Maria", "family": "Silva", "y": "1991", "m": "4", "d": "18", "nat": "CM", "kind": "passport", "no": "AB 1234567", "from": "CM", "ey": "2031", "em": "5", "ed": "20", "later": False}
SET = {"names": "", "names_later": False, "land": "CM", "tel": "670000000", "mail": "maria@example.com", "plate": "", "arrive": "unknown", "occasion": "", "what": "", "note": ""}
NAME = {k: MARIA[k] for k in ("given", "family")}


class People(Base):
    def need(self, svc="appointment", n=1, **x): return {"svc": svc, "n": n, "kids": 0, "border": False, "vehicle": False, "first": "2026-12-09", "until": "2026-12-09", **x}
    def save(self, i, who="cu1", need=None, people=(NAME,), **x): return self.do(who, "details_save", m="", booking=i, need=need or self.need(), set={**SET, "people": list(people), **x})

    def test_only_what_is_asked_and_only_for_those_who_need_it(self):
        i = self.ok("cu1", "hold", service=self.cut, ask=self.at(30))["id"]; self.assertEqual(self.save(i, people=[MARIA])["why"], "not_asked", "an appointment asks for no passport"); self.assertEqual(self.save(i, plate="AB 1")["why"], "not_asked"); self.assertEqual(self.save(i, people=[{**NAME, "family": ""}])["why"], "name"); self.assertEqual(self.save(i, tel="")["why"], "contact"); self.assertEqual(self.save(i, who="cu2")["why"], "none")
        self.assertTrue(self.save(i, note="Quiet, please")["ok"]); self.ok("cu1", "book", booking=i); d = self.do("cu1", "details", m="")["details"][0]; self.assertEqual((d["booking"], d["set"]["people"], d["set"]["note"]), (i, [NAME], "Quiet, please")); self.assertEqual(self.do("cu2", "details", m="")["details"], [])
        x = self.ok("dee", "people_of", booking=i)["people"]; self.assertEqual((x["people"][0]["given"], x["people"][0]["paper"], x["tel"], x["svc"]), ("Maria", None, "670000000", "appointment")); self.assertEqual(self.do("cu1", "people_of", booking=i)["why"], "not_allowed"); self.assertEqual(self.do("cu2", "people_of", booking=i)["why"], "not_allowed")
        kept = json.dumps([v for _, v in self.p.booking_people.rows.items()]) + json.dumps(self.p.c.store.since(self.m, 0), default=str); [self.assertNotIn(w, kept) for w in ("Silva", "670000000", "Quiet", "maria@")]
        self.assertTrue(self.save(i, note="Later")["ok"]); self.assertEqual(self.do("cu1", "details", m="", booking=i)["details"][0]["set"]["note"], "Later"); self.p.booking_people.tick(T0 + 30 * H + 32 * D); self.assertEqual(self.do("cu1", "details", m="")["details"], []); self.assertEqual(self.do("dee", "people_of", booking=i)["why"], "none"); self.assertEqual(self.save("nothing")["why"], "none")


class Journey(TripBase):
    def test_a_border_asks_for_documents_and_they_go_first(self):
        g = self.order(self.leg(self.t1), self.leg(self.b1))["trip"]; call = lambda who, m, op, **a: self.p.bookings.call(who, m, op, a, self.t); need = {"svc": "bus", "n": 1, "kids": 0, "border": True, "vehicle": False, "first": "2026-12-10", "until": "2026-12-11"}
        self.assertTrue(call("cu1", "", "details_save", booking=g, need=need, set={**SET, "people": [MARIA]})["ok"]); d = call("cu1", "", "details")["details"][0]["set"]["people"][0]; self.assertEqual((d["no"], d["short"], d["y"], d["from"]), ("567", True, "1991", "CM"), "the person's own page shows its last three")
        for l in self.trips()[0]["legs"]:
            x = call("max", self.m, "people_of", booking=l["order"])["people"]["people"][0]; self.assertEqual((x["given"], x["paper"]), ("Maria", "yes")); self.assertNotIn("no", x); self.assertEqual(call("max", self.m, "papers_of", booking=l["order"])["papers"][0]["no"], "AB 1234567")
        self.assertTrue(call("cu1", "", "details_save", booking=g, need=need, set={**SET, "note": "", "people": [{**d, "given": "Mariah"}]})["ok"]); self.assertEqual(call("max", self.m, "papers_of", booking=l["order"])["papers"][0]["no"], "AB 1234567", "a document that is not typed again stays"); self.assertEqual(call("cu1", "", "details_save", booking=g, need=need, set={**SET, "people": [{**MARIA, "no": "1"}]})["why"], "p:no")
        looks = [e for e in self.p.c.store.since(self.m, 0) if e["type"] == "audit.viewed"]; self.assertEqual(len(looks), 3); self.assertNotIn("1234567", json.dumps(looks, default=str))
        last = max(r["until"] for _, r in self.p.booking_people.rows.items()); self.p.booking_people.tick(last + 2 * D); self.assertEqual(call("max", self.m, "papers_of", booking=l["order"])["papers"], []); self.assertEqual(call("max", self.m, "people_of", booking=l["order"])["people"]["people"][0]["given"], "Mariah")


class Rental(unittest.TestCase):
    def test_the_desk_that_hands_out_a_car_knows_who_drives(self):
        from tests.test_rentals_cloud import Base as Cars
        c = Cars("setUp"); c.setUp(); self.addCleanup(c.doCleanups); o = c.booked("cu1", start=3 * D); need = {"svc": "car", "n": 1, "kids": 0, "border": False, "vehicle": True, "first": "2026-12-11", "until": "2026-12-14"}
        self.assertTrue(c.p.rentals.call("cu1", "", "details_save", {"booking": o, "need": need, "set": {**SET, "people": [{**MARIA, "nat": ""}], "note": "A quiet car"}}, c.t)["ok"]); x = list(c.p.rentals.call("dee", c.m, "desk", {}, c.t)["whos"].values()); self.assertEqual([(w["people"][0]["given"], w["people"][0]["paper"], w["note"]) for w in x], [("Maria", "yes", "A quiet car")]); self.assertNotIn("1234567", json.dumps(x))

    def test_the_desks_of_lines_events_and_rides_ahead_know_it_too(self):
        from tests.test_rides_cloud import Transfers as Rides
        from tests.test_shows_cloud import Base as Shows
        def base(C, name="setUp"): x = C(name); x.setUp(); self.addCleanup(x.doCleanups); return x
        a, b, c = base(Shows), base(Rides), base(TripBase);
        ride = b.ok("cu1", "x_book", way="out", airport="Airport", place="Market", at=b.t + 30 * H, people=2, bags=2, flight="lk 412", key="x1"); ride = ride.get("order") or ride["orders"][0]; trip = c.order(c.leg(c.t1))["trip"]; bus = c.p.lines.trips.g.get(trip)["legs"][0]["order"]
        for x, S, crew, i, svc in ((a, a.s, "cleo", a.booked(), "event"), (b, b.s, "cu9", ride, "transfer"), (c, c.p.lines, "cu9", bus, "bus")):
            need = {"svc": svc, "n": 1, "kids": 0, "border": False, "vehicle": False, "first": "2026-12-11", "until": "2026-12-14"}; r = x.p.booking_person.ops["details_save"]("cu1", {"booking": i, "need": need, "set": {**SET, "people": [NAME]}}, x.t); self.assertTrue(r["ok"], (svc, r))
            l = list(S.call("max", x.m, "desk", {}, x.t)["whos"].values()); self.assertEqual([(w["svc"], w["people"][0]["family"], w["tel"]) for w in l], [(svc, "Silva", "670000000")]); self.assertNotIn("Silva", json.dumps(S.call(crew, x.m, "desk", {}, x.t)), svc)


if __name__ == "__main__":
    unittest.main()
