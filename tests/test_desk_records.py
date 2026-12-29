"""What the desks of a hotel or a host keep together (services/desk_records.py), and what it changes for a customer (core/stay_rules.py). Every expected figure is worked by hand beside it."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from tests.test_bookings_cloud import Base, D, H, T0  # noqa: E402


class Records(Base):
    def setUp(self):
        super().setUp(); self.r = self.p.desk_records; self.p.shared.set_role(self.m, "cleo", "auditor", self.m); self.p.shared.set_role(self.m, "mia", "manager", self.m)
        self.inn = self.ok(self.m, "place", name="Inn", zone="Europe/Paris")["id"]; self.rooms = [self.ok(self.m, "unit", place=self.inn, name=f"R{i}", kind="room", fits=2)["id"] for i in range(3)]
        self.room = self.ok(self.m, "service", place=self.inn, name="Room", way="nights", kind="stay", price=10000, currency="EUR", more={"needs": [self.rooms]})["id"]
        self.stay = {"date": "2026-12-20", "nights": 2, "guests": 2}

    def write(self, by, c, i, data, v=0, app="hotel", who=None): return self.r.call(who or by, self.m, "write", {"app": app, "list": [{"c": c, "id": i, "v": v, "by": by, "data": data}]}, self.t)["done"][0]
    def good(self, *a, **k): x = self.write(*a, **k); self.assertTrue(x["ok"], x); return x["v"]
    def why(self, *a, **k): return self.write(*a, **k).get("why")
    def booked(self, cu="cu1", **ask): h = self.ok(cu, "hold", service=self.room, ask={**self.stay, **ask}); self.ok(cu, "book", booking=h["id"]); return h["id"]
    def tax(self): self.good("max", "taxes", self.inn, [{"id": "tx1", "name": "City tax", "how": "guest_night", "amount": 250, "from": "2026-01-01", "to": None, "free_under": 16, "most_nights": 7, "counts": "night"}])
    def item(self, key, b, amount=1500, n=2, **x): return {"key": key, "booking": b, "kind": "food", "name": "Breakfast", "n": n, "each": amount, "amount": n * amount, "t": T0, "by": "dee", "to": [{"who": "guest", "amount": n * amount}], **x}
    def pay(self, key, b, way="card", ref=None): return {"key": key, "booking": b, "who": "guest", "way": way, "amount": 1000, "t": T0, "by": "dee", "ref": ref}
    def home(self, **x): self.good("max", "homes", self.room, {"service": self.room, "owner": "hal", "manager": "max", "kind": "flat", "at": {"lat": 1, "lon": 2}, "street": "Rue A", "has": [], "limit": None, "licence": None, "hidden": None, "ends": None, **x}, app="homes")

    def test_a_customer_sees_the_towns_tax_in_the_first_price(self):
        self.tax(); q = self.ok("cu1", "hold", service=self.room, ask=self.stay)["quote"]; self.assertEqual(q["total"], 21000, "2 x 100.00 and 2 guests x 2 nights x 2.50")
        self.assertEqual(self.ok("cu2", "hold", service=self.room, ask={**self.stay, "young": [9]})["quote"]["total"], 20500, "a child of 9 pays no tax")

    def test_rooms_an_agent_holds_are_not_sold_to_others_until_they_go_back(self):
        self.good("max", "holds", "ag1", {"id": "ag1", "agent": "Sun Travel", "service": self.room, "rooms": 2, "from": "2026-12-15", "to": "2026-12-31", "release_days": 5}); self.booked()
        self.assertEqual(self.do("cu2", "hold", service=self.room, ask=self.stay)["why"], "full", "3 rooms, 1 sold, 2 held")
        self.assertEqual(self.do("cu2", "hold", service=self.room, ask={**self.stay, "agent": "Sun Travel"})["why"], "full", "nobody gets them by saying so")
        self.t = T0 + 8 * D; self.assertTrue(self.do("cu2", "hold", service=self.room, ask=self.stay)["ok"], "16 December: five days before the night of the 21st and the 20th they are free again")

    def test_a_home_that_was_reported_or_is_out_of_nights_takes_nobody(self):
        self.home(limit={"nights": 3, "per": "year"}); self.booked(); self.assertEqual(self.do("cu2", "hold", service=self.room, ask={**self.stay, "date": "2026-12-26"})["why"], "night_limit", "2 of 3 nights are used")
        h = {**self.r.all(self.m, "homes", "homes")[self.room]}; v = self.r.call("dee", self.m, "read", {"app": "homes"}, self.t)["rows"][0]["v"]
        self.assertEqual(self.why("dee", "homes", self.room, {**h, "limit": None}, v, app="homes"), "not_allowed"); v = self.good("dee", "homes", self.room, {**h, "hidden": "report"}, v, app="homes"); self.assertEqual(self.do("cu3", "hold", service=self.room, ask={**self.stay, "nights": 1, "date": "2026-12-28"})["why"], "not_open")
        self.assertEqual(self.why("dee", "homes", self.room, {**h, "hidden": None}, v, app="homes"), "not_allowed", "who hid it at the desk does not bring it back"); self.good("max", "homes", self.room, {**h, "hidden": None}, v, app="homes")

    def test_a_month_has_its_own_price(self):
        self.home(); self.good("max", "long", self.room, {"week_bp": 1000, "month_bp": 2500}, app="homes"); self.assertEqual(self.ok("cu1", "hold", service=self.room, ask={**self.stay, "nights": 7})["quote"]["total"], 63000, "7 x 100.00 less 10%")
        self.assertEqual(self.ok("cu2", "hold", service=self.room, ask={**self.stay, "nights": 28})["quote"]["total"], 210000, "28 x 100.00 less 25%")

    def test_a_record_somebody_else_changed_is_never_written_over(self):
        b = self.booked(); v = self.good("dee", "items", "k1", self.item("k1", b)); self.assertEqual(self.good("dee", "items", "k1", self.item("k1", b)), v, "the same twice is one")
        x = self.write("max", "items", "k1", self.item("k1", b, 900)); self.assertEqual((x["why"], x["data"]["amount"], x["v"]), ("changed", 3000, v)); self.assertGreater(self.good("max", "items", "k1", self.item("k1", b, 900), v), v)

    def test_a_page_never_says_that_a_provider_paid(self):
        b = self.booked(); self.assertEqual(self.why("dee", "paid", "p1", self.pay("p1", b, ref="pay_9")), "provider"); v = self.good("dee", "paid", "p1", self.pay("p1", b)); self.good("dee", "paid", "p2", self.pay("p2", b, "cash", "p2"))
        self.assertTrue(self.r.provider(self.m, "hotel", "paid", "p1", "pay_1")["ok"]); self.assertTrue(self.r.provider(self.m, "hotel", "paid", "p1", "pay_1")["ok"]); self.assertEqual(self.r.provider(self.m, "hotel", "paid", "p1", "pay_2")["why"], "paid_already")
        v = max(r["v"] for r in self.r.call("dee", self.m, "read", {"app": "hotel"}, self.t)["rows"] if r["id"] == "p1"); self.assertEqual(self.why("max", "paid", "p1", None, v), "paid"); self.assertEqual(self.why("max", "paid", "p1", self.pay("p1", b), v), "paid")
        plan = {"booking": b, "parts": [{"due": 1, "amount": 5, "ref": None, "t": None}, {"due": 2, "amount": 5, "ref": None, "t": None}], "grace_days": 1, "late_fee": 0, "fees": []}; self.good("dee", "plans", b, plan); self.assertTrue(self.r.provider(self.m, "hotel", "plans", b, "pay_3", 1)["ok"]); self.assertEqual(self.r.all(self.m, "hotel", "plans")[b]["parts"][1]["ref"], "pay_3")

    def test_a_guests_bill_reaches_the_books_once(self):
        """Two nights at 100.00, the town's tax 10.00 and breakfast 30.00: 240.00, paid 40.00 in cash and 200.00 by card. The house earns 230.00 and owes the town 10.00."""
        def books():
            tb = {}
            for e in self.p.c.store.of(self.m, "journal.posted"):
                for acct, dr, cr in e["payload"]["lines"]:
                    tb[acct] = tb.get(acct, 0) + dr - cr
            return {k: v for k, v in tb.items() if v}
        self.tax(); b = self.ok("cu1", "hold", service=self.room, ask=self.stay)["id"]; code = self.ok("cu1", "book", booking=b)["code"]; self.t = T0 + 12 * D + 7 * H; self.assertEqual(self.do("dee", "door", code=code, place=self.inn)["answer"], "ok")
        self.good("dee", "items", "q0", self.item("q0", b, 10000, 2, kind="room")); self.good("dee", "items", "q1", self.item("q1", b, 250, 4, kind="tax")); self.good("dee", "items", "k1", self.item("k1", b))
        cash = {**self.pay("p1", b, "cash", "p1"), "amount": 4000}; v = self.good("dee", "paid", "p1", cash); self.assertEqual(books(), {"1000": 4000, "4000": -4000}); self.good("dee", "paid", "p2", {**self.pay("p2", b), "amount": 20000}); self.assertEqual(books(), {"1000": 4000, "4000": -4000}, "the card has not answered yet")
        for _ in range(2): self.assertTrue(self.r.provider(self.m, "hotel", "paid", "p2", "pay_1")["ok"])
        want = {"1000": 4000, "1010": 20000, "4000": -23000, "2100": -1000}; self.assertEqual(books(), want); self.good("dee", "paid", "p1", cash, v); self.assertEqual(books(), want); self.assertEqual(self.why("dee", "paid", "p1", {**cash, "amount": 100}, v), "paid", "a payment is never changed afterwards")

    def test_who_may_and_who_must_be_somebody_else(self):
        b = self.booked(); pic = {"print": "a", "t": 1}; c = {"id": "dm1", "booking": b, "amount": 5000, "before": pic, "after": {"print": "b", "t": 2}, "by": "max", "t": T0, "state": "asked", "settled": None, "taken": 0}
        self.assertEqual(self.why("dee", "taxes", self.inn, []), "not_allowed"); self.assertEqual(self.r.call("cu1", self.m, "read", {"app": "hotel"}, self.t)["why"], "not_allowed"); self.good("max", "claims", "dm1", c); self.assertEqual(self.why("max", "claims", "dm1", {**c, "state": "accepted", "taken": 5000}, 1), "guest"); self.assertTrue(self.do("cu1", "answer_ask", booking=b, kind="damage", id="dm1", how="no")["ok"]); c["state"] = "disputed"; v = self.r.call("max", self.m, "read", {"app": "hotel"}, self.t)["rows"][-1]["v"]; won = {**c, "state": "taken", "taken": 5000}
        self.assertEqual(self.why("dee", "claims", "dm1", {**won, "settled": "dee"}, v), "not_allowed"); self.assertEqual(self.why("max", "claims", "dm1", {**won, "settled": "max"}, v), "someone_else"); self.assertEqual(self.why("dee", "claims", "dm1", {**won, "settled": "mia"}, v), "not_allowed", "nobody signs with another's name"); self.good("mia", "claims", "dm1", {**won, "settled": "mia"}, v)
        n = self.rooms[0]; v = self.good("cleo", "rooms", n, {"unit": n, "state": "clean", "by": "cleo", "t": 1}); self.assertEqual(self.why("cleo", "rooms", n, {"unit": n, "state": "checked", "by": "cleo", "t": 2}, v), "someone_else"); self.good("dee", "rooms", n, {"unit": n, "state": "checked", "by": "dee", "t": 2}, v)
        p = {"id": "po1", "owner": "hal", "to": "acct", "by": "max", "t": 1, "state": "waits_for_host"}; v = self.good("max", "payouts", "po1", p, app="homes"); self.assertEqual(self.why("max", "payouts", "po1", {**p, "state": "agreed"}, v, app="homes"), "not_allowed", "only the host's own yes")

    def test_only_the_guest_answers_about_a_damage_or_an_outage(self):
        b = self.booked(); sent = []; real = self.p.notifier.notify; self.p.notifier.notify = lambda k, who, *x, **y: (sent.append((k, who)), real(k, who, *x, **y))[1]; pic = {"print": "a", "t": 1}; c = {"id": "dm1", "booking": b, "amount": 5000, "before": pic, "after": {"print": "b", "t": 2}, "by": "dee", "t": T0, "state": "asked", "settled": None, "taken": 0}; v = self.good("dee", "claims", "dm1", c); self.assertIn(("booking_asks_you", "cu1"), sent)
        self.assertEqual(self.why("dee", "claims", "dm1", {**c, "state": "accepted", "taken": 5000}, v), "guest", "no desk answers for a guest"); q = self.ok("cu1", "mine")["asks"][0]; self.assertEqual((q["kind"], q["amount"], q["state"]), ("damage", 5000, "asked")); self.assertEqual(self.ok("cu2", "mine")["asks"], []); a = {"booking": b, "kind": "damage", "id": "dm1"}
        self.assertFalse(self.do("cu2", "answer_ask", **a, how="yes")["ok"]); self.ok("cu1", "answer_ask", **a, how="yes"); self.assertEqual(self.do("cu1", "answer_ask", **a, how="no")["why"], "already"); self.assertEqual((self.r.all(self.m, "hotel", "claims")["dm1"]["state"], self.r.all(self.m, "hotel", "claims")["dm1"]["taken"]), ("accepted", 5000))
        o = {"id": "out1", "what": "water", "from": T0, "to": T0 + D, "rows": [{"booking": b, "back": 1500, "here": False, "answer": None}]}; v = self.good("dee", "outages", "out1", o, app="homes"); self.assertEqual(self.why("dee", "outages", "out1", {**o, "rows": [{**o["rows"][0], "answer": "stay"}]}, v, app="homes"), "guest"); was = self.ok("cu1", "mine")["bookings"][0]["quote"]["total"]
        self.ok("cu1", "answer_ask", booking=b, kind="outage", id="out1", how="stay"); x = self.ok("cu1", "mine"); self.assertEqual(x["bookings"][0]["quote"]["total"], was - 1500); self.assertEqual(x["asks"][-1]["state"], "stay"); self.assertEqual(self.do("cu1", "answer_ask", booking=b, kind="outage", id="out1", how="stay")["why"], "already")

    def test_a_stays_deposit_pays_an_accepted_damage_and_goes_back_by_itself(self):
        P = self.p.deposits; self.assertEqual(self.do("dee", "deposit_rule", service=self.room, amount=20000)["why"], "not_allowed"); early = self.booked("cu5"); self.ok("max", "deposit_rule", service=self.room, amount=20000); self.assertEqual(self.ok("cu1", "look")["more"]["deposits"], {self.room: 20000}); self.assertFalse(self.do("cu5", "deposit_ask", booking=early)["ok"], "nobody told them when they booked")
        b = self.booked(); self.ok("max", "deposit_rule", service=self.room, amount=90000); r = self.ok("cu1", "deposit_ask", booking=b); self.assertEqual(r["amount"], 20000, "what the guest saw when they booked"); h = P.opened(r["hold"])["id"]; self.assertFalse(P.answer(h, "held", now=self.t)["ok"], "no reference, no deposit"); P.answer(h, "held", "bank_1", self.t); self.assertEqual(self.r.all(self.m, "homes", "deposits")[b]["amount"], 20000)
        pic = {"print": "a", "t": 1}; c = {"id": "dm9", "booking": b, "amount": 5000, "before": pic, "after": {"print": "b", "t": 2}, "by": "dee", "t": T0, "state": "asked", "settled": None, "taken": 0}; self.good("dee", "claims", "dm9", c); self.t = T0 + 90 * D; P.tick(self.t); self.assertEqual(P.shown(self.m, b)["state"], "held", "a question is still open"); self.ok("cu1", "answer_ask", booking=b, kind="damage", id="dm9", how="yes"); self.assertEqual(P.shown(self.m, b)["state"], "taking")
        P.answer(h, "taken", "bank_2", self.t); self.assertEqual(P.shown(self.m, b), {"amount": 20000, "state": "taken", "taken": 5000}); paid = self.r.all(self.m, "hotel", "paid"); self.assertEqual([(x["amount"], x["ref"]) for x in paid.values()], [(5000, "bank_2")]); self.assertNotIn(b, self.r.all(self.m, "homes", "deposits"))

    def test_a_family_checks_its_share_by_basic_phone_and_never_hears_of_another(self):
        from core import channels as C, village as W
        for i, (n, ph) in enumerate((("Uwase", "+250788000001"), ("Mutoni", "+250788000002"))): self.good("max", "families", f"vf{i}", {"name": n, "phone": ph}, app="homes")
        self.assertEqual(self.why("dee", "fund", "village", {"night": 1, "meal": 1, "fund_bp": 0}, app="homes"), "not_allowed"); self.good("max", "fund", "village", {"night": 1433, "meal": 377, "fund_bp": 1250}, app="homes")
        for i, (f, d, n, k) in enumerate((("vf0", "2026-12-02", 5, 0), ("vf0", "2026-12-05", 0, 3), ("vf1", "2026-12-05", 2, 2), ("vf0", "2026-11-30", 1, 0))): self.good("dee", "works", f"vw{i}", {"id": f"vw{i}", "family": f, "day": d, "nights": n, "meals": k}, app="homes")
        V = self.p.village; x = V.look(self.m, "+250 788 000 001", self.t); self.assertIsNone(V.look(self.m, "+250788000009", self.t)); self.assertIsNone(V.look(self.m, "", self.t)); self.assertNotIn("Mutoni", json.dumps(x))
        # Uwase 82.96 less an eighth is 72.59; Mutoni 2 x 14.33 + 2 x 3.77 = 36.20, less an eighth 31.67; the fund has the rest of 119.16
        self.assertEqual(x["months"][0], {"month": "2026-12", "income": 11916, "fund": 11916 - 7259 - 3167, "nights": 5, "meals": 3, "amount": 7259}); self.assertEqual((x["months"][1]["month"], x["months"][1]["amount"]), ("2026-11", 1253))
        self.assertEqual(sum(f["amount"] for f in W.month({"a": {}}, [], None, "2026-12")["families"]), 0); st, ends, act = C.share_step(C.share_start(), "2", x); self.assertEqual((ends, act), (True, {"doubt": 0}))
        [self.assertTrue(V.doubt(self.m, "+250788000001", "2026-12", self.t)["ok"]) for _ in "ab"]; self.assertFalse(V.doubt(self.m, "+250788000001", "2020-01", self.t)["ok"]); q = self.r.all(self.m, "homes", "doubts"); self.assertEqual(len(q), 1); (k, d), = q.items(); v = self.r.t.get(f"{self.m}|homes|doubts|{k}")["v"]
        self.assertEqual(self.why("dee", "doubts", k, {**d, "state": "settled", "by": "max"}, v, app="homes"), "not_allowed", "only in one's own name"); self.good("dee", "doubts", k, {**d, "state": "settled", "by": "dee"}, v, app="homes")

    def test_a_guests_phone_opens_only_the_own_room_and_only_while_they_stay(self):
        K = self.p.room_keys; asked = []; K.system.open = lambda i, lock: asked.append((i, lock)) or {"ok": True}; b = self.booked(); mine = lambda: next(x for x in self.ok("cu1", "mine")["bookings"] if x["id"] == b); u = mine()["units"][0]; other = next(x for x in self.rooms if x != u); go = lambda who="cu1", unit=u: self.do(who, "open_room", booking=b, unit=unit)
        self.assertEqual(self.do("dee", "room_lock", unit=u, lock="L-1")["why"], "not_allowed"); self.ok("max", "room_lock", unit=u, lock=" L-1 "); self.assertEqual(self.do("max", "room_lock", unit=other, lock="L-1")["why"], "taken", "one lock opens one room"); self.ok("max", "room_lock", unit=other, lock="L-2"); self.assertEqual(go()["why"], "state", "not before checking in")
        self.t = mine()["from"]; self.ok("cu1", "self_in", booking=b); K.ready = lambda m: False; self.assertEqual(mine()["rooms"][0]["key"], "soon"); self.assertEqual(go()["why"], "soon", "no partner is signed here"); K.ready = lambda m: True; self.assertEqual(mine()["rooms"][0]["key"], "ready")
        self.assertEqual(go("dee")["why"], "not_allowed", "a desk opens no door from afar"); self.assertEqual(go(unit=other)["why"], "state", "another room"); self.assertTrue(go()["ok"]); self.assertTrue(go()["ok"]); self.assertEqual([x[1] for x in asked], ["L-1"], "tapped twice, asked once"); self.assertEqual(mine()["rooms"][0]["key"], "asked", "only the lock says that it is open")
        K.answer(asked[0][0], True); K.answer(asked[0][0], False); self.assertEqual(mine()["rooms"][0]["key"], "open"); go(); K.answer(asked[1][0], False); go(); self.assertEqual(go()["ok"], True); K.answer(asked[2][0], False); self.assertEqual(go()["why"], "too_many")
        self.t += 61; go(); self.t += 60; self.assertEqual(mine()["rooms"][0]["key"], "no", "no answer after a minute is no"); self.assertEqual(self.do("cu1", "key_stop", booking=b, on=False)["why"], "not_allowed"); self.ok("dee", "key_stop", booking=b, on=True); self.assertEqual(go()["why"], "stopped"); self.assertEqual(self.ok("dee", "desk")["plus"]["stops"], [b]); self.ok("dee", "key_stop", booking=b, on=False); self.assertTrue(go()["ok"])
        self.assertEqual(len(K.used(self.m, b)), 5); self.assertNotIn("L-1", json.dumps(mine())); self.t = mine()["to"]; self.assertEqual(go()["why"], "state", "the stay is over"); K.tick(self.t + 31 * D); self.assertEqual(K.used(self.m, b), []); self.assertFalse(any("L-1" in json.dumps(e, default=str) for e in self.p.c.store.since(self.m, 0)))

    def test_a_guest_and_the_business_write_to_each_other_about_one_booking(self):
        T = self.p.booking_talk; b = self.booked(); talk = lambda: next(x for x in self.ok("cu1", "mine")["bookings"] if x["id"] == b)["talk"]; desk = lambda: self.ok("dee", "desk")["plus"]["talks"].get(b); say = lambda who, words, key, **a: self.do(who, "talk", booking=b, words=words, key=key, **a); self.assertEqual(talk(), {"list": [], "new": 0, "open": True}); self.assertIsNone(desk())
        [self.assertTrue(say("cu1", " May we come at ten? ", "k1")["ok"]) for _ in "ab"]; self.assertEqual([(x["from"], x["words"]) for x in desk()["list"]], [("guest", "May we come at ten?")], "sent twice, one message"); self.assertEqual(desk()["new"], 1); self.assertFalse(say("cu2", "hello", "k2")["ok"], "another person's booking"); self.assertFalse(say("dee", "hello", "k2")["ok"], "a desk writes only through its own acts"); self.assertEqual(say("cu1", "  ", "k3")["why"], "name")
        act = lambda op, k, **a: self.ok("dee", "acts", list=[{"key": k, "t": self.t, "by": "dee", "op": op, "a": {"id": b, **a}}])["done"][0]; self.t += 60; self.assertTrue(act("talk", "d1", words="Yes, the room is ready.", key="w1")["ok"]); self.assertEqual((talk()["new"], desk()["new"], [x["from"] for x in talk()["list"]]), (1, 0, ["guest", "desk"])); self.assertNotIn("dee", json.dumps(talk())); self.ok("cu1", "talk_read", booking=b); self.assertEqual(talk()["new"], 0)
        say("cu1", "My card is 4111 1111 1111 1111 and mein Kennwort 4821", "k4", lang="de"); self.assertNotIn("4111 1111", json.dumps(desk())); self.assertNotIn("4821", json.dumps(desk())); self.assertFalse(any("come at ten" in json.dumps(e, default=str) for e in self.p.c.store.since(self.m, 0)), "no event carries the words")
        [say("cu1", str(i), f"n{i}") for i in range(40)]; self.assertEqual(say("cu1", "more", "nn")["why"], "too_many"); end = next(x for x in self.ok("cu1", "mine")["bookings"] if x["id"] == b)["to"]; self.t = end + 31 * D; self.assertEqual(say("cu1", "late", "k9")["why"], "state"); self.assertFalse(talk()["open"]); refs = [y["words"] for y in T._of(self.m, b)["l"]]; T.tick(end + 91 * D); self.assertIsNone(desk()); self.assertTrue(all(self.p.vault.get(r) is None for r in refs), "the words are gone")

    def test_only_who_checked_in_hears_the_way_to_the_room(self):
        b = self.booked(); self.assertEqual(self.do("dee", "room_way", unit=self.rooms[0], way="x")["why"], "not_allowed"); self.assertEqual(self.do("max", "room_way", unit="nope", way="x")["why"], "not_allowed"); [self.ok("max", "room_way", unit=u, way=f"  Lift,   floor 2, door {i} ") for i, u in enumerate(self.rooms)]
        mine = lambda: next(x for x in self.ok("cu1", "mine")["bookings"] if x["id"] == b); self.assertEqual(mine()["rooms"], []); self.assertNotIn("floor 2", json.dumps(self.ok("cu9", "look"))); at = self.rooms.index(mine()["units"][0])
        self.t = mine()["from"]; self.ok("cu1", "self_in", booking=b); self.assertEqual(mine()["rooms"], [{"name": f"R{at}", "way": f"Lift, floor 2, door {at}", "id": self.rooms[at], "key": ""}]); self.ok("max", "room_way", unit=self.rooms[at], way=" "); self.assertEqual(mine()["rooms"][0]["way"], "")

    def test_who_cleans_sees_the_rooms_and_never_a_bill(self):
        b = self.booked(); self.good("dee", "items", "k1", self.item("k1", b)); self.good("dee", "rooms", self.rooms[0], {"unit": self.rooms[0], "state": "dirty", "by": "dee", "t": 1})
        self.assertEqual([r["c"] for r in self.r.call("cleo", self.m, "read", {"app": "hotel"}, self.t)["rows"]], ["rooms"]); self.assertEqual(self.why("cleo", "items", "k2", self.item("k2", b)), "not_allowed")

    def test_broken_figures_and_strangers_bookings_are_refused(self):
        b = self.booked(); self.assertEqual(self.why("dee", "items", "k1", self.item("k1", b, 15.5)), "none"); self.assertEqual(self.why("dee", "items", "k1", {**self.item("k1", b), "amount": 1}), "parts"); self.assertEqual(self.why("dee", "items", "k1", self.item("other", b)), "none"); self.assertEqual(self.why("dee", "items", "k1", self.item("k1", "0192f0c1-0000-4000-8000-000000000009")), "no_booking")
        self.assertEqual(self.why("dee", "nothing", "k1", {}), "none"); self.assertEqual(self.r.call("dee", self.m, "write", {"app": "hotel"}, self.t)["why"], "none")

    def test_a_desk_gets_what_is_new_and_nothing_of_stays_long_gone(self):
        b = self.booked(); v = self.good("dee", "items", "k1", self.item("k1", b)); r = self.r.call("dee", self.m, "read", {"app": "hotel", "since": v}, self.t); self.assertEqual((r["n"], r["rows"]), (v, [])); self.good("dee", "items", "k1", None, v)
        self.assertEqual(self.r.call("dee", self.m, "read", {"app": "hotel", "since": v}, self.t)["rows"][0]["data"], None); self.good("dee", "items", "k3", self.item("k3", b)); self.t = T0 + 60 * D; self.assertEqual([x["id"] for x in self.r.call("dee", self.m, "read", {"app": "hotel"}, self.t)["rows"]], ["k1"])
        a, c = (self.r.call("dee", self.m, "desk", {"app": "hotel", "device": d}, self.t)["desk"] for d in ("one", "two")); self.assertNotEqual(a, c); self.assertEqual(self.r.call("max", self.m, "desk", {"app": "homes", "device": "one"}, self.t)["desk"], a)

    def test_no_name_leaves_the_vault(self):
        b = self.booked(); self.good("dee", "groups", "gr1", {"id": "gr1", "name": "Acme", "company": "Acme", "bookings": [b], "names": {"$map": [[b, "Ada Eze"]]}, "route": {}, "changes": 0}); db = self.p.c.store.db
        self.assertNotIn("Ada Eze", json.dumps([r[0] for r in db.execute("select v from imp_dr_records")])); self.assertNotIn("Ada Eze", json.dumps(self.p.c.store.since(self.m, 0), default=str)); self.assertIn("Ada Eze", json.dumps(self.r.all(self.m, "hotel", "groups")))

    def test_a_restaurants_guests_and_what_they_may_not_eat_stay_in_the_vault(self):
        g = lambda **x: {"key": "gp1", "name": "Ada Eze", "day": "2026-12-08", "n": 3, "sit": ["1"], "allergy": {"what": "nuts", "read": x}}; self.good("dee", "parties", "gp1", g(), app="visits"); self.good("dee", "parties", "gp1", g(kitchen="dee"), app="visits", v=1)
        for w in ("Ada", "nuts"): self.assertNotIn(w, json.dumps([list(r) for r in self.p.c.store.db.execute("select * from imp_dr_records")], default=str)); self.assertNotIn(w, json.dumps(self.p.c.store.since(self.m, 0), default=str))
        self.assertEqual(self.write("dee", "parties", "gp2", {**g(), "key": "gp2", "day": "soon"}, app="visits")["why"], "none"); self.good("dee", "parties", "gp2", {**g(), "key": "gp2"}, app="visits"); left = lambda: len(self.r.all(self.m, "visits", "parties")); self.r.tick(T0 + 2 * 86400); self.assertEqual(left(), 2); self.r.tick(T0 + 5 * 86400); self.assertEqual(left(), 0, "two days after the visit nobody keeps it")
        self.good("dee", "parties", "gp1", g(), app="visits", v=4); self.good("dee", "parties", "gp1", None, app="visits", v=6); self.assertNotIn("nuts", json.dumps([list(r) for r in self.p.c.store.db.execute("select * from pii_vault")]), "deleted at the desk is deleted in the vault, older versions too")
        self.assertEqual(self.write("dee", "teachers", "tc1", {"key": "tc1", "id": "Kofi", "kinds": ["yoga"], "most": 3}, app="visits")["why"], "not_allowed", "who may teach is a manager's")

    def test_the_page_and_the_cloud_still_agree(self):
        for f in ("stay_rules_vectors", "desk_records_vectors", "desk_records_register"): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", f + ".py"), "--check"], capture_output=True, text=True).returncode, 0, f)


if __name__ == "__main__": unittest.main()
