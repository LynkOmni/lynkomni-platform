"""The full page of flights in the cloud (services/flight_trips.py on core/flights.py): Johnny's tasks FLC-01 to FLC-12 on a sample supplier. Expected figures are worked by hand beside them. Names,
airlines, prices and people are invented.

One way out 200.00 + 40.00 tax, back 180.00 + 35.00: 455.00 for an adult; the fee is 5.00, so 460.00. Cancelling costs 50.00, changing 50.00 for each person."""
import json
import unittest

from tests.test_johnny_fly_cloud import BACK, DAY, OUT, T0, offer, part
from services.platform import Platform

SEATS = {"across": 6, "walks": [3], "rows": [{"from": 1, "to": 3, "price": 3000, "kind": "front"}, {"from": 4, "to": 30, "price": 1000, "kind": "usual"}], "taken": ["4A"]}
FULL = {"adds": [{"kind": "bag", "price": 2500}, {"kind": "meal", "price": 900}], "covers": [{"kind": "cancel", "price": 1500, "most": 100_000, "insurer": "Sample Cover"}]}
AMA, KOFI, BABY = ({"given": "Ama", "family": "Sample", "born": "1990-05-05"}, {"given": "Kofi", "family": "Sample", "born": "1988-02-01"}, {"given": "Esi", "family": "Sample", "born": "2026-03-01"})
PASS = {"no": "ab 123-4567", "from": "KE", "until": "2030-01-01"}


