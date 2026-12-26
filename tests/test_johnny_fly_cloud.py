"""Johnny's flight tasks in the cloud (LynkBooking section 8; blueprint 64.12.7 and the 510 tasks) on a sample supplier. Every expected
figure is worked by hand in the comment beside it. Names, airlines, prices and people are invented."""
import unittest
from uuid import uuid4

from core import travel as K
from services import tracking as T
from services.platform import Platform

at = T.epoch
T0, DAY = at("2026-12-01T09:00:00Z"), 86400
A = {"NBO": {"code": "NBO", "zone": "Africa/Nairobi", "country": "KE"}, "DLA": {"code": "DLA", "zone": "Africa/Douala", "country": "CM"}, "LHR": {"code": "LHR", "zone": "Europe/London", "country": "GB"}}


def leg(number, a, b, dep, arr, airline="XA"): return {"airline": airline, "number": number, "from": A[a], "to": A[b], "dep": at(dep), "arr": at(arr)}
def part(legs, base, tax): return {"legs": legs, "fare": {"adult": {"base": base, "tax": tax}, "child": {"base": base * 3 // 4, "tax": tax}, "infant": {"base": base // 10, "tax": 0}}}


OUT, BACK = leg("204", "NBO", "DLA", "2027-02-10T06:00:00Z", "2027-02-10T10:30:00Z"), leg("205", "DLA", "NBO", "2027-02-20T12:00:00Z", "2027-02-20T16:20:00Z")
TERMS = {"cancel": "fee", "cancel_fee": 5000, "change": "fee", "change_fee": 5000, "free_s": DAY, "moved_min": 180, "refund_days": 7, "back_order": "card_first"}


def offer(**x):
    return {"id": "f1", "supplier": "S1", "slices": [part([OUT], 20_000, 4_000), part([BACK], 18_000, 3_500)], "currency": "USD", "terms": TERMS, "bags": 1, "bag_price": 3000,
            "hold": {"until": T0 + 7200, "price_kept": False}, "ends": T0 + 9000, "card": True, "alone_age": None, **x}


class Cloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.v = self.p.travel; self.offers = {"f1": offer()}; self.v.offer = self.offers.get; self.v.fee = lambda o: 500; self.n = 0

    def ready_to_pay(self, person="p1", people=1, now=T0, **x):
        self.n += 1
        i = self.v.start(person, x.pop("offer_id", "f1"), [{"ref": f"vault:{person}-{k}", "born": "1990-05-05"} for k in range(people)], now=now, **x)
        self.assertEqual(self.v.fraud_answer(i, "approved", f"fr{self.n}", now), "approved"); return i

    def pay(self, i, person="p1", now=T0 + 60, how="card"):
        k = self.v.ask_payment(person, i, how, now)["key"]; self.v.payment_answer(i, k, True, f"prov-{i}", now + 1); return k

    def bought(self, person="p1", people=1, now=T0, **x):
        i = self.ready_to_pay(person, people, now, **x); self.pay(i, person, now + 60)
        self.assertEqual(self.v.airline_answer(i, f"R{i[-4:]}{self.n}", {w: f"T-{w}" for w in self.v.trip(person, i)["people"]}, now + 90), "ticketed"); return i

    def journal(self, m):
        out = {}
        for e in self.p.c.store.of(m, "journal.posted"):
            for c, d, k in e["payload"]["lines"]: out[c] = out.get(c, 0) + d - k
        return {c: v for c, v in out.items() if v}

    def business(self, currency="USD", country="US"):
        m = str(uuid4()); self.p.c.store.append(m, "server", "merchant.registered", {"country": country, "currency": currency, "channel": "web"}); return m

    def test_fly_14_300_passengers_on_one_cancelled_flight(self):
        # 100 groups of 3 = 300 people. The airline offers two flights: 150 and 60 seats, so 50 + 20 = 70 groups can fly and 30 groups cannot.
        ids = [(f"g{k}", self.bought(f"g{k}", 3)) for k in range(100)]; said = T0 + 40 * DAY
        opts = [{"id": "XA210", "dep": OUT["dep"] + 3 * 3600, "arr": OUT["arr"] + 3 * 3600, "seats": 150}, {"id": "XA212", "dep": OUT["dep"] + 9 * 3600, "arr": OUT["arr"] + 9 * 3600, "seats": 60}]
        self.assertEqual(len(self.v.flight_changed("XA", "204", OUT["dep"], None, opts, said)), 100)
        self.assertEqual(self.v.flight_changed("XA", "204", OUT["dep"], None, opts, said + 5), [])                       # said twice: nobody is told twice
        bell = lambda w: self.p.notifier.bell(w, now=said + 9); told = lambda w: sum(1 for b in bell(w)["new"] + bell(w)["earlier"] if b["at"] >= said)
        self.assertEqual({told(w) for w, _ in ids}, {1})                                                                 # every group hears it, once
        self.assertEqual([c["id"] for c in self.v.choices("g0", ids[0][1])], ["XA210", "XA212", "money_back"])             # nothing to keep: the flight is gone
        got = {"XA210": 0, "XA212": 0, "full": 0}
        for w, i in ids:
            for want in ("XA210", "XA212"):
                r = self.v.choose(w, i, want, said + 60)
                if r["ok"]: got[want] += 1; break
            else:
                got["full"] += 1; self.assertEqual([c["id"] for c in r["choices"]], ["money_back"])                       # never offered a seat that is not there
        self.assertEqual(got, {"XA210": 50, "XA212": 20, "full": 30})
        self.assertEqual(self.v.seat_answer(ids[0][1], True, said + 90), "confirmed"); self.assertEqual(self.v.trip("g0", ids[0][1])["offer"]["slices"][0]["legs"][0]["dep"], OUT["dep"] + 3 * 3600)
        self.assertIsNone(self.v.seat_answer(ids[1][1], False, said + 90))                                               # the airline says no: 3 seats are free again
        w, i = ids[99]; self.assertEqual([c["id"] for c in self.v.choices(w, i)], ["XA210", "money_back"])
        self.assertEqual(self.v.choose(w, i, "money_back", said + 99)["back"], 3 * (24_000 + 21_500) + 500)              # 136,500 + 500 = 137,000: all of it, LynkOmni's fee too
        self.assertEqual(self.v.trip(w, i)["state"], "refund_due")

    def test_fly_14_a_group_of_five_is_never_split(self):
        self.assertEqual(K.give_seats([("a", 5), ("b", 2), ("c", 3)], [{"id": "x", "seats": 4}, {"id": "y", "seats": 6}]), {"a": "y", "b": "x", "c": None})

    def test_fly_15_a_mobile_money_payment_whose_connection_drops(self):
        i = self.ready_to_pay(); a = self.v.ask_payment("p1", i, "mobile_money", T0 + 10)
        for s in (12, 20, 45): self.assertEqual(self.v.ask_payment("p1", i, "mobile_money", T0 + s)["key"], a["key"])      # the phone asks again and again: one request
        for _ in range(3): self.assertEqual(self.v.payment_answer(i, a["key"], True, "MM-1", T0 + 50), "ticketing")
        r = self.v.trip("p1", i); self.assertEqual([x["amount"] for x in r["paid"]], [46_000])                              # 24,000 + 21,500 + 500, once
        for _ in range(2): self.assertEqual(self.v.airline_answer(i, "REF1", {"vault:p1-0": "T1"}, T0 + 70), "ticketed")
        self.assertEqual(self.v.airline_answer(i, "REF2", {"vault:p1-0": "T2"}, T0 + 80), "second_answer")
        self.assertEqual(self.v.ask_payment("p1", i, "mobile_money", T0 + 900)["state"], "confirmed"); self.assertEqual(len(self.v.trip("p1", i)["tickets"]), 1)

    def test_fly_15_the_provider_said_no_then_a_second_try(self):
        i = self.ready_to_pay(); a = self.v.ask_payment("p1", i, "mobile_money", T0 + 10); self.v.payment_answer(i, a["key"], False, "NO-1", T0 + 30)
        b = self.v.ask_payment("p1", i, "mobile_money", T0 + 40); self.assertNotEqual(a["key"], b["key"])
        self.assertEqual(self.v.payment_answer(i, b["key"], True, "MM-2", T0 + 50), "ticketing"); self.assertRaises(ValueError, self.v.payment_answer, i, a["key"], True, "MM-3", T0 + 51)

    def test_fly_17_a_stolen_card_is_stopped_and_an_honest_traveller_is_not(self):
        go = lambda w: self.v.start(w, "f1", [{"ref": f"vault:{w}", "born": "1990-05-05"}], now=T0)
        good, bad, liar = go("good"), go("bad"), go("liar")
        for k, i in (("a", good), ("b", bad), ("c", liar)): self.assertEqual(self.v.fraud_answer(i, "declined", f"1{k}", T0 + 5), "prove")     # a doubt is told, never a refusal without a reason
        self.assertRaises(ValueError, self.v.ask_payment, "good", good, "card", T0 + 6)
        self.v.proved(good, True, T0 + 60); self.assertEqual(self.v.fraud_answer(good, "approved", "2a", T0 + 61), "approved"); self.pay(good, "good", T0 + 70); self.assertEqual(self.v.trip("good", good)["state"], "ticketing")
        self.v.proved(bad, True, T0 + 60); self.assertEqual(self.v.fraud_answer(bad, "declined", "2b", T0 + 61), "declined"); self.assertEqual(self.v.proved(liar, False, T0 + 60), "declined")
        for w, i in (("bad", bad), ("liar", liar)): r = self.v.trip(w, i); self.assertEqual((r["state"], r["paid"], r["ask"]), ("ended", [], None))        # nothing was ever charged

    def test_fly_20_an_airline_stops_flying(self):
        mix = offer(id="mix", slices=[part([OUT], 20_000, 4_000), part([leg("9", "DLA", "NBO", "2027-02-20T12:00:00Z", "2027-02-20T16:20:00Z", "XB")], 18_000, 3_500)]); self.offers.update(mix=mix, other=offer(id="other", slices=[mix["slices"][1]]))
        both, half, none, flown = self.bought("a", 2), self.bought("b", 1, offer_id="mix"), self.bought("c", 1, offer_id="other"), self.bought("d", 1)
        r = dict(self.v.t.get(flown)); r["flown"] = [0]; self.v._save(r)
        self.v.partner_pay = True; self.offers["b2"] = offer(id="b2", card=False); held = self.bought("e", 1, offer_id="b2")
        got = {x["trip"]: (x["amount"], x["who"], x["steps"][0]) for x in self.v.airline_stopped("XA", T0 + 3 * DAY)}
        # a: 2 x (24,000 + 21,500) = 91,000; b: only the way out, 24,000; d: only the way back, 21,500; e: 45,500, held by the licensed partner; c flies with XB: not in it
        self.assertEqual(got, {both: (91_000, "airline", "ask_card_company"), half: (24_000, "airline", "ask_card_company"), flown: (21_500, "airline", "ask_card_company"), held: (45_500, "partner", "partner_refund")})
        self.assertNotIn(none, got); self.assertEqual(self.v.airline_stopped("XA", T0 + 3 * DAY + 9), []); self.assertEqual(sum(a for a, _, _ in got.values()), 182_000)

    def test_fly_27_an_agencys_fee_never_mixes(self):
        m = self.business(); total = 0
        for k in range(3000):                                   # a month of 40 staff
            i = self.bought(f"c{k}", 1, agency={"merchant": m, "fee": 1_250}); total += sum(x["amount"] for x in self.v.trip(f"c{k}", i)["paid"])
        papers = self.v.papers(i); self.assertEqual([(x["from"], x["amount"]) for x in papers], [("airline", 45_500), ("lynkomni", 500), (m, 1_250)])
        self.assertEqual(total, 3000 * 47_250); self.assertEqual(self.journal(m), {"1010": 3_750_000, "4000": -3_750_000})      # 3,000 x 12.50 = 37,500.00 and nothing of the fare

    def test_fly_28_a_currency_falls_18_percent_before_payment(self):
        rate = {"r": 600}; self.v.quote = lambda amount, cur, to: {"amount": amount * rate["r"] // 100, "until": now[0] + 600}; now = [T0]
        i = self.ready_to_pay(pay_currency="XAF"); self.assertEqual(self.v.trip("p1", i)["pay"]["amount"], 276_000)         # 460.00 x 600
        self.assertTrue(self.v.ready("p1", i, T0 + 300)["ok"])                                                            # the provider still keeps its price
        now[0], rate["r"] = T0 + 700, 708; x = self.v.ask_payment("p1", i, "card", T0 + 700)                               # 600 x 1.18 = 708
        self.assertEqual((x["why"], x["was"], x["ask"], x["bp"]), ("price_changed", 276_000, 325_680, 1800)); self.assertIsNone(self.v.trip("p1", i)["ask"])     # nothing asked of the provider
        self.assertRaises(ValueError, self.v.accept, "p1", i, 276_000, T0 + 701); self.v.accept("p1", i, 325_680, T0 + 701)
        self.assertEqual(self.v.ask_payment("p1", i, "card", T0 + 702)["amount"], 325_680)

    def test_fly_29_a_fare_of_19_sold_to_600(self):
        self.offers["oops"] = offer(id="oops", slices=[part([OUT], 1_500, 400)], hold=None)                              # 19.00 instead of 1,900.00
        ids = [(f"w{k}", self.bought(f"w{k}", 1, offer_id="oops")) for k in range(600)]; late = self.ready_to_pay("late", offer_id="oops")
        self.assertEqual(len(self.v.sold_by_mistake("oops", T0 + 3600)), 600); self.assertEqual(self.v.trip("late", late)["state"], "ended"); self.assertEqual(self.v.sold_by_mistake("oops", T0 + 3700), [])
        for k, (_, i) in enumerate(ids[:590]): self.v.mistake_answer(i, "keeps" if k < 240 else "cancels", T0 + 7200)
        rows = [self.v.trip(w, i) for w, i in ids]; count = lambda a: sum(1 for r in rows if r["mistake"]["answer"] == a)
        self.assertEqual((count("keeps"), count("cancels"), count(None)), (240, 350, 10))                                # 240 + 350 + 10 = 600; ten airlines' answers are still awaited and said so
        self.assertEqual(sum(r["owed"]["amount"] for r in rows if r["owed"]), 350 * 2_400)                               # 19.00 + LynkOmni's 5.00 each = 8,400.00
        self.assertTrue(all(r["state"] == "ticketed" for r in rows if r["mistake"]["answer"] != "cancels")); self.assertEqual(self.v.mistake_answer(ids[0][1], "cancels", T0 + 9000), "keeps")

    def test_fly_30_a_name_that_nearly_matches(self):
        i = self.ready_to_pay(); self.v.may_match(i, "vault:p1-0", "s1", T0 + 60)
        self.assertRaises(ValueError, self.v.ask_payment, "p1", i, "card", T0 + 61); self.assertEqual(self.v.trip("p1", i)["state"], "held")          # the seat stays
        q = self.v.matches_due(T0 + 90); self.assertEqual((q[0]["trip"], q[0]["due"], q[0]["late"]), (i, T0 + 3600, False))                          # the hold ends at 7,200, an hour before is 3,600
        self.assertRaises(PermissionError, self.v.decide_match, "new-hand", i, "other_birth_date", T0 + 100); self.v.train("s-9")
        self.assertRaises(ValueError, self.v.decide_match, "s-9", i, "looks fine", T0 + 100); self.assertEqual(self.v.decide_match("s-9", i, "other_birth_date", T0 + 1200), "cleared")
        n = self.v.trip("p1", i)["names"]; self.assertEqual((n["by"], n["reason"], n["at"]), ("s-9", "other_birth_date", T0 + 1200)); self.pay(i, now=T0 + 1300); self.assertEqual(self.v.trip("p1", i)["state"], "ticketing")
        j = self.ready_to_pay("p2"); self.v.may_match(j, "vault:p2-0", "s2", T0); self.assertTrue(self.v.matches_due(T0 + 3600)[0]["late"]); self.assertEqual(self.v.decide_match("s-9", j, "same_person", T0 + 3700), "matched"); self.assertEqual(self.v.trip("p2", j)["paid"], [])

    # ---- the books and the daily check
    def test_a_companys_trip_in_its_own_books(self):
        m = self.business(); i = self.ready_to_pay(merchant=m); self.pay(i); self.assertEqual(self.journal(m), {"1320": 46_000, "2440": -46_000})      # paid, no ticket yet: in advance
        self.v.airline_answer(i, "R1", {"vault:p1-0": "T1"}, T0 + 90); self.assertEqual(self.journal(m), {"6330": 46_000, "2440": -46_000})
        c = self.v.cancelling("p1", i, T0 + 2 * DAY); self.assertEqual((c["back"], c["kept"]), (40_500, 5_500))              # 45,500 - 5,000 for the airline; LynkOmni's 500 stays
        self.v.cancel("p1", i, 40_500, T0 + 2 * DAY); self.assertEqual(self.journal(m), {"1320": 40_500, "6330": 5_500, "2440": -46_000})
        self.v.refunded(i, 40_500, "B1", T0 + 5 * DAY); self.v.refunded(i, 40_500, "B1", T0 + 5 * DAY); self.assertEqual(self.journal(m), {"6330": 5_500, "2440": -5_500})

    def test_paid_and_no_ticket_never_becomes_a_cost(self):
        m = self.business(); i = self.ready_to_pay(merchant=m); self.pay(i); self.assertEqual(self.v.tick(T0 + 61 + 1800)["refund_due"], []); self.assertEqual(self.v.tick(T0 + 61 + 1801)["refund_due"], [i])
        self.assertEqual(self.v.airline_answer(i, "LATE", {"vault:p1-0": "T"}, T0 + 4000), "refund_due"); self.assertEqual(self.v.late(T0 + 9 * DAY), [i])
        self.v.refunded(i, 46_000, "B1", T0 + DAY); self.assertEqual(self.journal(m), {}); self.assertEqual(self.v.trip("p1", i)["state"], "refunded")

    def test_another_currency_waits_for_the_books_and_is_never_guessed(self):
        m = self.business("EUR", "DE"); self.bought(merchant=m); self.assertEqual(self.journal(m), {})

    def test_the_daily_check_names_every_difference(self):
        a, b, c = self.bought("a"), self.bought("b"), self.bought("c"); ref = lambda w, i: self.v.trip(w, i)["reference"]
        r = self.v.reconcile(T0, T0 + DAY, [{"ref": f"prov-{a}", "amount": 46_000}, {"ref": f"prov-{b}", "amount": 45_000}, {"ref": "X9", "amount": 700}, {"ref": "X9", "amount": 700}],
                             [{"reference": ref("a", a), "amount": 45_500}, {"reference": ref("b", b), "amount": 45_500}])
        self.assertEqual([(x["with"], x["what"], x["amount"]) for x in r["differences"]], [("provider", "amount", -1_000), ("provider", "unknown", 700), ("provider", "twice", 700), ("provider", "missing", 46_000), ("airline", "missing", 45_500)])
        self.assertEqual((r["taken"], r["given_back"], r["fares"]), (138_000, 0, 136_500))

    def test_nothing_personal_is_kept_and_only_the_person_sees_a_trip(self):
        i = self.bought("p1", 2); text = str(self.v.trip("p1", i)); self.assertNotIn("1990", text); self.assertRaises(KeyError, self.v.trip, "p2", i); self.assertTrue(i.startswith("LOTRP-"))
        self.assertRaises(ValueError, self.v.start, "p1", "f1", [{"ref": "Ada Eze", "born": "1990-05-05"}], now=T0)


if __name__ == "__main__": unittest.main()
