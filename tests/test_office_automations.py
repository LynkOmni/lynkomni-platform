"""The automations of build section 4 (services/office_automations.py; catch-up 10): each one is registered, has a handler, runs
through LynkFlow from the fact or schedule the register names, does its work only through the service that owns the records,
runs once, and can be switched off."""
import os, time, unittest
from services.flow import REGISTER
from services.platform import Platform

LINES = [{"qty_milli": 2000, "unit_minor": 1000}]
T0 = 1_800_000_000
DAY = 86400


def ran(out, aid): return [r for r in out if r["automation"] == aid]


class Section4Automations(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW")
        self.f, self.oa = self.p.flow, self.p.office_auto
        for fam in ("lynkinv", "lynkacc", "lynkcrm", "lynkstat", "lynkfiles"):
            self.p.billing.set_plan("m1", fam, "max")

    def runs(self, aid): return [h for h in self.f.history("m1", 500) if h["automation"] == aid]

    def test_every_section_4_automation_has_its_handler_and_names_its_code(self):
        for a in REGISTER.values():
            if str(a["build_section"]) == "4":
                self.assertTrue(a.get("implemented_by") and not a["implemented_by"].startswith("planned"), a["id"])
                if "office_automations.py" in a["implemented_by"]:
                    self.assertTrue(a["id"] in self.f.handlers, a["id"])

    # ---- LynkAcc
    def test_bank_match_pairs_lines_with_payments_and_leaves_the_rest_for_a_person(self):
        r = self.p.invoicing.issue("m1", "c1", LINES)
        self.p.invoicing.record_payment("m1", r["id"], "mobile_money", 2360, provider_confirmed=True, payment_ref="t1")
        self.p.books.import_statement("m1", [{"id": "L1", "amount": 2360, "day": T0 // DAY, "ref": "t1"}, {"id": "L2", "amount": 55, "day": T0 // DAY, "ref": "zz"}])
        did = self.runs("bank-match")[0]["did"]
        self.assertEqual((did["matched"], did["to_review"]), (1, 1))
        self.p.books.import_statement("m1", [{"id": "L1", "amount": 2360, "day": T0 // DAY, "ref": "t1"}, {"id": "L2", "amount": 55, "day": T0 // DAY, "ref": "zz"}])
        self.assertEqual(len(self.runs("bank-match")), 1, "the same statement is never matched twice")

    def test_expense_categorise_learns_from_the_owners_correction(self):
        self.assertEqual(self.oa.fire("m1", "ExpenseRecorded", {"supplier": "Water Co", "account": "6000", "bill": "b1"}, now=T0), [])
        self.oa.fire("m1", "ExpenseRecorded", {"supplier": "Water Co", "corrected_account": "6200"}, now=T0)
        out = ran(self.oa.fire("m1", "ExpenseRecorded", {"supplier": "water co", "account": "6000", "bill": "b2"}, now=T0), "expense-categorise")
        self.assertEqual(out[0]["suggested_account"], "6200")

    def test_month_close_tax_and_payroll_only_prepare(self):
        out = ran(self.f.tick("month_end", ["m1"], now=T0), "month-close-checklist")
        self.assertEqual(out[0]["health"], 0); self.assertIn("bank_matched", out[0]["missing"])
        self.p.invoicing.issue("m1", "c1", LINES)
        tax = ran(self.f.tick("tax_period_end", ["m1"], now=T0), "tax-return-prepare")
        self.assertEqual((tax[0]["tax_collected_minor"], tax[0]["level"]), (360, "draft"))
        self.assertEqual(ran(self.f.tick("pay_day", ["m1"], now=T0), "payroll-run-prepare"), [], "nobody on payroll: nothing is prepared")

    # ---- LynkInv
    def test_recurring_invoice_is_issued_once_per_period(self):
        self.p.invoicing.schedule("m1", "c1", LINES, 30, T0 // DAY)
        out = ran(self.f.tick("invoice_date", ["m1"], now=T0), "recurring-invoice-issue")
        self.assertEqual(len(out[0]["issued"]), 1)
        self.assertEqual(self.f.tick("invoice_date", ["m1"], now=T0 + DAY), [])

    def test_reminders_stop_when_paid_and_payment_match_runs_on_confirmation(self):
        r = self.p.invoicing.issue("m1", "c1", LINES)
        late = self.p.invoicing.inv[r["id"]]["due_at"] + 40 * DAY
        out = ran(self.f.tick("due_dates", ["m1"], now=late), "invoice-reminders")
        self.assertTrue(out and out[0]["reminders"][0]["invoice"] == r["id"])
        self.p.invoicing.record_payment("m1", r["id"], "mobile_money", 2360, provider_confirmed=True, payment_ref="t9")
        self.assertEqual(len(self.runs("payment-match")), 1)
        self.assertEqual(ran(self.f.tick("due_dates", ["m1"], now=late + 8 * DAY), "invoice-reminders"), [], "a paid invoice is never reminded")

    def test_cash_is_not_a_provider_confirmation_and_a_refund_drafts_a_credit_note(self):
        r = self.p.invoicing.issue("m1", "c1", LINES)
        self.p.invoicing.record_payment("m1", r["id"], "cash", 2360)
        self.assertEqual(self.runs("payment-match"), [])
        out = ran(self.oa.fire("m1", "RefundConfirmed", {"invoice": r["id"], "amount_minor": 500, "ref": "rf1"}, now=T0), "refund-credit-note")
        self.assertEqual((out[0]["credit_note_minor"], out[0]["level"]), (500, "draft"))
        self.assertEqual(self.p.invoicing.inv[r["id"]]["credited_minor"], 0, "the draft changes nothing until a person confirms")

    # ---- LynkCRM
    def test_duplicates_greetings_lapsed_and_follow_ups(self):
        a = self.p.crm.create("m1", "owner", "customer", name="Ada Obi", email="ada@example.com")
        b = self.p.crm.create("m1", "owner", "customer", name="Ada Obi", email="ada@example.com")
        out = ran(self.f.tick("weekly", ["m1"], now=T0), "duplicate-customers")
        self.assertEqual(sorted(out[0]["groups"][0]), sorted([a, b]))
        q = self.p.invoicing.quote("m1", "c1", LINES)
        self.assertEqual(self.runs("follow-up-tasks"), [], "a quote just sent needs no follow-up")
        out = ran(self.f.tick("daily", ["m1"], now=time.time() + 8 * DAY), "follow-up-tasks")
        self.assertEqual(out[0]["tasks"], [q])
        self.assertEqual(ran(self.f.tick("daily", ["m1"], now=time.time() + 10 * DAY), "follow-up-tasks"), [], "one task per quote")

    def test_warranty_and_repair_messages_need_the_customers_consent(self):
        c = self.p.crm.create("m1", "owner", "customer", name="Ben")
        ends = time.strftime("%Y-%m-%d", time.gmtime(T0 + 10 * DAY))
        self.oa.add_warranty("m1", c, "Fridge", ends)
        self.assertEqual(ran(self.f.tick("daily", ["m1"], now=T0), "warranty-reminder"), [], "no consent, no message")
        self.p.crm.consent("m1", c, "email", True, basis="contract")
        out = ran(self.f.tick("daily", ["m1"], now=T0 + DAY), "warranty-reminder")
        self.assertEqual(len(out[0]["reminded"]), 1)
        self.assertEqual(ran(self.f.tick("daily", ["m1"], now=T0 + 2 * DAY), "warranty-reminder"), [], "told once")
        rid = self.oa.open_repair("m1", c, "Fridge", now=T0)
        self.oa.move_repair("m1", rid, "checked")
        self.assertEqual(self.runs("repair-status")[0]["did"]["channel"], "email")
        with self.assertRaises(ValueError): self.oa.move_repair("m1", rid, "received")

    # ---- LynkStat
    def test_stat_reports_come_from_the_figures_and_run_once(self):
        self.p.invoicing.issue("m1", "c1", LINES)
        self.assertEqual(ran(self.f.tick("owner_time", ["m1"], now=T0), "daily-alert")[0]["figures"]["orders"], 1)
        self.assertEqual(ran(self.f.tick("monday", ["m1"], now=T0), "weekly-insight")[0]["notes"], ["more_open_than_paid"])
        rep = ran(self.f.tick("month_end", ["m1"], now=T0), "monthly-report")
        self.assertEqual(rep[0]["report"]["sales"], 2000)
        cash = ran(self.f.tick("weekly", ["m1"], now=T0), "cash-forecast")
        self.assertEqual((cash[0]["to_come_in_minor"], cash[0]["expected_minor"], cash[0]["labelled"]), (2360, 2360, "estimate"))
        low = ran(self.oa.fire("m1", "stock", {}, now=T0), "stock-out-forecast")
        self.assertEqual(low, [])

    def test_anomaly_watch_is_a_flag_once_a_day(self):
        for i in range(5):
            self.p.c.store.append("m1", "server", "refund.recorded", {"amount_minor": 100, "n": i})
        self.assertEqual(len(self.runs("anomaly-watch")), 1)
        self.assertEqual(self.runs("anomaly-watch")[0]["did"]["found"], ["refunds"])

    # ---- LynkFiles
    def test_signature_reminders_expiry_and_share_links(self):
        d = self.p.files.store("m1", "owner", "customer", "c1", "contract", b"%PDF-1.4 a contract")
        rid, _ = self.p.files.request_signatures("m1", d, "owner", ["Ada <ada@example.com>"])
        now = time.time()
        self.assertEqual(ran(self.f.tick("daily", ["m1"], now=now + DAY), "docs-signature-reminder"), [])
        out = ran(self.f.tick("daily", ["m1"], now=now + 4 * DAY), "docs-signature-reminder")
        self.assertEqual(out[0]["reminded"], [[rid, "after"]])
        lid = self.p.files.share("m1", d, "owner", days=1)
        lid = lid[0] if isinstance(lid, (tuple, list)) else lid
        self.p.files.now = lambda: now + 40 * DAY
        self.assertEqual(ran(self.f.tick("hourly", ["m1"], now=now + 40 * DAY), "share-link-expiry")[0]["stopped"], 1)
        self.assertEqual(ran(self.f.tick("daily", ["m1"], now=now + 40 * DAY), "signature-request-expiry")[0]["expired"], [rid])

    # ---- LynkVote
    def test_vote_invites_reminds_closes_on_time_and_tells_the_result(self):
        from core import vote_crypto as V
        v, rng = self.p.vote, V.seeded_rng("oa")
        self.p.billing.set_plan("m1", "lynkvote", "max")
        vid = v.create("m1", "owner", "election_one_seat", "plurality", ["A", "B"], closes_at=T0 + DAY)
        v.key_ceremony("m1", vid, rng)
        header = ["ref", "name", "email", "group", "weight"]
        v.import_roll("m1", vid, "upload", header, [[f"M{i}", f"N{i}", f"n{i}@example.com", "north", ""] for i in range(1, 4)], "consent-1")
        v.lock_roll("m1", vid); v.open("m1", vid)
        self.assertEqual(self.runs("vote-invite-on-open")[0]["did"]["invited"], 3)
        self.assertEqual(ran(self.f.tick("hourly", ["m1"], now=T0), "vote-close-on-time"), [], "not before its time")
        self.f.set_on("m1", "vote-reminder-rounds")
        vv = v.votes.get(vid); vv["rules"] = {**vv["rules"], "reminders": [T0 + 3600]}
        out = self.f.tick("hourly", ["m1"], now=T0 + 2 * 3600)
        self.assertEqual(ran(out, "vote-reminder-rounds")[0]["rounds"], [[vid, 1, 3]])
        closed = ran(self.f.tick("hourly", ["m1"], now=T0 + DAY + 1), "vote-close-on-time")
        self.assertEqual(closed[0]["closed"], [[vid, 0]])
        self.assertEqual(v.votes.get(vid)["state"], "closed")
        self.p.cloud.signal("m1", "VoteResultsShown", {"vote_id": vid, "shown": False, "role": "owner"}, now=T0 + 2 * DAY); self.assertEqual(self.runs("vote-results-notice"), [], "taken back: nobody is told")
        self.p.cloud.signal("m1", "VoteResultsShown", {"vote_id": vid, "shown": True, "role": "owner"}, now=T0 + 2 * DAY)
        self.assertEqual(self.runs("vote-results-notice")[0]["did"]["told"], 3)

    def test_vote_roll_sync_is_a_draft_before_the_roll_locks(self):
        self.p.billing.set_plan("m1", "lynkvote", "max")
        vid = self.p.vote.create("m1", "owner", "election_one_seat", "plurality", ["A", "B"])
        self.f.set_on("m1", "vote-roll-sync")
        self.oa_members = ["M1", "M2"]
        self.f.handlers["vote-roll-sync"](self.f, "m1", {"members": ["M1", "M2"]}, T0)
        out = self.f.handlers["vote-roll-sync"](self.f, "m1", {"members": ["M1", "M2", "M3"]}, T0)
        self.assertEqual(out["updates"], [{"vote": vid, "add": 3, "remove": 0}])
        self.assertEqual(REGISTER["vote-roll-sync"]["level"], "draft")

    # ---- LynkBooking and LynkExchange
    def test_booking_money_and_commission_are_recorded_once(self):
        ev = lambda t, **pl: self.p.c.store.append("m1", "server", t, pl)
        ev("BookingConfirmed", booking_id="b1", kind="appointment", place_id="pl1", starts_at="2027-03-01T10:00:00Z", minutes=60, guests=1,
           total=30000, currency="USD", source="lynkbooking", first_visit=True, customer_id=None)
        ev("BookingPaid", booking_id="b1", part="deposit", amount=10000, currency="USD", provider_reference="p0")
        self.assertEqual(self.runs("booking-commission-record"), [], "money only held is never charged")
        ev("BookingPaid", booking_id="b1", part="balance", amount=20000, currency="USD", provider_reference="p1", complete=True)
        self.assertEqual(len(self.runs("booking-money-to-books")), 2)
        com = self.runs("booking-commission-record")
        self.assertEqual(len(com), 1); self.assertGreater(com[0]["did"]["commission_minor"], 0)
        self.assertEqual(len(self.p.c.store.of("m1", "BookingCommissionRecorded")), 1)
        ev("BookingPaid", booking_id="b1", part="extra", amount=100, currency="USD", provider_reference="p2", complete=True)
        self.assertEqual(len(self.runs("booking-commission-record")), 1, "commission is recorded once")

    def test_the_people_links_are_off_until_switched_on_and_name_nobody(self):
        c = self.p.crm.create("m1", "owner", "customer", name="Cy")
        ev = {"id": "e1", "type": "TicketServed", "payload": {"ticket_id": "t1", "counter_id": "k1", "customer_id": c}}
        self.assertEqual(self.f.on_event("m1", ev, now=T0), [], "off by default")
        self.f.set_on("m1", "queue-visits-to-crm")
        self.assertEqual(ran(self.f.on_event("m1", {**ev, "id": "e2"}, now=T0), "queue-visits-to-crm")[0]["record"], c)
        self.assertIn("t1", self.p.crm.recs[c]["activities"])
        self.f.set_on("m1", "attend-hours-to-payroll")
        out = ran(self.f.on_event("m1", {"id": "e3", "type": "CheckedOut", "payload": {"member_id": "s1", "record_id": "r1", "minutes": 480}}, now=T0), "attend-hours-to-payroll")
        self.assertEqual((out[0]["minutes"], out[0]["level"]), (480, "draft"))

    # ---- the ad share
    def test_ad_earnings_are_recorded_once_a_month(self):
        ts = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(T0))
        self.p.c.store.append("m1", "server", "ad.share.earned", {"amount_minor": 700, "currency": "RWF"}, ts=ts)
        out = ran(self.f.tick("month_end", ["m1"], now=T0 + 28 * DAY), "ads-earnings-to-books")
        self.assertEqual(len(out[0]["recorded"]), 1)
        self.assertEqual(len(self.p.c.store.of("m1", "AdEarningsRecorded")), 1)

    def test_an_automation_switched_off_does_not_run(self):
        self.f.set_off("m1", "daily-alert")
        self.assertEqual(ran(self.f.tick("owner_time", ["m1"], now=T0), "daily-alert"), [])


if __name__ == "__main__":
    unittest.main()
