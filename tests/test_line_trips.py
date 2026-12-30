"""The full page of buses, trains and ferries in the cloud (services/line_trips.py on core/lines.py). Every expected figure is worked by hand beside it: Kigali to Huye costs 5,000, a big
bag 900, dinner 1,500, the cheap ticket 10 % less and the free one 15 % more."""
import json, unittest

from contract.tools.validate_contract import uuid4
from tests.test_lines_cloud import D, H, RULES, Base as Lines

KINDS = {"low": -1000, "free": 1500}


class TripBase(Lines):
    def setUp(self):
        super().setUp(); stops = [{"name": n, "min": i * 60, "zone": "Africa/Kigali"} for i, n in enumerate(("Huye", "Muhanga", "Kigali"))]
        self.act("max", "add_route", [{"svc": "bus", "name": "North", "company": "Volta", "currency": "RWF", "stops": stops, "rules": RULES, "fares": [{"from": 0, "upto": [0, 3000, 5000]}], "papers": None}]); self.north = list(self.e().s["routes"])[-1]
        for r in (self.route, self.north): self.act("max", "set_offer", [r, {"kinds": KINDS, "facts": ["wifi", "toilet"]}]); self.act("max", "set_night", [r, 0, 1500])
        self.act("max", "add_vehicle", [{"name": "Mid", "owner": "Ada", "seats": [{"no": str(i + 1), "kind": "normal", "add": 0} for i in range(4)], "lift": False, "hold_kg": 60}]); self.mid = list(self.e().s["vehicles"])[-1]
        self.b1, self.b2 = (self.go(self.north, "2026-12-11", mi) for mi in (9 * 60, 15 * 60)); self.t3 = self.go(self.route, "2026-12-10", 10 * 60)
    def go(self, route, date, minute): self.act("max", "add_trip", [{"route": route, "vehicle": self.mid, "driver": "Eric", "date": date, "minute": minute}]); return list(self.e().s["trips"])[-1]
    def leg(self, trip, a=0, z=2, m=None, n=1): return {"business": m or self.m, "trip": trip, "from": a, "to": z, "people": [{"age": 30} for _ in range(n)]}
    def one(self, who, op, **a): return self.s.call(who, "", op, a, self.t)
    def yes(self, who, op, **a): r = self.one(who, op, **a); self.assertTrue(r["ok"], (op, r)); return r
    def order(self, *legs, who="cu1", key=None, **x): self.k += 1; return self.one(who, "trip_order", legs=list(legs), key=key or f"t{self.k}", **x)
    def money(self, code, member=None, yes=True): self.k += 1; C = self.p.checkout; C.provider_answer(C.ask(code, now=self.t + 5, **({"member": member} if member else {})), yes, reference=f"S-{self.k}" if yes else None, now=self.t + 6)
    def paid(self, *legs, who="cu1", **x): r = self.order(*legs, who=who, **x); self.assertTrue(r["ok"], r); self.money(self.yes(who, "trip_pay", trip=r["trip"])["pay"]); return r["trip"]
    def trips(self, who="cu1"): return self.yes(who, "trips")["trips"]
    def due_back(self): return sum(o["owed_back"] for o in self.e().s["orders"].values())