class Page(unittest.TestCase):
    def setUp(self):
        s = self; s.p = Platform(); s.v, s.x = s.p.travel, s.p.flight_trips; s.offers = {"f1": offer(**FULL)}; s.t, s.n, s.asked = T0, 0, []
        s.v.offer = s.offers.get; s.v.fee = lambda o: 500; s.x.seats = lambda o, i, j: SEATS; s.x.fraud = lambda r: "approved"; s.x.ask = lambda what, trip, **k: s.asked.append((what, trip, k)); s.x.seek = lambda q: list(s.offers.values())
        s.x.code = lambda text, o, total: {"LESS30": {"off": 3000, "ref": "XA-30"}, "GIFT-1": {"card": "gc1", "left": 10_000, "until": T0 + 90 * DAY}}.get(text)
        s.x.loans = lambda total, currency: [{"id": "l3", "lender": "Sample Lender", "n": 3, "each": -(-total * 103 // 300), "total": -(-total * 103 // 300) * 3}]

    def raw(self, me, op, **a): return self.x.call(me, op, a, self.t)
    def ok(self, me, op, **a): r = self.raw(me, op, **a); self.assertTrue(r["ok"], r); return r
    def no(self, why, me, op, **a): self.assertEqual(self.raw(me, op, **a).get("why"), why)
    def start(self, who="ama", people=(AMA,), total=46_000, **a): self.n += 1; return self.ok(who, "start", key=a.pop("key", f"k{self.n}"), offer="f1", people=list(people), total=total, **a)["order"]["id"]
    def paid(self, i, who="ama"): r = self.ok(who, "pay", order=i); self.n += 1; self.assertTrue(self.x.paid(i, r["pay"], f"pay-{self.n}", now=self.t)); return r["pay"]
    def ticket(self, i): r = self.v._get(i); self.n += 1; self.assertEqual(self.x.ticketed(i, f"R{self.n}", [f"T{self.n}-{k}" for k in range(len(r["people"]))], now=self.t), "ticketed")
    def bought(self, who="ama", **a): i = self.start(who, **a); self.paid(i, who); self.ticket(i); return i
    def trip(self, i, who="ama"): return next(x for x in self.ok(who, "mine")["trips"] if x["order"]["id"] == i)

    def test_flc_01_the_page_names_things_and_the_cloud_makes_the_price(self):
        # 460.00 + seat 1B 30.00 out + a meal 9.00 + a bag back 25.00 + cover 15.00 = 539.00; the code takes 30.00 off: 509.00
        picks = [{"kind": "seat", "who": 0, "slice": 0, "leg": 0, "label": "1B", "amount": 1}, {"kind": "meal", "who": 0, "slice": 0, "leg": 0, "label": "vegan"}, {"kind": "bag", "who": 0, "slice": 1, "leg": 0}]
        a = {"key": "a", "offer": "f1", "people": [{**AMA, "pass": PASS}], "picks": picks, "covers": ["cancel"], "codes": ["LESS30"]}
        self.no("price_changed", "ama", "start", **a, total=50_000); self.no("seat_taken", "ama", "start", **{**a, "picks": [{**picks[0], "label": "4A"}]}, total=1); self.no("code", "ama", "start", **{**a, "codes": ["NO"]}, total=1); self.assertEqual(self.ok("ama", "mine")["trips"], [])
        r = self.ok("ama", "start", **a, total=50_900); i = r["order"]["id"]; self.assertEqual((r["order"]["price"]["total"], r["names"], r["papers"]), (50_900, ["Ama Sample"], [{"no": "567", "from": "KE", "until": "2030-01-01"}]))
        self.assertEqual(self.ok("ama", "start", **a, total=50_900)["order"]["id"], i, "the same press twice is one booking"); self.assertEqual(len(self.ok("ama", "mine")["trips"]), 1); self.no("none", "eve", "pay", order=i)
        self.assertEqual(self.paid(i), 50_900); self.assertEqual(self.asked[-1][0], "ticket"); self.assertEqual(self.trip(i)["order"]["state"], "ticketing"); self.ticket(i); self.assertEqual(self.trip(i)["order"]["state"], "ticketed")
        kept = json.dumps(self.v._get(i)); [self.assertNotIn(x, kept) for x in ("Ama", "AB1234567", "1990-05-05")]; events = json.dumps([e["payload"] for e in self.p.c.store.since(0)], default=str) if hasattr(self.p.c.store, "since") else ""; self.assertNotIn("Ama Sample", events)

    def test_flc_13_the_traveller_gets_the_ticket_when_somebody_else_booked(self):
        sent = []; real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, who, *a, **k: (sent.append((kid, who, k.get("contacts"))), real(kid, who, *a, **k))[1]; i = self.start(mail="kofi@example.com"); self.paid(i); self.ticket(i); l = [x for x in sent if x[0] == "document"]; self.assertEqual((len(l), l[0][2], self.p.vault.get(l[0][1])), (1, ("email",), "kofi@example.com")); self.assertEqual(self.trip(i)["mail"], "kofi@example.com")

    def test_flc_02_a_dearer_price_waits_for_the_yes_and_doubts_charge_nothing(self):
        i = self.start(); self.offers["f1"] = offer(**FULL, slices=[part([OUT], 23_000, 4_000), part([BACK], 18_000, 3_500)]); r = self.raw("ama", "pay", order=i); self.assertEqual((r["why"], r["order"]["state"], r["order"]["price"]["total"], r["order"]["next"]["total"]), ("price_changed", "asks_yes", 46_000, 49_000))
        self.no("none", "ama", "yes", order=i, total=46_000); self.ok("ama", "yes", order=i, total=49_000); self.assertEqual(self.paid(i), 49_000)
        self.x.fraud = lambda r: "check"; j = self.start(who="bo", total=49_000); self.no("prove", "bo", "pay", order=j); self.assertEqual(self.v.proved(j, True, self.t), "again"); self.no("declined", "bo", "pay", order=j); self.assertEqual(self.trip(j, "bo")["order"]["paid"], [])

    def test_flc_03_who_may_fly_and_what_a_passport_needs(self):
        two = [{**BABY, "family": f"S{k}"} for k in range(2)]; self.no("infants", "ama", "start", key="x", offer="f1", people=[AMA, *two], total=1); child = {**AMA, "born": "2020-01-01"}; self.no("alone_no", "ama", "start", key="x", offer="f1", people=[child], total=1); self.no("alone_infant", "ama", "start", key="x", offer="f1", people=[BABY], total=1)
        self.no("p:old", "ama", "start", key="x", offer="f1", people=[{**AMA, "pass": {**PASS, "until": "2027-02-19"}}], total=1); self.no("p:no", "ama", "start", key="x", offer="f1", people=[{**AMA, "pass": {**PASS, "no": "12"}}], total=1); self.no("born", "ama", "start", key="x", offer="f1", people=[{**AMA, "born": "2030-01-01"}], total=1)
        self.no("name", "ama", "start", key="x", offer="f1", people=[{**AMA, "family": " "}], total=1); self.no("gone", "ama", "start", key="x", offer="zz", people=[AMA], total=1); self.t = T0 + 9000; self.no("gone", "ama", "start", key="x", offer="f1", people=[AMA], total=46_000)

    def test_flc_04_a_shared_cost_is_whole_or_goes_back(self):
        # 460.00 for three: 153.34 + 153.33 + 153.33
        i = self.start(); r = self.ok("ama", "share", order=i, n=3); self.assertEqual([p["amount"] for p in r["order"]["parts"]], [15_334, 15_333, 15_333]); self.assertFalse(self.x.paid(i, 15_334, "a", "f1", self.t)); self.assertTrue(self.x.paid(i, 15_333, "a", "f1", self.t)); self.assertTrue(self.x.paid(i, 15_333, "a", "f1", self.t)); self.x.paid(i, 15_333, "b", "f2", self.t); self.assertEqual(self.trip(i)["order"]["state"], "held")
        self.assertEqual(self.ok("ama", "pay", order=i)["pay"], 15_334); self.x.paid(i, 15_334, "c", "me", self.t); self.assertEqual(self.trip(i)["order"]["state"], "ticketing")
        j = self.start(); self.ok("ama", "share", order=j, n=2); self.x.paid(j, 23_000, "d", "f1", self.t); self.t = T0 + 7300; self.x.tick(self.t); o = self.trip(j)["order"]; self.assertEqual((o["state"], o["owed"]["card"], o["why"]), ("refund_due", 23_000, "not_all_paid"))

    def test_flc_05_a_gift_pays_first_and_comes_back_as_a_gift(self):
        # The card pays 100.00, the bank card 360.00. After a day: 455.00 less 50.00 = 405.00 back, 5.00 fee kept; the card first: 360.00, then 45.00 to the gift card.
        i = self.start(codes=["GIFT-1"]); self.assertEqual(self.paid(i), 36_000); self.ticket(i); self.assertEqual(self.ok("ama", "mine")["credits"], []); self.t += 2 * DAY; c = self.ok("ama", "cost", order=i)["cost"]; self.assertEqual((c["back"], c["card"], c["credit"], c["kept"]), (40_500, 36_000, 4_500, 5_500))
        self.no("changed", "ama", "cancel", order=i, back=46_000); r = self.ok("ama", "cancel", order=i, back=40_500); self.assertEqual((r["order"]["state"], r["order"]["owed"]["card"], r["order"]["owed"]["credit"]), ("refund_due", 36_000, 4_500))
        with self.assertRaises(ValueError): self.x.refunded(i, 40_500, "z", "card", self.t)
        self.x.refunded(i, 36_000, "z1", "card", self.t); self.x.refunded(i, 4_500, "z2", "credit", self.t); self.x.refunded(i, 4_500, "z2", "credit", self.t); self.assertEqual(self.trip(i)["order"]["state"], "refunded"); self.assertEqual([c["left"] for c in self.ok("ama", "mine")["credits"]], [4_500])

    def test_flc_06_a_lender_decides_and_a_no_leaves_the_seat(self):
        i = self.start(); l = self.ok("ama", "lenders", total=46_000, currency="USD")["loans"][0]; self.no("not_now", "ama", "lend", order=i, plan="l3", yes=1); r = self.ok("ama", "lend", order=i, plan="l3", yes=l["total"]); self.assertEqual((r["order"]["state"], r["order"]["lender"]), ("paying", "Sample Lender"))
        self.assertTrue(self.x.lent(i, False, "q1", self.t)); x = self.trip(i); self.assertEqual((x["order"]["state"], x["told"]), ("held", "lender:Sample Lender")); self.ok("ama", "lend", order=i, plan="l3", yes=l["total"]); self.assertTrue(self.x.lent(i, True, "q2", self.t)); self.assertEqual(self.trip(i)["order"]["state"], "ticketing")

    def test_flc_07_more_and_another_date_on_a_ticket(self):
        i = self.bought(); r = self.ok("ama", "more", order=i, picks=[{"kind": "seat", "who": 0, "slice": 0, "leg": 0, "label": "5C"}, {"kind": "bag", "who": 0, "slice": 0, "leg": 0}]); self.assertEqual(r["order"]["later"]["ask"], 3_500); self.no("changed", "ama", "later_pay", order=i, ask=1)
        self.assertEqual(self.ok("ama", "later_pay", order=i, ask=3_500)["pay"], 3_500); self.x.paid(i, 3_500, "m1", now=self.t); self.assertEqual(self.trip(i)["order"]["later"]["state"], "sent"); self.x.later_answer(i, True, self.t); o = self.trip(i)["order"]; self.assertEqual((o["price"]["total"], len(o["adds"]), o["later"]["state"]), (49_500, 2, "done"))
        # A dearer seat costs only what it is dearer: 30.00 - 10.00. The airline says no: 20.00 is owed back and the ticket is as it was.
        self.assertEqual(self.ok("ama", "more", order=i, picks=[{"kind": "seat", "who": 0, "slice": 0, "leg": 0, "label": "1C"}])["order"]["later"]["ask"], 2_000); self.ok("ama", "later_pay", order=i, ask=2_000); self.x.paid(i, 2_000, "m2", now=self.t); self.x.later_answer(i, False, self.t); o = self.trip(i)["order"]
        self.assertEqual((o["price"]["total"], o["later"]["state"], o["adds"][0]["label"]), (49_500, "owed", "5C")); self.assertFalse(self.x.later_back(i, 1, self.t)); self.assertTrue(self.x.later_back(i, 2_000, self.t))
        # Two days later: 20.00 dearer out and the change fee of 50.00 = 70.00; the seat has to be chosen again.
        two = lambda x: {**x, "dep": x["dep"] + 2 * DAY, "arr": x["arr"] + 2 * DAY}; self.offers["f2"] = offer(**FULL, id="f2", slices=[part([two(OUT)], 22_000, 4_000), part([two(BACK)], 18_000, 3_500)]); self.assertEqual(self.ok("ama", "move", order=i, offer="f2")["order"]["later"]["ask"], 7_000); self.ok("ama", "later_drop", order=i); self.ok("ama", "move", order=i, offer="f2")
        self.ok("ama", "later_pay", order=i, ask=7_000); self.x.paid(i, 7_000, "m3", now=self.t); self.x.later_answer(i, True, self.t); o = self.trip(i)["order"]; self.assertEqual((o["price"]["total"], o["offer"]["id"], o["adds"][0]["label"], sum(x["amount"] for x in o["paid"])), (56_500, "f2", "", 56_500))
        self.assertEqual(sum(x["amount"] for x in o["price"]["lines"]), 56_500, "every line together is what was paid")

    def test_flc_08_a_cancelled_flight_another_one_or_the_money(self):
        l = [self.bought(w, people=(AMA, KOFI), total=91_500) for w in ("ama", "bo")]; self.v.flight_changed("XA", "204", OUT["dep"], None, [{"id": "XA210", "dep": OUT["dep"] + 7200, "arr": OUT["arr"] + 7200, "seats": 3}], self.t)
        x = self.ok("ama", "others", order=l[0], slice=0)["others"]; self.assertEqual([(y["id"], y["seats"], y["legs"][0]["dep"] - OUT["dep"]) for y in x], [("XA210", 3, 7200)]); self.no("not_now", "ama", "keep", order=l[0]); self.assertTrue(self.trip(l[0])["order"]["right"])
        self.ok("ama", "other", order=l[0], id="XA210"); self.assertEqual(self.trip(l[0])["asked"], "XA210"); self.no("gone", "bo", "other", order=l[1], id="XA210"); self.assertEqual(self.x.answered(l[0], True, self.t), "confirmed"); o = self.trip(l[0])["order"]; self.assertEqual((o["changes"], o["right"], o["offer"]["slices"][0]["legs"][0]["dep"]), ([], False, OUT["dep"] + 7200))
        self.t += 3 * DAY; c = self.ok("bo", "cost", order=l[1]); self.assertEqual((c["cost"]["back"], c["cost"]["free"], c["credit"]), (91_500, True, None)); self.assertEqual(self.ok("bo", "cancel", order=l[1], back=91_500)["order"]["owed"]["card"], 91_500)

    def test_flc_09_credit_instead_of_money(self):
        # 455.00 less the change fee 50.00 = 405.00 of credit is not more than 405.00 back; where cancelling costs 120.00 the money back is 335.00 and the credit is more.
        i = self.bought(); self.t += 2 * DAY; self.assertIsNone(self.ok("ama", "cost", order=i)["credit"]); self.offers["f1"] = offer(**FULL, terms={**offer()["terms"], "cancel_fee": 12_000}, hold=None, ends=self.t + 9000); j = self.bought(); self.t += 2 * DAY; c = self.ok("ama", "cost", order=j); self.assertEqual((c["cost"]["back"], c["credit"]["amount"], c["credit"]["airline"]), (33_500, 40_500, "XA"))
        self.no("changed", "ama", "keep_credit", order=j, amount=1); self.ok("ama", "keep_credit", order=j, amount=40_500); self.no("not_now", "ama", "keep_credit", order=j, amount=40_500); self.offers["f1"] = offer(**FULL, hold=None, ends=self.t + 9000); k = self.start(use=["airline"]); self.assertEqual(self.paid(k), 5_500)

    def test_flc_10_help_a_name_two_bookings_and_check_in(self):
        i = self.bought(people=(AMA, KOFI), total=91_500); a, b = self.trip(i)["order"]["people"]; self.ok("ama", "name", order=i, who=a, given="Amma", family="Sample"); self.no("name", "ama", "name", order=i, who=b, given="Yaw", family="Other"); self.no("not_now", "ama", "name", order=i, who=b, given="Koffi", family="Sample"); self.assertEqual(self.trip(i)["names"][0], "Ama Sample")
        self.x.answered(i, True, self.t); x = self.trip(i); self.assertEqual((x["names"], x["asked"]), (["Amma Sample", "Kofi Sample"], None)); a, b = x["order"]["people"]; self.assertEqual({t["who"] for t in x["order"]["tickets"]}, {a, b})
        # Kofi leaves: 455.00 are his, 460.00 with the fee stay.
        self.ok("ama", "split", order=i, who=[b]); self.x.answered(i, True, self.t); l = {tuple(x["names"]): x["order"]["price"]["total"] for x in self.ok("ama", "mine")["trips"]}; self.assertEqual(l, {("Amma Sample",): 46_000, ("Kofi Sample",): 45_500})
        self.ok("ama", "help", order=i, who=self.trip(i)["order"]["people"][0], kind="wheelchair"); w = self.v._get(i)["people"][0]; self.x.help_answer(i, w, "wheelchair", 0, 0, True, self.t); self.x.help_answer(i, w, "wheelchair", 1, 0, False, self.t); self.assertEqual([h["state"] for h in self.trip(i)["helps"]], ["confirmed", "failed"])
        self.no("not_now", "ama", "check_in", order=i); self.t = OUT["dep"] - 7200; self.no("p:no", "ama", "check_in", order=i); self.ok("ama", "passport", order=i, who=self.trip(i)["order"]["people"][0], **PASS); self.ok("ama", "check_in", order=i); self.x.answered(i, True, self.t); self.assertEqual(self.trip(i)["boarded"], [0]); self.no("not_now", "ama", "check_in", order=i)

    def test_flc_11_a_group_at_one_price(self):
        # 12 people at 410.01: 4,920.12. Each of the two ways: 205.01 and 205.00.
        self.no("people", "ama", "group", **{"from": "NBO", "to": "DLA", "out": "2027-02-10", "back": "", "n": 9}); g = self.ok("ama", "group", **{"from": "NBO", "to": "DLA", "out": "2027-02-10", "back": "2027-02-20", "n": 12})["groups"][0]; key = self.asked[-1][1]; self.assertTrue(self.x.group_answer(key, {"each": 41_001, "until": T0 + 3 * DAY, "names_by": T0 + 30 * DAY, "offer": offer()}, self.t))
        self.no("not_now", "ama", "group_yes", id=g["id"], total=1); self.ok("ama", "group_yes", id=g["id"], total=492_012); l = [f"Person{chr(65 + k)} Sample" for k in range(12)]; self.no("names", "ama", "group_names", id=g["id"], names=l[:-1] + ["One"]); self.t += 20 * DAY; r = self.ok("ama", "group_names", id=g["id"], names=l)
        self.assertEqual((r["order"]["price"]["total"], r["names"][11]), (492_012, "PersonL Sample")); self.assertEqual(self.paid(r["order"]["id"]), 492_012); self.no("not_now", "ama", "group_names", id=g["id"], names=l)

    def test_flc_12_a_followed_price_and_saved_people(self):
        self.ok("ama", "follow", **{"from": "NBO", "to": "DLA", "out": "2027-02-10", "back": "2027-02-20", "under": 45_000, "currency": "USD"}); bell = lambda: sum(1 for b in self.p.notifier.bell("ama", now=self.t)["new"]); self.t += 3601; self.x.tick(self.t); self.assertEqual(bell(), 0); self.offers["f1"] = offer(slices=[part([OUT], 18_000, 4_000), part([BACK], 18_000, 3_500)])
        self.t += 60; self.x.tick(self.t); self.assertEqual(bell(), 0, "once an hour"); self.t += 3600; self.x.tick(self.t); self.t += 3700; self.x.tick(self.t); self.assertEqual(bell(), 1); a = self.ok("ama", "mine")["alerts"][0]; self.assertEqual(a["told"], 44_000); self.assertEqual(self.ok("ama", "unfollow", id=a["id"])["alerts"], [])
        self.ok("ama", "save", given="Ama", family="Sample", born="1990-05-05", sex="f", nat="KE", ff=""); r = self.ok("ama", "save", given="Ama", family="Sample", born="1990-05-05", sex="f", nat="GH", ff="")["saved"]; self.assertEqual([x["nat"] for x in r], ["GH"]); self.assertEqual(self.ok("bo", "mine")["saved"], []); self.x.forget("ama"); self.assertEqual(self.ok("ama", "mine")["saved"], [])


if __name__ == "__main__":
    unittest.main()
