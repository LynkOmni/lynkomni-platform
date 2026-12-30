"""Rented vehicles in the cloud (services/rentals.py on core/cars.py). Every expected figure is worked by hand beside it."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from contract.tools.validate_contract import uuid4  # noqa: E402
from core.cars import C  # noqa: E402
from services.platform import Platform  # noqa: E402

T0, H, D = 1796720400, 3600, 86400                                             # 8 December 2026, 09:00 UTC; Kigali is 2 hours ahead
RULES = {"currency": "RWF", "tax_bp": 0, "young_day": 1000, "seat_day": 500, "seat_most": 2000, "seasons": [], "fuel_litre": 1600, "charge_percent": 0, "clean_most": 9000, "late_grace_min": 30, "cancel_free_h": 24, "late_fee_bp": 3000, "way": {"near": 7000, "over": None, "home_h": 24}}
RATE = {"hour": 5000, "day": 30000, "week": 180000, "km_day": 200, "km_extra": 100, "deposit": 50000, "excess": 100000}


class Base(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        self.p = Platform(); self.m = uuid4(); self.p.business.create(self.m, "City Cars", "shop", "RW", "RWF", now=T0); self.s = self.p.rentals; self.t = T0; self.k = 0; self.sent = []
        real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, person, *a, **k: (self.sent.append((kid, person)), real(kid, person, *a, **k))[1]
        self.p.account.identity_confirmed = lambda who: who == self.m
        for who, role in (("max", "manager"), ("dee", "staff"), ("cleo", "auditor")): self.p.shared.set_role(self.m, who, role, self.m)
        self.act("max", "set_branch", ["b0", {"name": "City Cars", "open": 420, "close": 1200, "keybox": True}]); self.act("max", "set_branch", [None, {"name": "Lake", "open": 480, "close": 1080, "keybox": False}]); self.lake = list(self.e().s["branches"])[1]
        self.act("max", "set_rules", [RULES, {"car": 21}]); self.act("max", "set_rate", ["car", 1, RATE]); self.act("max", "set_rate", ["car", 2, {**RATE, "day": 40000, "week": 240000}])
        for i in (1, 2): self.act("max", "add_car", [{"branch": "b0", "kind": "car", "cls": i, "name": f"Kite {i}", "plate": f"RAC {i}", "model": f"Kite{i}"}])
        self.c1, self.c2 = self.e().s["cars"]

    def e(self): return self.s.engine(self.m)
    def do(self, who, op, **a): return self.s.call(who, self.m, op, a, self.t)
    def ok(self, who, op, **a): r = self.do(who, op, **a); self.assertTrue(r["ok"], (op, r)); return r
    def raw(self, by, op, a, t=None, who=None, **x): self.k += 1; return self.do(who or by, "acts", list=[{"key": f"k{self.k}", "t": t or self.t, "by": by, "op": op, "a": a, **x}])["done"][0]
    def act(self, *a, **k): r = self.raw(*a, **k); self.assertTrue(r["ok"], (a, r)); return r
    def hold(self, who="cu1", cls=1, start=2 * D, days=3, back="b0", age=30, **x): self.k += 1; return self.do(who, "hold", ask={"cls": cls, "out": "b0", "back": back, "from": T0 + start, "to": T0 + start + days * D, **x}, drivers=[{"age": age, "licence": {"kinds": ["B"], "ends": "2030-01-01", "abroad": False}}], key=f"h{self.k}")
    def booked(self, who="cu1", **x): h = self.hold(who, **x); self.assertTrue(h["ok"], h); self.assertTrue(self.s.paid(h["order"], h["total"], f"pay_{h['order'][-6:]}", self.t)["ok"]); return h["order"]
    def id(self, o): return self.s.pub[o]["id"]
    def log(self): return [(e["type"], e["payload"]) for e in self.p.c.store.since(self.m, 0) if e["type"].startswith("Booking")]
    def books(self):
        tb = {}
        for e in self.p.c.store.of(self.m, "journal.posted"):
            for acct, dr, cr in e["payload"]["lines"]: tb[acct] = tb.get(acct, 0) + dr - cr
        return {k: v for k, v in tb.items() if v}
    def mine(self, who="cu1"): return self.ok(who, "mine")["orders"]
    def meter(self, km, fuel=8, **marks): return {"km": km, "fuel": fuel, "photos": [{"side": x, "at": self.t, "by": "dee", "digest": f"{x}{km}{i}", "marks": marks.get(x, [])} for i, x in enumerate([*C["sides"], "inside"])]}
    def given(self, who="cu1", **x):
        o = self.booked(who, start=0, **x); i = self.id(o); self.act("max", "seen", [i]); self.act("max", "deposit", [i, 50000, f"d{i}"]); self.act("max", "out", [i, self.meter(1000)]); return o


class Renting(Base):
    def test_a_deposit_on_the_card_is_held_taken_and_let_go_only_by_the_partner(self):
        P = self.p.deposits; o = self.booked(start=0, days=1); i = self.id(o); self.act("max", "seen", [i]); self.assertEqual(self.do("cu2", "deposit_ask", order=o)["why"], "none"); r = self.ok("cu1", "deposit_ask", order=o); self.assertEqual(r["amount"], 50000); h = P.opened(r["hold"])["id"]; self.assertEqual(self.raw("max", "out", [i, self.meter(1000)])["why"], "deposit", "asked is not held")
        P.answer(h, "refused", now=self.t); r = self.ok("cu1", "deposit_ask", order=o); h = P.opened(r["hold"])["id"]; [P.answer(h, "held", "bank_1", self.t) for _ in "ab"]; x = self.mine()[0]; self.assertEqual((x["card"]["now"]["state"], len(x["deposits"])), ("held", 1)); self.assertNotIn("bank_1", json.dumps(x)); self.assertEqual(self.do("cu1", "deposit_ask", order=o)["why"], "already"); self.assertIn(("booking_deposit", "cu1"), self.sent)
        self.act("max", "out", [i, self.meter(1000)]); self.t = T0 + D; self.act("max", "back", [i, self.meter(1250, 8, left=["mark"])]); self.act("max", "damage", [i, "left", "mark", 20000]); self.assertEqual(self.do("cleo", "deposit_take", rental=i)["why"], "not_allowed"); self.assertEqual(self.ok("max", "desk")["on_card"], [i]); self.assertEqual(self.ok("max", "deposit_take", rental=i)["amount"], 25000, "250 km is 50 too many at 100, and 20 000 for the mark"); self.assertEqual(self.do("max", "deposit_take", rental=i)["why"], "state", "once")
        self.assertEqual(self.books()["1010"], 30000, "nothing before the partner says so"); P.answer(h, "taken", "bank_2", self.t); P.answer(h, "taken", "bank_3", self.t); self.assertEqual(self.books(), {"1010": 55000, "4000": -55000}); x = self.mine()[0]; self.assertEqual((x["card"]["now"]["state"], x["card"]["now"]["taken"], x["deposits"][0]["state"]), ("taken", 25000, "released"))
        o = self.booked("cu3", start=3 * D); r = self.ok("cu3", "deposit_ask", order=o); h = P.opened(r["hold"])["id"]; P.answer(h, "held", "bank_4", self.t); P.tick(self.t); self.assertEqual(P.shown(self.m, o)["state"], "held"); self.ok("cu3", "cancel", order=o); P.tick(self.t); self.assertEqual(P.shown(self.m, o)["state"], "freeing"); P.answer(h, "freed", now=self.t); self.assertEqual(P.shown(self.m, o)["state"], "freed")
    def test_nothing_stands_before_the_partner_says_so_and_the_log_knows_nobody(self):
        h = self.hold(); self.assertEqual(h["total"], 90000, "3 days at 30 000"); self.assertEqual(self.log(), []); self.assertEqual(self.mine()[0]["state"], "held"); self.assertTrue(self.s.paid(h["order"], 90000, "pay_1", self.t)["ok"]); self.assertTrue(self.s.paid(h["order"], 90000, "pay_1", self.t)["ok"])
        self.assertEqual([t for t, _ in self.log()], ["BookingConfirmed", "BookingPaid"]); p = self.log()[0][1]; self.assertEqual((p["kind"], p["minutes"], p["guests"], p["total"]), ("rental", 3 * 1440, 1, 90000)); text = json.dumps(self.log())
        for w in ("cu1", "RAC", "Kite", "licence"): self.assertNotIn(w, text)
        self.assertEqual(self.books(), {"1010": 90000, "2500": -90000}); self.assertIn(("booking_confirmed", "cu1"), self.sent)

    def test_the_last_vehicle_is_promised_once_and_one_more_goes_up_a_class(self):
        a, b, c = self.hold("cu1"), self.hold("cu2"), self.hold("cu3"); self.assertTrue(a["ok"] and b["ok"]); self.assertEqual(c["why"], "full"); self.assertEqual(b["total"], 90000, "the better class at the price that was shown")
        self.assertEqual(self.do("cu1", "hold", ask={"cls": 1, "out": "b0", "back": "b0", "from": T0 + 2 * D, "to": T0 + 5 * D}, drivers=[], key="h1")["why"], "no_driver"); x = self.ok("cu3", "look"); self.assertEqual(len(x["taken"]), 2)
        for w in ("cu1", "cu2", "RAC", "customer", "key\""): self.assertNotIn(f'"{w}', json.dumps(x))
        self.t += 901; self.assertTrue(self.hold("cu3", start=3 * D)["ok"], "nobody paid within the time"); self.assertEqual(self.do("cu2", "pay", order=b["order"])["why"], "hold_over")
        self.assertEqual(self.s.paid(b["order"], 90000, "pay_late", self.t)["why"], "time_over"); self.assertEqual(self.s.owed(self.m), [{"booking": b["order"], "amount": 90000, "currency": "RWF"}]); self.assertEqual(self.log(), [])

    def test_other_peoples_rentals_are_nobodys_business(self):
        o = self.booked()
        for op, x in (("cancel", {}), ("pay", {}), ("longer", {"to": T0 + 9 * D}), ("extend", {"to": T0 + 9 * D}), ("flight", {"lands": T0}), ("accident", {"step": "help"}), ("say", {}), ("driver", {"driver": {"age": 30}})): self.assertEqual(self.do("cu2", op, order=o, **x)["why"], "none", op)
        for op in ("desk", "number"): self.assertEqual(self.do("cu1", op, device="d")["why"], "not_allowed")
        self.assertEqual(self.do("cu1", "acts", list=[])["why"], "not_allowed"); self.assertEqual(self.raw("cleo", "set_rate", ["car", 1, RATE])["why"], "not_allowed"); self.assertEqual(self.raw("dee", "set_rate", ["car", 1, RATE])["why"], "not_allowed")

    def test_cancelling_follows_the_rule_that_was_shown(self):
        a, b = self.booked("cu1"), self.booked("cu2"); self.assertEqual(self.ok("cu1", "cancel", order=a)["owed_back"], 90000); self.t = T0 + 30 * H; self.assertEqual(self.ok("cu2", "cancel", order=b)["owed_back"], 63000, "18 hours before: 30 % of 90 000 is kept")
        self.assertEqual(self.s.refunded(b, 63001, "back_1", self.t)["why"], "not_whole"); self.assertTrue(self.s.refunded(b, 63000, "back_1", self.t)["ok"]); self.assertTrue(self.s.refunded(a, 90000, "back_2", self.t)["ok"]); self.assertEqual(self.books(), {"1010": 27000, "4000": -27000}); self.assertEqual([p["fee"] for t, p in self.log() if t == "BookingCancelled"], [0, 27000])

    def test_handed_out_and_back_the_bill_adds_only_what_was_used(self):
        o = self.given(days=1); i = self.id(o); x = self.mine()[0]; self.assertEqual((x["state"], x["car"]["plate"]), ("out", "RAC 1")); self.assertEqual(self.books(), {"1010": 30000, "4000": -30000}); self.t = T0 + D + 2 * H; self.act("max", "back", [i, self.meter(1250, 7, left=["mark"])])
        # 250 km, 200 included: 50 x 100; one eighth of 50 litres is 6.25 at 1 600; 2 hours late at 5 000
        self.assertEqual([(u["what"], u["amount"]) for u in self.mine()[0]["used"]], [("km", 5000), ("fuel", 10000), ("late", 10000)]); self.act("max", "damage", [i, "left", "mark", 20000]); self.assertEqual(self.raw("max", "damage", [i, "right", "mark", 20000])["why"], "not_seen")
        x = self.mine()[0]; self.assertEqual(x["used"][-1], {"what": "damage", "amount": 20000, "proof": ""}); r = self.ok("cu1", "pay", order=o); self.assertEqual(r["amount"], 45000); self.s.paid(o, 45000, "pay_2", self.t); self.assertEqual(self.books(), {"1010": 75000, "4000": -75000}); self.assertEqual(self.do("cu1", "pay", order=o)["why"], "nothing_due")
        self.act("max", "released", [i, f"d{i}", "2026-12-12"]); self.assertEqual(self.mine()[0]["deposits"], [{"amount": 50000, "state": "released", "free_on": "2026-12-12"}])

    def test_no_licence_seen_no_deposit_no_photos_no_key(self):
        i = self.id(self.booked(start=0)); self.assertEqual(self.raw("max", "out", [i, self.meter(1)])["why"], "driver_check"); self.act("max", "seen", [i]); self.assertEqual(self.raw("max", "out", [i, self.meter(1)])["why"], "deposit"); self.act("max", "deposit", [i, 50000, "d"]); self.assertEqual(self.raw("max", "out", [i, {**self.meter(1), "photos": []}])["why"], "photos"); self.assertEqual(self.raw("cleo", "out", [i, self.meter(1)])["why"], "not_allowed")

    def test_who_has_no_vehicle_any_more_is_told_once_and_gets_everything_back(self):
        a, b = self.booked("cu1"), self.booked("cu2"); self.act("max", "recall", ["Kite2"]); left = next(o for o in (a, b) if self.id(o) in self.e().s["told"]); who = "cu1" if left == a else "cu2"; self.assertEqual([p for k, p in self.sent if k == "booking_trip_changed"], [who])
        self.assertEqual(self.mine(who)[0]["told"], {"kind": "without"}); self.act("max", "recall", ["Kite2"]); self.assertEqual(sum(k == "booking_trip_changed" for k, _ in self.sent), 1); self.t = T0 + 40 * H; self.assertEqual(self.ok(who, "say", order=left)["owed_back"], 90000, "also a few hours before")
        self.assertEqual(self.do("cu1" if who == "cu2" else "cu2", "say", order=b if left == a else a)["why"], "state")

    def test_it_is_safe_again_and_nobody_has_to_choose(self):
        self.booked("cu1"); self.booked("cu2"); self.act("max", "recall", ["Kite2"]); self.assertEqual(len(self.e().s["told"]), 1); self.assertEqual(self.hold("cu3", start=9 * D)["why"], "full", "first the one who was promised something"); self.act("max", "fixed", []); self.assertEqual(self.e().s["told"], {}); self.assertTrue(self.hold("cu3", start=9 * D)["ok"])

    def test_longer_costs_the_difference_and_never_takes_somebody_elses(self):
        a = self.given(days=1); b = self.booked("cu2", start=2 * D); to = T0 + 3 * D; x = self.ok("cu1", "longer", order=a, to=to); self.assertEqual((x["pays"], x["same"], [c["name"] for c in x["others"]]), (60000, False, ["Kite 2"])); self.assertNotIn("plate", x["others"][0])
        self.assertEqual(self.do("cu1", "extend", order=a, to=to)["why"], "choose"); self.ok("cu1", "extend", order=a, to=to, car=x["others"][0]["id"]); self.assertEqual(self.mine()[0]["car"]["plate"], "RAC 2"); self.assertEqual(self.ok("cu1", "pay", order=a)["amount"], 60000); self.assertEqual(self.mine("cu2")[0]["told"], None)

    def test_back_at_another_branch(self):
        self.assertEqual(self.hold(back=self.lake)["total"], 97000); self.act("max", "set_rules", [{**RULES, "way": None}, {}]); self.assertEqual(self.hold("cu2", back=self.lake)["why"], "way_home")

    def test_a_late_flight_a_second_driver_and_an_accident(self):
        o = self.booked(start=9 * H); self.assertEqual({k: v for k, v in self.ok("cu1", "flight", order=o, lands=T0 + 12 * H).items() if k != "ok"}, {"how": "morning", "at": T0 + 20 * H}, "23:00 in Kigali; the desk opens at 07:00"); i = self.id(o); self.ok("cu1", "driver", order=o, driver={"age": 40, "licence": {"kinds": ["B"], "ends": "2030-01-01", "abroad": True}}); self.assertEqual(self.mine()[0]["ask"]["drivers"][1]["checked"], None)
        self.t = T0 + 20 * H; self.assertEqual(self.raw("max", "no_show", [i])["why"], "state", "they said that the flight is late"); self.act("max", "seen", [i]); self.act("max", "deposit", [i, 50000, "d"]); self.act("max", "out", [i, self.meter(5)])
        for s in C["accident"]: self.ok("cu1", "accident", order=o, step=s)
        self.assertEqual(self.mine()[0]["car"]["plate"], "RAC 2"); self.assertEqual(self.do("cu1", "accident", order=o, step="help")["why"], "order")

    def test_nobody_came(self):
        o = self.booked(start=2 * H); self.assertEqual(self.raw("max", "no_show", [self.id(o)])["why"], "state"); self.t = T0 + 3 * H; self.act("max", "no_show", [self.id(o)]); self.assertEqual([(t, p.get("fee")) for t, p in self.log()][-1], ("BookingNoShow", 27000)); self.assertEqual(self.mine()[0]["owed_back"], 63000)


    def test_lynkassist_finds_a_car_and_cancels_only_the_persons_own(self):
        ask = {"date": "2026-12-10", "guests": 1, "nights": 3, "needs": [], "now": self.t}; self.assertEqual(self.p.bookings.find("car", ask), [{"listing": f"{self.m}/b0", "name": "City Cars", "total": 90000, "currency": "RWF", "date": "2026-12-10"}]); self.booked("cu1"); self.booked("cu2"); self.assertEqual(self.p.bookings.find("car", ask), []); self.assertEqual(self.p.bookings.find("car", {**ask, "needs": ["wheelchair"]}), [])
        o = self.booked("cu3", start=9 * D); self.assertEqual(self.p.bookings.cancel(self.m, o, "cu3")["back_minor"], 90000); self.assertRaises(ValueError, self.p.bookings.cancel, self.m, self.id and self.mine("cu1")[0]["id"], "cu3")
    def test_a_rental_for_work_waits_for_the_companys_yes(self):
        B = self.p.booking_work; co = uuid4(); self.p.business.create(co, "Acme", "shop", "RW", "RWF", now=T0); self.p.shared.set_role(co, "cu1", "staff", co); self.assertTrue(B.rules(co, co, 50000, None, "RWF")["ok"]); o = self.booked("cu1"); r = B.ask(co, "cu1", o, "Visit", self.t); self.assertTrue(r["ok"], r); self.assertEqual(r["state"], "asked")


class Desks(Base):
    def sell(self, by="max", name="Ada Eze", key="s1", cash=30000, n=None, made=None, **x):
        ask = {"cls": 1, "kind": "car", "out": "b0", "back": "b0", "from": self.t, "to": self.t + D, "drivers": [{"who": name, "age": 40, "licence": {"kinds": ["B"], "ends": "2030-01-01", "abroad": False}, "checked": None}], **x}; return self.raw(by, "sell", {"ask": ask, "customer": name, "key": key, "cash": cash}, **({"n": n, "made": made} if n else {}))
    def test_two_desks_without_internet_promise_the_same_vehicle(self):
        n = [self.ok("max", "number", device=x)["desk"] * 1_000_000 for x in ("a", "b", "c")]; got = [self.sell(name=f"Guest {i}", key=f"s{i}", n=x, made=[f"r{x + 1}"]) for i, x in enumerate(n)]; self.assertEqual([(g["ok"], g["left"]) for g in got], [(True, False), (True, False), (True, True)])
        d = self.ok("max", "desk"); self.assertEqual([r["customer"] for r in d["rentals"]], ["Guest 0", "Guest 1", "Guest 2"]); self.assertEqual(list(d["told"]), [f"r{n[2] + 1}"]); self.assertEqual(self.books(), {"1000": 90000, "2500": -90000})
        for t in (json.dumps([r[0] for r in self.p.c.store.db.execute("select v from imp_rn_rows")]), json.dumps(self.log())): self.assertNotIn("Guest", t)
        self.act("max", "cancel", [f"r{n[2] + 1}"]); self.act("max", "cash_back", [f"r{n[2] + 1}", 30000, "x"]); self.assertEqual(self.books(), {"1000": 60000, "2500": -60000}); self.assertEqual(self.e().s["told"], {})
    def test_the_same_act_sent_twice_counts_once_and_a_clash_of_names_is_refused(self):
        n = self.ok("max", "number", device="a")["desk"] * 1_000_000; self.k = 500; one = self.sell(n=n, made=[f"r{n + 1}"]); self.k = 500; self.assertEqual(self.sell(n=n, made=[f"r{n + 1}"]), one); self.assertEqual(len(self.e().s["rentals"]), 1)
        self.k = 600; self.sell(key="s9", n=n + 5, made=[f"r{n + 99}"]); self.assertEqual(self.raw("max", "cancel", [f"r{n + 99}"])["why"], "changed")
    def test_who_works_in_the_yard_sees_no_money_and_no_licence(self):
        self.sell(); d = self.ok("cleo", "desk"); r = d["rentals"][0]; self.assertEqual((r["customer"], r["quote"]["total"], r["paid"], r["ask"]["drivers"][0]["licence"]), ("Ada Eze", 0, [], None)); self.assertNotIn("reports", d)
    def test_the_shelf_shows_checked_businesses_by_name_and_no_practice(self):
        r = self.do("cu1", "shelf") if False else self.s.call("cu1", "", "shelf", {}, self.t); self.assertEqual([(x["name"], x["kinds"], x["branches"]) for x in r["rows"]], [("City Cars", ["car"], ["City Cars", "Lake"])]); self.p.account.identity_confirmed = lambda who: False; self.assertEqual(self.s.call("cu1", "", "shelf", {}, self.t)["rows"], [])
    def test_a_stolen_car_and_a_toll(self):
        o = self.given(); i = self.id(o); self.act("max", "toll", [[{"ref": "T1", "country": "RW", "plate": "RAC 1", "at": self.t, "amount": 700, "receipt": "T1"}]]); self.assertEqual(self.mine()[0]["used"], [{"what": "toll", "amount": 700, "proof": "T1"}]); self.assertEqual(self.raw("max", "stolen", [self.c1, ""])["why"], "no_proof"); self.act("max", "stolen", [self.c1, "PV 77"]); self.assertEqual(self.e().car(self.c1)["state"], "stolen"); self.assertNotIn("PV 77", json.dumps(self.ok("cu2", "look")))
    def test_a_restart_changes_nothing(self):
        o = self.booked(); before = json.dumps(self.ok("max", "desk"), sort_keys=True); self.s.live.clear(); self.assertEqual(json.dumps(self.ok("max", "desk"), sort_keys=True), before); self.assertEqual(self.mine()[0]["id"], o)
    def test_the_clock_lets_go_what_nobody_paid(self):
        h = self.hold(); self.assertEqual(self.s.tick(self.t + 901), [{"business": self.m, "released": [h["order"]]}])


SHOP = {"there": True, "quick": True, "low_deposit": 10000, "protect": {"glass": 5000, "full": 14000}, "extras": [{"kind": k, "name": n, "price": p, "per": w, "cap": c, "most": 3} for k, n, p, w, c in (("child_seat", "Child seat", 3000, "day", 10000), ("more_driver", "Another driver", 5000, "day", 20000), ("deliver", "Brought to you", 15000, "stay", 15000))],
        "codes": {"WELCOME": 1000}, "models": {"car|1": {"size": "small", "seats": 4, "doors": 5, "bags": 1, "gear": "manual", "fuel": "petrol", "air": True, "range_km": None}}, "where": {"b0": {"town": "Central", "place": "town"}}}
MORE = {"adds": [{"kind": "child_seat", "n": 2}], "protect": "full", "code": "welcome"}


class FullPage(Base):
    """The full page of a rental business: 90,000 for 3 days, two child seats 2 x 9,000, the full cover 3 x 14,000 and 10 % of the 90,000 off: 141,000."""
    def setUp(self): super().setUp(); self.act("max", "set_shop", [SHOP])
    def pay(self, code, member=None):
        self.k += 1; C = self.p.checkout; C.provider_answer(C.ask(code, now=self.t + 5, **({"member": member} if member else {})), True, reference=f"S-{self.k}", now=self.t + 6)
    def other(self, o, x, **k): return self.do("cu1", "change", order=o, ask=x, **k)

    def test_everything_in_one_price_and_a_change_only_at_the_price_seen(self):
        self.assertEqual(self.ok("cu9", "look")["shop"]["codes"], {}, "a code is never shown"); self.assertEqual(self.do("cu1", "price", ask={"cls": 1, "out": "b0", "back": "b0", "from": T0 + D, "to": T0 + 2 * D, "code": "NOPE"}, drivers=[{"age": 30}])["why"], "code")
        h = self.hold(**MORE); self.assertEqual(h["total"], 141000); self.pay(self.ok("cu1", "pay", order=h["order"])["pay"]); o = h["order"]; x = self.mine()[0]; self.assertEqual((x["state"], x["quote"]["rate"]["deposit"], x["quote"]["rate"]["excess"]), ("confirmed", 10000, 0))
        bring = {"adds": [*MORE["adds"], {"kind": "deliver", "n": 1}]}; self.assertEqual(self.other(o, bring)["why"], "spot"); bring["spot"] = "Garden Road 5"; r = self.other(o, bring); self.assertEqual((r["was"], r["now"], r["ask"]), (141000, 156000, 15000)); self.assertEqual(self.other(o, bring, now=150000)["why"], "changed")
        p = self.other(o, bring, now=156000)["pay"]; self.assertEqual(self.mine()[0]["quote"]["total"], 141000, "nothing before the money"); self.pay(p); self.assertEqual((self.mine()[0]["quote"]["total"], self.mine()[0]["ask"]["spot"]), (156000, "Garden Road 5")); self.assertNotIn("Garden", json.dumps(self.e().s["rentals"]) + json.dumps(self.log())); self.assertIn("Garden", json.dumps(self.ok("dee", "desk")["rentals"])); self.assertEqual(self.other(o, {"adds": MORE["adds"]})["why"], "too_late", "what was bought is not made smaller here")
        four = {"to": T0 + 6 * D}; r = self.other(o, four); self.assertEqual((r["now"], r["ask"]), (199000, 43000), "120,000 less 12,000, seats at their most 2 x 10,000, cover 56,000, brought 15,000"); p = self.other(o, four, now=199000)["pay"]
        for w, c in (("cu2", 1), ("cu3", 2)): self.booked(w, cls=c, start=5 * D + H, days=1)
        self.pay(p); x = self.mine()[0]; self.assertEqual((x["quote"]["total"], x["owed_back"]), (156000, 43000), "the day went meanwhile: the money goes back"); self.assertTrue(self.s.refunded(o, 43000, "back_0001", self.t)["ok"])
        self.assertEqual({k: v for k, v in self.ok("cu1", "cost", order=o).items() if k != "ok"}, {"fee": 0, "back": 156000}); self.t = T0 + D + 4 * H + 60
        self.assertEqual({k: v for k, v in self.ok("cu1", "cost", order=o).items() if k != "ok"}, {"fee": 99300, "back": 56700}, "30 % of 81,000 (90,000 less the code), and the 75,000 of what was added"); self.assertEqual(self.other(o, four)["why"], "full", "the company is not asked for what it does not have"); self.assertEqual(self.do("cu1", "cancel", order=o, back=156000)["why"], "changed"); self.ok("cu1", "cancel", order=o, back=56700); self.assertEqual(self.mine()[0]["owed_back"], 56700)

    def test_a_month_abroad_and_the_number_of_the_houses_own_club(self):
        self.act("max", "set_rate", ["car", 1, {**RATE, "month": 600000}]); self.act("max", "set_shop", [{**SHOP, "club": "City Cars Club", "abroad": {"fee": 20000, "countries": ["UG"], "stay": []}}])
        go = lambda land, abroad, club="": (setattr(self, "k", self.k + 1), self.do("cu1", "hold", ask={"cls": 1, "out": "b0", "back": "b0", "from": T0 + 2 * D, "to": T0 + 32 * D, "countries": [land], "club": club}, drivers=[{"age": 30, "licence": {"kinds": ["B"], "ends": "2030-01-01", "abroad": abroad}}], key=f"h{self.k}"))[1]
        self.assertEqual(go("BI", True)["why"], "abroad"); self.assertEqual(go("UG", False)["why"], "licence_abroad"); self.assertEqual(go("UG", True, "x-1")["why"], "club"); h = go("UG", True, "cc 4471-208")
        self.assertEqual(h["total"], 680000, "28 days for 600,000, two more for 30,000 each, the papers 20,000"); self.assertEqual([x["what"] for x in self.mine()[0]["quote"]["lines"]], ["months", "days", "abroad"])
        self.assertEqual(self.mine()[0]["ask"]["club"], "CC4471208"); self.assertNotIn("4471", json.dumps(self.e().s["rentals"]) + json.dumps(self.log())); self.assertIn("CC4471208", json.dumps(self.ok("dee", "desk")["rentals"]))
    def test_a_change_put_aside_costs_nothing_and_a_cheaper_one_gives_money_back(self):
        o = self.booked(**MORE); r = self.other(o, {"to": T0 + 6 * D}); self.other(o, {"to": T0 + 6 * D}, now=r["now"]); self.ok("cu1", "drop", order=o); self.assertNotIn("want", self.e().rental(self.id(o)))
        r = self.other(o, {"to": T0 + 4 * D}); self.assertEqual((r["now"], r["ask"]), (94000, 0), "60,000 less 6,000, seats 12,000, cover 28,000"); self.assertTrue(self.other(o, {"to": T0 + 4 * D}, now=94000)["done"]); self.assertEqual(self.mine()[0]["owed_back"], 47000)

    def test_paid_at_the_desk_shared_and_checked_in_from_home(self):
        o = self.hold()["order"]; self.ok("cu1", "book", order=o); self.assertEqual((self.mine()[0]["state"], self.books()), ("confirmed", {})); r = self.other(o, {"protect": "glass"}); self.assertEqual((r["now"], r["ask"]), (105000, 0), "nothing was paid yet, so nothing is asked now")
        self.assertEqual(self.do("cu1", "ready", order=o)["why"], "not_read"); self.assertEqual(self.ok("cu1", "ready", order=o, stated=True)["ready"], "key_box"); self.assertEqual(self.mine()[0]["ready"], "key_box")
        self.act("max", "set_shop", [{**SHOP, "there": False}]); h = self.hold("cu2", cls=2); self.assertEqual(self.do("cu2", "book", order=h["order"])["why"], "pay_first"); p = self.ok("cu2", "share", order=h["order"], n=3)
        for n in "123": self.assertEqual([x["paid"] for x in self.mine("cu2")[0]["parts"]].count(True), int(n) - 1); self.pay(p["pay"], n)
        self.assertEqual(self.mine("cu2")[0]["state"], "confirmed"); self.k += 1
        two = [{"age": 30, "licence": {"kinds": ["B"], "ends": "2030-01-01", "abroad": False}}] * 2; ask = {"cls": 1, "out": "b0", "back": "b0", "from": T0 + 20 * D, "to": T0 + 21 * D}; self.assertEqual(self.do("cu3", "hold", ask=ask, drivers=two, key="t")["why"], "adds"); self.assertEqual(self.ok("cu3", "hold", ask={**ask, "adds": [{"kind": "more_driver", "n": 1}]}, drivers=two, key="t")["total"], 35000)

    def test_stars_come_only_from_who_had_the_car_once_and_the_words_are_for_the_business(self):
        o = self.given("cu1"); self.assertEqual(self.do("cu1", "review", order=o, stars=5)["why"], "state"); self.t = T0 + 2 * D; self.act("max", "back", [self.id(o), self.meter(1300)]); self.assertEqual(self.do("cu2", "review", order=o, stars=5)["why"], "none"); self.assertEqual(self.do("cu1", "review", order=o, stars=6)["why"], "stars")
        self.ok("cu1", "review", order=o, stars=4, words="Clean and quiet."); self.assertEqual(self.do("cu1", "review", order=o, stars=1)["why"], "state"); x = self.mine()[0]["review"]; self.assertEqual((x["stars"], x["words"], x["reply"]), (4, "Clean and quiet.", ""))
        look = self.ok("cu2", "look"); self.assertEqual(look["stars"], {"n": 1, "tenths": None}, "too few to say"); self.assertNotIn("Clean", json.dumps(look) + json.dumps(self.e().s["rentals"])); i = self.id(o)
        self.assertEqual(self.do("cleo", "review_reply", rental=i, words="Thanks")["why"], "not_allowed"); self.ok("dee", "review_reply", rental=i, words="Thank you."); self.assertEqual(self.mine()[0]["review"]["reply"], "Thank you."); self.assertEqual(next(r for r in self.ok("dee", "desk")["rentals"] if r["id"] == i)["review"]["words"], "Clean and quiet.")
        E = type("E", (), {"s": {"rentals": {n: {"review": {"stars": x}} for n, x in enumerate((5, 5, 3, 4, 4))}}}); self.assertEqual(self.s.stars(E), {"n": 5, "tenths": 42}, "21 stars of 5 people")

    def test_words_for_everybody_only_with_a_yes_and_only_a_person_at_lynkomni_takes_them_away(self):
        o = self.given("cu1"); self.t = T0 + 2 * D; self.act("max", "back", [self.id(o), self.meter(1300)]); self.assertEqual(self.do("cu1", "review", order=o, stars=4, words="Write to me at a@b.com", open=True)["why"], "contact_details")
        self.ok("cu1", "review", order=o, stars=4, words="Clean and quiet.", open=True); l = self.ok("cu2", "look")["said"]; self.assertEqual([(x["words"], x["stars"], x["reply"]) for x in l], [("Clean and quiet.", 4, "")]); self.assertNotIn("cu1", json.dumps(l)); self.assertNotIn(o, json.dumps(l)); k = l[0]["key"]
        for _ in range(2): self.ok("cu2", "said_bad", key=k)
        n = self.p.c.store.of("_safety", "safety.report"); self.assertEqual(len(n), 1); self.assertNotIn("cu2", json.dumps(n[0]["payload"])); self.assertEqual(self.do("cu2", "said_bad", key="x")["why"], "none"); self.assertEqual(len(self.ok("cu2", "look")["said"]), 1, "a report takes nothing away by itself")
        with self.assertRaises(PermissionError): self.p.bookings.said_decided(self.m, k, True, "dee")
        self.p.support.can = lambda who, what: who == "sam"; self.p.bookings.said_decided(self.m, k, True, "sam", self.t); self.assertEqual(self.ok("cu2", "look")["said"], []); self.assertEqual(self.mine()[0]["review"]["words"], "Clean and quiet.", "the person still sees their own")

    def test_after_free_cancelling_the_business_says_yes_first(self):
        o = self.booked("cu1", start=3 * D); f = T0 + 3 * D; self.t = f - 10 * H; ask = {"from": f, "to": f + 4 * D}; r = self.ok("cu1", "change", order=o, ask=ask); self.assertTrue(r["house"]); self.assertEqual((r["was"], r["now"], r["ask"]), (90000, 120000, 30000)); r = self.ok("cu1", "change", order=o, ask=ask, now=120000); self.assertTrue(r["wait"]); self.assertNotIn("pay", r)
        x = self.mine()[0]; self.assertEqual((x["beg"]["ok"], x["beg"]["now"], x["quote"]["total"]), (None, 120000, 90000), "nothing changes yet"); self.assertIn(("booking_guest_needs", "max"), self.sent); self.assertEqual(self.do("cu2", "change", order=o, ask=ask)["why"], "none"); i = self.id(o)
        self.assertEqual(self.raw("cleo", "begged", [i, True])["why"], "not_allowed"); self.act("dee", "begged", [i, True]); self.assertIn(("booking_message", "cu1"), self.sent); self.assertEqual(self.raw("dee", "begged", [i, False])["why"], "state", "one answer")
        self.assertTrue(self.ok("cu1", "change", order=o, ask={"from": f, "to": f + 5 * D})["house"], "the yes is for what was asked"); r = self.ok("cu1", "change", order=o, ask=ask, now=120000); self.assertIn("pay", r); self.assertNotIn("beg", self.mine()[0]); self.paid(o, 30000) if hasattr(self, "paid") else self.s.paid(o, 30000, "more_1", self.t); x = self.mine()[0]; self.assertEqual((x["quote"]["total"], x["ask"]["to"]), (120000, f + 4 * D))
        self.ok("cu1", "change", order=o, ask={"from": f, "to": f + 3 * D}, now=90000); self.act("dee", "begged", [i, False]); self.assertIs(self.mine()[0]["beg"]["ok"], False); self.t += D + 60; self.assertNotIn("beg", self.mine()[0], "after a day it is forgotten")

    def test_a_question_first_and_what_was_saved(self):
        self.ok("cu1", "ask_first", words="Can I pay the deposit with a debit card?", key="q1"); l = self.ok("cu1", "answers_first")["asks"]; self.assertEqual([(q["a"], q["mine"]) for q in l], [(None, True)]); self.assertEqual(self.ok("cu2", "answers_first")["asks"], [], "nobody else sees it before it is answered")
        call = lambda op, **a: self.s.call("cu1", "", op, a, self.t); self.assertTrue(call("save", kind="car", id=f"{self.m}~1~b0")["ok"]); self.assertEqual([x["id"] for x in call("saved")["saved"]], [f"{self.m}~1~b0"]); call("save", kind="car", id=f"{self.m}~1~b0", on=False); self.assertEqual(call("saved")["saved"], [])


class Vectors(unittest.TestCase):
    def test_the_page_and_the_cloud_answer_alike(self): 
        for f in ("cars_vectors", "cars_play_vectors"): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", f + ".py"), "--check"], capture_output=True, text=True).returncode, 0, f)


if __name__ == "__main__": unittest.main()
