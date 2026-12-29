"""LynkExchange's newer parts in the cloud: new bank details wait, only the partner moves an order, what a person set is never gone beyond, and no
event names anybody or carries a rate (services/exchange_cloud.py; EXCHANGE UPDATE 65, contract 28, section 10)."""
import json, unittest
from unittest import mock

from tests.test_exchange_office import ON, SignedPartner

M = "0b8f2c34-5d6e-4f70-8a91-b2c3d4e5f607"
T0, H, D = 1_794_200_000, 3600, 86400


class Cloud(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.p.register(M, "US"); self.t = T0; self.o, self.c = self.p.exchange_office, self.p.exchange_cloud
        self.o.now = lambda: self.t; self.o.partner = SignedPartner(); self.p.billing.set_plan(M, "lynkexchange", "max"); self.p.person_side.set_owner(M, "u-owner")

    def of(self, *t): return [e["payload"] for e in self.p.c.store.of(M, *t)]
    def tick(self, t): self.t = t; self.p.flow.tick("minutely", [M], now=t)
    def lines(self, kind=None, who="u-owner"): return [l for l in self.p.notifier.lines.values() if l["person"] == who and kind in (None, l["kind"])]
    def order(self, amount=100000, payee=None, frm="USD", to="EUR", **kw):
        with mock.patch("providers.availability", return_value=ON): q = self.o.quote(M, frm, to, amount, kind="send" if payee else "convert")
        return self.o.place(M, q["quote_id"], "ana", payee=payee, **kw)["order_id"]
    def payee(self): return self.o.add_payee(M, "owner", "Supplier GmbH", "DE89 3704 0044 0532 0130 00")

    def test_a_new_receiver_and_new_bank_details_wait_a_day_and_the_owner_hears(self):
        r = self.payee()
        with self.assertRaisesRegex(ValueError, "payee_waits"): self.order(payee=r)
        self.t += D - 1
        with self.assertRaises(ValueError): self.order(payee=r)
        self.t += 1; self.order(payee=r); self.o.change_payee(M, r, "DE02 1203 0000 0000 2020 51")
        with self.assertRaises(ValueError): self.order(payee=r)
        self.assertTrue(self.o.stop_payee(M, r)); self.assertFalse(self.o.stop_payee(M, r)); self.t += 9 * D
        with self.assertRaises(KeyError): self.order(payee=r)
        self.assertEqual([(e["step"], e["usable_from"] is None) for e in self.of("ExchangePayeeStepped")], [("added", False), ("changed", False), ("stopped", True)])
        self.assertEqual([l["facts"]["new"] for l in self.lines("exchange_payee_changed")], [True, False]); self.assertNotIn("1203", json.dumps(self.of("ExchangePayeeStepped")))

    def test_only_the_partner_moves_an_order_and_what_cannot_arrive_is_owed_back(self):
        o = self.order(); self.assertEqual(self.c.partner_checking(o), "placed"); self.o.partner_paid(o, "p1"); self.c.partner_checking(o); self.c.partner_checking(o); self.c.partner_carries_on(o)
        self.assertEqual([e["state"] for e in self.of("ExchangeOrderHeld")], ["checking", "paid"]); self.assertEqual(len(self.lines("exchange_checking")), 1)
        self.c.partner_not_delivered(o); self.assertEqual(self.o.partner_settled(o, 92000, "p1"), "refund_due"); self.assertEqual(self.of("ExchangeSettled"), [])
        self.assertEqual(self.of("ExchangeRefundDue"), [{"order_id": o, "amount": 100000, "currency": "USD"}]); self.assertEqual(self.lines("exchange_refund_due")[0]["facts"]["amount_minor"], 100000)
        self.o.partner_refunded(o, 100000, "p1"); self.assertEqual(self.o._order(o)["state"], "refunded"); self.assertEqual(self.c.partner_not_delivered(o), "refunded")

    def test_the_partner_gets_a_persons_legal_name_only_through_the_gate(self):
        a = self.p.account; who = a.begin_sign_up("ola.k", "en", T0, adult_confirmed=True)["person"]; from tests._signup import confirm_contacts; ref = self.p.vault.put(who, "legal_name", "Ola Kareem")
        with mock.patch("providers.availability", return_value=ON): q = self.o.quote(M, "USD", "EUR", 100000)
        with self.assertRaisesRegex(ValueError, "legal name"): self.o.place(M, q["quote_id"], {"person": who})
        self.assertEqual(self.of("ExchangeOrderPlaced"), []); confirm_contacts(a, who, T0, "Ola Kareem", ref); a.finish_sign_up(who, "pk-1", "Ola's phone", ref, "pii_2", password="river stones under moonlight", now=T0); got = []
        with mock.patch.object(self.o.partner, "place", side_effect=lambda *x: got.append(x)): self.o.place(M, q["quote_id"], {"person": who})
        self.assertEqual(got[0][2], "vault:" + ref); self.assertNotIn("Kareem", json.dumps([e["payload"] for e in self.p.c.store.since(M)])); self.assertEqual([r[1] for r in a.db.execute("select person, use from acct_legal_went")], ["exchange"])

    def test_only_the_partners_own_word_is_a_result(self):
        oid = self.order(); said = lambda: (self.c.check_of(M, oid) or {}).get("result"); self.assertEqual(said(), "waiting"); self.o.partner_paid(oid, "r1"); self.assertEqual(said(), "waiting"); self.c.partner_checking(oid); self.assertEqual(said(), "waiting")
        self.c.partner_carries_on(oid); self.assertEqual(said(), "passed"); self.c.partner_not_delivered(oid); self.assertIsNone(said(), "money that could not arrive says nothing about the person")
        with self.assertRaises(KeyError): self.c.check_of("other", oid)

    def test_a_late_order_is_told_once(self):
        a, b = self.order(), self.order(); self.o.partner_paid(a, "a"); self.o.partner_paid(b, "b"); self.o.partner_settled(b, 90000, "b")
        for k in (D - 60, D, D + 60): self.tick(T0 + k)
        self.assertEqual([l["record"] for l in self.lines("exchange_late")], [a])

    def test_a_pause_holds_until_its_day_and_can_only_grow(self):
        self.c.pause(M, 3); self.c.pause(M, 1)
        with self.assertRaisesRegex(ValueError, "paused"): self.order()
        self.t = T0 + 3 * D - 1
        with self.assertRaises(ValueError): self.order()
        self.t += 1; self.order(); self.assertEqual([e["days"] for e in self.of("ExchangePauseSet")], [3, 1])
        for bad in (0, 8, 1.5):
            with self.assertRaises(ValueError): self.c.pause(M, bad)

    def test_an_alert_is_told_once_only_on_a_fresh_rate_and_never_buys(self):
        """0.92 now. Up to 0.95 and down to 0.90; an old rate says nothing."""
        self.assertEqual(self.c.alert(M, "u-ana", "USD", "EUR", [95, 100])["why"], "no_rate"); self.c.rate("USD", "EUR", [92, 100], T0)
        up, down = self.c.alert(M, "u-ana", "USD", "EUR", [95, 100]), self.c.alert(M, "u-ana", "USD", "EUR", [90, 100]); self.assertTrue(up["ok"] and down["ok"]); self.assertEqual(self.c.alert(M, "u-ana", "USD", "EUR", [46, 50])["why"], "target")
        self.tick(T0 + 60); self.assertEqual(self.lines(who="u-ana"), []); self.c.rate("USD", "EUR", [96, 100], T0 + 120); self.c.rate("USD", "EUR", [50, 100], T0 + 100)
        self.tick(T0 + 120 + 3601); self.assertEqual(self.lines(who="u-ana"), []); self.c.rate("USD", "EUR", [95, 100], T0 + 4000); self.tick(T0 + 4010); self.tick(T0 + 4080)
        self.assertEqual([l["record"] for l in self.lines("exchange_rate_reached", "u-ana")], [up["id"]]); self.assertEqual(self.of("ExchangeOrderPlaced"), [])
        self.assertFalse(self.c.stop_alert(M, "u-ben", down["id"])); self.assertTrue(self.c.stop_alert(M, "u-ana", down["id"]))
        self.p.billing.set_plan(M, "lynkexchange", "free")
        self.assertEqual([self.c.alert(M, "u-ana", "USD", "EUR", [100 + k, 100], now=T0 + 4100).get("why") for k in range(4)], [None, None, None, "higher_plan"])

    def test_a_held_rate_is_used_once_for_its_whole_amount_or_runs_out(self):
        """100,000 at 0.92 with Max's part of 0.20%: (100,000 - 200) x 0.92 = 91,816."""
        a, b = (self.c.hold(M, "USD", "EUR", 100000, [92, 100], T0 + 2 * D, 500, "h") for _ in range(2)); q = self.c.use_hold(M, a); q2 = self.c.use_hold(M, a); self.assertEqual((q["to_amount"], q["part"]), (91816, 200))
        self.o.place(M, q["quote_id"], "ana")
        with self.assertRaises(ValueError): self.o.place(M, q2["quote_id"], "ana")
        with self.assertRaises(ValueError): self.c.use_hold(M, a)
        self.tick(T0 + D - 60); self.assertEqual(self.lines("exchange_hold_ending"), []); self.tick(T0 + D); self.tick(T0 + D + 60); self.assertEqual([l["record"] for l in self.lines("exchange_hold_ending")], [b])
        self.tick(T0 + 2 * D); self.assertEqual([(e["hold_id"], e["how"]) for e in self.of("ExchangeRateHoldEnded")], [(a, "used"), (b, "over")])
        self.p.billing.set_plan(M, "lynkexchange", "plus")
        with self.assertRaises(PermissionError): self.c.hold(M, "USD", "EUR", 1, [1, 1], T0 + 9 * D, 0, "h")

    def test_a_standing_instruction_never_goes_beyond_what_was_set(self):
        """300 a week, 700 in all: two times, 100 left over, and it ends."""
        r = self.payee(); self.t += D; s0 = self.t + 2 * D; i = self.c.instruct(M, "u-owner", "USD", "EUR", 30000, 70000, r, self.t + 90 * D, every="week", start=s0)
        self.assertFalse(self.c.instruction_made(M, i, "x0")["ok"]); self.assertTrue(self.c.instruction_live(M, i)); self.assertFalse(self.c.instruction_live(M, i)); self.assertFalse(self.c.instruction_made(M, i, "x0")["ok"])   # not its day yet
        self.tick(s0 - D - 60); self.assertEqual(self.lines("exchange_instruction_soon"), []); self.tick(s0 - D); self.tick(s0 - D + 60); self.assertEqual(len(self.lines("exchange_instruction_soon")), 1)
        self.t = s0; self.assertEqual(self.c.instruction_made(M, i, "x1"), {"ok": True, "n": 0}); self.assertEqual(self.c.instruction_made(M, i, "x1"), {"ok": True, "n": 0}); self.assertFalse(self.c.instruction_made(M, i, "x2")["ok"])
        self.t = s0 + 7 * D; self.assertTrue(self.c.instruction_made(M, i, "x2")["ok"]); self.t += 7 * D; self.assertFalse(self.c.instruction_made(M, i, "x3")["ok"])
        self.assertEqual([l["facts"]["left_minor"] for l in self.lines("exchange_instruction_done")], [40000, 10000]); self.assertEqual([e["step"] for e in self.of("ExchangeInstructionStepped")], ["asked", "live", "ended"])

    def test_the_last_day_of_a_month_stays_the_last_day(self):
        import calendar, time
        start = calendar.timegm((2027, 1, 31, 9, 0, 0)); self.assertEqual([time.strftime("%m-%d", time.gmtime(self.c.due({"every": "month", "start": start}, n))) for n in range(5)], ["01-31", "02-28", "03-31", "04-30", "05-31"])

    def test_what_an_instruction_may_not_be(self):
        r = self.payee(); good = dict(every="week", start=T0 + 3 * D)
        with self.assertRaisesRegex(ValueError, "payee_waits"): self.c.instruct(M, "u", "USD", "EUR", 1, 1, r, T0 + 9 * D, **good)
        self.t += D
        for a in ((2, 1, r, T0 + 9 * D, good), (1, 1, r, T0 + 500 * D, good), (1, 1, r, T0 + 9 * D, {}), (1, 1, r, T0 + 9 * D, {"every": "day", "start": T0 + 3 * D})):
            with self.assertRaises(ValueError): self.c.instruct(M, "u", "USD", "EUR", *a[:4], **a[4])
        self.c.pause(M, 1)
        with self.assertRaisesRegex(ValueError, "paused"): self.c.instruct(M, "u", "USD", "EUR", 1, 1, r, T0 + 9 * D, **good)

    def test_being_paid_from_abroad_takes_the_exact_amount_once(self):
        a = self.c.ask(M, 45000, "USD", 10); self.assertEqual(self.c.ask_seen(a["code"]), {"amount": 45000, "currency": "USD"}); self.assertIsNone(self.c.ask_seen("wrong"))
        self.assertEqual(self.c.ask_paid(a["code"], 44999, "r1")["why"], "other_amount"); self.assertTrue(self.c.ask_paid(a["code"], 45000, "r1")["ok"]); self.assertTrue(self.c.ask_paid(a["code"], 45000, "r1")["ok"]); self.assertEqual(self.c.ask_paid(a["code"], 45000, "r2")["why"], "paid_twice")
        self.assertEqual(len(self.lines("exchange_ask_paid")), 1); b = self.c.ask(M, 100, "USD", 1); self.tick(T0 + D); self.assertIsNone(self.c.ask_seen(b["code"])); self.assertEqual(self.c.ask_paid(b["code"], 100, "r")["why"], "over")
        self.assertEqual([e["step"] for e in self.of("ExchangeAskStepped")], ["made", "ended", "made", "ended"]); self.assertNotIn(a["code"], json.dumps([dict(x) for _, x in self.c.asks.items()]))

    def test_signs_go_to_the_partner_and_stop_nothing(self):
        """Three settled orders of at most 100,000: 500,000 is not much bigger, 500,001 is. The fifth order in ten minutes is many quickly."""
        for k in range(3): o = self.order(); self.o.partner_paid(o, f"p{k}"); self.o.partner_settled(o, 90000, f"p{k}"); self.t += 700
        self.order(500000); self.t += 700; big = self.order(500001); self.assertEqual(self.of("ExchangeOrderFlagged"), [{"order_id": big, "kind": "much_bigger"}])
        self.t += 700; L = [self.order(1000) for _ in range(5)]; self.assertEqual(self.of("ExchangeOrderFlagged")[1:], [{"order_id": L[4], "kind": "many_quickly"}]); self.assertEqual(self.o._order(big)["state"], "placed")

    def test_a_list_is_placed_whole_or_not_at_all(self):
        a, b, c = self.payee(), self.payee(), self.payee(); self.t += D; late = self.payee(); L = [[a, "EUR", 40000], [b, "EUR", 30000], [c, "XAF", 20000]]
        with mock.patch("providers.availability", return_value=ON):
            r = self.c.pay_list(M, "ana", "USD", [*L, [late, "EUR", 5], [a, "EUR", 40000], ["nobody", "EUR", 5], [b, "EUR", 0]]); self.assertEqual([(w["line"], w["why"]) for w in r["wrong"]], [(3, "payee_waits"), (4, "twice"), (5, "no_payee"), (6, "amount")])
            self.assertEqual(self.c.pay_list(M, "ana", "USD", [L[0], [b, "ZZZ", 1]])["wrong"], [{"line": 1, "why": "no_price"}]); self.assertEqual(self.c.pay_list(M, "ana", "USD", [L[0], [b, "EUR", 1]])["wrong"], [{"line": 1, "why": "too_small"}]); self.assertEqual(self.of("ExchangeOrderPlaced"), []); self.assertEqual(self.o.quotes.items(), [])
            self.o.set_approval(M, 89999)                                                             # 40,000 + 30,000 + 20,000 = 90,000
            for who in (None, "ana"):
                with self.assertRaises(PermissionError): self.c.pay_list(M, "ana", "USD", L, approver=who)
            r = self.c.pay_list(M, "ana", "USD", L * 1, approver="johnny"); self.assertEqual((len(r["orders"]), r["total"]), (3, 90000))
            r = self.c.pay_list(M, "ana", "USD", [[a, "EUR", 1000 + k] for k in range(6)]); self.assertEqual(len(r["orders"]), 6); self.assertEqual(self.of("ExchangeOrderFlagged"), [])
            self.p.billing.set_plan(M, "lynkexchange", "free")
            with self.assertRaises(PermissionError): self.c.pay_list(M, "ana", "USD", L)

    def test_a_partners_statement_names_what_does_not_fit(self):
        for k, got in enumerate((92000, 91000, 90000)): o = self.order(); self.o.partner_paid(o, f"p{k}"); self.o.partner_settled(o, got, f"p{k}")
        r = self.c.statement(M, [["p0", 100000, 92000], ["p1", 100000, 91001], ["zz", 5, 5], ["p0", 100000, 92000]], T0, T0 + D)
        self.assertEqual(r, {"matched": 1, "differs": ["p1"], "not_with_us": ["zz", "p0"], "not_with_them": ["p2"]}); e = self.of("ExchangeStatementChecked")[0]; self.assertEqual((e["matched"], e["open"]), (1, 4))

    def test_a_second_persons_yes_is_an_event_without_who(self):
        self.o.set_approval(M, 50000)
        with self.assertRaises(PermissionError): self.order()
        o = self.order(approver="u-johnny"); self.assertEqual(self.of("ExchangeApprovalGiven"), [{"order_id": o, "approval": "approved", "step": 1}])
        log = json.dumps([e["payload"] for e in self.p.c.store.since(M)])
        for w in ("u-johnny", "u-owner", "ana\""): self.assertNotIn(w, log)


if __name__ == "__main__": unittest.main()
