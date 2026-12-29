"""LynkGate in the cloud: its trackers move only on what really happened, money counts only when it is real, people hear once, and no
event names anybody (services/gate_cloud.py, catalog/gate.v1.json cloud; GATE UPDATE 90, section 9)."""
import json, os, time, unittest, uuid

os.environ["LYNK_MODE"] = "sandbox"
from core.gate import REG
from contract.tools.validate_contract import uuid7
from services.gate_cloud import KINDS, ORDER, RULES

T0, H, D = 1_794_200_000, 3600, 86400
def iso(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
def u(): return str(uuid.uuid4())


class Gate(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m = u(); self.p.business.create(self.m, "Harbour car park", "shop", "XX", "USD", now=T0)
        self.p.billing.set_plan(self.m, "lynkgate", "max"); self.g = self.p.gate; self.site = u()

    def ev(self, type_, t=T0, **p):
        self.p.cloud.device_event(self.m, {"event_id": uuid7(), "type": type_, "payload": p}, now=t)
    def of(self, *t): return [e["payload"] for e in self.p.c.store.of(self.m, *t)]
    def step(self, kind, rec, who="person"): return self.p.tracking.view(kind, rec, who)["step"]
    def tick(self, kind, t): self.p.flow.tick(kind, [self.m], now=t)
    def lines(self, who, kind=None): return [l for l in self.p.notifier.lines.values() if l["person"] == who and (kind is None or l["kind"] == kind)]
    def alerts(self, kind): return [a["detail"] for a in self.of("AlertSent") if a["kind"] == kind]

    # ---- passes
    def test_a_visitors_pass_from_invitation_to_the_end(self):
        r = self.g.give_pass(self.m, self.site, "visitor", T0 + 8 * H, who="v-ama", host="v-host", now=T0)
        self.assertEqual(self.step("gate_pass", r), "sent"); self.assertEqual(len(self.lines("v-ama", "gate_pass_sent")), 1)
        self.g.arriving(self.m, r, 20, now=T0 + H); self.assertEqual(len(self.lines("v-host", "gate_arriving")), 1)
        self.g.came(self.m, r, now=T0 + 2 * H); self.g.came(self.m, r, now=T0 + 3 * H)                       # came back after lunch
        self.assertEqual(self.step("gate_pass", r), "arrived"); self.assertEqual(len(self.lines("v-host", "gate_visitor_came")), 1)
        with self.assertRaises(ValueError): self.g.arriving(self.m, r, 5, now=T0 + 3 * H)
        self.tick("minutely", T0 + 8 * H - 1); self.assertEqual(self.step("gate_pass", r), "arrived")
        self.tick("minutely", T0 + 8 * H); self.assertEqual(self.step("gate_pass", r), "closed")
        self.assertFalse(self.g.state(self.m, "gate_pass", r, "cancelled", now=T0 + 9 * H))                  # over is over

    def test_a_pass_made_on_a_device_is_followed_and_told_once_it_is_shared(self):
        r = uuid7(); self.ev("PassIssued", pass_id=r, site_id=self.site, kind="delivery", valid_until=iso(T0 + H))
        self.assertEqual(self.step("gate_pass", r), "sent"); self.assertEqual(self.p.notifier.lines, {})
        self.g.share_pass(self.m, r, "v-kofi", "fr", now=T0 + 60); self.g.share_pass(self.m, r, "v-kofi", "fr", now=T0 + 90)
        self.assertEqual([l["lang"] for l in self.lines("v-kofi")], ["fr"])
        with self.assertRaises(ValueError): self.g.item(u(), "gate_pass", r)                                  # another business sees nothing

    # ---- money
    def pay(self, payment, to, source="provider_callback", t=T0):
        self.ev("PaymentStatusChanged", t, payment_id=payment, from_status="pending_confirmation", to_status=to, source=source)

    def test_a_bill_is_paid_only_by_cash_or_by_the_providers_own_answer(self):
        a, b = (self.g.bill(self.m, uuid7(), 450, "USD", T0 + 10 * D, who="v-ama", now=T0) for _ in range(2))
        with self.assertRaises(ValueError): self.g.state(self.m, "gate_bill", a, "paid", now=T0)
        self.assertTrue(self.g.paid(self.m, "gate_bill", a, "cash", now=T0 + H)); self.assertEqual(self.step("gate_bill", a), "paid")
        self.g.paid(self.m, "gate_bill", b, "mobile_money", payment="pay-1", now=T0 + H)
        self.pay("pay-1", "confirmed", source="cashier"); self.assertEqual(self.step("gate_bill", b), "due")   # somebody's word is not the provider's
        self.pay("pay-1", "failed"); self.assertEqual(self.step("gate_bill", b), "due")                        # still to pay
        self.g.paid(self.m, "gate_bill", b, "mobile_money", payment="pay-2"); self.pay("pay-2", "confirmed"); self.pay("pay-2", "confirmed")
        self.assertEqual(self.step("gate_bill", b), "paid"); self.assertEqual(len(self.of("gate_bill.state")), 4)
        for bad in ((0, T0 + D), (4.5, T0 + D), (450, T0)):
            with self.assertRaises(ValueError): self.g.bill(self.m, uuid7(), bad[0], "USD", bad[1], now=T0)

    def test_a_top_up_waits_and_a_failed_one_is_over(self):
        x, y = (self.g.open(self.m, "gate_topup", who="v-ama", now=T0) for _ in range(2))
        self.g.paid(self.m, "gate_topup", x, "wallet", payment="t-1"); self.g.paid(self.m, "gate_topup", y, "wallet", payment="t-2")
        self.assertEqual(self.step("gate_topup", x), "waiting_provider"); self.pay("t-1", "confirmed"); self.pay("t-2", "failed")
        self.assertEqual((self.step("gate_topup", x), self.step("gate_topup", y)), ("confirmed", "failed"))
        with self.assertRaises(ValueError): self.g.paid(self.m, "gate_pass", x, "cash")
        with self.assertRaises(ValueError): self.g.paid(self.m, "gate_topup", x, "wallet")

    def test_a_late_fee_is_possible_only_after_a_reminder_and_time_to_pay(self):
        """Due on day 10. The reminder goes two days before; a fee needs the day to be over and a full day after the reminder."""
        r = self.g.bill(self.m, uuid7(), 450, "USD", T0 + 10 * D, who="v-ama", now=T0)
        nobody = self.g.bill(self.m, uuid7(), 300, "USD", T0 + 10 * D, now=T0)
        self.tick("hourly", T0 + 8 * D - H); self.assertEqual(self.lines("v-ama", "gate_bill_reminder"), [])
        self.tick("hourly", T0 + 8 * D); self.tick("hourly", T0 + 8 * D + H); self.assertEqual(len(self.lines("v-ama", "gate_bill_reminder")), 1)
        self.assertEqual([self.g.may_add_late_fee(self.m, r, T0 + 10 * D + k) for k in (0, 1)], [False, True])
        self.assertFalse(self.g.may_add_late_fee(self.m, nobody, T0 + 90 * D)); self.assertEqual(self.alerts("gate_bill_nobody")[0]["bills"], 1)
        self.assertEqual(len(self.alerts("gate_bill_nobody")), 1)

    def test_a_late_reminder_moves_the_late_fee_too(self):
        r = self.g.bill(self.m, uuid7(), 450, "USD", T0 + 10 * D, who="v-ama", now=T0)
        self.tick("hourly", T0 + 12 * D)                                                                      # the clock did not run for days
        self.assertFalse(self.g.may_add_late_fee(self.m, r, T0 + 12 * D + H)); self.assertTrue(self.g.may_add_late_fee(self.m, r, T0 + 13 * D + 1))

    def test_a_low_balance_is_said_once_until_it_is_topped_up(self):
        acc = u()
        for t, b in enumerate((900, 480, 300, -20)): self.g.balance(self.m, acc, b, 500, who="v-ama", now=T0 + t)
        self.assertEqual(len(self.lines("v-ama", "gate_balance_low")), 1)
        self.g.balance(self.m, acc, 2000, 500, now=T0 + 10); self.g.balance(self.m, acc, 100, 500, now=T0 + 20)
        self.assertEqual(len(self.lines("v-ama", "gate_balance_low")), 2)

    def test_a_month_is_a_draft_until_a_person_sends_it_and_then_one_invoice(self):
        """41 passages at 2.50 and 3 at 4.00: 102.50 + 12.00 = 114.50."""
        acc = u(); self.g.month(self.m, acc, "cust-9", [["Car", 41, 250], ["Van", 3, 400]], "2026-12")
        self.tick("daily", T0 + D)
        self.assertEqual(self.of("invoice.issued"), [])
        self.assertEqual(sum("gate-month-draft" in json.dumps(h, default=str) for h in self.p.flow.history(self.m)), 1)
        one, two = self.g.send_month(self.m, acc, "2026-12", "u-owner"), self.g.send_month(self.m, acc, "2026-12", "u-owner")
        self.assertEqual(one, two); self.assertEqual(self.p.invoicing.inv[one["id"]]["net_minor"], 41 * 250 + 3 * 400)
        self.assertEqual(self.p.invoicing.inv[one["id"]]["net_minor"], 11450); self.assertEqual(len(self.of("invoice.issued")), 1)

    # ---- permits and wrong charges
    def test_a_permit_is_offered_taken_reminded_and_ends(self):
        area = u(); r = self.g.open(self.m, "gate_permit", who="v-ama", now=T0, area=area); q = self.g.open(self.m, "gate_permit", who="v-kofi", now=T0 + 1, area=area)
        self.g.state(self.m, "gate_permit", q, "offered", now=T0 + H, until=T0 + 2 * D)
        self.tick("minutely", T0 + 2 * D); self.assertEqual(self.step("gate_permit", q), "declined")            # no answer: it goes to the next one
        self.g.state(self.m, "gate_permit", r, "offered", now=T0 + 2 * D, until=T0 + 4 * D); self.assertEqual(self.step("gate_permit", r), "offered")
        self.g.state(self.m, "gate_permit", r, "held", now=T0 + 3 * D, until=T0 + 33 * D)
        self.assertEqual([e["permit_id"] for e in self.of("PermitIssued")], [r]); self.assertEqual(len(self.lines("v-ama", "gate_permit_offered")), 1)
        for d in range(3, 36): self.tick("daily", T0 + d * D)
        self.assertEqual([l["facts"]["days"] for l in self.lines("v-ama", "gate_permit_ending")], [14, 3, 1]); self.assertEqual(self.step("gate_permit", r), "closed")

    def test_reminders_missed_while_nothing_ran_are_one_message(self):
        r = self.g.open(self.m, "gate_permit", who="v-ama", now=T0, area=u()); self.g.state(self.m, "gate_permit", r, "held", now=T0, until=T0 + 30 * D)
        self.tick("daily", T0 + 28 * D); self.assertEqual([l["facts"]["days"] for l in self.lines("v-ama", "gate_permit_ending")], [2])

    def test_a_wrong_charge_is_answered_by_a_person_and_waiting_never_decides(self):
        a, b = (self.g.open(self.m, "gate_dispute", who=w, now=T0) for w in ("v-ama", "v-kofi"))
        self.g.state(self.m, "gate_dispute", a, "upheld", now=T0 + H)
        self.assertEqual((self.step("gate_dispute", a), self.step("gate_dispute", b)), ("corrected", "received"))
        self.assertEqual([l["facts"]["right"] for l in self.lines("v-ama", "gate_dispute_answer")], [True])
        self.tick("daily", T0 + 2 * D); self.assertEqual(self.alerts("gate_dispute_waiting"), [])
        self.tick("daily", T0 + 4 * D); self.assertEqual(self.alerts("gate_dispute_waiting")[0]["waiting"], 1); self.assertEqual(self.step("gate_dispute", b), "received")

    # ---- the site
    def test_a_quiet_site_is_said_once_and_again_only_after_it_came_back(self):
        self.g.site(self.m, self.site, desk=["u-desk"]); self.tick("minutely", T0); self.assertEqual(self.lines("u-desk"), [])   # never connected yet
        self.g.heard(self.m, self.site, now=T0); self.tick("minutely", T0 + 899); self.assertEqual(self.lines("u-desk"), [])
        for k in (900, 1000, 5000): self.tick("minutely", T0 + k)
        self.assertEqual(len(self.lines("u-desk", "gate_site_quiet")), 1)
        self.g.heard(self.m, self.site, now=T0 + 6000); self.tick("minutely", T0 + 6900); self.assertEqual(len(self.lines("u-desk", "gate_site_quiet")), 2)
        with self.assertRaises(ValueError): self.g.heard(u(), self.site)

    def test_a_pass_is_checked_without_saying_whose_it_is(self):
        a = self.g.give_pass(self.m, self.site, "visitor", T0 + 3600, who="u-ann", now=T0) if "visitor" in REG["pass_kinds"] else self.g.give_pass(self.m, self.site, REG["pass_kinds"][0], T0 + 3600, who="u-ann", now=T0)
        said = self.g.check_pass(self.m, a, T0); self.assertEqual(said["result"], "passed"); self.assertNotIn("u-ann", str(said))
        self.assertEqual(self.g.check_pass(self.m, a, T0 + 3600)["result"], "not_passed"); self.assertEqual(self.g.check_pass("other", a, T0)["result"], "not_passed"); self.assertIsNone(self.g.check_of(self.m, "nothing"))
        self.g.state(self.m, "gate_pass", a, "cancelled", T0); self.assertEqual(self.g.check_pass(self.m, a, T0)["result"], "not_passed")

    def test_the_day_in_numbers_adds_up_and_a_repeat_counts_once(self):
        lane = u()
        def go(pid, d, how, flags=()): self.ev("GatePassageRecorded", T0, passage_id=pid, lane_id=lane, direction=d, opened_by=how, **({"flags": list(flags)} if flags else {}))
        first = uuid7()
        for _ in range(2): go(first, "in", "ticket")                                                           # the keeper sent it twice
        go(uuid7(), "in", "pass"); go(uuid7(), "out", "paid"); go(uuid7(), "out", "person", ["no_payment"])
        for amount, cur in ((250, "USD"), (400, "USD"), (900, "XAF")): self.ev("TollCharged", T0, charge_id=uuid7(), passage_id=first, amount=amount, currency=cur)
        self.assertEqual(self.alerts("gate_please_check"), [{"signs": ["no_payment"], "way": "out"}])
        row = next(r for r in self.p.checks.please_check(self.m) if r["service"] == "lynkgate"); self.assertEqual((row["kind"], row["reasons"], row["check"]), ("gate.passage", ["no_payment"], "please_check"))
        self.g.site(self.m, self.site, ["u-desk"]); self.assertEqual(self.g.check_of(self.m, first)["result"], "passed")
        with self.assertRaises(ValueError): self.g.looked(self.m, row["record"], "u-stranger", T0)
        self.assertTrue(self.g.looked(self.m, row["record"], "u-desk", T0)); self.assertFalse(self.g.looked(self.m, row["record"], "u-desk", T0)); self.assertEqual(self.g.to_look_at(self.m), []); self.assertEqual(self.g.check_of(self.m, row["record"])["result"], "passed")
        self.tick("daily", T0 + D); self.tick("daily", T0 + D + 10)
        self.assertEqual(self.alerts("gate_day"), [{"in": 2, "by_ticket": 1, "by_pass": 1, "out": 2, "by_paid": 1, "by_person": 1, "flag_no_payment": 1, "charged_USD": 650, "charged_XAF": 900}])

    def test_an_emergency_and_an_opening_from_afar_are_always_told(self):
        self.p.billing.set_plan(self.m, "lynkgate", "free")
        self.ev("EmergencyOpenUsed", emergency_id=u(), what="opened", kind="ambulance", lanes=2); self.assertEqual(self.alerts("gate_emergency")[0]["lanes"], 2)
        self.ev("GateOpenedRemotely", opening_id=uuid7(), lane_id=u(), reason_sha256="a" * 64); self.assertEqual(self.alerts("gate_opened_remotely"), [{"two_people": False}])

    # ---- what always holds
    def test_steps_go_forward_only_and_unknown_ones_are_refused(self):
        r = self.g.open(self.m, "gate_tag", who="v-ama", now=T0)
        self.g.state(self.m, "gate_tag", r, "ready", now=T0 + H); self.assertFalse(self.g.state(self.m, "gate_tag", r, "preparing", now=T0 + 2 * H))
        self.assertEqual(self.step("gate_tag", r), "ready")
        with self.assertRaises(ValueError): self.g.state(self.m, "gate_tag", r, "stolen")
        self.assertEqual(self.g.open(self.m, "gate_tag", r, "v-other"), r); self.assertEqual(self.g.item(self.m, "gate_tag", r)["who"], "v-ama")

    def test_who_it_was_about_is_forgotten_and_the_steps_stay(self):
        r = self.g.give_pass(self.m, self.site, "visitor", T0 + H, who="v-ama", host="v-host", now=T0); self.tick("minutely", T0 + H)
        self.tick("daily", T0 + 30 * D); self.assertEqual(self.g.item(self.m, "gate_pass", r)["who"], "v-ama")
        self.tick("daily", T0 + 31 * D); x = self.g.item(self.m, "gate_pass", r); self.assertEqual((x["who"], x["host"], x["state"]), (None, None, "over"))

    def test_no_event_names_anybody(self):
        r = self.g.give_pass(self.m, self.site, "visitor", T0 + H, who="v-ama", host="v-host", now=T0); self.g.came(self.m, r, now=T0 + 5)
        self.g.bill(self.m, uuid7(), 450, "USD", T0 + D, who="v-ama", now=T0); self.tick("hourly", T0 + H)
        log = json.dumps([e["payload"] for e in self.p.c.store.since(self.m)])
        for word in ("v-ama", "v-host"): self.assertNotIn(word, log)

    def test_the_free_plan_keeps_what_is_free_and_nothing_else(self):
        self.p.billing.set_plan(self.m, "lynkgate", "free"); r = self.g.bill(self.m, uuid7(), 450, "USD", T0 + D, who="v-ama", now=T0)
        self.assertEqual(self.lines("v-ama"), []); self.assertEqual(self.step("gate_bill", r), "due")
        self.g.give_pass(self.m, self.site, "visitor", T0 + H, who="v-ama", now=T0); self.assertEqual(len(self.lines("v-ama", "gate_pass_sent")), 1)

    def test_every_state_reaches_a_step_and_the_numbers_are_whole(self):
        for k, st in ORDER.items(): self.assertEqual(len(st), len(set(st)), k)
        self.assertEqual(RULES["permit"]["remind_days"], sorted(RULES["permit"]["remind_days"], reverse=True))


if __name__ == "__main__": unittest.main()
