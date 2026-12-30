"""Taxis and airport transfers in the cloud (services/rides.py on core/cabs.py). Every expected figure is worked by hand beside it."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from contract.tools.validate_contract import uuid4  # noqa: E402
from services.platform import Platform  # noqa: E402

T0, H = 1796720400, 3600                                                       # 8 December 2026, 09:00 UTC; Kigali is 2 hours ahead
RULES = {"currency": "RWF", "fares": [{"from": 0, "base": 1000, "km": 600, "minute": 100, "least": 1500}], "law_most_bp": None, "own_most_bp": 0, "detour_most_bp": 2000, "free_cancel_s": 120, "cancel_fee": 800, "kind_bp": {"moto": 6000}, "share_bp": 0, "airports": ["Airport"], "xfer": {"base": 4000, "big": 6000, "km": 1000, "step": 2000}}


class Base(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        self.p = Platform(); self.m = uuid4(); self.p.business.create(self.m, "Neighbour Taxi", "shop", "RW", "RWF", now=T0); self.s = self.p.rides; self.t = T0; self.k = 0; self.sent = []
        real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, person, *a, **k: (self.sent.append((kid, person)), real(kid, person, *a, **k))[1]
        self.p.account.identity_confirmed = lambda who: who == self.m
        for who, role in (("max", "manager"), ("dee", "staff"), ("cleo", "auditor")): self.p.shared.set_role(self.m, who, role, self.m)
        self.act("max", "set_rules", [RULES]); self.act("max", "set_way", ["Market", "Hotel", 5000, 600]); self.act("max", "set_way", ["Hotel", "Airport", 10000, 1200]); self.ama, self.jean = self.driver("Ama Kone", "Hotel"), self.driver("Jean Bako", "Airport")

    def driver(self, name, at, kind="taxi"):
        self.act("max", "add_driver", [{"name": name, "plate": f"RAC {name[0]}", "kind": kind, "seats": 4, "at": at}]); i = list(self.e().s["drivers"])[-1]; self.act("max", "looked", [i, True]); self.act("max", "face", [i, True]); return i
    def e(self): return self.s.engine(self.m)
    def do(self, who, op, **a): return self.s.call(who, self.m, op, a, self.t)
    def ok(self, who, op, **a): r = self.do(who, op, **a); self.assertTrue(r["ok"], (op, r)); return r
    def raw(self, by, op, a, t=None, who=None, **x): self.k += 1; return self.do(who or by, "acts", list=[{"key": f"k{self.k}", "t": t or self.t, "by": by, "op": op, "a": a, **x}])["done"][0]
    def act(self, *a, **k): r = self.raw(*a, **k); self.assertTrue(r["ok"], (a, r)); return r
    def ask(self, who="cu1", a="Market", b="Hotel", way="online", **x): self.k += 1; return self.do(who, "ask", **{"from": a, "to": b, "way": way, "key": f"h{self.k}", **x})
    def paid(self, o, n): self.k += 1; return self.s.paid(o, n, f"pay_{self.k}", self.t)
    def ride(self, who="cu1", **x): r = self.ask(who, **x); self.assertTrue(r["ok"], r); self.paid(r["order"], r["amount"]) if r["amount"] else None; return r["order"]
    def id(self, o): return self.s.pub[o]["id"]
    def r(self, o): return self.s.rec(self.e(), self.id(o))
    def log(self): return [(e["type"], e["payload"]) for e in self.p.c.store.since(self.m, 0) if e["type"].startswith("Booking")]
    def books(self):
        tb = {}
        for e in self.p.c.store.of(self.m, "journal.posted"):
            for acct, dr, cr in e["payload"]["lines"]: tb[acct] = tb.get(acct, 0) + dr - cr
        return {k: v for k, v in tb.items() if v}
    def mine(self, who="cu1", what="rides"): return self.ok(who, "mine")[what]
    def go(self, o, *steps): i = self.id(o); [self.act("dee", x, [i, self.r(o)["driver"]]) for x in steps or ("at_door", "start", "end")]


class Taxi(Base):
    def test_the_vehicle_register_is_asked_only_after_the_price_and_only_a_clear_yes_counts(self):
        V = self.p.vehicle_checks; self.assertEqual(self.ok("max", "desk")["register"], {"open": False, "message": "Coming to your country soon."}); self.assertEqual(self.do("max", "register", driver=self.ama)["why"], "soon"); V.ready = lambda c: c == "RW"; self.assertEqual(self.do("max", "register", driver=self.ama)["why"], "soon", "no price, no question")
        V.prices["RW"] = price = {"amount": 1500, "currency": "RWF"}; self.assertEqual(self.do("max", "register", driver=self.ama)["why"], "price"); self.assertEqual(self.do("dee", "register", driver=self.ama, price=price)["why"], "not_allowed"); self.ok("max", "register", driver=self.ama, price=price); self.ok("max", "register", driver=self.ama, price=price); self.assertEqual(len(list(V.rows.items())), 1, "asked once, paid once")
        d = lambda i: next(x for x in self.ok("max", "desk")["drivers"] if x["id"] == i); self.assertEqual((d(self.ama)["register"], d(self.ama)["papers"]["vehicle"]), ("waiting", "seen")); k = next(k for k, _ in V.rows.items()); V.answer(k, True, False, self.t); self.assertEqual((d(self.ama)["register"], d(self.ama)["papers"]["vehicle"]), ("passed", "ok"))
        self.ok("max", "register", driver=self.jean, price=price); k = next(k for k, r in V.rows.items() if r["state"] == "sent"); V.answer(k, False, False, self.t); x = d(self.jean); self.assertEqual((x["register"], x["papers"]["vehicle"], x["stopped"]), ("please_check", "seen", ""), "nobody is stopped by a register alone"); self.assertNotIn("RAC", json.dumps(self.p.c.store.since(self.m, 0)))
    def test_the_price_before_the_yes_and_no_driver_before_the_money(self):
        # 5 km at 600 and 10 minutes at 100 on top of 1 000; Ama comes from the hotel in 10 minutes
        self.assertEqual([(x["kind"], x["price"]["total"], x["wait_min"]) for x in self.ok("cu1", "offers", **{"from": "Market", "to": "Hotel"})["offers"]], [("taxi", 5000, 10)]); a = self.ask(); self.assertEqual(a["amount"], 5000); self.assertEqual(self.mine()[0]["driver"], None); self.assertEqual(self.log(), []); self.paid(a["order"], 5000); x = self.mine()[0]
        self.assertEqual((x["state"], x["driver"], x["arrives"]), ("accepted", {"name": "Ama Kone", "plate": "RAC A"}, T0 + 600)); self.assertEqual([t for t, _ in self.log()], ["BookingConfirmed", "BookingPaid"]); p = self.log()[0][1]; self.assertEqual((p["kind"], p["minutes"], p["total"]), ("transfer", 10, 5000)); text = json.dumps(self.log())
        for w in ("cu1", "Ama", "RAC", "Market", "Hotel"): self.assertNotIn(w, text)
        self.assertIn(("booking_confirmed", "cu1"), self.sent); self.go(a["order"]); self.assertEqual(self.books(), {"1010": 5000, "4000": -5000})
    def test_who_does_not_pay_in_time_gets_no_driver_and_late_money_goes_back(self):
        a = self.ask(); self.t += 601; self.assertEqual(self.s.tick(self.t), [{"business": self.m, "released": [a["order"]]}]); self.assertEqual(self.do("cu1", "pay", order=a["order"])["why"], "hold_over"); self.assertEqual(self.paid(a["order"], 5000)["why"], "time_over"); self.assertEqual(self.s.owed(self.m), [{"booking": a["order"], "amount": 5000, "currency": "RWF"}]); self.assertEqual(self.log(), [])
    def test_cash_change_and_the_next_ride(self):
        o = self.ride(way="cash"); self.go(o); i = self.id(o); self.act("dee", "cash", [i, 10000, 4000]); self.assertEqual(self.ok("cu1", "mine")["credit"], 1000); self.assertEqual(self.books(), {"1000": 6000, "4000": -5000, "2500": -1000}); self.assertEqual(self.raw("dee", "cash", [i, 10000, 4000])["why"], "state")
        a = self.ask(); self.assertEqual(a["amount"], 4000, "1 000 were left over"); self.paid(a["order"], 4000); self.go(a["order"]); self.assertEqual(self.books(), {"1000": 6000, "1010": 4000, "4000": -10000}); self.assertEqual(self.ok("cu1", "mine")["credit"], 0)
    def test_cancelling_is_free_at_first_and_then_costs_what_was_shown(self):
        a, b = self.ride("cu1"), self.ride("cu2"); self.assertEqual(self.ok("cu1", "cancel", order=a)["owed_back"], 5000); self.t += 121; self.assertEqual(self.mine("cu2")[0]["fee_now"], 800); r = self.ok("cu2", "cancel", order=b); self.assertEqual((r["fee"], r["owed_back"]), (800, 4200)); self.assertEqual(self.s.refunded(b, 4201, "back_1", self.t)["why"], "not_whole"); self.s.refunded(b, 4200, "back_1", self.t); self.s.refunded(a, 5000, "back_2", self.t); self.assertEqual(self.books(), {"1010": 800, "4000": -800})
    def test_what_was_left_in_the_car_comes_back_and_its_price_is_paid_once(self):
        o = self.ride(way="cash"); i = self.id(o); self.assertEqual(self.do("cu1", "lose", order=o, what="phone")["why"], "state", "the ride is not over"); self.go(o); self.act("dee", "cash", [i, 5000, 0]); self.assertEqual(self.do("cu2", "lose", order=o, what="phone")["why"], "none", "somebody else's ride")
        self.assertEqual(self.ok("cu1", "lose", order=o, what="phone")["pays"], 5000, "the same way back"); self.assertEqual(self.do("cu1", "bring", order=o)["why"], "state", "nobody has looked yet"); self.act("dee", "lost_seen", [i, True]); self.assertIn(("booking_left_behind", "cu1"), self.sent); self.assertEqual(self.ok("cu1", "bring", order=o)["amount"], 5000)
        self.act("dee", "lost_back", [i]); self.assertEqual(self.raw("dee", "lost_back", [i])["why"], "state"); self.assertEqual(self.books(), {"1000": 10000, "4000": -10000}); self.assertEqual(self.mine()[0]["due"], 0); self.assertEqual(self.ok("cu1", "lose", order=o, what="medicine")["pays"], 0, "medicine costs nothing")
        self.t += 31 * 86400; self.assertEqual(self.do("cu1", "say", order=o, what="rude")["why"], "state", "30 days are over"); self.assertNotIn("phone", json.dumps(self.log()))
    def test_a_driver_liked_before_comes_when_that_is_hardly_later(self):
        for who, at in ((self.ama, "Airport"), (self.jean, "Hotel")): self.act("max", "move", [who, at])
        o = self.ride(); self.go(o); self.assertEqual(self.mine()[0]["driver"]["name"], "Jean Bako"); self.assertEqual(self.do("cu1", "rate", order=o, stars=6)["why"], "not_whole"); self.ok("cu1", "rate", order=o, stars=5); self.assertEqual(self.do("cu1", "rate", order=o, stars=1)["why"], "state"); self.assertEqual(self.ok("cu1", "mine")["liked"], [{"ride": o, "name": "Jean Bako"}]); self.assertEqual(self.ok("cu2", "mine")["liked"], [])
        self.act("max", "move", [self.ama, "Market"]); self.t += 1300; ask = {"from": "Market", "to": "Hotel"}; self.assertEqual([x["wait_min"] for q in ({}, {"again": o}) for x in self.ok("cu1", "offers", **ask, **q)["offers"]], [0, 10], "Ama stands there; Jean needs 10 minutes, which is just within what is allowed")
        self.assertEqual(self.ok("cu2", "offers", **ask, again=o)["offers"][0]["wait_min"], 0, "somebody else's ride opens nothing"); b = self.ride(again=o); self.assertEqual(self.mine()[-1]["driver"]["name"], "Jean Bako"); self.assertNotIn("again", self.mine()[-1]["ask"]); self.ok("cu1", "cancel", order=b); self.act("max", "move", [self.jean, "Airport"]); self.assertEqual(self.ok("cu1", "offers", **ask, again=o)["offers"][0]["wait_min"], 0, "30 minutes away: the first one comes")
    def test_something_extra_and_the_fare_in_three_parts(self):
        o = self.ride(); i = self.id(o); self.assertEqual(self.do("cu1", "split", order=o, n=1)["why"], "not_whole"); x = self.ok("cu1", "split", order=o, n=3); self.assertEqual((x["each"], len(x["codes"])), (1666, 2)); self.assertEqual(self.do("cu1", "split", order=o, n=2)["why"], "state"); C = self.p.checkout
        pay = lambda code, ref: C.provider_answer(C.ask(code, now=self.t + 5), True, reference=ref, now=self.t + 6); pay(x["codes"][1], "F-3"); y = self.mine()[0]; self.assertEqual((y["split"], y["owed"], y["due"]), ({"n": 3, "each": 1666, "in": [3]}, 1666, 0)); self.assertTrue(self.s.refunded(o, 1666, "back_f3", self.t)["ok"]); y = self.mine()[0]; self.assertEqual((y["owed"], y["due"], y["paid"]), (0, 0, 5000))
        self.go(o); self.assertEqual((self.mine()[0]["owed"], self.mine()[0]["due"]), (0, 0)); t = self.ok("cu1", "thanks", order=o, amount=500); self.assertEqual(t["amount"], 500); self.paid(o, 500); self.assertEqual(self.do("cu1", "thanks", order=o, amount=500)["why"], "state"); pay(x["codes"][0], "F-2"); y = self.mine()[0]; self.assertEqual((y["owed"], y["due"]), (1666, 0)); self.s.refunded(o, 1666, "back_f2", self.t)
        self.assertEqual(self.books(), {"1010": 5500, "4000": -5500}, "the business has its fare and the extra, and nothing of the parts"); self.assertEqual(self.s.owed(self.m), []); self.assertNotIn("F-2x", json.dumps(self.log())); b = self.ride(way="cash"); self.assertEqual(self.do("cu1", "split", order=b, n=2)["why"], "state", "cash is shared by hand")
    def test_a_manager_answers_and_gives_back_no_more_than_the_ride_cost(self):
        o = self.ride(); i = self.id(o); self.t += 900; self.go(o); r = self.ok("cu1", "say", order=o, what="came_late"); self.assertEqual((r["open"], r["late_min"]), (False, 5), "the driver came 5 minutes after what was told: within the 5 minutes that count as on time")
        self.ok("cu1", "say", order=o, what="rude"); self.assertEqual(self.raw("dee", "answered", [i, 100])["why"], "not_allowed"); self.assertEqual(self.raw("max", "answered", [i, 5001])["why"], "not_whole"); self.act("max", "answered", [i, 2000]); self.assertIn(("booking_answered", "cu1"), self.sent); self.assertEqual(self.s.owed(self.m), [{"booking": o, "amount": 2000, "currency": "RWF"}]); self.s.refunded(o, 2000, "back_1", self.t); self.assertEqual(self.books(), {"1010": 3000, "4000": -5000, "6400": 2000}, "given back after the ride")
    def test_a_family_follows_and_never_sees_the_price(self):
        o = self.ride(); code = self.ok("cu1", "follow", order=o)["follow"]; see = lambda: self.s.call(None, "", "followed", {"code": code}, self.t); r = see(); self.assertEqual((r["from"], r["to"], r["driver"]["plate"], r["there"]), ("Market", "Hotel", "RAC A", T0 + 1200)); text = json.dumps(r)
        for w in ("5000", "cu1", "price", o): self.assertNotIn(w, text)
        self.assertNotIn(code, json.dumps([dict(x) for _, x in self.s.links.items()])); [self.ok("cu1", "follow", order=o) for _ in range(4)]; self.assertEqual(self.do("cu1", "follow", order=o)["why"], "too_many"); self.assertEqual(self.mine()[0]["followed"], 5); self.assertEqual(self.do("cu2", "unfollow", order=o)["why"], "none"); self.go(o); self.assertEqual(see()["state"], "done"); self.t += 3601; self.assertEqual(see()["why"], "over"); self.assertEqual(see()["why"], "none", "the link itself is gone")
    def test_two_who_share_ride_in_one_car_and_pay_less(self):
        self.act("max", "set_rules", [{**RULES, "share_bp": 3000}]); self.assertEqual(self.ok("cu1", "offers", **{"from": "Market", "to": "Hotel", "shared": True})["offers"][0]["price"]["total"], 3500, "5 000 less 30%")
        a = self.ride("cu1", shared=True); b = self.ride("cu2", a="Market", b="Airport", shared=True); x, y = self.mine("cu1")[0], self.mine("cu2")[0]; self.assertEqual((x["driver"], x["arrives"], y["arrives"]), (y["driver"], T0 + 600, T0 + 600), "Ama takes both at the market"); self.assertEqual((x["there"], y["there"]), (T0 + 1200, T0 + 2400), "first to the hotel, then on to the airport")
        self.assertNotIn("cu2", json.dumps(x)); self.assertNotIn("mate", x); self.assertEqual(self.do("cu1", "change", order=a, to="Airport")["why"], "state", "the way is somebody else's too"); self.ok("cu1", "cancel", order=a); y = self.mine("cu2")[0]; self.assertNotIn("there", y); self.assertEqual((y["state"], y["arrives"]), ("accepted", T0 + 600), "the other one is still fetched as told"); self.go(b)
        self.assertEqual([t for t, _ in self.log()].count("BookingConfirmed"), 2)
    def test_a_hotels_shuttle_takes_its_own_guests_and_never_too_many(self):
        self.act("max", "add_xcar", [{"id": "BUS", "driver": "Bea", "at": "Hotel", "seats": 3, "bags": 3, "own": True}]); line = {"car": "BUS", "from": "Hotel", "to": "Airport", "times": [1080]}; self.assertEqual(self.raw("max", "set_rules", [{**RULES, "shuttle": [{**line, "to": "Moon"}]}])["why"], "shuttle"); self.act("max", "set_rules", [{**RULES, "shuttle": [line]}]); B = self.p.bookings
        self.assertEqual(self.ok("cu1", "look")["runs"], [], "not a guest of the house"); do = lambda who, op, **a: B.call(who, self.m, op, a, self.t); pl = do(self.m, "place", name="Hotel", zone="Africa/Kigali")["id"]; rooms = [do(self.m, "unit", place=pl, name=f"R{i}", kind="room", fits=3)["id"] for i in range(3)]; v = do(self.m, "service", place=pl, name="Room", way="nights", kind="stay", price=100, currency="RWF", more={"needs": [rooms]})["id"]
        from core.bookings import date_of
        for who in ("cu1", "cu2"): h = do(who, "hold", service=v, ask={"date": date_of(self.t, "Africa/Kigali"), "nights": 1, "guests": 2}); self.assertTrue(h["ok"], h); self.assertTrue(do(who, "book", booking=h["id"])["ok"])
        l = self.ok("cu1", "look")["runs"]; self.assertTrue(l and l[0]["left"] == 3); seat = lambda who, n, r=l[0]: self.do(who, "shuttle", car="BUS", **{"from": "Hotel"}, at=r["at"], people=n, key=f"s{who}{n}"); self.assertEqual(seat("cu3", 1)["why"], "guests_only"); a = seat("cu1", 2); self.assertTrue(a["ok"], a); self.assertEqual(seat("cu1", 2)["order"], a["order"], "pressed twice"); self.assertEqual(seat("cu1", 1)["why"], "state"); self.assertEqual(seat("cu2", 2)["why"], "full"); self.assertEqual(self.ok("cu2", "look")["runs"][0]["left"], 1)
        t = self.mine("cu1", "trips")[0]; self.assertEqual((t["price"], t["due"], t["car"]["driver"], t["run"]), (0, 0, "Bea", True)); self.ok("cu1", "cancel", order=a["order"]); self.assertTrue(seat("cu2", 3)["ok"])
    def test_a_driver_gives_it_back_and_the_next_one_comes(self):
        o = self.ride(); self.act("dee", "drop", [self.id(o), self.ama]); x = self.mine()[0]; self.assertEqual((x["driver"]["name"], x["arrives"]), ("Jean Bako", T0 + 1800)); self.act("dee", "drop", [self.id(o), self.jean]); self.assertEqual(self.mine()[0]["state"], "asked"); self.assertIn(("booking_trip_changed", "cu1"), self.sent); self.assertEqual(self.ok("cu1", "cancel", order=o)["owed_back"], 5000)
    def test_elsewhere_costs_more_only_after_a_yes(self):
        o = self.ride(); r = self.ok("cu1", "change", order=o, to="Airport"); self.assertEqual((r["total"], r["more"]), (13000, 8000), "15 km and 30 minutes"); self.assertEqual(self.mine()[0]["price"]["total"], 5000); self.ok("cu1", "agree", order=o, yes=True); self.assertEqual(self.ok("cu1", "pay", order=o)["amount"], 8000); self.paid(o, 8000); self.go(o); self.assertEqual(self.books(), {"1010": 13000, "4000": -13000})
        p = self.ride("cu2", a="Airport", b="Market"); self.ok("cu2", "change", order=p, to="Hotel"); self.ok("cu2", "agree", order=p, yes=True); self.go(p); self.assertEqual(self.mine("cu2")[0]["owed"], 4000, "13 000 paid, 1 000 + 6 000 + 2 000 driven")
    def test_other_peoples_rides_are_nobodys_business(self):
        o = self.ride()
        for op, x in (("cancel", {}), ("pay", {}), ("change", {"to": "Airport"}), ("agree", {"yes": True}), ("quiet", {}), ("flight", {"lands": T0})): self.assertEqual(self.do("cu2", op, order=o, **x)["why"], "none", op)
        self.assertEqual(self.do("cu2", "desk")["why"], "not_allowed"); self.assertNotIn("cu1", json.dumps(self.ok("cu2", "look"))); self.assertNotIn("Ama", json.dumps(self.ok("cu2", "look"))); self.assertEqual(self.raw("cleo", "ask", [{"from": "Market", "to": "Hotel"}, {"customer": "X", "key": "1"}])["why"], "not_allowed")
        for t in (json.dumps([r[0] for r in self.p.c.store.db.execute("select v from imp_cb_rows")]),): self.assertNotIn("Ama Kone", t)
    def test_a_quiet_call_for_help(self):
        o = self.ride(); self.assertEqual(self.do("cu1", "quiet", order=o)["why"], "state"); self.go(o, "at_door", "start"); self.ok("cu1", "quiet", order=o); self.assertEqual({p for k, p in self.sent if k == "duress_alert"}, {self.m, "max"}); self.assertEqual(len(self.ok("dee", "desk")["help"]), 1); self.go(o, "end"); self.assertEqual(self.ok("dee", "desk")["help"], [])
    def test_papers_face_and_rest(self):
        self.act("max", "add_driver", [{"name": "Eve", "plate": "E", "kind": "moto", "seats": 1, "helmets": 1, "at": "Market"}]); i = list(self.e().s["drivers"])[-1]; self.assertEqual(next(x for x in self.ok("cu1", "offers", **{"from": "Market", "to": "Hotel"})["offers"] if x["kind"] == "moto"), {"kind": "moto", "why": "nobody"}); self.act("max", "looked", [i, True]); self.act("max", "face", [i, True]); self.assertEqual(next(x for x in self.ok("cu1", "offers", **{"from": "Market", "to": "Hotel"})["offers"] if x["kind"] == "moto")["price"]["total"], 3000); self.assertEqual(self.raw("max", "face", [i, False])["why"], "other_person")
    def test_the_same_press_sends_one_driver_and_lynkassist_and_work(self):
        a = self.do("cu1", "ask", **{"from": "Market", "to": "Hotel", "way": "cash", "key": "x"}); self.assertEqual(self.do("cu1", "ask", **{"from": "Market", "to": "Hotel", "way": "cash", "key": "x"})["order"], a["order"]); self.assertEqual(len(self.e().s["rides"]), 1); ask = {"date": "2026-12-08", "guests": 1, "nights": 1, "needs": [], "now": self.t}
        self.assertEqual([(x["name"], x["what"], x["total"]) for x in self.p.bookings.between("local", "hotel", "AIRPORT", ask)], [("Neighbour Taxi", "taxi", 9000)]); self.assertEqual(self.p.bookings.stops("local"), ["Airport", "Hotel", "Market"]); self.assertEqual(self.p.booking_work._booking(a["order"])["state"], "confirmed"); self.assertEqual(self.p.bookings.cancel(self.m, a["order"], "cu1")["back_minor"], 0)


class Transfers(Base):
    def setUp(self): super().setUp(); [self.act("max", "add_xcar", [{"id": n, "driver": d, "at": "Airport", "seats": k, "bags": b, "has": []}]) for n, d, k, b in (("RAC 301", "Grace Ito", 4, 4), ("RAC 302", "Paul Obi", 7, 8))]
    def book(self, who="cu1", at=T0 + 30 * H, **x): self.k += 1; return self.do(who, "x_book", **{"way": "out", "airport": "Airport", "place": "Market", "at": at, "people": 2, "bags": 2, "flight": "lk 412", "key": f"h{self.k}", **x})
    def test_the_least_car_that_fits_and_its_price(self):
        o = self.ok("cu1", "x_offer", way="out", airport="Airport", place="Market", at=T0 + 30 * H, people=2, bags=2); self.assertEqual((o["price"], o["seats"]), (19000, 4), "4 000 and 15 km at 1 000"); self.assertEqual(self.ok("cu1", "x_offer", way="out", airport="Airport", place="Market", at=T0 + 30 * H, people=6, bags=2)["price"], 21000); self.assertEqual(self.do("cu1", "x_offer", way="out", airport="Airport", place="Market", at=T0 + 30 * H, people=12, bags=2)["why"], "seats")
        o = self.ok("cu1", "x_offer", way="in", airport="Airport", place="Market", at=T0 + 30 * H, people=2, bags=2); self.assertEqual((T0 + 30 * H - o["at"]) // 60, 30 + 8 + 30 + 20, "the way, a quarter for traffic, half an hour to spare and the bags")
    def test_paid_kept_followed_and_given_back(self):
        b = self.book(); self.assertEqual(b["amount"], 19000); self.assertEqual(self.log(), []); self.paid(b["order"], 19000); x = self.mine(what="trips")[0]; self.assertEqual((x["car"]["id"], x["car"]["driver"], x["flight"], x["booked"]), ("RAC 301", "Grace Ito", "LK 412", True)); self.assertEqual([t for t, _ in self.log()], ["BookingConfirmed", "BookingPaid"])
        c = self.book("cu2"); self.paid(c["order"], c["amount"]); self.assertEqual(self.mine("cu2", "trips")[0]["car"]["id"], "RAC 302"); self.assertEqual(self.book("cu3")["why"], "full"); self.ok("cu1", "flight", order=b["order"], lands=T0 + 32 * H); self.assertEqual(self.mine(what="trips")[0]["at"], T0 + 32 * H); self.t = T0 + 9 * H; r = self.ok("cu1", "cancel", order=b["order"]); self.assertEqual((r["fee"], r["owed_back"]), (9500, 9500), "23 hours before: half")
    def test_a_group_in_two_cars_comes_together_or_not_at_all(self):
        o = self.ok("cu1", "x_offer", way="out", airport="Airport", place="Market", at=T0 + 30 * H, people=11, bags=10); self.assertEqual((o["price"], o["cars"]), (40000, [{"car": "RAC 302", "price": 21000, "people": 7, "bags": 8}, {"car": "RAC 301", "price": 19000, "people": 4, "bags": 2}]))
        b = self.book(people=9, bags=3); self.assertEqual(b["amount"], 40000); p = self.ok("cu1", "pay", order=b["order"]); self.assertEqual(p["amount"], 40000); C = self.p.checkout; self.assertEqual(self.book("cu2")["why"], "full"); C.provider_answer(C.ask(p["pay"], now=self.t + 5), True, reference="G-1", now=self.t + 6)
        l = self.mine(what="trips"); self.assertEqual([(x["booked"], x["paid"], x["due"], x["people"], x["bags"], x["group"]) for x in l], [(True, 21000, 0, 5, 2, b["order"]), (True, 19000, 0, 4, 1, b["order"])]); self.assertEqual([t for t, _ in self.log()].count("BookingConfirmed"), 2); self.assertEqual(self.books(), {"1010": 40000, "2500": -40000})
        self.ok("cu1", "cancel", order=l[1]["id"]); self.assertEqual([x["state"] for x in self.mine(what="trips")], ["planned", "off"], "one car less, the other still comes"); self.assertEqual(self.s.owed(self.m), [{"booking": l[1]["id"], "amount": 19000, "currency": "RWF"}])
        self.t += 60; c = self.book("cu3"); self.assertTrue(c["ok"]); self.assertEqual(self.book("cu4", people=9)["why"], "seats"); self.assertEqual(self.mine("cu4", "trips"), [])
    def test_an_airport_closed_by_snow(self):
        b = self.book(at=T0 + H); self.paid(b["order"], 19000); i = self.id(b["order"]); self.t = T0 + H; self.act("dee", "x_go", [i, "waiting"]); self.act("max", "snow", [T0 + 5 * H, 3000]); x = self.mine(what="trips")[0]; self.assertEqual((x["state"], x["fee"], x["owed"]), ("off", 3000, 16000))
    def test_who_never_paid_keeps_no_car(self): b = self.book(); self.t += 601; self.assertTrue(self.book("cu2")["ok"]); self.assertTrue(self.book("cu3")["ok"]); self.assertEqual(self.mine(what="trips")[0]["booked"], False); self.assertEqual(self.paid(b["order"], 19000)["ok"], False); self.assertEqual(self.s.owed(self.m)[0]["amount"], 19000)


class Desks(Base):
    def test_a_ride_called_in_without_internet_and_its_cash(self):
        n = self.ok("dee", "number", device="a")["desk"] * 1_000_000; self.act("dee", "ask", [{"from": "Market", "to": "Hotel", "kind": "taxi", "people": 1}, {"customer": "Lea Ndi", "key": "q1"}], n=n, made=[f"r{n + 1}"]); self.act("dee", "match", []); d = self.ok("dee", "desk"); r = d["rides"][0]; self.assertEqual((r["id"], r["customer"], r["state"], r["acct"]["way"]), (f"r{n + 1}", "Lea Ndi", "accepted", "cash")); [self.act("dee", x, [r["id"], r["driver"]]) for x in ("at_door", "start", "end")]; self.act("dee", "cash", [r["id"], 6000, 0])
        self.act("dee", "ask", [{"from": "Market", "to": "Hotel"}, {"customer": "lea ndi", "key": "q2"}]); self.assertEqual(self.ok("dee", "desk")["rides"][1]["credit"], 1000); self.assertNotIn("Lea", json.dumps([x[0] for x in self.p.c.store.db.execute("select v from imp_cb_rows")])); self.assertEqual(self.ok("cleo", "desk")["trips"], [])
    def test_a_transfer_at_the_desk(self):
        self.act("max", "add_xcar", [{"id": "RAC 301", "driver": "Grace", "at": "Airport", "seats": 4, "bags": 4, "has": []}]); self.act("dee", "x_book", [{"guest": "Noor Ali", "from": "Airport", "to": "Hotel", "at": T0 + H, "price": 9000, "people": 1, "bags": 1, "key": "z"}]); i = self.ok("dee", "desk")["trips"][0]["id"]; self.assertEqual(self.ok("dee", "desk")["trips"][0]["acct"]["due"], 9000); self.act("dee", "x_cash", [i]); self.assertEqual(self.raw("dee", "x_cash", [i])["why"], "state"); self.assertEqual(self.books(), {"1000": 9000, "2500": -9000})
    def test_a_restart_changes_nothing(self):
        self.ride(); before = json.dumps(self.ok("max", "desk"), sort_keys=True); self.s.live.clear(); self.assertEqual(json.dumps(self.ok("max", "desk"), sort_keys=True), before)
    def test_the_page_and_the_cloud_answer_alike(self):
        for f in ("cabs_vectors", "cabs_play_vectors"): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", f + ".py"), "--check"], capture_output=True, text=True).returncode, 0, f)


if __name__ == "__main__": unittest.main()