class Trips(TripBase):
    def test_there_and_back_are_one_payment_and_nothing_is_booked_before_it(self):
        r = self.order(self.leg(self.t1, n=2), self.leg(self.b1, n=2), key="x", adds={"big": 1, "meal": 1}); self.assertTrue(r["ok"], r); self.assertEqual(r["total"], 2 * (2 * 5000 + 900 + 2 * 1500)); self.assertEqual(self.order(self.leg(self.t1, n=2), self.leg(self.b1, n=2), key="x")["trip"], r["trip"], "the same press twice is one journey"); self.assertEqual(len(self.e().s["orders"]), 2)
        x = self.trips()[0]; self.assertEqual((x["state"], x["adds"]), ("held", {"big": 1, "bicycle": 0, "meal": 1})); self.assertEqual(self.do("cu1", "pay", order=x["legs"][0]["order"])["why"], "state", "one way alone is never paid"); self.assertEqual(self.log(), [])
        p = self.yes("cu1", "trip_pay", trip=r["trip"]); self.assertEqual(p["amount"], 27800); self.money(p["pay"], yes=False); self.assertEqual(self.trips()[0]["state"], "held", "a refused card books nothing"); self.money(p["pay"]); self.assertEqual(self.trips()[0]["state"], "confirmed")
        self.assertEqual([t for t, _ in self.log()].count("BookingConfirmed"), 2); self.assertEqual(sum(v["amount"] for t, v in self.log() if t == "BookingPaid"), 27800); self.assertEqual(self.books()["1010"], 27800); self.assertNotIn("cu1", json.dumps(self.log())); self.assertEqual(self.one("cu1", "trip_pay", trip=r["trip"])["why"], "nothing_due")
        for op, a in (("trip_cancel", {"back": 0}), ("trip_pay", {}), ("trip_cost", {}), ("trip_drop", {})): self.assertEqual(self.one("cu2", op, trip=r["trip"], **a)["why"], "none")
        self.assertEqual(self.trips("cu2"), [])

    def test_waiting_for_room_for_everybody_on_a_full_trip(self):
        a = self.booked("cu8", trip=self.b1, n=2); b = self.booked("cu9", trip=self.b1, n=1); told = []; real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, who, *x, **k: (told.append((kid, who)) if kid == "booking_place_free" else None, real(kid, who, *x, **k))[1]
        w = lambda who="cu1", **x: self.one(who, "trip_wait", **{"business": self.m, "trip": self.b1, "from": 0, "to": 2, "adults": 2, "kids": 0, **x}); self.assertTrue(w()["ok"]); self.assertEqual(self.yes("cu1", "trips")["waits"][0]["free"], False, "one seat is left, two are needed"); self.assertEqual(self.yes("cu2", "trips")["waits"], []); self.assertNotIn("cu1", json.dumps(self.log()))
        self.ok("cu9", "cancel", order=b); self.s.tick(self.t + 60); self.s.tick(self.t + 120); self.assertEqual(told, [("booking_place_free", "cu1")], "once"); self.assertTrue(self.yes("cu1", "trips")["waits"][0]["free"]); self.booked("cu9", trip=self.b1, n=1); self.s.tick(self.t + 180); self.assertFalse(self.yes("cu1", "trips")["waits"][0]["free"], "nothing was held")
        self.ok("cu8", "cancel", order=a); self.s.tick(self.t + 240); self.assertEqual(len(told), 2); w(on=False); self.assertEqual(self.yes("cu1", "trips")["waits"], []); self.assertEqual([w(adults=0)["why"], w(trip="t999")["why"], w(to=9)["why"]], ["none"] * 3); w(); self.s.trips.forget("cu1"); self.assertEqual(self.yes("cu1", "trips")["waits"], [])

    def test_both_ways_or_none(self):
        for _ in range(2): self.booked("cu9", trip=self.b1, n=2)
        r = self.order(self.leg(self.t1), self.leg(self.b1)); self.assertEqual((r["why"], r["leg"]), ("full", 1)); self.assertEqual(self.ok("cu2", "look")["taken"].get(self.t1, {}), {}, "the seat there is free again")
        self.assertEqual(self.order(self.leg(self.t3), self.leg(self.b2, 0, 1), adds={"big": 3})["why"], "no_room", "three big bags are 90 kg and this bus takes 60"); self.assertEqual(self.ok("cu2", "look")["taken"].get(self.t3, {}), {})
        self.assertEqual(self.order(self.leg(self.b1), self.leg(self.t3))["why"], "no_trip", "back before there")
        for bad in ([], [self.leg(self.t1)] * 3, [{**self.leg(self.t1), "to": 9}], [{**self.leg(self.t1), "people": []}]): self.assertEqual(self.order(*bad)["why"], "none")
        r = self.order(self.leg(self.t1), self.leg(self.b2)); self.t += H; self.assertEqual(self.trips(), [], "not paid in time: gone, both ways"); self.assertEqual(self.one("cu1", "trip_pay", trip=r["trip"])["why"], "hold_over"); self.assertEqual(self.ok("cu2", "look")["taken"].get(self.t1, {}), {})

    def test_three_kinds_of_ticket(self):
        self.assertEqual([self.yes("cu1", "trip_price", legs=[self.leg(self.t3), self.leg(self.b2)], kind=k)["total"] for k in ("", "low", "free")], [10000, 9000, 11500]); self.assertEqual(self.yes("cu1", "trip_price", legs=[self.leg(self.t3)], code="student", kind="low")["total"], 3375, "a quarter less, then a tenth less"); self.assertEqual(self.one("cu1", "trip_price", legs=[self.leg(self.t3)], code="NO")["why"], "code"); self.assertEqual(self.e().s["orders"], {})
        a, b, c = (self.paid(self.leg(self.t3), kind=k) for k in ("", "low", "free")); self.assertEqual([(x["fee"], x["back"]) for x in (self.yes("cu1", "trip_cost", trip=i) for i in (a, b, c))], [(0, 5000), (4500, 0), (0, 5750)]); self.t = self.e().at(self.t3, 0) - 60
        self.assertEqual([(x["fee"], x["back"]) for x in (self.yes("cu1", "trip_cost", trip=i) for i in (a, b, c))], [(2500, 2500), (4500, 0), (0, 5750)], "a minute before: half, nothing, everything")
        self.assertEqual(self.one("cu1", "trip_change", trip=b, leg=0, to={"trip": self.b1, "from": 0, "to": 2})["why"], "too_late")
        self.act("max", "set_offer", [self.route, {"kinds": {"low": None, "free": None}, "facts": []}]); self.t -= H; self.assertEqual(self.order(self.leg(self.t3), kind="low")["why"], "kind")
        self.assertEqual(self.raw("max", "set_offer", [self.route, {"kinds": {"low": 1, "free": 1}, "facts": []}])["why"], "not_whole"); self.assertEqual(self.raw("dee", "set_offer", [self.route, {"kinds": KINDS, "facts": []}])["why"], "not_allowed")

    def test_another_trip_only_at_the_price_seen_and_a_dearer_one_waits_for_its_money(self):
        i = self.paid(self.leg(self.t3), self.leg(self.b1, 0, 1)); to = {"trip": self.b2, "from": 0, "to": 2}; r = self.yes("cu1", "trip_change", trip=i, leg=1, to=to); self.assertEqual((r["was"], r["now"], r["ask"], r["seen"]), (8000, 10000, 2000, False)); self.assertEqual(self.one("cu1", "trip_change", trip=i, leg=1, to=to, now=9999)["why"], "changed")
        r = self.yes("cu1", "trip_change", trip=i, leg=1, to=to, now=10000); at = lambda: {t["trip"] for o in self.mine() for t in o["tickets"] if t["state"] == "live"}; self.assertEqual(at(), {self.t3, self.b1}, "nothing moves before the money"); self.money(r["pay"], yes=False); self.assertEqual(at(), {self.t3, self.b1}); self.money(r["pay"]); self.assertEqual(at(), {self.t3, self.b2}); self.assertEqual((self.due_back(), self.books()["1010"]), (0, 10000))
        r = self.yes("cu1", "trip_change", trip=i, leg=1, to={"trip": self.b1, "from": 0, "to": 1}, now=8000); self.assertTrue(r["done"]); self.assertEqual(self.due_back(), 2000, "a cheaper one gives the rest back")
        self.assertEqual(self.one("cu1", "trip_change", trip=i, leg=0, to={"trip": self.t1, "from": 0, "to": 2})["now"], 8000); self.assertEqual(self.one("cu1", "trip_change", trip=i, leg=0, to={"trip": self.b2, "from": 0, "to": 2})["why"], "too_early", "the way there ends after the way back begins")

    def test_the_seats_went_while_somebody_paid_and_all_of_it_goes_back(self):
        i = self.paid(self.leg(self.t3, 0, 1)); r = self.yes("cu1", "trip_change", trip=i, leg=0, to={"trip": self.b1, "from": 0, "to": 2}, now=5000); self.booked("cu9", trip=self.b1, n=4); self.money(r["pay"]); self.assertEqual(self.due_back(), 3000); self.assertEqual([t["trip"] for t in self.mine()[0]["tickets"]], [self.t3])
        r = self.yes("cu1", "trip_change", trip=i, leg=0, to={"trip": self.b2, "from": 0, "to": 2}, now=5000); self.yes("cu1", "trip_drop", trip=i); self.assertNotIn("want", next(iter(self.e().s["orders"].values()))); self.assertEqual(self.trips()[0]["state"], "confirmed")

    def test_luggage_and_dinner_afterwards_and_cancelling_at_the_price_seen(self):
        i = self.paid(self.leg(self.t3), self.leg(self.b1)); r = self.yes("cu1", "trip_add", trip=i, adds={"big": 1, "meal": 1}); self.assertEqual((r["was"], r["now"], r["ask"]), (10000, 14800, 4800)); r = self.yes("cu1", "trip_add", trip=i, adds={"big": 1, "meal": 1}, now=14800); self.assertEqual(self.trips()[0]["adds"], {"big": 0, "bicycle": 0, "meal": 0}); self.money(r["pay"]); self.assertEqual(self.trips()[0]["adds"], {"big": 1, "bicycle": 0, "meal": 1})
        self.assertEqual(self.one("cu1", "trip_add", trip=i, adds={"big": 0, "meal": 1})["why"], "bag_less"); self.assertEqual(self.one("cu1", "trip_add", trip=i, adds={"big": 3, "meal": 1})["why"], "no_room"); self.assertEqual(self.one("cu1", "trip_add", trip=i, adds={"big": 1, "meal": 1})["why"], "same")
        self.assertEqual(self.yes("cu1", "trip_cost", trip=i), {"ok": True, "fee": 0, "back": 14800}); self.assertEqual(self.one("cu1", "trip_cancel", trip=i)["why"], "changed"); self.assertEqual(self.one("cu1", "trip_cancel", trip=i, back=9)["why"], "changed"); self.yes("cu1", "trip_cancel", trip=i, back=14800); self.assertEqual(self.due_back(), 14800); self.assertEqual(self.trips()[0]["state"], "cancelled")
        i = self.paid(self.leg(self.t3), self.leg(self.b2)); self.t = self.e().at(self.t3, 0) + 60; self.assertEqual(self.yes("cu1", "trip_cost", trip=i), {"ok": True, "fee": 0, "back": 5000}, "the way there has left; the way back is still free to give back"); self.yes("cu1", "trip_cancel", trip=i, back=5000); self.assertEqual(next(x["state"] for x in self.trips() if x["id"] == i), "confirmed")

    def test_two_people_pay_their_own_part(self):
        r = self.order(self.leg(self.t3, n=2), self.leg(self.b1, n=2)); p = self.yes("cu1", "trip_pay", trip=r["trip"], n=2); self.assertEqual(p["amount"], 20000); self.money(p["pay"], "1"); x = self.trips()[0]; self.assertEqual((x["state"], x["parts"]), ("held", [{"who": "1", "amount": 10000, "paid": True}, {"who": "2", "amount": 10000, "paid": False}])); self.money(p["pay"], "2"); self.assertEqual(self.trips()[0]["state"], "confirmed")

    def test_two_companies_are_each_paid_for_their_own_way(self):
        b = uuid4(); self.p.business.create(b, "Akagera", "shop", "RW", "RWF", now=self.t); self.p.shared.set_role(b, "bea", "manager", b); self.p.account.identity_confirmed = lambda who: who in (self.m, b); e = self.s.engine(b); act = lambda op, a: self.assertTrue(self.s.call("bea", b, "acts", {"list": [{"key": f"b{self.k}{op}", "t": self.t, "by": "bea", "op": op, "a": a}]}, self.t)["done"][0]["ok"], op)
        act("add_route", [{"svc": "bus", "name": "Back", "company": "Akagera", "currency": "RWF", "stops": [{"name": n, "min": i * 90, "zone": "Africa/Kigali"} for i, n in enumerate(("Huye", "Kigali"))], "rules": RULES, "fares": [{"from": 0, "upto": [0, 4000]}], "papers": None}]); act("add_vehicle", [{"name": "One", "owner": "B", "seats": [{"no": "1", "kind": "normal", "add": 0}], "lift": False, "hold_kg": 50}]); act("add_trip", [{"route": "ro1" if "ro1" in e.s["routes"] else next(iter(e.s["routes"])), "vehicle": next(iter(e.s["vehicles"])), "driver": "Bo", "date": "2026-12-12", "minute": 600}])
        r = self.order(self.leg(self.t3), self.leg(next(iter(e.s["trips"])), 0, 1, b)); self.assertEqual(r["total"], 9000); p = self.yes("cu1", "trip_pay", trip=r["trip"]); self.assertEqual(p["amount"], 5000); self.money(p["pay"]); self.assertEqual(self.trips()[0]["state"], "held", "one company is paid, nothing is booked yet"); self.assertEqual(self.log(), [])
        q = self.yes("cu1", "trip_pay", trip=r["trip"]); self.assertEqual(q["amount"], 4000); self.money(q["pay"]); self.assertEqual(self.trips()[0]["state"], "confirmed"); r = self.order(self.leg(self.t3), self.leg(self.b1)); self.assertTrue(r["ok"])

    def test_a_way_that_is_not_paid_in_time_is_nobodys(self):
        r = self.order(self.leg(self.t3), self.leg(self.b1)); p = self.yes("cu1", "trip_pay", trip=r["trip"]); self.t += H; self.s.trips.tick(); self.p.booking_links.tick(self.t); self.assertEqual(self.trips(), []); self.assertEqual(self.due_back(), 0)

    def test_a_ticket_for_somebody_else_has_a_new_code_and_only_a_name(self):
        i = self.paid(self.leg(self.t3, n=2)); o = self.trips()[0]["legs"][0]["order"]; c = self.ok("cu1", "codes", order=o)["codes"]; k = list(c)[1]; self.assertEqual(self.do("cu2", "give", order=o, ticket=k, name="Ama")["why"], "none"); self.assertEqual(self.do("cu1", "give", order=o, ticket=k, name="x" * 81)["why"], "name")
        g = self.ok("cu1", "give", order=o, ticket=k, name="Ama Diallo"); self.assertNotEqual(g["code"], c[k]); self.assertEqual(list(self.ok("cu1", "codes", order=o)["codes"]), [list(c)[0]], "a new look at the codes leaves hers alone"); self.assertEqual([t.get("given") for t in self.mine()[0]["tickets"]], [None, "Ama Diallo"]); self.assertIn("Ama Diallo", [t["who"] for t in self.ok("dee", "desk")["tickets"]]); self.assertNotIn("Ama", json.dumps([r[0] for r in self.p.c.store.db.execute("select v from imp_ln_rows")])); self.assertNotIn("Ama", json.dumps(self.log()))
        self.ok("cu1", "give", order=o, ticket=k, name=""); self.assertEqual(len(self.ok("cu1", "codes", order=o)["codes"]), 2); self.assertEqual([t.get("given") for t in self.mine()[0]["tickets"]], [None, None]); self.t = self.e().at(self.t3, 0) + 60; self.assertEqual(self.do("cu1", "give", order=o, ticket=k, name="Ama")["why"], "state", "it has left")

    def test_the_price_fell_and_the_lower_one_is_one_yes_away(self):
        i = self.paid(self.leg(self.t3, n=2)); same = {"trip": self.t3, "from": 0, "to": 2}; self.assertEqual(self.one("cu1", "trip_change", trip=i, leg=0, to=same)["why"], "same"); self.act("max", "set_fares", [self.route, self.t, [0, 2000, 4500]]); r = self.yes("cu1", "trip_change", trip=i, leg=0, to=same); self.assertEqual((r["was"], r["now"], r["ask"]), (10000, 9000, 0)); c = self.ok("cu1", "codes", order=self.trips()[0]["legs"][0]["order"])["codes"]
        self.yes("cu1", "trip_change", trip=i, leg=0, to=same, now=9000); self.assertEqual(self.due_back(), 1000); self.assertEqual(list(self.ok("cu1", "codes", order=self.trips()[0]["legs"][0]["order"])["codes"]), list(c), "the same tickets"); self.assertEqual(self.one("cu1", "trip_change", trip=i, leg=0, to=same)["why"], "same")

    def test_stars_from_who_travelled_and_a_question_first(self):
        i = self.paid(self.leg(self.t3)); o = self.trips()[0]["legs"][0]["order"]; self.assertEqual(self.do("cu1", "review", order=o, stars=5)["why"], "state"); self.t = self.e().at(self.t3, 2) + 60; self.assertEqual(self.do("cu2", "review", order=o, stars=5)["why"], "none"); self.assertEqual(self.do("cu1", "review", order=o, stars=6)["why"], "stars"); self.ok("cu1", "review", order=o, stars=4, words="Clean and on time", open=True); self.assertEqual(self.do("cu1", "review", order=o, stars=1)["why"], "state", "once"); self.assertEqual(self.mine()[0]["review"]["words"], "Clean and on time")
        x = self.ok("cu2", "look"); self.assertEqual(x["stars"], {"Volta": {"n": 1, "tenths": None}}, "one person's stars are not shown as a score"); self.assertEqual([(y["words"], y["stars"]) for y in x["said"]["Volta"]], [("Clean and on time", 4)], "with a yes everybody reads it"); self.assertNotIn("cu1", json.dumps(x["said"])); k = x["said"]["Volta"][0]["key"]; self.ok("cu2", "said_bad", key=k); self.assertEqual(len(self.p.c.store.of("_safety", "safety.report")), 1); self.p.support.can = lambda *_: True; self.p.bookings.said_decided(self.m, k, True, "sam", self.t); self.assertEqual(self.ok("cu2", "look")["said"], {}); d = next(y for y in self.ok("dee", "desk")["orders"] if y.get("review")); self.assertEqual(d["review"]["words"], "Clean and on time"); self.assertEqual(self.do("cu2", "review_reply", order=d["id"], words="x")["why"], "not_allowed"); self.ok("dee", "review_reply", order=d["id"], words="Thank you"); self.assertEqual(self.mine()[0]["review"]["reply"], "Thank you"); self.assertNotIn("Clean", json.dumps([r[0] for r in self.p.c.store.db.execute("select v from imp_ln_rows")]))
        self.ok("cu2", "ask_first", words="Is there room for a wheelchair?", key="q"); self.assertTrue(self.ok("cu2", "answers_first"))


if __name__ == "__main__": unittest.main()
