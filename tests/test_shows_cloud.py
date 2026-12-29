"""Events and cinema in the cloud (services/shows.py on core/shows.py). Every expected figure is worked by hand beside it."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from contract.tools.validate_contract import uuid4  # noqa: E402
from services.platform import Platform  # noqa: E402

T0, H = 1796720400, 3600                                                       # 8 December 2026, 09:00 UTC; Kigali is 2 hours ahead
SECS = [{"id": "A", "level": 1, "kind": "seat", "side": "any", "rows": [{"id": "A", "seats": 6}, {"id": "B", "seats": 6}], "room": 0, "phases": [{"n": 2, "price": 5000}, {"n": 0, "price": 6000}]}, {"id": "Lawn", "level": 2, "kind": "stand", "side": "any", "rows": [], "room": 30, "phases": [{"n": 0, "price": 2000}]}, {"id": "W", "level": 1, "kind": "chair", "side": "any", "rows": [{"id": "W", "seats": 2}], "room": 0, "phases": [{"n": 0, "price": 2000}]}]


class Base(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        self.p = Platform(); self.m = uuid4(); self.p.business.create(self.m, "Harbour Hall", "shop", "RW", "RWF", now=T0); self.s = self.p.shows; self.t = T0; self.k = 0; self.sent = []
        real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, person, *a, **k: (self.sent.append((kid, person)), real(kid, person, *a, **k))[1]
        self.p.account.identity_confirmed = lambda who: who == self.m
        for who, role in (("max", "manager"), ("dee", "staff"), ("cleo", "auditor")): self.p.shared.set_role(self.m, who, role, self.m)
        self.v = self.event("Concert", T0 + 34 * H)
    def event(self, name, at, **x): self.act("max", "add_event", [{"name": name, "at": at, "sections": json.loads(json.dumps(SECS)), "limit": 4, **x}]); return list(self.e().s["events"])[-1]
    def e(self): return self.s.engine(self.m)
    def do(self, who, op, **a): return self.s.call(who, self.m, op, a, self.t)
    def ok(self, who, op, **a): r = self.do(who, op, **a); self.assertTrue(r["ok"], (op, r)); return r
    def raw(self, by, op, a, t=None, who=None, **x): self.k += 1; return self.do(who or by, "acts", list=[{"key": f"k{self.k}", "t": t or self.t, "by": by, "op": op, "a": a, **x}])["done"][0]
    def act(self, *a, **k): r = self.raw(*a, **k); self.assertTrue(r["ok"], (a, r)); return r
    def hold(self, who="cu1", sec="A", v=None, **x): self.k += 1; return self.do(who, "hold", **{"event": v or self.v, "section": sec, "key": f"h{self.k}", **x})
    def paid(self, o, n): self.k += 1; return self.s.paid(o, n, f"pay_{self.k}", self.t)
    def booked(self, who="cu1", **x): r = self.hold(who, **x); self.assertTrue(r["ok"], r); self.assertTrue(self.paid(r["order"], r["amount"])["ok"]) if r["amount"] else None; return r["order"]
    def mine(self, who="cu1"): return self.ok(who, "mine")["orders"]
    def log(self): return [(e["type"], e["payload"]) for e in self.p.c.store.since(self.m, 0) if e["type"].startswith("Booking")]
    def books(self):
        tb = {}
        for e in self.p.c.store.of(self.m, "journal.posted"):
            for acct, dr, cr in e["payload"]["lines"]: tb[acct] = tb.get(acct, 0) + dr - cr
        return {k: v for k, v in tb.items() if v}


class Buyers(Base):
    def test_a_place_is_theirs_only_after_the_money(self):
        r = self.hold(seats=["B3", "B4", "B5"]); self.assertEqual(r["amount"], 16000, "two at 5 000 and one at 6 000"); self.assertEqual(self.log(), []); self.assertEqual(self.do("cu1", "codes", order=r["order"])["why"], "state"); self.assertEqual(self.hold("cu2", seats=["B4"])["why"], "taken")
        self.assertEqual(self.paid(r["order"], 9000)["ok"], True); self.assertEqual(self.mine()[0]["state"], "held", "a part of the money books nothing"); self.paid(r["order"], 7000); x = self.mine()[0]; self.assertEqual((x["state"], x["due"], [t["seat"] for t in x["tickets"]]), ("booked", 0, ["B3", "B4", "B5"])); p = self.log()[0]; self.assertEqual((p[0], p[1]["kind"], p[1]["guests"], p[1]["total"], p[1]["minutes"]), ("BookingConfirmed", "event", 3, 16000, 120))
        for w in ("cu1", "B4", "Concert"): self.assertNotIn(w, json.dumps(self.log()))
        self.assertIn(("booking_confirmed", "cu1"), self.sent); self.assertEqual(self.books(), {"1010": 16000, "2500": -16000}, "received in advance until they come")
    def test_a_line_before_the_sale_is_drawn_fairly_and_lets_a_few_in_at_a_time(self):
        import services.shows as Q; most = Q.R["event"]["line"]["at_once"]; v = self.event("Final", T0 + 30 * H, opens=T0 + H, line=True); self.assertEqual(self.do("cu1", "join", event=self.v)["why"], "no_event", "no line there"); who = [f"cu{i}" for i in range(most + 5)]
        for w in who: self.assertEqual(self.ok(w, "join", event=v)["line"], {"event": v, "place": 0, "until": None})
        self.t = T0 + H; self.assertEqual(self.hold("cu999", v=v)["why"], "line"); self.ok("late", "join", event=v); self.s.tick(self.t); at = {w: self.ok(w, "mine")["lines"][0] for w in [*who, "late"]}; turn = [w for w in who if at[w]["until"]]; wait = sorted((w for w in who if not at[w]["until"]), key=lambda w: at[w]["place"])
        self.assertEqual((len(turn), [at[w]["place"] for w in wait], at["late"]["place"]), (most, [1, 2, 3, 4, 5], 6), "whoever comes late stands behind"); self.assertNotEqual(turn, who[:most], "drawn, not first come"); self.assertEqual(sorted(w for k, w in self.sent if k == "booking_your_turn"), sorted(turn)); self.assertNotIn("cu", json.dumps(at[turn[0]]))
        self.assertEqual(self.hold(wait[0], v=v)["why"], "line"); self.assertTrue(self.raw("dee", "sell", [v, "A", {"customer": "Rosa", "key": "c1", "n": 1}])["ok"], "the counter has its own line"); a = self.hold(turn[0], v=v); self.assertTrue(a["ok"], a); self.assertTrue(self.ok(wait[0], "mine")["lines"][0]["until"], "one has bought, the next comes in"); self.assertEqual(self.ok(turn[0], "mine")["lines"], [])
        self.t += 601; x = self.ok("late", "mine")["lines"][0]; self.assertTrue(x["until"], "ten minutes, then the next ones"); self.assertEqual(self.ok(turn[1], "mine")["lines"], []); self.ok("late", "leave", event=v); self.assertEqual(self.ok("late", "mine")["lines"], []); self.t = T0 + 31 * H; self.s.tick(self.t); self.assertEqual([k for k, _ in self.s.lines.items()], [], "afterwards nobody is remembered")
    def test_a_pass_for_four_films_is_income_visit_by_visit(self):
        film = [self.event(f"Film {n}", T0 + (20 + 24 * n) * H, kind="cinema", back_h=1) for n in range(3)]; self.act("max", "add_plan", [{"name": "Four films", "kind": "cinema", "price": 16000, "visits": 4, "days": 30, "back_days": 2}]); f = self.ok("cu1", "look")["plans"][0]["id"]
        self.assertEqual(self.do("cu1", "hold", event=film[0], section="A", key="z", **{"pass": "nothing"})["why"], "none"); r = self.ok("cu1", "buy_pass", plan=f, key="p"); self.assertEqual((r["amount"], self.ok("cu1", "buy_pass", plan=f, key="p")["order"]), (16000, r["order"]), "the same press twice is one pass")
        self.assertEqual(self.do("cu1", "hold", event=film[0], section="A", key="z", **{"pass": r["order"]})["why"], "pass", "not paid yet"); self.paid(r["order"], 16000); self.assertEqual((self.books(), self.log()), ({"1010": 16000, "2500": -16000}, [])); use = lambda v, **x: self.hold(v=v, **{"pass": r["order"], **x})
        self.assertEqual(self.do("cu2", "hold", event=film[0], section="A", key="z", **{"pass": r["order"]})["why"], "none", "somebody else's pass"); a, b = use(film[0], n=2), use(film[1]); self.assertEqual((a["amount"], [x["state"] for x in self.mine()], self.ok("cu1", "mine")["passes"][0]["left"]), (0, ["booked", "booked"], 1)); self.assertEqual(use(film[2], n=2)["why"], "pass_used"); self.assertEqual(use(self.v)["why"], "pass", "for films only")
        self.assertEqual(self.do("cu1", "pass_back", order=r["order"])["why"], "used"); self.ok("cu1", "cancel", order=b["order"]); self.assertEqual(self.ok("cu1", "mine")["passes"][0]["left"], 2, "given back in time, the visit is there again"); d = self.ok("max", "desk"); self.assertEqual((d["passes"][0]["before"], d["passes"][0]["visits"]), (0, 4))
        c = self.ok("cu1", "codes", order=a["order"])["codes"]; import hashlib; g = [hashlib.sha256(f"{self.m}|{x}".encode()).hexdigest() for x in c.values()]; self.t = T0 + 20 * H; self.act("dee", "scan", [g[0], film[0], "in", 0]); self.assertEqual(self.books(), {"1010": 16000, "2500": -12000, "4000": -4000}, "16 000 for four visits: 4 000 each")
        use(film[2]); self.t = T0 + 30 * 24 * H; self.s.tick(self.t); self.assertEqual(self.books(), {"1010": 16000, "4000": -16000}, "its days are over"); n = len(self.p.c.store.of(self.m, "journal.posted")); self.s.tick(self.t + 60); self.assertEqual(len(self.p.c.store.of(self.m, "journal.posted")), n, "once")
        x = self.ok("cu3", "buy_pass", plan=f, key="q"); self.paid(x["order"], 16000); self.assertEqual(self.ok("cu3", "pass_back", order=x["order"])["owed_back"], 16000); self.assertTrue(self.s.refunded(x["order"], 16000, "ref_9", self.t)["ok"]); self.assertEqual((self.s.owed(self.m), self.books()), ([], {"1010": 16000, "4000": -16000}))
    def test_snacks_are_paid_with_the_ticket_and_kept_when_somebody_had_them(self):
        self.act("max", "add_snack", ["Popcorn", 900]); x = self.ok("cu1", "look")["snacks"][0]["id"]; self.assertEqual(self.hold(n=1, snacks={"nothing": 1})["why"], "no_snacks"); r = self.hold(n=1, snacks={x: 2}); self.assertEqual(r["amount"], 6800, "5 000 and twice 900"); self.paid(r["order"], 6800); o = self.booked("cu2", n=1, snacks={x: 1})
        import hashlib; c = list(self.ok("cu1", "codes", order=r["order"])["codes"].values())[0]; d = hashlib.sha256(f"{self.m}|{c}".encode()).hexdigest(); self.act("dee", "hand", [d]); self.assertEqual(self.raw("dee", "hand", [d])["why"], "used"); self.assertTrue(self.mine()[0]["handed"]); self.act("max", "off", [self.v]); owed = {y["booking"]: y["amount"] for y in self.s.owed(self.m)}; self.assertEqual((owed[r["order"]], owed[o]), (5000, 5900), "the popcorn was eaten; nobody ate the other")
    def test_a_house_that_hires_out_its_hall_says_so(self):
        B = self.p.bookings; self.assertFalse(self.s.shelf(self.t)[0]["hall"]); B.t = self.t; e = B.engine(self.m); pl = e.add_place("Hall", "Africa/Kigali", "max")["id"]; u = e.add_unit(pl, "Screen 1", "space", "max", 80)["id"]; v = e.add_service("max", pl, "Whole hall", "thing", "space", 90000, "RWF", needs=[[u]], minutes=180)["id"]; e.service(v)["listed"] = {"svc": "space", "needs": []}; self.assertTrue(self.s.shelf(self.t)[0]["hall"])
    def test_friends_pay_each_their_own_place(self):
        r = self.hold(n=3); self.assertEqual(r["amount"], 16000); c = self.ok("cu1", "split", order=r["order"])["codes"]; self.assertEqual(len(c), 2); a, b = c.values(); x = self.mine()[0]; self.assertEqual((x["due"], [f["price"] for f in x["with"]]), (5000, [5000, 6000]))
        self.assertEqual(self.do("cu1", "take", code=a, key="q")["why"], "state", "not one's own link"); l = self.ok("cu2", "link", code=a); self.assertEqual((l["price"], l["until"]), (5000, T0 + 600)); self.assertNotIn("cu1", json.dumps(l)); t = self.ok("cu2", "take", code=a, key="q"); self.assertEqual(t["amount"], 5000); self.assertEqual(self.do("cu3", "take", code=a, key="q")["why"], "state", "one link, one friend")
        self.paid(t["order"], 5000); self.paid(r["order"], 5000); self.t += 601; self.s.tick(self.t); x = self.mine()[0]; self.assertEqual((x["state"], [(f["state"], f["taken"]) for f in x["with"]]), ("booked", [("booked", True), ("off", False)])); self.assertEqual(len(self.e().seats(self.v)), 2); self.assertEqual(self.do("cu3", "link", code=b)["why"], "none"); self.assertEqual([k for k in self.sent if k[0] == "booking_confirmed"], [("booking_confirmed", "cu2"), ("booking_confirmed", "cu1")])
    def test_one_place_for_a_whole_season(self):
        v = [self.event(f"Match {n}", T0 + (20 + 24 * n) * H) for n in range(3)]; self.act("max", "add_plan", [{"name": "Season", "price": 10000, "events": v, "section": "A"}]); f = self.ok("cu1", "look")["plans"][0]; self.assertEqual(f["place"], "A1"); self.booked("cu5", v=v[1], seats=["A1"]); self.assertEqual(self.ok("cu1", "look")["plans"][0]["place"], "A2", "free at every match"); self.assertEqual(self.do("cu1", "buy_pass", plan=f["id"], key="p", seat="A1")["why"], "taken"); self.sent.clear()
        r = self.ok("cu1", "buy_pass", plan=f["id"], key="p", seat="B3"); self.assertEqual(self.hold("cu2", v=v[2], seats=["B3"])["why"], "taken", "held at each match while the money is on its way"); self.paid(r["order"], 10000); l = self.mine(); self.assertEqual([(x["state"], x["season"], x["tickets"][0]["seat"]) for x in l], [("booked", True, "B3")] * 3); self.assertEqual([k for k, _ in self.sent], ["booking_confirmed"], "told once, not three times")
        self.assertEqual(self.do("cu1", "cancel", order=l[0]["id"])["why"], "too_late"); self.act("max", "off", [v[1]]); p = self.ok("cu1", "mine")["passes"][0]; self.assertEqual((p["total"], p["owed"], p["lost"]), (6666, 3334, 1), "10 000 x 2 / 3, rounded for the buyer"); self.s.refunded(r["order"], 3334, "ref_1", self.t); self.assertEqual(self.do("cu1", "pass_back", order=r["order"])["why"], "used")
        self.t = T0 + 80 * H; self.s.tick(self.t); self.assertEqual({k: n for k, n in self.books().items() if k in ("2500", "4000")}["4000"], -6666); x = self.do("cu2", "buy_pass", plan=f["id"], key="p2"); self.assertEqual(x["why"], "no_event", "the season has begun")
    def test_a_season_that_is_not_paid_frees_every_place_and_a_desk_sells_for_cash(self):
        v = [self.event(f"Match {n}", T0 + (20 + 24 * n) * H) for n in range(2)]; f = [self.act("max", "add_plan", [{"name": "Season", "price": 9000, "events": v, "section": "A"}]), list(self.e().s["plans"])[-1]][1]; self.ok("cu1", "buy_pass", plan=f, key="p"); self.assertEqual(len(self.e().seats(v[0])), 1); self.t += 601; self.s.tick(self.t); self.assertEqual((self.e().seats(v[0]), self.e().seats(v[1])), ([], []))
        self.assertEqual(self.raw("cleo", "sell_pass", [f, {"customer": "Rosa", "key": "x"}])["why"], "not_allowed"); self.act("dee", "sell_pass", [f, {"customer": "Rosa", "key": "x"}]); d = self.ok("dee", "desk")["passes"][0]; self.assertEqual((d["customer"], d["state"], d["acct"]["way"]), ("Rosa", "booked", "cash")); self.assertNotIn("Rosa", json.dumps(self.p.c.store.since(self.m, 0))); self.act("dee", "pass_off", [d["id"]]); self.assertEqual(self.s.owed(self.m)[0]["amount"], 9000); self.act("dee", "cash_back", [d["id"], 9000, "b1"]); self.assertEqual((self.s.owed(self.m), self.books()), ([], {}))
    def test_who_does_not_pay_keeps_nothing_and_late_money_goes_back(self):
        a = self.hold(n=2); self.t += 601; self.assertEqual(self.s.tick(self.t), [{"business": self.m, "released": [a["order"]]}]); self.assertEqual(self.do("cu1", "pay", order=a["order"])["why"], "hold_over"); self.assertTrue(self.hold("cu2", seats=["A1"])["ok"]); self.assertEqual(self.paid(a["order"], 10000)["why"], "time_over"); self.assertEqual(self.s.owed(self.m), [{"booking": a["order"], "amount": 10000, "currency": "RWF"}]); self.assertEqual(self.log(), [])
    def test_limits_chairs_and_what_costs_nothing(self):
        self.assertEqual(self.hold(n=5)["why"], "limit"); self.assertEqual(self.hold(sec="W")["why"], "chair_only"); self.assertEqual(self.hold(sec="W", needs_chair=True)["amount"], 2000); v = self.event("Talk", T0 + 40 * H); self.e().s["events"][v]["sections"][1]["phases"][0]["price"] = 0; r = self.hold(sec="Lawn", v=v, n=2); self.assertEqual(r["amount"], 0); self.assertEqual(self.mine()[-1]["state"], "booked")
    def test_the_same_press_keeps_the_places_once(self):
        a, b = (self.do("cu1", "hold", event=self.v, section="A", n=2, key="x") for _ in "ab"); self.assertEqual(a, b); self.assertEqual(len(self.e().s["orders"]), 1); self.assertEqual(self.e().taken(self.v, "A"), 2)
    def test_other_peoples_tickets_are_nobodys_business(self):
        o = self.booked(n=2)
        for op, x in (("cancel", {}), ("pay", {}), ("codes", {}), ("choose", {"what": "money"}), ("give", {"tickets": [], "price": 0}), ("let_go", {})): self.assertEqual(self.do("cu2", op, order=o, **x)["why"], "none", op)
        self.assertEqual(self.do("cu2", "desk")["why"], "not_allowed"); look = self.ok("cu2", "look")["events"][0]; self.assertEqual((look["taken"], look["sold"]["A"]), (["A1", "A2"], [2, 0])); self.assertNotIn("cu1", json.dumps(look))
    def test_given_back_only_by_the_rule_that_was_seen(self):
        o = self.booked(); self.assertEqual(self.do("cu1", "cancel", order=o)["why"], "too_late"); v = self.event("Film", T0 + 20 * H, kind="cinema", back_h=1); f = self.booked(v=v); self.assertEqual(self.mine()[1]["back_until"], T0 + 19 * H); self.assertEqual(self.ok("cu1", "cancel", order=f)["owed_back"], 5000); self.s.refunded(f, 5000, "back_1", self.t); self.assertEqual(self.books(), {"1010": 5000, "2500": -5000}); self.assertEqual([t for t, _ in self.log()][-2:], ["BookingCancelled", "BookingRefunded"])


class Passing(Base):
    def test_who_takes_it_pays_the_partner_and_who_had_it_gets_that_back(self):
        o = self.booked(n=2); t = self.mine()[0]["tickets"][1]["id"]; old = self.ok("cu1", "codes", order=o)["codes"][t]; self.assertEqual(self.do("cu1", "give", order=o, tickets=[t], price=5001)["why"], "too_much"); g = self.ok("cu1", "give", order=o, tickets=[t], price=3000); self.assertEqual(self.mine()[0]["gives"], [{"id": g["give"], "tickets": [t], "price": 3000, "taker": False}])
        l = self.ok("cu2", "link", code=g["code"]); self.assertEqual((l["price"], l["tickets"], l["own"]), (3000, [{"section": "A", "seat": "A2"}], False)); self.assertNotIn("cu1", json.dumps(l)); self.assertEqual(self.do("cu2", "take", code="nope", key="1")["why"], "state"); r = self.ok("cu2", "take", code=g["code"], key="1"); self.assertEqual(r["amount"], 3000); self.assertEqual(len(self.mine()[0]["tickets"]), 2, "still theirs until it is paid"); self.assertEqual(self.do("cu3", "take", code=g["code"], key="1")["why"], "state")
        self.paid(r["order"], 3000); self.assertEqual([x["seat"] for x in self.mine("cu2")[0]["tickets"]], ["A2"]); x = self.mine()[0]; self.assertEqual((x["total"], x["owed"], len(x["tickets"])), (7000, 3000, 1)); self.assertEqual(self.raw("dee", "scan", [self.dig(old), self.v, "in", 0])["why"], "not_valid"); self.s.refunded(o, 3000, "back_1", self.t); self.assertEqual(self.books(), {"1010": 10000, "2500": -10000}, "the house has the same as before")
        self.act("max", "off", [self.v]); self.assertEqual((self.mine()[0]["owed"], self.mine("cu2")[0]["owed"]), (7000, 3000))
    def dig(self, code): return self.e()._digest(code)
    def test_a_link_that_is_stopped_or_not_paid(self):
        o = self.booked(); t = self.mine()[0]["tickets"][0]["id"]; g = self.ok("cu1", "give", order=o, tickets=[t], price=5000); r = self.ok("cu2", "take", code=g["code"], key="1"); self.t += 700; self.assertEqual(self.ok("cu3", "take", code=g["code"], key="1")["amount"], 5000, "cu2 did not pay in time"); self.ok("cu1", "ungive", give=g["give"]); self.assertEqual(self.do("cu2", "link", code=g["code"])["why"], "none"); self.assertEqual(self.paid(self.s.pub.get(r["order"]) and r["order"], 5000)["why"], "time_over"); self.assertEqual(self.mine("cu2")[0]["owed"], 5000); self.assertEqual(self.mine()[0]["state"], "booked")
    def test_for_nothing(self): o = self.booked(); g = self.ok("cu1", "give", order=o, tickets=[self.mine()[0]["tickets"][0]["id"]], price=0); self.assertEqual(self.ok("cu2", "take", code=g["code"], key="1")["amount"], 0); self.assertEqual(self.mine("cu2")[0]["state"], "booked"); self.assertEqual(self.mine()[0]["owed"], 0)


class Changes(Base):
    def test_another_day_and_each_one_chooses(self):
        a, b = self.booked("cu1"), self.booked("cu2"); self.sent.clear(); self.act("max", "move", [self.v, T0 + 100 * H]); self.assertEqual(sorted(self.sent), [("booking_trip_changed", "cu1"), ("booking_trip_changed", "cu2")]); self.assertEqual(self.mine()[0]["ask"], {"was": T0 + 34 * H, "until": T0 + 48 * H}); self.ok("cu1", "choose", order=a, what="day"); self.ok("cu2", "choose", order=b, what="money"); self.assertEqual((self.mine()[0]["state"], self.mine("cu2")[0]["owed"]), ("booked", 5000)); self.assertEqual(self.do("cu1", "choose", order=a, what="money")["why"], "state"); self.s.tick(self.t); self.assertEqual(len(self.sent), 2, "each once")
    def test_it_falls_away(self):
        o = self.booked(n=2); h = self.hold("cu2"); self.sent.clear(); self.act("max", "off", [self.v]); self.assertEqual(self.sent, [("booking_trip_changed", "cu1")]); self.assertEqual(self.mine()[0]["owed"], 10000); self.assertEqual(self.do("cu2", "pay", order=h["order"])["why"], "hold_over"); self.assertEqual(self.hold("cu3")["why"], "no_event"); self.s.refunded(o, 10000, "back_1", self.t); self.assertEqual(self.books(), {}); self.assertEqual([t for t, _ in self.log()][-2:], ["BookingCancelled", "BookingRefunded"])
    def test_another_layout_loses_nobody(self):
        self.booked(seats=["B6"]); less = json.loads(json.dumps(SECS)); less[0]["rows"][1]["seats"] = 5; self.assertEqual(self.raw("max", "layout", [self.v, less])["why"], "lose"); less[0]["rows"][1]["seats"] = 9; self.act("max", "layout", [self.v, less]); self.assertEqual(self.mine()[0]["tickets"][0]["seat"], "B6")


class Doors(Base):
    def test_sold_at_the_desk_without_internet_and_let_in_once(self):
        n = self.ok("dee", "number", device="a")["desk"] * 1_000_000; d = [self.e()._digest(c) for c in ("AAA", "BBB")]; self.act("dee", "sell", [self.v, "A", {"n": 2, "customer": "Lea Ndi", "key": "q1", "digests": d}], n=n, made=[f"o{n + 1}", f"t{n + 2}", f"t{n + 3}"]); x = self.ok("dee", "desk"); self.assertEqual((x["orders"][0]["customer"], x["orders"][0]["acct"]["way"], x["orders"][0]["acct"]["due"]), ("Lea Ndi", "cash", 0)); self.assertEqual(self.books(), {"1000": 10000, "2500": -10000})
        self.act("dee", "scan", [d[0], self.v, "in", 0]); self.assertEqual(self.raw("dee", "scan", [d[0], self.v, "in", 0])["why"], "used"); self.act("dee", "scan", [d[0], self.v, "out", 0]); self.act("dee", "scan", [d[0], self.v, "in", 0]); self.assertEqual(self.books(), {"1000": 10000, "4000": -10000}); self.assertEqual(self.raw("max", "cancel", [x["orders"][0]["id"]])["why"], "state"); self.assertNotIn("Lea", json.dumps([r[0] for r in self.p.c.store.db.execute("select v from imp_sw_rows")]))
    def test_two_desks_one_place(self):
        n = self.ok("dee", "number", device="a")["desk"] * 1_000_000; self.booked(seats=["A1"]); r = self.raw("dee", "sell", [self.v, "A", {"seats": ["A1"], "customer": "Lea", "key": "q1"}], n=n, made=[f"o{n + 1}", f"t{n + 2}"]); self.assertEqual((r["ok"], r["why"]), (False, "taken")); self.assertEqual(self.raw("dee", "cancel", [f"o{n + 1}"])["why"], "changed")
    def test_the_house_is_never_over_its_number_and_who_may_what(self):
        self.act("max", "most", [100]); self.act("dee", "people_in", [98]); self.assertEqual(self.raw("dee", "people_in", [3])["why"], "full"); self.act("dee", "people_in", [2]); self.assertEqual(self.raw("cleo", "sell", [self.v, "A", {"customer": "X", "key": "1"}])["why"], "not_allowed"); self.assertEqual(self.raw("dee", "off", [self.v])["why"], "not_allowed"); self.booked(); x = self.ok("cleo", "desk"); self.assertEqual((x["orders"][0]["customer"], x["orders"][0]["acct"]["paid"]), ("", 0)); self.assertNotIn("cu1", json.dumps(x))
    def test_a_picture_must_have_every_seat(self):
        b = {"name": "Hall", "kind": "event", "sections": [], "parts": [], "guests": []}; self.assertFalse(self.raw("max", "add_event", [{"name": "X", "at": T0 + H, "sections": SECS, "plan": b}])["ok"])
    def test_lynkassist_and_booking_for_work(self):
        ask = {"date": "2026-12-09", "guests": 2, "nights": 1, "needs": [], "now": self.t}; self.assertEqual([(x["name"], x["total"]) for x in self.p.bookings.find("event", ask)], [("Concert", 4000)]); self.assertEqual(self.p.bookings.find("cinema", ask), []); self.assertEqual([x["event"] for x in self.s.shelf(self.t)], [True]); o = self.booked(); self.assertEqual(self.p.booking_work._booking(o)["what"], "Concert")
    def test_a_restart_changes_nothing(self): self.booked(); self.hold("cu2"); before = json.dumps(self.ok("max", "desk"), sort_keys=True); self.s.live.clear(); self.assertEqual(json.dumps(self.ok("max", "desk"), sort_keys=True), before)
    def test_the_page_and_the_cloud_answer_alike(self):
        for f in ("shows_vectors", "shows_play_vectors"): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", f + ".py"), "--check"], capture_output=True, text=True).returncode, 0, f)


if __name__ == "__main__": unittest.main()
