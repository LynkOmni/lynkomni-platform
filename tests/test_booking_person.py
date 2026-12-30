"""Prices a person follows, for every service of LynkBooking (services/booking_person.py). Figures by hand: the bus from Kigali to Huye costs 5,000 a person, the small car 30,000 a day."""
import datetime, itertools, json, unittest

from tests.test_line_trips import TripBase
from tests.test_rentals_cloud import RATE, RULES as CAR_RULES

D = 86400


class Follow(TripBase):
    def setUp(self):
        super().setUp(); self.p.billing.set_plan("cu1", "lynkbooking", "plus")
    def ask(self, who, op, **a): return self.s.call(who, "", op, a, self.t)
    def look(self, *trips, n=2, under=9000, **x): return {"kind": "line", "view": "bus|Kigali|Huye|2026-12-10|2", "date": "2026-12-10", "currency": "RWF", "under": under, "list": [{"in": "lines", "business": self.m, "ask": {"trip": t, "from": 0, "to": 2, "people": [{"age": 30}] * n}} for t in trips], **x}
    def hour(self): self.t += 3600; self.p.flow.tick("hourly", ["cu1"], now=self.t); return [k for k, w in self.sent if k == "booking_price_fell" and w == "cu1"]

    def test_told_once_when_the_lowest_price_is_there(self):
        r = self.ask("cu1", "follow", **self.look(self.t3, self.t2)); self.assertTrue(r["ok"], r); self.assertEqual(self.hour(), [], "10,000 is more than 9,000"); self.act("max", "set_fares", [self.route, self.t, [0, 2000, 4500]]); self.assertEqual(len(self.hour()), 1); self.assertEqual(len(self.hour()), 1, "once"); f = self.ask("cu1", "follows")["follows"]; self.assertEqual([(x["told"], x["under"], x["view"]) for x in f], [(9000, 9000, "bus|Kigali|Huye|2026-12-10|2")]); self.assertEqual(self.ask("cu2", "follows")["follows"], [])
        self.assertEqual(self.ask("cu2", "unfollow", id=f[0]["id"])["why"], "none"); self.assertTrue(self.ask("cu1", "unfollow", id=f[0]["id"])["ok"]); self.assertEqual(self.ask("cu1", "follows")["follows"], [])

    def test_the_plan_the_day_and_nonsense(self):
        self.assertEqual(self.ask("cu2", "follow", **self.look(self.t3))["why"], "plan"); self.assertEqual(self.ask("cu1", "follow", **self.look(self.t3, under=10000))["why"], "cheaper"); self.assertEqual(self.ask("cu1", "follow", **self.look(self.t3, n=9))["why"], "full", "nine people do not fit into a bus of four")
        for x in ({"list": []}, {"list": [{}] * 41}, {"date": "2026-12-01"}, {"date": "x"}, {"view": "x" * 2001}, {"list": [{"in": "lines", "business": self.m, "ask": {"trip": "tr99"}}]}): self.assertIn(self.ask("cu1", "follow", **{**self.look(self.t3), **x})["why"], ("none", "full"), x)
        for _ in "ab": self.assertTrue(self.ask("cu1", "follow", **self.look(self.t3))["ok"])
        self.assertEqual(len(self.ask("cu1", "follows")["follows"]), 1, "the same search once"); self.t += 4 * D; self.assertEqual(self.ask("cu1", "follows")["follows"], [], "a day that is over is forgotten"); self.assertEqual(self.p.booking_auto.alerts.items(), [])

    def test_a_car_and_what_is_saved_by_any_door(self):
        R = self.p.rentals; n = itertools.count(); act = lambda op, a: self.assertTrue(R.call("max", self.m, "acts", {"list": [{"key": f"c{next(n)}", "t": self.t, "by": "max", "op": op, "a": a}]}, self.t)["done"][0]["ok"], op); act("set_branch", ["b0", {"name": "City", "open": 420, "close": 1200, "keybox": True}]); act("set_rules", [CAR_RULES, {"car": 21}]); act("set_rate", ["car", 1, RATE]); act("add_car", [{"branch": "b0", "kind": "car", "cls": 1, "name": "Kite 1", "plate": "RAC 1", "model": "Kite"}])
        x = {"in": "rentals", "business": self.m, "ask": {"ask": {"cls": 1, "kind": "car", "out": "b0", "back": "b0", "from": self.t + 5 * D, "to": self.t + 8 * D}, "drivers": [{"age": 30, "licence": {"kinds": ["B"], "ends": "2030-01-01", "abroad": False}}]}}; r = R.call("cu1", "", "follow", {"kind": "car", "view": "{}", "date": "2026-12-13", "currency": "RWF", "under": 80000, "list": [x]}, self.t); self.assertTrue(r["ok"], r); self.assertEqual(self.hour(), []); act("set_rate", ["car", 1, {**RATE, "day": 25000}]); self.assertEqual(len(self.hour()), 1, "3 x 25,000")
        self.assertTrue(self.ask("cu1", "save", kind="line", id="bus|Kigali|Huye")["ok"]); self.assertEqual(R.call("cu1", "", "saved", {}, self.t)["saved"], [{"kind": "line", "id": "bus|Kigali|Huye"}]); self.assertEqual(self.p.bookings.call("cu1", "", "saved", {}, self.t)["saved"], [{"kind": "line", "id": "bus|Kigali|Huye"}])

    def test_places_for_the_next_ride_are_the_persons_own(self):
        save = lambda kind, place, who="cu1": self.ask(who, "place_save", kind=kind, place=place); self.assertEqual([(x["kind"], x["place"]) for x in save("home", "Nova  Market")["places"]], [("home", "Nova Market")]); save("work", "Sola Hotel"); l = save("home", "Mira School")["places"]
        self.assertEqual([(x["kind"], x["place"]) for x in l], [("work", "Sola Hotel"), ("home", "Mira School")], "one home"); self.assertEqual(self.ask("cu2", "places")["places"], []); self.assertEqual(save("castle", "X")["why"], "none"); [save("other", f"P{n}") for n in range(8)]; self.assertEqual(save("other", "P9")["why"], "too_many")
        self.assertNotIn("Sola", json.dumps([[k, dict(r)] for k, r in self.p.booking_person.spots.items()])); self.ask("cu2", "place_drop", id=l[0]["id"]); self.assertEqual(len(self.ask("cu1", "places")["places"]), 10); self.assertEqual(len(self.ask("cu1", "place_drop", id=l[0]["id"])["places"]), 9); self.p.booking_person.forget("cu1"); self.assertEqual(self.ask("cu1", "places")["places"], [])

    def test_a_tour_at_any_free_time_of_the_day(self):
        B = self.p.bookings; n = itertools.count(); self.p.business.create("m7", "Walks", "shop", "US", "USD", now=self.t); self.p.account.identity_confirmed = lambda who: True
        def do(op, **a): a = {"key": f"k{next(n)}", **a} if op == "order" else a; r = B.call("m7", "m7", op, a, self.t); self.assertTrue(r["ok"], (op, r)); return r
        place = do("place", name="Old Town", zone="UTC", open=[0, 1440], days=list(range(7)))["id"]; tour = do("service", place=place, name="Walk", way="tickets", kind="tour", price=3000, currency="USD", more={"cash": False, "rule": "standard", "late_bp": 5000, "no_show_bp": 10000})["id"]; at = (self.t // D + 5) * D + 9 * 3600; s1 = do("session", service=tour, **{"from": at, "minutes": 120, "room": 3})["id"]; date = datetime.datetime.fromtimestamp(at, datetime.timezone.utc).date().isoformat()
        w = lambda guests: {"kind": "tour", "view": f"t{guests}", "date": date, "currency": "USD", "under": 5000, "list": [{"in": "listing", "business": "m7", "ask": {"service": tour, "date": date, "guests": guests, "nights": 1}}]}
        r = self.ask("cu1", "follow", **w(2)); self.assertTrue(r["ok"], r); self.assertEqual(self.ask("cu1", "follow", **w(4))["why"], "full", "three places"); self.assertEqual(self.ask("cu1", "follow", **{**w(2), "under": 6000})["why"], "cheaper", "2 x 3,000"); self.assertEqual(self.hour(), []); self.assertTrue(s1)


if __name__ == "__main__": unittest.main()
