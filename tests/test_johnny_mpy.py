"""Johnny's MPY-01 to MPY-20 (section 14, beat the leader for LynkMPay): twenty difficult days with money, on LynkMPay's own engine, used on
its own. Johnny works at Microsoft; shops, customers, providers and figures are invented samples in cents. Every expected figure is worked by
hand beside it (TST-001)."""
import json, os, unittest, uuid
from unittest import mock
from datetime import datetime, timezone

from core import mpay as M

at = lambda y, m, d, h=12, i=0: datetime(y, m, d, h, i, tzinfo=timezone.utc).timestamp()
T0, DAY, HOUR = at(2027, 3, 1), 86400, 3600


class Mpy(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); up = mock.patch.object(self.p.account.ways, "step_up_valid", lambda tok, act, now=None, person=None: (tok, act, person) == ("ok", "large_payment", "olga")); up.start(); self.addCleanup(up.stop); self.x = self.p.mpay; self.m = self.shop()
        self.x.connect(self.m, "owner", "alpha", ["card"], ["USD", "EUR"], {"bp": 290, "fixed": 30}, hold_days=7, over_bp=1500, can_raise=True, most_charges=3, dispute_fee=1500)
        self.x.connect(self.m, "owner", "beta", ["card", "momo"], ["USD"], {"bp": 250, "fixed": 25}, dispute_fee=1000)
    def shop(self): m = str(uuid.uuid4()); self.p.business.create(m, "Contoso Cloud", "shop", "XX", "USD", now=T0); return m
    def pay(self, ref="s-1", amount=10_000, way="card", t=T0, **k): return self.x.pay(self.m, ref, amount, k.pop("currency", "USD"), way, now=t, **k)
    def yes(self, i, t=T0, ref=None): return self.x.answer(i, "confirmed", now=t, outside_ref=ref or f"out-{i}")
    def paid(self, ref="s-1", amount=10_000, t=T0, **k): i = self.pay(ref, amount, t=t, **k); self.yes(i, t); return i
    def st(self, i): return self.x.pays[i]["state"]

    def test_money_that_leaves_waits_for_the_step_up_card(self):
        """A list to pay and a refund that needs a second person go to the provider only after that person proved again who they are; nothing moves before (107.6)."""
        i = self.x.prepare_list(self.m, "ben", [{"to": "111222333", "amount": 500}], "USD"); self.assertEqual(self.x.lists[i]["problems"], [])
        for token in (None, "old"):
            with self.assertRaisesRegex(PermissionError, "step_up"): self.x.approve_list(i, "olga", "owner", stepup_token=token)
        self.assertEqual((self.x.lists[i]["state"], self.x.lists[i]["lines"][0]["state"]), ("draft", "ready")); self.assertEqual(len(self.x.approve_list(i, "olga", "owner", stepup_token="ok")), 1)

    def test_mpy_01_the_cheapest_of_two_equal_providers(self):
        """100.00 by card. alpha costs 2.90 + 0.30 = 3.20, beta 2.50 + 0.25 = 2.75: beta is asked first. EUR is taken by alpha alone. 0.99 at 290 bp is 2.871 cents, 3 rounded, + 30 = 33."""
        i = self.pay(); self.assertEqual((self.x.pays[i]["provider"], self.x.pays[i]["line"]), ("beta", ["alpha"])); self.yes(i); self.assertEqual(self.x.pays[i]["cost"], 275)
        self.assertEqual(self.x.pays[self.pay("e", currency="EUR")]["provider"], "alpha"); self.assertEqual(M.fee({"bp": 290, "fixed": 30}, 99), 33)
        self.assertEqual((M.fee({"bp": 100, "least": 50, "most": 400}, 1000), M.fee({"bp": 100, "least": 50, "most": 400}, 90_000)), (50, 400))

    def test_mpy_02_a_better_provider_wins_over_a_cheaper_one(self):
        """Forty answers each. beta said yes 30 times (7,500), alpha 38 (9,500): 2,000 apart, far more than 100, so alpha goes first although it costs more. With 38 against 38 they are equal and beta, the cheaper, is first. 29 answers say nothing."""
        h = lambda a, b, n=40: [(T0 - k * HOUR, "alpha", "card", k < a) for k in range(n)] + [(T0 - k * HOUR, "beta", "card", k < b) for k in range(n)]; pv = self.x.providers[self.m]
        self.assertEqual((M.rate(h(38, 30), "alpha", "card", T0), M.rate(h(38, 30), "beta", "card", T0)), (9500, 7500)); self.assertEqual(M.route(pv, "card", 10_000, "USD", h(38, 30), T0), ["alpha", "beta"]); self.assertEqual(M.route(pv, "card", 10_000, "USD", h(38, 38), T0), ["beta", "alpha"])
        self.assertIsNone(M.rate(h(29, 1, 29), "beta", "card", T0)); self.assertEqual(M.route(pv, "card", 10_000, "USD", h(29, 1, 29), T0), ["beta", "alpha"])

    def test_mpy_03_the_first_provider_never_got_it(self):
        """beta cannot be reached: nothing was taken, so alpha is asked at once and says yes. One payment, two providers tried, the cost is alpha's 3.20."""
        i = self.pay(); self.assertEqual(self.x.answer(i, "not_reached", now=T0), "asked"); self.assertEqual(self.x.pays[i]["provider"], "alpha"); self.yes(i); self.assertEqual((self.st(i), self.x.pays[i]["tried"], self.x.pays[i]["cost"]), ("confirmed", ["beta", "alpha"], 320))
        j = self.pay("s-2"); self.x.answer(j, "not_reached", now=T0); self.assertEqual(self.x.answer(j, "not_reached", now=T0), "failed")

    def test_mpy_04_nobody_knows_what_happened(self):
        """The request was sent and the line went dead. alpha is never asked. beta is asked again what happened after 30 s, 2 min, 10 min, 1 h, 6 h, with the same key. After 24 hours the owner is told once. On the second day beta says yes: paid once."""
        i = self.pay(); k = self.x.key(i); self.assertEqual(self.x.answer(i, "unknown", now=T0 + 20), "unknown"); q = lambda s: [y["key"] for y in self.x.to_ask_again(self.m, now=T0 + s)]
        self.assertEqual([q(s) for s in (29, 30, 60, 120, 600, 3600, 21600, 21601, 43200)], [[], [k], [], [k], [k], [k], [k], [], [k]]); self.assertEqual(self.pay(), i); self.assertEqual(self.x.pays[i]["tried"], ["beta"])
        self.assertEqual(self.x.tick(self.m, now=T0 + 23 * HOUR), []); self.assertEqual([y["what"] for y in self.x.tick(self.m, now=T0 + 24 * HOUR)], ["nobody_knows"]); self.assertEqual(self.x.tick(self.m, now=T0 + 30 * HOUR), [])
        self.assertEqual(self.x.figures(self.m, "owner")["USD"]["unknown"], 10_000); self.yes(i, T0 + 26 * HOUR); f = self.x.figures(self.m, "owner")["USD"]; self.assertEqual((f["unknown"], f["charged"], f["left"]), (0, 10_000, 9_725))

    def test_mpy_05_he_taps_twice_and_the_answer_comes_three_times(self):
        """Two taps are one payment. The yes arrives three times: 100.00 once. Then a second yes with another number: that is real money taken twice, so 100.00 goes back by itself."""
        i = self.pay(); self.assertEqual(self.pay(), i); self.assertEqual([self.yes(i, ref="A") for _ in range(3)], ["confirmed"] * 3); self.assertEqual(self.x.figures(self.m, "owner")["USD"]["charged"], 10_000); self.assertEqual(self.x.backs, {})
        self.assertEqual(self.yes(i, ref="B"), "refund_due"); b = list(self.x.backs.values()); self.assertEqual([(y["amount"], y["reason"], y["state"]) for y in b], [(10_000, "paid_twice", "asked")]); self.assertEqual(self.st(i), "confirmed")
        with self.assertRaises(ValueError): self.pay(amount=9_000)

    def test_mpy_06_the_no_was_a_yes(self):
        """beta says no; she pays again, alpha says yes. An hour later beta says the first one went through after all: it is owed back, the sale is paid once."""
        i = self.pay(); self.x.answer(i, "failed", now=T0, reason="declined"); j = self.pay(); self.assertNotEqual(i, j); self.x.answer(j, "not_reached", now=T0); self.yes(j); self.assertEqual(self.x.answer(i, "confirmed", now=T0 + HOUR, outside_ref="late"), "refund_due")
        self.assertEqual((self.st(i), self.st(j)), ("refund_due", "confirmed")); self.assertEqual(self.x.answer(i, "confirmed", now=T0 + HOUR, outside_ref="late"), "refund_due"); self.assertEqual(len(self.x.backs), 1); self.assertEqual(self.x.figures(self.m, "owner")["USD"]["charged"], 10_000)

    def test_mpy_07_a_hotel_holds_and_charges_three_times(self):
        """Held 500.00 with alpha (beta cannot hold). Charged 200.00, then 250.00, then the minibar 40.00 as the last: 490.00 charged, 10.00 given back at once. A fourth charge is refused. Cost: 5.80 + 0.30, 7.25 + 0.30, 1.16 + 0.30 = 15.11."""
        i = self.pay(amount=50_000, hold=True); self.assertEqual(self.x.pays[i]["provider"], "alpha"); self.assertEqual(self.yes(i), "held"); self.assertEqual(self.x.figures(self.m, "owner")["USD"]["held"], 50_000); self.assertEqual(self.x.figures(self.m, "owner")["USD"]["left"], 0)
        self.x.charge(i, 20_000, now=T0 + DAY); self.x.charge(i, 25_000, now=T0 + 2 * DAY); self.x.charge(i, 4_000, final=True, now=T0 + 3 * DAY); p = self.x.pays[i]; self.assertEqual((p["charged"], p["freed"], p["state"], p["cost"]), (49_000, 1_000, "confirmed", 1_511))
        with self.assertRaises(ValueError): self.x.charge(i, 100, now=T0 + 3 * DAY)

    def test_mpy_08_a_tip_on_top_and_a_longer_stay(self):
        """Held 80.00; alpha allows 15% more: up to 92.00. 92.01 is refused, 92.00 is charged. Another hold of 80.00 is raised to 120.00 only when the provider says yes; the first time it says no and 80.00 stays."""
        i = self.pay(amount=8_000, hold=True); self.yes(i)
        with self.assertRaisesRegex(ValueError, "above_held"): self.x.charge(i, 9_201, now=T0)
        self.assertEqual(self.x.charge(i, 9_200, now=T0), 9_200); self.assertEqual(self.x.pays[i]["freed"], 0)
        j = self.pay("two", 8_000, hold=True); self.yes(j); self.x.raise_hold(j, 12_000); self.assertEqual(self.x.pays[j]["held"], 8_000); self.assertEqual(self.x.raise_answer(j, False), 8_000); self.x.raise_hold(j, 12_000); self.assertEqual(self.x.raise_answer(j, True), 12_000)

    def test_mpy_09_the_guest_never_came(self):
        """A 7-day hold from 1 March noon ends 8 March noon. Told once on 6 March (48 hours before). Nobody does anything: on 8 March 300.00 is given back by itself and nothing was earned. Charging it then is refused."""
        i = self.pay(amount=30_000, hold=True); self.yes(i); w = lambda t: [y["what"] for y in self.x.tick(self.m, now=t)]; self.assertEqual([w(T0 + 5 * DAY - 60), w(T0 + 5 * DAY), w(T0 + 6 * DAY)], [[], ["hold_ends_soon"], []])
        with self.assertRaisesRegex(ValueError, "not_held"): self.x.charge(i, 100, now=T0 + 7 * DAY)
        self.assertEqual(w(T0 + 7 * DAY), ["hold_over"]); self.assertEqual((self.st(i), self.x.pays[i]["freed"], self.x.figures(self.m, "owner")["USD"]["charged"]), ("released", 30_000, 0))

    def test_mpy_10_refunds_in_pieces_and_never_too_much(self):
        """100.00 paid. 30.00 back, 50.00 back: 20.00 left. 20.01 is refused. The provider refuses the 50.00: 70.00 is left again."""
        i = self.paid(); a = self.x.give_back(i, 3_000, "damaged", "ben", "cashier", now=T0); b = self.x.give_back(i, 5_000, "damaged", "ben", "cashier", now=T0); self.x.back_answer(a, True)
        self.assertEqual(M.give_back_left(self.x.pays[i]), 2_000)
        with self.assertRaisesRegex(ValueError, "above_left"): self.x.give_back(i, 2_001, "damaged", "ben", "cashier")
        self.x.back_answer(b, False); self.assertEqual(M.give_back_left(self.x.pays[i]), 7_000); self.x.back_answer(b, True); self.assertEqual(self.x.pays[i]["given_back"], 3_000)

    def test_mpy_11_a_large_refund_needs_two_people(self):
        """From 200.00 a second person approves. Ben asks for 200.00: he cannot approve it, a cashier cannot, the owner can. 199.99 goes at once. While it waits the money is not free for another refund."""
        self.x.set_limits(self.m, "owner", second_person_from=20_000); i = self.paid(amount=40_000); j = self.x.give_back(i, 20_000, "not_delivered", "ben", "manager", now=T0); self.assertEqual(self.x.backs[j]["state"], "waiting"); self.assertEqual(M.give_back_left(self.x.pays[i]), 20_000)
        for who, role in (("ben", "manager"), ("eve", "cashier")):
            with self.assertRaises(PermissionError): self.x.approve_back(j, who, role)
        self.x.approve_back(j, "olga", "owner", stepup_token="ok"); self.assertEqual(self.x.back_answer(j, True), "confirmed"); k = self.x.give_back(i, 19_999, "wrong_amount", "ben", "cashier"); self.assertEqual((self.x.backs[k]["state"], M.give_back_left(self.x.pays[i])), ("asked", 1))

    def test_mpy_12_disputed_while_a_refund_waits(self):
        """She asked for her 400.00 back and also told her bank. The refund still waiting stops, so she is never paid twice. The dispute is lost: 400.00 went back once."""
        self.x.set_limits(self.m, "owner", second_person_from=20_000); i = self.paid(amount=40_000); j = self.x.give_back(i, 40_000, "not_delivered", "ben", "manager"); d = self.x.dispute(i, "cb-9", 40_000, "not_received", T0 + 10 * DAY, now=T0 + DAY); self.assertEqual(self.x.dispute(i, "cb-9", 40_000, "not_received", T0), d)
        self.assertEqual(self.x.backs[j]["state"], "failed")
        with self.assertRaises(ValueError): self.x.approve_back(j, "olga", "owner", stepup_token="ok")
        with self.assertRaises(ValueError): self.x.give_back(i, 1, "damaged", "ben", "cashier")
        self.assertEqual(self.x.dispute_answer(d, False), "lost"); p = self.x.pays[i]; self.assertEqual((p["given_back"], p["disputed"], M.give_back_left(p)), (40_000, 0, 0)); self.assertEqual(self.x.dispute_answer(d, True), "lost")

    def test_mpy_13_the_disputes_desk(self):
        """Two disputes. The one that ends first is first. 'Not received' asks for four things; two are there, two are missing. 9.00 is below beta's 10.00 dispute fee, so giving in costs less. Told 7 and 2 days before. Without the missing pieces it needs a reason; after the last day it is too late."""
        a, b = self.paid("a", 25_000), self.paid("b", 900); d = self.x.dispute(a, "1", 25_000, "not_received", T0 + 10 * DAY, now=T0); e = self.x.dispute(b, "2", 900, "other", T0 + 5 * DAY, now=T0); self.x.evidence(d, "delivery", "LynkTrace"); self.x.evidence(d, "receipt", "LynkPOS")
        self.assertEqual([(y["id"], y["hours_left"], y["missing"], y["give_in_costs_less"]) for y in self.x.desk(self.m, "owner", now=T0)], [(e, 120, ["receipt", "messages", "delivery"], True), (d, 240, ["address_match", "messages"], False)])
        w = lambda n: [y["id"] for y in self.x.tick(self.m, now=T0 + n * DAY)]; self.assertEqual([w(0), w(2), w(3), w(4), w(8)], [[e], [], [e, d], [], [d]])
        with self.assertRaisesRegex(ValueError, "missing"): self.x.answer_dispute(d, "ben", "manager", now=T0)
        self.x.answer_dispute(d, "ben", "manager", why_missing="She wrote by phone only", now=T0 + 9 * DAY); self.assertEqual(self.x.dispute_answer(d, True), "won"); self.assertEqual(self.x.pays[a]["disputed"], 0); self.assertEqual(M.give_back_left(self.x.pays[a]), 25_000)
        with self.assertRaisesRegex(ValueError, "too_late"): self.x.answer_dispute(e, "ben", "manager", why_missing="x", now=T0 + 5 * DAY + 1)
        self.assertEqual(self.x.give_in(e, "ben", "manager"), "given_in")

    def test_mpy_14_somebody_tries_card_after_card(self):
        """Five failed tries from one device in ten minutes (40) and three ways by one customer in an hour (40): 80 points, a person looks first. One signal alone never sends anyone there. Cash is never checked. Ten minutes later the tries no longer count: 40, she confirms with her bank."""
        for k in range(5): self.x.answer(self.pay(f"t{k}", way="card" if k % 2 else "momo", customer="kim", device="d1", t=T0 + k * 60), "failed", now=T0 + k * 60, reason="declined")
        self.x.connect(self.m, "owner", "gamma", ["qr"], ["USD"], {"bp": 100}); got = self.x.look(self.m, 10_000, "kim", "d1", way="qr", now=T0 + 300); self.assertEqual((got["points"], got["outcome"], got["signals"]), (80, "please_check", ["many_failed", "many_ways"]))
        i = self.pay("now", way="qr", customer="kim", device="d1", t=T0 + 300); self.assertEqual((self.x.pays[i]["look"], self.st(i)), ("please_check", "asked"))   # it still goes to the provider: nothing is refused by a signal
        self.assertEqual(self.x.look(self.m, 10_000, "kim", "d1", way="qr", now=T0 + 850)["outcome"], "confirm"); self.assertEqual(self.x.pays[self.pay("c", way="cash", customer="kim", device="d1", t=T0 + 300)]["look"], "passed")

    def test_mpy_15_far_above_the_usual(self):
        """Twenty sales of 20.00: the middle is 20.00. 200.00 is ten times that: 30 points, passed. With another country (20) it is 50: she confirms. With an earlier dispute too (30) it is 80: please check. The owner's own line, 150.00, asks for a confirmation without any signal."""
        for k in range(20): self.paid(f"u{k}", 2_000, customer="old")
        f = lambda **k: self.x.look(self.m, 20_000, k.pop("who", "kim"), now=T0, **k); self.assertEqual((f()["points"], f()["outcome"]), (30, "passed")); self.assertEqual((f(country="KE", home="FR")["points"], f(country="KE", home="FR")["outcome"]), (50, "confirm"))
        self.x.dispute(next(iter(self.x.pays)), "9", 2_000, "not_mine", T0 + DAY); self.assertEqual((f(who="old", country="KE", home="FR")["points"], f(who="old", country="KE", home="FR")["outcome"]), (80, "please_check"))
        self.x.set_limits(self.m, "owner", confirm_from=15_000); self.assertEqual((self.x.look(self.m, 15_000, "kim", now=T0)["outcome"], self.x.look(self.m, 14_999, "old2", now=T0)["outcome"]), ("confirm", "passed"))
        self.assertEqual(self.x.look(self.m, 9_999, "new", now=T0)["signals"], [])                 # 99.99 is under five times 20.00; 100.00 from someone new is a signal
        self.assertEqual(self.x.look(self.m, 10_000, "new", now=T0)["signals"], ["new_and_large"])

    def test_mpy_16_the_day_against_the_providers_own_list(self):
        """Four paid with beta. Its list: one agrees, one says 49.00 where we have 50.00, one is missing, one we never heard of, and one is listed twice."""
        ids = {r: self.pay(r, a) for r, a in (("a", 10_000), ("b", 5_000), ("c", 700), ("d", 900))}
        for r, i in ids.items(): self.yes(i, T0 + 60, ref=r.upper())
        u = lambda r, a: {"ref": r, "amount": a, "currency": "USD"}; got = self.x.day_check(self.m, "beta", [u("A", 10_000), u("B", 4_900), u("Z", 300), u("D", 900), u("D", 900)], T0, T0 + DAY)
        self.assertEqual(got, {"agree": ["A", "D"], "differ": [("B", 5_000, 4_900)], "not_theirs": ["C"], "not_ours": ["Z"], "twice": ["D"]})

    def test_mpy_17_the_payout_is_one_cent_short(self):
        """Payments 1,000.00 and 250.50, a refund 100.00, a dispute 49.00 with its 15.00 fee, fees 37.52: 1,250.50 - 201.52 = 1,048.98. The bank shows 1,048.97: 0.01 short, shown as it is."""
        l = lambda k, a: {"kind": k, "amount": a}; got = self.x.payout_check(self.m, 104_897, [l("payment", 100_000), l("payment", 25_050), l("refund", 10_000), l("dispute", 4_900), l("fee", 1_500), l("fee", 3_752)]); self.assertEqual(got, {"expected": 104_898, "paid": 104_897, "difference": -1})
        self.assertEqual(M.payout_expected([l("payment", 1_000), l("refund", 3_000), l("dispute_won", 500)]), -1_500)

    def test_mpy_18_wages_for_four_hundred_people(self):
        """400 lines of 250.00 = 100,000.00. Line 7 has no number, line 9 is the same person and amount as line 8. Mended, then approved by someone who did not prepare it. 398 go through (99,500.00), line 3 fails, line 5 has no answer yet: only line 3 is sent again, with a new key. A late no for a paid line changes nothing."""
        lines = [{"to": f"v{n}", "amount": 25_000} for n in range(1, 401)]; lines[6]["to"] = ""; lines[8]["to"] = "v8"; i = self.x.prepare_list(self.m, "ben", lines, "USD"); self.assertEqual(self.x.lists[i]["problems"], [(7, "to"), (9, "same_as_line", 8)])
        with self.assertRaises(ValueError): self.x.approve_list(i, "olga", "owner", stepup_token="ok")
        lines[6]["to"] = "v7"; lines[8]["to"] = "v9"; i = self.x.prepare_list(self.m, "ben", lines, "USD")
        for who, role in (("ben", "manager"), ("eve", "cashier")):
            with self.assertRaises(PermissionError): self.x.approve_list(i, who, role)
        out = self.x.approve_list(i, "olga", "owner", stepup_token="ok"); self.assertEqual((len(out), sum(y["amount"] for y in out), len({y["key"] for y in out})), (400, 10_000_000, 400))
        for n in range(1, 401):
            if n != 5: self.x.line_answer(i, n, n != 3)
        self.assertEqual({k: v for k, v in self.x.list_sums(i).items() if v}, {"asked": 25_000, "confirmed": 9_950_000, "failed": 25_000}); self.assertEqual(self.x.line_answer(i, 8, False), "confirmed")
        again = self.x.send_failed_again(i, "owner"); self.assertEqual([y["line"] for y in again], [3]); self.assertNotIn(again[0]["key"], {y["key"] for y in out})
        with self.assertRaises(ValueError): self.x.approve_list(i, "olga", "owner", stepup_token="ok")

    def test_mpy_19_an_extra_charge_only_where_the_law_says_yes(self):
        """200.00 by card with alpha costs 5.80 + 0.30 = 6.10. No confirmed rule: nothing. Cap 200 bp: 4.00. No cap: 6.10, never more. Not allowed: nothing. Cash: nothing."""
        f = lambda way="card": self.x.extra(self.m, way, 20_000, "alpha"); self.assertEqual(f(), 0); got = []
        for rule in ({"confirmed": False, "allowed": True}, {"confirmed": True, "allowed": True, "most_bp": 200}, {"confirmed": True, "allowed": True}, {"confirmed": True, "allowed": False}): self.x.set_country_rule(self.m, rule); got.append(f())
        self.assertEqual(got, [0, 400, 610, 0]); self.x.set_country_rule(self.m, {"confirmed": True, "allowed": True}); self.assertEqual(f("cash"), 0)

    def test_mpy_20_a_whole_day_and_what_the_log_says(self):
        """Cash 50.00, card 100.00 (2.75) with 40.00 back, a disputed 80.00 (2.25), a hold of 60.00, one failed. Charged 230.00, back 40.00, disputed 80.00, cost 5.00: 105.00 left; 60.00 only held. A provider with a fault is passed over. The log holds no customer, way, reason or amount, and another shop sees nothing."""
        self.pay("c", 5_000, way="cash"); a = self.paid("a", 10_000, customer="ann-lee"); self.x.back_answer(self.x.give_back(a, 4_000, "damaged", "ben", "cashier"), True); b = self.paid("b", 8_000, customer="ann-lee"); self.x.dispute(b, "7", 8_000, "not_mine", T0 + 9 * DAY)
        self.yes(self.pay("h", 6_000, hold=True)); self.x.answer(self.pay("n", 123_456), "failed", reason="declined"); self.assertEqual(self.x.figures(self.m, "manager")["USD"], {"charged": 23_000, "given_back": 4_000, "disputed": 8_000, "held": 6_000, "cost": 500, "left": 10_500, "unknown": 0})
        self.x.fault(self.m, "beta", T0 + HOUR); self.assertEqual((self.x.pays[self.pay("f")]["provider"], self.x.pays[self.pay("g", t=T0 + HOUR)]["provider"]), ("alpha", "beta")); self.assertEqual(self.x.figures(self.shop(), "owner"), {})
        with self.assertRaises(PermissionError): self.x.figures(self.m, "cashier")
        log = json.dumps(self.p.c.store.since(self.m)); self.assertIn("MoneyStepMoved", log)
        for word in ("ann-lee", "123456", "declined", "damaged", "momo", "\"beta\""): self.assertNotIn(word, log)

    def test_the_automations_follow_up_and_never_charge(self):
        """LynkFlow runs them: beta is asked again with the same key, the owner hears once about a day without an answer, a hold that ends and a dispute whose last day is near, and an unusual payment is shown once."""
        i = self.pay(); self.x.answer(i, "unknown", now=T0); h = self.pay("h", 5_000, hold=True); self.yes(h); d = self.paid("d"); self.x.dispute(d, "1", 100, "other", T0 + 3 * DAY, now=T0); run = lambda aid, t: self.p.flow.handlers[aid](self.p.flow, self.m, {}, t)
        self.assertEqual(run("payment-answer-follow", T0 + 60)["asked"], [i]); self.assertIsNone(run("payment-answer-follow", T0 + 61)); self.assertEqual(run("dispute-deadline", T0 + DAY)["told"], [self.x.desk(self.m, "owner", now=T0)[0]["id"]]); self.assertEqual(run("payment-unknown-day", T0 + DAY)["told"], [i])
        self.assertIsNone(run("hold-end-follow", T0 + DAY)); self.assertEqual(run("hold-end-follow", T0 + 6 * DAY)["told"], [h]); self.assertEqual(run("hold-end-follow", T0 + 8 * DAY)["told"], [h]); self.assertIsNone(run("risk-signal", T0))
        self.x.pays[i]["look"], self.x.pays[i]["signals"] = "please_check", ["many_failed", "many_ways"]; self.assertEqual(run("risk-signal", T0)["look_at"], [{"payment": i, "signals": ["many_failed", "many_ways"]}]); self.assertIsNone(run("risk-signal", T0))


if __name__ == "__main__": unittest.main()
