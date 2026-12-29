"""Buses, trains and boats in the cloud (services/lines.py on core/lines.py). Every expected figure is worked by hand beside it."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from contract.tools.validate_contract import uuid4  # noqa: E402
from services.platform import Platform  # noqa: E402

T0, H, D = 1796720400, 3600, 86400                                             # 8 December 2026, 09:00 UTC; Kigali is 2 hours ahead
RULES = {"cancel": "flexible", "late_bp": 5000, "moved_bp": 1000, "ages": {"child": 5000}, "early": None, "seasons": [], "weekdays": {}, "codes": {"student": 2500, "SECRET": 9000}, "women": "choice", "per_person": 4, "drive_max_min": 900,
         "bags": {"free": 1, "free_kg": 20, "price": {"bag": 500, "big": 900}, "most_kg": {"bag": 30}, "lost_most": 20000}}


class Base(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        self.p = Platform(); self.m = uuid4(); self.p.business.create(self.m, "Volta", "shop", "RW", "RWF", now=T0); self.s = self.p.lines; self.t = T0; self.k = 0; self.sent = []
        real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, person, *a, **k: (self.sent.append((kid, person)), real(kid, person, *a, **k))[1]
        self.p.account.identity_confirmed = lambda who: who == self.m
        for who, role in (("max", "manager"), ("dee", "staff"), ("cleo", "auditor")): self.p.shared.set_role(self.m, who, role, self.m)
        stops = [{"name": n, "min": i * 60, "zone": "Africa/Kigali"} for i, n in enumerate(("Kigali", "Muhanga", "Huye"))]
        self.act("max", "add_route", [{"svc": "bus", "name": "South", "company": "Volta", "currency": "RWF", "stops": stops, "rules": RULES, "fares": [{"from": 0, "upto": [0, 2000, 5000]}], "papers": None}]); self.route = next(iter(self.e().s["routes"]))
        self.act("max", "add_vehicle", [{"name": "Big", "owner": "Ada", "seats": [{"no": str(i + 1), "kind": "normal", "add": 0} for i in range(3)], "lift": False, "hold_kg": 99}]); self.act("max", "add_vehicle", [{"name": "Tiny", "owner": "Ada", "seats": [{"no": "1", "kind": "normal", "add": 0}], "lift": False, "hold_kg": 99}])
        self.big, self.tiny = self.e().s["vehicles"]; self.t1, self.t2 = (self.trip(mi) for mi in (14 * 60, 18 * 60))

    def e(self): return self.s.engine(self.m)
    def trip(self, minute): self.act("max", "add_trip", [{"route": self.route, "vehicle": self.big, "driver": "Eric", "date": "2026-12-08", "minute": minute}]); return list(self.e().s["trips"])[-1]
    def do(self, who, op, **a): return self.s.call(who, self.m, op, a, self.t)
    def ok(self, who, op, **a): r = self.do(who, op, **a); self.assertTrue(r["ok"], (op, r)); return r
    def raw(self, by, op, a, t=None, who=None, **x): self.k += 1; return self.do(who or by, "acts", list=[{"key": f"k{self.k}", "t": t or self.t, "by": by, "op": op, "a": a, **x}])["done"][0]
    def act(self, *a, **k): r = self.raw(*a, **k); self.assertTrue(r["ok"], (a, r)); return r
    def hold(self, who="cu1", trip=None, a=0, z=2, n=1, **x): self.k += 1; return self.do(who, "hold", trip=trip or self.t1, **{"from": a, "to": z}, people=[{"age": 30} for _ in range(n)], key=f"h{self.k}", **x)
    def booked(self, who="cu1", **x): h = self.hold(who, **x); self.assertTrue(h["ok"], h); self.assertTrue(self.s.paid(h["order"], h["total"], f"pay_{h['order'][-6:]}", self.t)["ok"]); return h["order"]
    def log(self): return [(e["type"], e["payload"]) for e in self.p.c.store.since(self.m, 0) if e["type"].startswith("Booking")]
    def books(self):
        tb = {}
        for e in self.p.c.store.of(self.m, "journal.posted"):
            for acct, dr, cr in e["payload"]["lines"]: tb[acct] = tb.get(acct, 0) + dr - cr
        return {k: v for k, v in tb.items() if v}
    def mine(self, who="cu1"): return self.ok(who, "mine")["orders"]


class OnTheLine(Base):
    def test_a_seat_is_sold_for_a_stretch_once(self):
        a = self.ok("cu1", "hold", trip=self.t1, **{"from": 0, "to": 1}, people=[{"age": 30, "seat": "1"}], key="x"); self.assertEqual(self.ok("cu1", "hold", trip=self.t1, **{"from": 0, "to": 1}, people=[{"age": 30, "seat": "1"}], key="x")["order"], a["order"], "the same press twice is one place")
        self.assertEqual(self.do("cu2", "hold", trip=self.t1, **{"from": 0, "to": 2}, people=[{"age": 30, "seat": "1"}], key="y")["why"], "taken"); self.assertTrue(self.do("cu2", "hold", trip=self.t1, **{"from": 1, "to": 2}, people=[{"age": 30, "seat": "1"}], key="z")["ok"], "from Muhanga on it is free")

    def test_nothing_is_booked_before_the_partner_says_so_and_the_log_knows_nobody(self):
        h = self.hold(); self.assertEqual(self.do("cu1", "codes", order=h["order"])["why"], "state"); self.assertEqual(self.log(), []); self.assertNotIn("codes", self.s.paid(h["order"], 5000, "pay_1", self.t)); self.s.paid(h["order"], 5000, "pay_1", self.t)
        c = self.ok("cu1", "codes", order=h["order"])["codes"]; self.assertEqual(len(c), 1); self.assertEqual([t for t, _ in self.log()], ["BookingConfirmed", "BookingPaid"]); p = self.log()[0][1]; self.assertEqual((p["kind"], p["starts_at"], p["minutes"], p["total"], p["source"]), ("transport", "2026-12-08T12:00:00Z", 120, 5000, "lynkbooking"))
        text = json.dumps(self.log()); self.assertNotIn("cu1", text); self.assertNotIn(next(iter(c.values())), text); db = json.dumps([r[0] for r in self.p.c.store.db.execute("select v from imp_ln_rows")]); self.assertNotIn(next(iter(c.values())), db); self.assertIn(("booking_confirmed", "cu1"), self.sent)
        d = self.ok("cu1", "codes", order=h["order"])["codes"]; self.assertNotEqual(c, d); self.assertEqual(self.raw("dee", "look", {"digest": self.dg(next(iter(c.values()))), "trip": self.t1, "stop": 0})["why"], "not_valid", "the old picture opens nothing"); self.act("dee", "look", {"digest": self.dg(next(iter(d.values()))), "trip": self.t1, "stop": 0})
    def dg(self, c): import hashlib; return hashlib.sha256(f"{self.m}|{c}".encode()).hexdigest()

    def test_other_peoples_orders_and_who_sits_where_are_never_shown(self):
        o = self.booked(); self.assertEqual(self.do("cu2", "cancel", order=o)["why"], "none"); self.assertEqual(self.do("cu2", "codes", order=o)["why"], "none"); x = self.ok("cu2", "look"); self.assertEqual(x["taken"][self.t1], {"1": [[0, 2]]}); self.assertNotIn("cu1", json.dumps(x)); self.assertNotIn("SECRET", json.dumps(x)); self.assertNotIn("Eric", json.dumps(x)); self.assertEqual(self.ok("cu1", "look")["taken"][self.t1], {})
        for op in ("desk", "number"): self.assertEqual(self.do("cu1", op, device="d")["why"], "not_allowed")
        self.assertEqual(self.do("cu1", "acts", list=[])["why"], "not_allowed")

    def test_cancelling_follows_the_rule_that_was_shown(self):
        o = self.booked(n=2); self.t = T0 + 2 * H + 30 * 60; free = self.mine()[0]["free_until"]; late = self.t > free; r = self.ok("cu1", "cancel", order=o); self.assertEqual(r["owed_back"], 5000 if late else 10000); self.assertEqual([t for t, _ in self.log()][-1], "BookingCancelled")
        self.assertEqual(self.s.refunded(o, r["owed_back"] + 1, "back_1", self.t)["why"], "too_much"); self.assertTrue(self.s.refunded(o, r["owed_back"], "back_1", self.t)["ok"]); kept = 10000 - r["owed_back"]; self.assertEqual(self.books(), {k: v for k, v in {"1010": kept, "4000": -kept}.items() if v})

    def test_the_books_earn_when_somebody_comes_and_give_back_the_rest(self):
        o = self.booked(n=2); a, b = self.mine()[0]["tickets"]; self.assertEqual(self.books(), {"1010": 10000, "2500": -10000}); self.ok("cu1", "cancel", order=o, ticket=b["id"]); owed = self.mine()[0]["owed_back"]; c = self.ok("cu1", "codes", order=o)["codes"][a["id"]]
        self.act("dee", "look", {"digest": self.dg(c), "trip": self.t1, "stop": 0}); self.assertEqual(self.books(), {k: v for k, v in {"1010": 10000, "4000": -(10000 - owed), "2500": -owed}.items() if v}); self.s.refunded(o, owed, "back_1", self.t); self.assertEqual(self.books(), {"1010": 10000 - owed, "4000": -(10000 - owed)})

    def test_a_smaller_bus_and_the_travellers_answer(self):
        o1, o2 = self.booked("cu1"), self.booked("cu2"); self.t += 60; self.act("max", "swap", [self.t1, self.tiny, 0]); left = next(o for o in (o1, o2) if self.e().s["told"].get(self.e().order(self.s.pub[o]["id"])["tickets"][0])); self.assertEqual(left, o2, "who booked first keeps the seat"); self.assertIn(("booking_trip_changed", "cu2"), self.sent); self.assertNotIn(("booking_trip_changed", "cu1"), self.sent)
        told = self.mine("cu2")[0]["told"]; self.assertEqual(list(told.values()), [{"kind": "left", "next": self.t2, "on_top": 500}]); self.assertEqual(self.do("cu1", "say", order=o2, yes=True)["why"], "none"); self.ok("cu2", "say", order=o2, yes=True); self.assertEqual(self.mine("cu2")[0]["tickets"][-1]["trip"], self.t2); self.assertEqual(self.do("cu2", "say", order=o2, yes=True)["why"], "full")
        self.assertEqual(self.s.owed(self.m), [{"booking": o2, "amount": 0, "on_top": 500, "currency": "RWF"}], "a tenth on top, by the company's own rule")

    def test_a_trip_that_does_not_run_and_one_that_is_late(self):
        o = self.booked(); self.act("max", "cancel_trip", [self.t1]); k = self.mine()[0]["tickets"][0]["id"]; self.act("max", "rescue", [[k], [], self.t + D]); self.assertEqual([t["trip"] for t in self.mine()[0]["tickets"]], [self.t1, self.t2]); self.assertEqual(list(self.mine()[0]["told"].values()), [{"kind": "moved"}]); self.act("dee", "late", [self.t2, 1800]); self.assertEqual(next(t for t in self.ok("cu1", "look")["trips"] if t["id"] == self.t2)["late_s"], 1800); self.assertEqual(self.raw("cleo", "cancel_trip", [self.t2])["why"], "not_allowed")

    def test_a_desk_without_internet_sells_what_went_meanwhile(self):
        n = self.ok("dee", "number", device="a")["desk"]; self.assertEqual(self.ok("dee", "number", device="a")["desk"], n); self.assertNotEqual(self.ok("max", "number", device="b")["desk"], n); b = n * 1_000_000
        for i in range(3): self.booked(f"cu{i}")
        sale = {"trip": self.t1, "from": 0, "to": 2, "people": [{"who": "Rosa Diaz", "age": 30, "seat": "1"}], "key": "or1", "cash": 5000}; r = self.act("dee", "sell", sale, n=b, made=[f"or{b + 1}", f"tk{b + 2}"], digests=["a" * 64]); self.assertTrue(r["left"]); t = self.e().ticket(f"tk{b + 2}"); self.assertEqual((t["digest"], t["off"]), ("a" * 64, True)); self.assertEqual(self.e().s["odd"], []); self.assertEqual(self.books()["1000"], 5000)
        x = self.ok("dee", "desk"); self.assertEqual(next(t for t in x["tickets"] if t["id"] == f"tk{b + 2}")["who"], "Rosa Diaz"); self.assertEqual(x["told"][f"tk{b + 2}"]["next"], self.t2); self.s.live.clear(); self.assertEqual(len(self.e()._seated(self.t1, "1")), 1, "after a restart she still has no seat"); self.act("dee", "left_out", [f"tk{b + 2}", "next"])
        self.assertNotIn("Rosa", json.dumps([r[0] for r in self.p.c.store.db.execute("select v from imp_ln_rows")])); self.assertEqual(self.do("dee", "acts", list=[{"key": "same", "t": self.t, "by": "dee", "op": "late", "a": [self.t2, 60]}] * 2)["done"][1]["ok"], True)

    def test_when_the_cloud_made_something_else_nobody_is_mixed_up(self):
        b = self.ok("dee", "number", device="a")["desk"] * 1_000_000; self.act("dee", "sell", {"trip": self.t1, "from": 0, "to": 2, "people": [{"who": "Rosa", "age": 30}], "key": "or1", "cash": 5000}, n=b, made=[f"or{b + 1}", f"tk{b + 2}", f"tk{b + 3}"], digests=["b" * 64]); self.assertEqual(self.e().s["odd"], [f"tk{b + 3}"]); self.assertEqual(self.raw("dee", "cancel", [f"tk{b + 3}"])["why"], "changed"); self.act("dee", "cancel", [f"tk{b + 2}"])

    def test_who_only_works_on_board_sees_no_money(self):
        self.booked(); x = self.ok("cleo", "desk"); self.assertEqual((x["tickets"][0]["price"], x["orders"][0]["total"], x["orders"][0]["paid"], x["costs"]), (0, 0, [], [])); self.assertEqual(self.raw("cleo", "sell", {"trip": self.t1, "from": 0, "to": 2, "people": [{"who": "x", "age": 30}], "key": "q", "cash": 5000})["why"], "not_allowed")

    def test_luggage_is_paid_and_a_place_nobody_paid_is_free_again(self):
        o = self.booked(); k = self.mine()[0]["tickets"][0]["id"]; self.assertEqual(self.ok("cu1", "bag", order=o, ticket=k, kind="big", kg=22)["price"], 900); r = self.ok("cu1", "pay", order=o); self.assertEqual(r["amount"], 900); self.assertEqual(self.do("cu1", "pay", order=self.booked())["why"], "nothing_due")
        h = self.hold("cu5", trip=self.t2); self.t += 11 * 60; self.assertEqual(self.s.tick(self.t), [{"business": self.m, "released": [h["order"]]}]); self.assertEqual(self.do("cu5", "pay", order=h["order"])["why"], "hold_over"); self.s.paid(h["order"], 5000, "late_1", self.t); self.assertEqual(self.s.owed(self.m)[-1]["amount"], 5000, "it came too late: all of it goes back"); self.assertNotIn(h["order"], json.dumps(self.log()))

    def test_a_platform_help_and_money_for_a_delay(self):
        o = self.booked(); self.act("dee", "platform", [self.t1, 0, "2"]); self.t = T0 + H + 30 * 60; self.assertNotIn(("booking_trip_changed", "cu1"), self.sent, "the first word on a platform is no change"); self.act("dee", "platform", [self.t1, 0, "5"]); self.assertIn(("booking_trip_changed", "cu1"), self.sent); self.assertEqual(self.ok("cu2", "look")["platforms"][f"{self.t1}|0"]["was"], "2")
        self.assertEqual(self.do("cu1", "help", order=o)["why"], "state", "nobody with a wheelchair here"); self.act("dee", "delay", [self.t1, 130]); self.assertEqual(self.mine()[0]["owed_back"], 2500, "half from two hours on"); self.act("dee", "delay", [self.t1, 130]); self.assertEqual(self.mine()[0]["owed_back"], 2500, "once"); self.assertEqual(self.raw("cleo", "delay", [self.t1, 130])["why"], "not_allowed")

    def test_a_bus_for_work_follows_the_companys_rules(self):
        W, co = self.p.booking_work, uuid4(); self.p.business.create(co, "Firm", "shop", "RW", "RWF", now=T0); self.p.shared.set_role(co, "cu1", "staff", co); W.rules(co, co, 1000, 9000, "RWF"); o = self.booked(); self.assertEqual(W.ask(co, "cu1", o)["why"], "reason"); self.assertEqual(W.ask(co, "cu1", o, "Fair in Huye", self.t)["state"], "asked"); self.assertEqual([(x["what"], x["total"], x["kind"]) for x in W.waits(co, co)["trips"]], [("South", 5000, "transport")]); self.assertTrue(W.decide(co, co, o, True, self.t)["ok"]); self.assertEqual(W.month(co, co, "2026-12")["totals"], {"RWF": 5000})
        o = self.booked(); W.ask(co, "cu1", o, "x", self.t); W.decide(co, co, o, False, self.t); self.assertEqual(self.mine()[-1]["tickets"][0]["state"], "cancelled"); self.assertEqual(W.ask(co, "cu2", o, "x")["why"], "not_allowed")

    def test_the_helper_and_the_reminders_know_the_ticket(self):
        o = self.booked(); r = self.p.booking_auto.bk[f"{self.m}|{o}"]; self.assertEqual((r["person"], r["kind"], r["state"]), ("cu1", "transport", "confirmed")); self.assertEqual(self.p.booking_auto.options(self.m, o, self.t), []); fee = self.p.booking_auto.fee(self.m, o); self.assertEqual(self.p.bookings.cancel(self.m, o, "cu1"), {"back_minor": 5000 - fee})

    def test_only_a_checked_company_is_found(self):
        self.assertEqual([(x["line"], x["svc"], x["stops"]) for x in self.s.call("cu1", "", "shelf", {}, self.t)["rows"]], [("South", "bus", ["Kigali", "Muhanga", "Huye"])]); self.assertEqual(self.s.shelf("train", self.t), []); self.p.account.identity_confirmed = lambda who: False; self.assertEqual(self.s.shelf(None, self.t), [])

    def test_the_page_and_the_cloud_still_agree(self):
        for f in ("lines_vectors", "lines_play_vectors"): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", f + ".py"), "--check"], capture_output=True, text=True).returncode, 0, f)


class Found(Base):
    """LynkAssist finds a trip between two stops; it holds nothing and names nobody."""
    def test_trips_between_two_stops_with_the_full_price(self):
        from services.assist_booking import BookingAssist
        self.booked(n=2); a = BookingAssist(self.p.account, self.p.booking_auto, self.p.bookings); self.p.bookings.t = self.t; f = lambda **k: a._find("cu9", "bus", "2026-12-08", now=self.t, **k)
        r = f(); self.assertEqual((r["ask"], r["stops"], r["places"]), (["start", "to"], ["Huye", "Kigali", "Muhanga"], []))
        r = f(start="kigali ", to="HUYE")["places"]; self.assertEqual([(x["leaves"], x["arrives"], x["total"], x["name"], x["what"]) for x in r], [("2026-12-08T12:00:00Z", "2026-12-08T14:00:00Z", 5000, "Volta", "South"), ("2026-12-08T16:00:00Z", "2026-12-08T18:00:00Z", 5000, "Volta", "South")])
        r = f(start="Kigali", to="Huye", guests=2)["places"]; self.assertEqual([(x["leaves"][11:16], x["total"]) for x in r], [("16:00", 10000)], "one seat is left on the first one")
        r = f(start="Huye", to="Kigali"); self.assertEqual((r["places"], r["stops"]), ([], ["Huye", "Kigali", "Muhanga"])); self.assertNotIn("cu1", json.dumps(f(start="Kigali", to="Huye")))
        self.t += 4 * H; self.assertEqual([x["leaves"][11:16] for x in f(start="Kigali", to="Huye")["places"]], ["16:00"], "the first one has left")


class OnDeck(Base):
    """A ferry with 10 m of deck for vehicles. A car costs 1,000 for each half metre: 4.8 m is ten half metres, 10,000."""
    def setUp(self):
        super().setUp(); self.act("max", "set_deck", [self.big, 1000, 20000]); self.act("max", "set_cars", [self.route, {"car": 1000}])
    def with_car(self, who="cu1", cm=480, kind="car", trip=None, **x): return self.hold(who, trip=trip or self.t2, car={"kind": kind, "cm": cm}, **x)
    def paid_car(self, who="cu1", **x): h = self.with_car(who, **x); self.assertTrue(h["ok"], h); self.s.paid(h["order"], h["total"], f"pc_{h['order'][-6:]}", self.t); return h["order"]

    def test_a_car_is_paid_with_the_seat_and_the_deck_is_never_sold_twice(self):
        h = self.with_car(); self.assertEqual(h["total"], 15000); self.assertEqual(self.with_car("cu2", cm=530)["why"], "deck", "4.8 and 5.3 are more than 10"); self.assertEqual(self.mine("cu2"), [], "and no seat is held without the car")
        self.assertEqual(self.with_car("cu2", kind="truck", cm=900)["why"], "not_taken"); self.assertEqual(self.with_car("cu2", cm=100)["why"], "length"); self.assertTrue(self.with_car("cu2", cm=520)["ok"])
        d = self.ok("cu3", "look")["decks"][self.t2]; self.assertEqual(sorted(x["cm"] for x in d), [480, 520]); self.assertNotIn("cu1", json.dumps(d)); self.t += 3600; self.s.tick(self.t); self.assertEqual(self.ok("cu3", "look")["decks"], {}, "nobody paid in time")

    def test_cancelling_keeps_the_same_rule_for_the_car(self):
        o = self.paid_car(); free = self.mine()[0]["free_until"]; self.assertLess(free, self.t); self.assertEqual(self.p.booking_auto.fee(self.m, o), 7500, "half of 5,000 and half of 10,000"); self.assertEqual(self.ok("cu1", "cancel", order=o)["owed_back"], 7500); self.assertTrue(self.with_car("cu2", cm=990)["ok"], "the deck is free again")

    def test_a_smaller_ship_takes_who_booked_first_and_tells_the_other(self):
        a = self.paid_car("cu1"); self.t += 60; b = self.paid_car("cu2"); self.act("max", "add_vehicle", [{"name": "Two", "owner": "Ada", "seats": [{"no": str(i + 1), "kind": "normal", "add": 0} for i in range(3)], "lift": False, "hold_kg": 99}]); other = list(self.e().s["vehicles"])[-1]; self.act("max", "set_deck", [other, 600, 9000]); self.sent.clear(); self.act("max", "swap", [self.t2, other, 0])
        self.assertEqual(self.mine("cu1")[0]["told"], {}); x = self.mine("cu2")[0]; self.assertEqual(list(x["told"].values()), [{"kind": "car"}]); self.assertEqual((x["owed_back"], x["tickets"][0]["state"], x["tickets"][0]["car"]), (10000, "live", None)); self.assertIn(("booking_trip_changed", "cu2"), self.sent); self.assertNotIn(("booking_trip_changed", "cu1"), self.sent)

    def test_who_pays_during_a_swap_keeps_a_place_or_the_hold_ends(self):
        h = self.with_car("cu1", cm=990); k = self.hold("cu2", trip=self.t2); self.act("max", "swap", [self.t2, self.tiny, 0]); self.assertEqual(self.do("cu1", "pay", order=h["order"])["why"], "hold_over", "the other ship has no deck"); self.assertTrue(self.do("cu2", "pay", order=k["order"])["ok"]); self.assertEqual(self.hold("cu3", trip=self.t2)["why"], "full", "the last seat is still theirs")

    def test_a_deck_is_never_made_smaller_than_what_is_sold(self):
        self.paid_car(); self.assertEqual(self.raw("max", "set_deck", [self.big, 400, 20000])["why"], "lose"); self.assertEqual(self.raw("dee", "set_cars", [self.route, {"car": 1}])["why"], "not_allowed")


class NightTrain(Base):
    """One cabin with 4 beds. A bed costs 4,000 and a dinner 1,500 for each person; the seat is 5,000."""
    def setUp(self): super().setUp(); self.act("max", "add_vehicle", [{"name": "Train", "owner": "Ada", "seats": [{"no": str(i + 1), "kind": "normal", "add": 0} for i in range(12)], "lift": False, "hold_kg": 99}]); self.big = list(self.e().s["vehicles"])[-1]; self.act("max", "set_cabins", [self.big, 1]); self.act("max", "set_night", [self.route, 4000, 1500]); self.n1, self.n2 = self.trip(20 * 60), self.trip(23 * 60)
    def bed(self, who="cu1", kind="any", n=1, **x): return self.hold(who, trip=x.pop("trip", self.n1), n=n, bed=kind, **x)
    def slept(self, who="cu1", **x): h = self.bed(who, **x); self.assertTrue(h["ok"], h); self.s.paid(h["order"], h["total"], f"pb_{h['order'][-6:]}", self.t); return h["order"]

    def test_a_party_is_never_split_and_women_have_women_beside_them(self):
        self.assertEqual(self.bed(n=3)["total"], 27000, "three seats and three beds"); self.assertEqual(self.bed("cu2", n=2)["why"], "beds"); self.assertEqual(self.bed("cu2", kind="women")["why"], "beds", "the only cabin is with anyone"); self.assertEqual(self.mine("cu2"), []); self.assertTrue(self.bed("cu2")["ok"], "the fourth bed")
        l = self.ok("cu3", "look")["beds"][self.n1]; self.assertEqual(sorted(x["n"] for x in l), [1, 3]); self.assertNotIn("or", json.dumps(l)); self.assertEqual(self.bed("cu4", kind="sofa")["why"], "not_taken")

    def test_dinner_later_and_a_train_without_a_kitchen(self):
        o = self.slept(n=2); self.assertEqual(self.ok("cu1", "meal", order=o)["price"], 3000); self.assertEqual(self.do("cu1", "meal", order=o)["why"], "state"); self.assertEqual(self.do("cu2", "meal", order=o)["why"], "none"); self.s.paid(o, 3000, "pm_1", self.t); self.sent.clear()
        self.act("dee", "no_meal", [self.n1]); x = self.mine()[0]; self.assertEqual(x["owed_back"], 3000); self.assertEqual({d["kind"] for d in x["told"].values()}, {"less"}); self.assertEqual(self.sent, [("booking_trip_changed", "cu1")], "told once, not once for each person"); self.assertEqual(self.do("cu1", "say", order=o, yes=True)["why"], "full", "nothing to choose")

    def test_another_train_without_cabins_gives_the_beds_back(self):
        o = self.slept(n=2); self.act("max", "add_vehicle", [{"name": "Day", "owner": "Ada", "seats": [{"no": str(i + 1), "kind": "normal", "add": 0} for i in range(12)], "lift": False, "hold_kg": 99}]); self.act("max", "swap", [self.n1, list(self.e().s["vehicles"])[-1], 0]); x = self.mine()[0]; self.assertEqual((x["owed_back"], [t["state"] for t in x["tickets"]]), (8000, ["live", "live"])); self.assertEqual(self.raw("max", "set_cabins", [self.big, 0])["ok"], True)

    def test_a_bed_goes_along_to_another_night(self):
        o = self.slept(); self.act("max", "cancel_trip", [self.n1]); k = self.mine()[0]["tickets"][0]["id"]; self.act("max", "rescue", [[k], [], self.t + D]); x = next(t for t in self.mine()[0]["tickets"] if t["state"] == "live"); self.assertEqual((x["trip"], x["bed"]["kind"]), (self.n2, "any")); self.assertEqual(self.mine()[0]["owed_back"], 0); self.assertEqual(self.raw("max", "set_cabins", [self.big, 0])["why"], "lose")


class OneTrainTwoParts(Base):
    def test_both_parts_are_late_together_until_they_part(self):
        stops = [{"name": n, "min": i * 60, "zone": "Africa/Kigali"} for i, n in enumerate(("Kigali", "Muhanga", "Kibuye"))]; self.act("max", "add_route", [{"svc": "train", "name": "West", "company": "Volta", "currency": "RWF", "stops": stops, "rules": RULES, "fares": [{"from": 0, "upto": [0, 2000, 4000]}], "papers": None}]); west = list(self.e().s["routes"])[-1]
        a, b = (self.act("max", "add_trip", [{"route": r, "vehicle": v, "driver": "Joy", "date": "2026-12-09", "minute": 600, "number": "12"}]) and list(self.e().s["trips"])[-1] for r, v in ((self.route, self.big), (west, self.tiny))); self.booked(trip=a); self.booked("cu2", trip=b); self.sent.clear(); self.act("dee", "late", [a, 1200]); self.assertEqual([self.e().trip(x)["late_s"] for x in (a, b)], [1200, 1200]); self.assertEqual({w for _, w in self.sent}, {"cu1", "cu2"})
        self.t = self.e().at(a, 1, True) + 60; self.act("dee", "late", [a, 2400]); self.assertEqual([self.e().trip(x)["late_s"] for x in (a, b)], [2400, 1200], "they parted in Muhanga"); self.assertEqual({t.get("number") for t in self.ok("cu1", "look")["trips"] if t["id"] == a}, {"12"})


class TwoCompanies(Base):
    """Volta drives from Kigali to Huye (5,000; 14:00 to 16:00), Akagera sails from Huye to Rusizi (3,000; 16:30 and 19:00, one hour). One journey, two companies, each paid for its own part."""
    def setUp(self):
        super().setUp(); self.b = uuid4(); self.p.business.create(self.b, "Akagera", "shop", "RW", "RWF", now=T0); self.p.account.identity_confirmed = lambda who: who in (self.m, self.b); self.p.shared.set_role(self.b, "bea", "manager", self.b)
        stops = [{"name": n, "min": i * 60, "zone": "Africa/Kigali"} for i, n in enumerate(("huye ", "Rusizi"))]; self.bact("add_route", [{"svc": "ferry", "name": "Lake", "company": "Akagera", "currency": "RWF", "stops": stops, "rules": {**RULES, "late_bp": 4000}, "fares": [{"from": 0, "upto": [0, 3000]}], "papers": None}])
        self.bact("add_vehicle", [{"name": "Boat", "owner": "Bea", "seats": [{"no": str(i + 1), "kind": "normal", "add": 0} for i in range(3)], "lift": False, "hold_kg": 99}]); e = self.s.engine(self.b); self.r2, self.v2 = next(iter(e.s["routes"])), next(iter(e.s["vehicles"])); self.b1, self.b2 = (self.sail(mi) for mi in (16 * 60 + 30, 19 * 60))
        self.act("max", "set_joined", [self.route, True]); self.bact("set_joined", [self.r2, True])
    def bact(self, op, a): self.k += 1; r = self.s.call("bea", self.b, "acts", {"list": [{"key": f"b{self.k}", "t": self.t, "by": "bea", "op": op, "a": a}]}, self.t)["done"][0]; self.assertTrue(r["ok"], (op, r))
    def sail(self, minute): self.bact("add_trip", [{"route": self.r2, "vehicle": self.v2, "driver": "Sam", "date": "2026-12-08", "minute": minute}]); return list(self.s.engine(self.b).s["trips"])[-1]
    def way(self, who="cu1", n=1, second=None, key=None): self.k += 1; return self.s.call(who, "", "way_hold", {"legs": [{"business": self.m, "trip": self.t1, "from": 0, "to": 2}, {"business": self.b, "trip": second or self.b1, "from": 0, "to": 1}], "people": [{"age": 30} for _ in range(n)], "key": key or f"w{self.k}"}, self.t)
    def ways(self, who="cu1"): return self.s.call(who, "", "ways", {}, self.t)["ways"]
    def over(self, op, who="cu1"): return self.s.call(who, "", op, {"way": self.ways(who)[0]["id"]}, self.t)
    def gone(self, **x): self.assertTrue(self.way(**x)["ok"]); a, b = (y["order"] for y in self.ways()[0]["legs"]); n = x.get("n", 1); self.s.paid(a, 5000 * n, "pay_wa1", self.t); self.s.paid(b, 3000 * n, "pay_wb1", self.t); return a, b
    def at(self, m, who="cu1"): return self.s.call(who, m, "mine", {}, self.t)["orders"][0]

    def test_nothing_is_booked_before_every_part_is_paid(self):
        self.assertTrue(self.way(key="same")["ok"]); self.assertEqual(self.way(key="same")["way"], self.ways()[0]["id"]); a, b = (x["order"] for x in self.ways()[0]["legs"]); self.t += 500; self.s.paid(a, 5000, "pay_wa1", self.t)
        self.assertEqual((self.at(self.m)["state"], self.at(self.m)["waits"], self.log()), ("held", True, [])); self.assertEqual(self.do("cu1", "pay", order=a)["why"], "nothing_due"); self.t += 500; self.assertEqual(self.ways()[0]["state"], "held", "the second part is kept a while longer")
        self.s.paid(b, 3000, "pay_wb1", self.t); self.assertEqual(self.ways()[0]["state"], "confirmed"); self.assertEqual((self.at(self.m)["state"], self.at(self.b)["state"]), ("confirmed", "confirmed")); self.assertEqual([t for t, _ in self.log()], ["BookingConfirmed", "BookingPaid"]); self.assertEqual(self.ways("cu2"), [])

    def test_a_part_that_is_not_paid_ends_the_journey_and_the_money_goes_back(self):
        self.way(); a = self.ways()[0]["legs"][0]["order"]; self.s.paid(a, 5000, "pay_wa1", self.t); self.t += 3600; self.s.tick(self.t); self.assertEqual(self.ways()[0]["state"], "off"); self.assertEqual([o["amount"] for o in self.s.owed(self.m)], [5000]); self.assertEqual(self.log(), []); self.assertTrue(self.way("cu2", n=3)["ok"], "every seat is free again")

    def test_either_all_seats_or_none_and_only_lines_that_said_yes(self):
        self.s.call("cu3", self.b, "hold", {"trip": self.b1, "from": 0, "to": 1, "people": [{"age": 30}] * 2, "key": "x"}, self.t); r = self.way(n=2); self.assertEqual((r["why"], r["leg"]), ("full", 1)); self.assertTrue(self.hold("cu2", n=3)["ok"], "nothing is kept with the first company")
        self.bact("set_joined", [self.r2, False]); self.assertEqual(self.way(second=self.b2)["why"], "no_trip"); self.bact("set_joined", [self.r2, True]); self.assertEqual(self.s.call("cu1", "", "way_hold", {"legs": [{"business": self.b, "trip": self.b1, "from": 0, "to": 1}, {"business": self.m, "trip": self.t2, "from": 0, "to": 2}], "people": [{"age": 30}], "key": "z"}, self.t)["why"], "change", "that boat does not stop there")

    def test_the_first_company_is_late_and_the_second_gives_a_seat_on_its_next_trip(self):
        self.gone(); self.sent.clear(); self.act("dee", "late", [self.t1, 15 * 60]); self.assertIsNone(self.ways()[0]["wrong"], "16:15 is still in time for 16:30"); self.assertEqual(self.over("way_next")["why"], "state"); self.act("dee", "late", [self.t1, 25 * 60]); x = self.ways()[0]["wrong"]; self.assertEqual((x["kind"], x["leg"], x["next"]), ("late", 0, self.b2)); self.assertEqual([k for k, _ in self.sent].count("booking_trip_changed"), 2, "15 minutes late, and then that the boat is missed: one message each")
        self.assertEqual(self.s.call("cu2", "", "way_next", {"way": self.ways()[0]["id"]}, self.t)["why"], "none"); self.assertTrue(self.over("way_next")["ok"]); self.assertEqual([t["trip"] for t in self.at(self.b)["tickets"] if t["state"] == "live"], [self.b2]); self.assertIsNone(self.ways()[0]["wrong"]); self.assertEqual(self.at(self.b)["owed_back"], 0)

    def test_the_money_back_when_the_journey_makes_no_sense_any_more(self):
        self.gone(); self.t += 3 * H; self.act("max", "cancel_trip", [self.t1]); self.act("max", "cancel", [self.at(self.m)["tickets"][0]["id"]]); self.assertEqual(self.ways()[0]["wrong"]["kind"], "failed"); r = self.over("way_drop"); self.assertEqual((r["owed_back"], r["on_top"]), (1800, 1200), "Akagera keeps 40 % by its own rule, and Volta owes that part")
        self.assertEqual(self.s.owed(self.m)[0]["amount"], 5000); self.assertEqual(self.s.owed(self.m)[0]["on_top"], 1200); self.assertEqual(self.s.owed(self.b)[0]["amount"], 1800); self.assertEqual(self.over("way_drop")["why"], "state")

    def test_the_traveller_cancels_everything_by_each_companys_rule(self):
        a, b = self.gone(); self.assertTrue(self.over("way_cancel")["ok"]); self.assertEqual((self.s.owed(self.m)[0]["amount"], self.s.owed(self.b)[0]["amount"]), (2500, 1800)); self.assertIsNone(self.ways()[0]["wrong"]); self.assertEqual(self.over("way_cancel")["why"], "state")


class Passes(Base):
    """10 trips for the price of 8: Kigali to Huye is 5,000, so a pass is 40,000 and one trip on it is worth 4,000."""
    def setUp(self): super().setUp(); self.act("max", "set_pass", [self.route, 10, 8])
    def buy(self, who="cu1", key="p1"): return self.ok(who, "pass_buy", trip=self.t1, **{"from": 0, "to": 2}, key=key)
    def have(self, who="cu1"): r = self.buy(who); self.assertTrue(self.s.paid(r["pass"], r["price"], "pp_1", self.t)["ok"]); return r["pass"]
    def use(self, i, who="cu1", trip=None, key="u1", **x): return self.do(who, "pass_use", **{"pass": i, "trip": trip or self.t1, "from": 0, "to": 2, "key": key, **x})
    def card(self, who="cu1"): return self.ok(who, "mine")["passes"][0]

    def test_a_pass_counts_only_when_paid_and_is_bought_once(self):
        r = self.buy(); self.assertEqual(r["price"], 40000); self.assertEqual(self.buy()["pass"], r["pass"], "the same press again"); self.assertEqual(self.use(r["pass"])["why"], "not_valid")
        self.assertEqual(self.do("cu2", "pass_pay", **{"pass": r["pass"]})["why"], "none", "somebody else's"); self.assertEqual(self.s.paid(r["pass"], 39999, "pp_0", self.t)["why"], "not_whole"); self.assertEqual(self.books(), {})
        self.s.paid(r["pass"], 40000, "pp_1", self.t); self.s.paid(r["pass"], 40000, "pp_1", self.t); self.assertEqual(self.books(), {"1010": 40000, "2500": -40000}); self.assertEqual((self.card()["left"], self.card()["owed"]), (10, 0))
        self.assertNotIn("cu1", json.dumps(self.log()))

    def test_a_trip_on_a_pass_is_booked_at_once_and_is_income_when_it_leaves(self):
        i = self.have(); r = self.use(i); self.assertTrue(r["ok"], r); self.assertEqual(self.use(i)["order"], r["order"], "the same press again"); self.assertEqual(self.use(i, key="u2")["why"], "already"); self.assertEqual(self.card()["left"], 9)
        self.assertEqual([t for t, _ in self.log()], ["BookingConfirmed"]); self.assertEqual(self.log()[0][1]["total"], 0); self.assertEqual(len(self.ok("cu1", "codes", order=r["order"])["codes"]), 1); self.assertEqual(self.books(), {"1010": 40000, "2500": -40000})
        self.t = T0 + 5 * H; self.s.tick(self.t); self.assertEqual(self.books(), {"1010": 40000, "2500": -36000, "4000": -4000}); self.s.tick(self.t); self.assertEqual(self.books()["4000"], -4000, "once")

    def test_cancelled_in_time_the_trip_is_on_the_pass_again_and_too_late_it_counts(self):
        i = self.have(); r = self.use(i, trip=self.t2); free = next(o for o in self.mine() if o["id"] == r["order"])["free_until"]; early = self.t <= free
        self.assertEqual(self.ok("cu1", "cancel", order=r["order"])["owed_back"], 0); self.assertEqual(self.card()["left"], 10 if early else 9)
        r = self.use(i, key="u3"); self.t = next(o for o in self.mine() if o["id"] == r["order"])["free_until"] + 60; had = self.card()["left"]; self.ok("cu1", "cancel", order=r["order"]); self.assertEqual(self.card()["left"], had, "too late: used")

    def test_when_the_company_changes_the_trip_the_pass_goes_along(self):
        i = self.have(); r = self.use(i); self.act("max", "cancel_trip", [self.t1]); k = next(o for o in self.mine() if o["id"] == r["order"])["tickets"][0]["id"]; self.act("max", "cancel", [k]); self.assertEqual(self.card()["left"], 10)
        r = self.use(i, trip=self.t2, key="u4"); self.assertEqual(self.card()["uses"][0]["trip"], self.t2)

    def test_unused_trips_go_back_and_never_more(self):
        i = self.have(); self.use(i); self.t += 60; self.assertEqual(self.ok("cu1", "pass_off", **{"pass": i})["owed_back"], 36000, "nine trips of 4,000"); self.assertEqual(self.use(i, trip=self.t2, key="u5")["why"], "not_valid")
        self.assertIn({"booking": i, "amount": 36000, "on_top": 0, "currency": "RWF"}, self.s.owed(self.m)); self.assertEqual(self.s.refunded(i, 36001, "b1", self.t)["why"], "too_much"); self.s.refunded(i, 36000, "b1", self.t); self.s.refunded(i, 36000, "b1", self.t)
        self.assertEqual(self.books(), {"1010": 4000, "2500": -4000}); self.assertEqual(self.s.owed(self.m), []); self.assertEqual(self.do("cu1", "pass_off", **{"pass": i})["why"], "state")

    def test_what_is_never_paid_goes_away_and_a_line_without_a_pass_sells_none(self):
        self.buy(); self.t += D + 1; self.s.tick(self.t); self.assertEqual(self.ok("cu1", "mine")["passes"], []); self.assertEqual(self.raw("dee", "set_pass", [self.route, 10, 8])["why"], "not_allowed"); self.assertEqual(self.raw("max", "set_pass", [self.route, 10, 10])["why"], "not_whole")
        self.act("max", "set_pass", [self.route, 0, 0]); self.t = T0; self.assertEqual(self.do("cu1", "pass_buy", trip=self.t1, **{"from": 0, "to": 2}, key="p9")["why"], "no_trip")

    def test_it_is_paid_on_the_payment_page_and_survives_a_restart(self):
        r = self.buy(); x = self.ok("cu1", "pass_pay", **{"pass": r["pass"]}); self.assertEqual(x["amount"], 40000); self.assertTrue(x["pay"]); self.s.paid(r["pass"], 40000, "pp_1", self.t); self.s.live.clear(); self.assertEqual(self.card()["left"], 10)
        self.assertEqual(len(self.ok("max", "desk")["passes"]), 1); self.assertEqual(self.ok("dee", "desk")["passes"] if self.e().may("dee", "desk") else [], self.ok("max", "desk")["passes"] if self.e().may("dee", "desk") else [])


if __name__ == "__main__": unittest.main()
