"""LynkCart in the cloud (SERVICES UPDATE, blueprint 67.10) and LynkRecover's Fix my payment (67.9): pay links, baskets,
collect from many, donations, digital goods, reminders and the fix link, with their six automations. Every figure is worked by
hand in the comment beside it."""
import json
import os
import unittest
import uuid

from core import checkout as C
from services import tracking as T

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0 = T.epoch("2026-11-09T10:00:00Z")
H, D = 3600, 86400


class Rules(unittest.TestCase):
    def test_money_is_whole_minor_units(self):
        for bad in (1.5, "100", True, None, 0, -5):
            with self.assertRaises(ValueError): C.whole(bad)
        self.assertEqual(C.whole(1), 1)

    def test_a_basket_total_is_rounded_once_per_line(self):
        # 1.5 of 19.99 = 29.985 -> 2999 (half up); 3 of 2.50 = 750; total 3749
        self.assertEqual(C.basket_total([{"price": 1999, "qty": 1500}, {"price": 250, "qty": 3000}]), 3749)
        # 0.333 of 1.00 = 33.3 -> 33
        self.assertEqual(C.basket_total([{"price": 100, "qty": 333}]), 33)
        with self.assertRaises(ValueError): C.basket_total([])

    def test_shares_add_up_exactly(self):
        # 1000 / 3 = 333 remainder 1: the first member carries the extra unit
        self.assertEqual(C.equal_shares(1000, ["a", "b", "c"]), {"a": 334, "b": 333, "c": 333})
        # 100 / 7 = 14 remainder 2
        s = C.equal_shares(100, list("abcdefg")); self.assertEqual(sum(s.values()), 100); self.assertEqual([s[k] for k in "abcdefg"], [15, 15, 14, 14, 14, 14, 14])
        self.assertEqual(C.own_shares(900, {"a": 500, "b": 400}), {"a": 500, "b": 400})
        with self.assertRaises(ValueError): C.own_shares(900, {"a": 500, "b": 300})
        with self.assertRaises(ValueError): C.equal_shares(100, ["a"])
        with self.assertRaises(ValueError): C.equal_shares(100, ["a", "a"])

    def test_states_and_what_may_be_asked(self):
        end = T0 + 30 * D
        self.assertEqual(C.state("pay_link", 1000, 0, end, False, T0), "open")
        self.assertEqual(C.state("pay_link", 1000, 400, end, False, T0), "part_paid")
        self.assertEqual(C.state("pay_link", 1000, 1000, end, True, end + 1), "paid")        # paid stays paid, whatever comes after
        self.assertEqual(C.state("pay_link", 1000, 400, end, False, end), "ended")
        self.assertEqual(C.state("basket", 1000, 0, end, True, T0), "stopped")
        self.assertEqual(C.state("donation", None, 5000, end, False, T0), "open")            # a donation page stays open
        self.assertIsNone(C.may_ask("pay_link", "part_paid", 600, 600))
        self.assertEqual(C.may_ask("pay_link", "open", 1001, 1000), "more_than_due")
        self.assertIsNone(C.may_ask("pay_link", "open", 300, 1000))                          # a pay link may be paid in parts
        self.assertEqual(C.may_ask("basket", "open", 300, 1000), "parts_not_allowed")
        self.assertEqual(C.may_ask("basket", "ended", 1000, 1000), "ended")
        self.assertEqual(C.may_ask("donation", "open", 0, None), "bad_amount")
        self.assertIsNone(C.may_ask("donation", "open", 250, None))

    def test_one_reminder_after_the_wait_and_only_with_a_yes_where_it_is_optional(self):
        self.assertFalse(C.reminder_due("pay_link", T0, 0, True, T0 + 23 * H))
        self.assertTrue(C.reminder_due("pay_link", T0, 0, True, T0 + 24 * H))
        self.assertFalse(C.reminder_due("pay_link", T0, 0, False, T0 + 99 * H))               # no yes, no reminder
        self.assertFalse(C.reminder_due("pay_link", T0, 1, True, T0 + 99 * H))                # once
        self.assertTrue(C.reminder_due("collect", T0, 0, False, T0 + 72 * H))                 # a share owed is transactional
        self.assertFalse(C.reminder_due("donation", T0, 0, True, T0 + 99 * H))                # nobody is reminded to donate

    def test_the_fix_link_gives_a_plain_reason_and_ends(self):
        self.assertEqual(C.fix_advice("insufficient_funds"), {"reason": "insufficient_funds", "advice": "add_money_or_other_way", "retry": True})
        self.assertEqual(C.fix_advice("ERR_51_XYZ")["reason"], "unknown")                     # never the provider's own code
        self.assertEqual(C.fix_open(T0, 1, "declined", T0 + 71 * H), "open")
        self.assertEqual(C.fix_open(T0, 1, "declined", T0 + 72 * H), "ended")
        self.assertEqual(C.fix_open(T0, 3, "declined", T0 + H), "no_more_tries")
        self.assertEqual(C.fix_open(T0, 1, "stopped_for_safety", T0 + H), "no_more_tries")

    def test_receipts_and_downloads(self):
        self.assertEqual(C.receipt_kind({}), "payment_receipt"); self.assertEqual(C.receipt_kind(None), "payment_receipt")
        self.assertEqual(C.receipt_kind({"checkout": {"donor_receipts": "unknown"}}), "payment_receipt")
        self.assertEqual(C.receipt_kind({"checkout": {"donor_receipts": "confirmed"}}), "donor_receipt")
        self.assertEqual(C.download_state(T0, 4, T0 + 6 * D), "open"); self.assertEqual(C.download_state(T0, 5, T0 + D), "used_up"); self.assertEqual(C.download_state(T0, 0, T0 + 7 * D), "ended")

    def test_the_register_agrees_with_the_five_states_and_the_address_map(self):
        states = {"queued", "sent", "accepted", "confirmed", "failed"}
        self.assertEqual(set(C.RULES["shown_state"]), set(C.RULES["states"])); self.assertLessEqual(set(C.RULES["shown_state"].values()), states)
        self.assertLessEqual(set(C.RULES["payment_states"].values()), states)
        with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f: pay = json.load(f)["pay_paths"]
        for p in (C.RULES["link"]["path"], C.RULES["fix"]["path"], C.RULES["digital"]["download_path"]): self.assertIn(p, pay)


class OnTheDevice(unittest.TestCase):
    def test_the_typescript_port_and_its_shared_cases_are_current(self):
        import subprocess, sys
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "checkout_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_word_the_pages_use_is_in_the_word_pack(self):
        import re
        with open(os.path.join(ROOT, "web", "checkout", "strings.en.json"), encoding="utf-8") as f: words = json.load(f)
        with open(os.path.join(ROOT, "ts", "src", "checkoutview.ts"), encoding="utf-8") as f: src = f.read()
        for name in ("cartview.ts", "cartdesk.ts", "cartlinkdesk.ts", "cartdemo.ts", "checkoutlinkview.ts", "shortpayview.ts"):              # LynkCart's basket, the seller's side, and what a printed paper opens
            with open(os.path.join(ROOT, "ts", "src", name), encoding="utf-8") as f: src += f.read()
        with open(os.path.join(ROOT, "web", "emulators", "pay-page", "app.ts"), encoding="utf-8") as f: src += f.read()
        used = set(re.findall(r'"(ckd?_[a-z0-9_]+)"', src)) | {f"ck_c_r_{r}" for r in C.RULES["cart"]["codes"]["refusals"]} | {f"ck_c_every_{e}" for e in C.RULES["cart"]["plan"]["every"]}
        used |= {f"ck_k_{k}" for k in C.RULES["kinds"]} | {f"ck_st_{s}" for s in ("paid", "full", "ended", "stopped")} | {f"ck_l_why_{k}" for k in C.RULES["setup"]["asks"]}
        used |= {f"ck_r_{r}" for r in C.RULES["fix"]["reasons"]} | {f"ck_a_{v['advice']}" for v in C.RULES["fix"]["reasons"].values()}
        used |= {f"ck_ch_{x}" for x in ("parts", "day", "pause", "stop")} | {f"ck_ch_done_{x}" for x in ("parts", "day", "pause", "stop")}      # LynkRecover's choices
        self.assertEqual(sorted(used - set(words)), [])
        self.assertEqual(sorted(k for k in words if k not in used and k not in ("ck_p_scan", "ck_open_files", "ck_soon_done", "ckd_hint", "ck_c_rate_ended", "ck_c_rate_how", "ck_c_ending")), [])   # these are the pages' own (after paying, Coming soon, an example, a rate that ended, a kept way; the line beside a printed invoice's square code, ts/src/invview.ts)


class InTheCloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"                    # the licensed partner's sandbox: electronic payment is on
        self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.co = self.p.checkout
        self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0)

    def of(self, type_): return [e["payload"] for e in self.p.c.store.of(self.m, type_)]

    def test_a_pay_link_is_paid_in_two_parts_only_on_the_provider_s_word(self):
        made = self.co.make(self.m, "pay_link", "owner", amount=1000, ref="order-1", now=T0)
        self.assertTrue(made["url"].startswith("https://pay.lynkomni.com/link#")); self.assertTrue(made["url"].endswith(made["code"]))
        v = self.co.open(made["code"], T0)
        self.assertEqual((v["state"], v["shown"], v["due"], v["pay_ready"]), ("open", "sent", 1000, True))
        self.assertIsNone(self.co.open("not-a-code", T0))
        p1 = self.co.ask(made["code"], amount=400, now=T0 + 60)
        self.assertEqual(self.co.open(made["code"], T0 + 61)["paid"], 0)                     # asked is not paid
        with self.assertRaises(ValueError) as e: self.co.ask(made["code"], amount=600, now=T0 + 62)
        self.assertEqual(str(e.exception), "already_waiting")
        self.assertEqual(self.co.provider_answer(p1, True, reference="SBX-1", now=T0 + 90), "confirmed")
        self.assertEqual(self.co.provider_answer(p1, False, reason="declined", now=T0 + 95), "confirmed")   # a repeated answer changes nothing
        v = self.co.open(made["code"], T0 + 100)
        self.assertEqual((v["state"], v["paid"], v["due"]), ("part_paid", 400, 600))         # 1000 - 400 = 600
        with self.assertRaises(ValueError) as e: self.co.ask(made["code"], amount=601, now=T0 + 110)
        self.assertEqual(str(e.exception), "more_than_due")
        p2 = self.co.ask(made["code"], now=T0 + 120)                                         # no amount: what is still due
        self.assertEqual(self.co.payment(p2)["amount"], 600)
        self.co.provider_answer(p2, True, now=T0 + 150)
        self.assertEqual(self.co.open(made["code"], T0 + 200)["state"], "paid")
        with self.assertRaises(ValueError) as e: self.co.ask(made["code"], amount=1, now=T0 + 210)
        self.assertEqual(str(e.exception), "paid")
        changed = [x for x in self.of("PaymentStatusChanged") if x["payment_id"] in (p1, p2)]
        self.assertEqual([(x["to_status"], x["source"]) for x in changed], [("confirmed", "provider_callback")] * 2)
        self.assertEqual(self.p.tracking.t.state("payment", p1), "confirmed")                # the payment has its tracker

    def test_no_event_or_stored_link_carries_a_code_or_a_contact(self):
        made = self.co.make(self.m, "pay_link", "owner", amount=500, now=T0)
        pid = self.co.ask(made["code"], contact_ref="vault:abc123", channel="email", now=T0 + 5)
        self.co.provider_answer(pid, False, reason="expired", now=T0 + 9)
        log = json.dumps(self.p.c.store.since(self.m))
        self.assertIn("CheckoutLinkMade", log); self.assertIn("PaymentFailed", log)
        self.assertNotIn(made["code"], log); self.assertNotIn("vault:abc123", log)
        self.assertNotIn(made["code"], json.dumps([k for k in self.co.by_code]))             # only digests are kept
        for url in self.p.checkout_handover.values(): self.assertNotIn(url.split("#")[1], log)

    def test_where_the_partner_is_not_signed_the_link_exists_and_paying_waits(self):
        os.environ.pop("LYNK_MODE", None)
        made = self.co.make(self.m, "pay_link", "owner", amount=500, now=T0)
        self.assertFalse(self.co.open(made["code"], T0)["pay_ready"])
        with self.assertRaises(PermissionError) as e: self.co.ask(made["code"], now=T0)
        self.assertEqual(str(e.exception), "coming_soon")

    def test_a_link_ends_or_is_stopped_and_money_confirmed_stays(self):
        made = self.co.make(self.m, "pay_link", "owner", amount=1000, days=2, now=T0)
        self.co.provider_answer(self.co.ask(made["code"], amount=250, now=T0), True, now=T0 + 5)
        self.assertEqual(self.co.open(made["code"], T0 + 2 * D)["state"], "ended")
        self.assertEqual(self.co.open(made["code"], T0 + 2 * D)["paid"], 250)
        other = self.co.make(self.m, "basket", "owner", items=[{"ref": "sku-1", "price": 300, "qty": 2000}], now=T0)   # 2 of 3.00 = 600
        self.assertEqual(self.co.open(other["code"], T0)["total"], 600)
        self.assertEqual(self.co.stop(self.m, other["link"], "owner", T0 + 9), "stopped")
        with self.assertRaises(ValueError): self.co.stop(str(uuid.uuid4()), other["link"], "owner")
        with self.assertRaises(ValueError): self.co.make(self.m, "pay_link", "owner", amount=100, days=91, now=T0)

    def test_collect_from_many_each_member_pays_their_own_share_once(self):
        made = self.co.make(self.m, "collect", "owner", amount=1000, members=["a", "b", "c"], now=T0)
        pa = self.co.ask(made["code"], member="a", now=T0 + 10)
        self.assertEqual(self.co.payment(pa)["amount"], 334)                                 # 1000 / 3: a carries the extra unit
        with self.assertRaises(ValueError): self.co.ask(made["code"], member="z", now=T0 + 11)
        with self.assertRaises(ValueError) as e: self.co.ask(made["code"], member="b", amount=100, now=T0 + 12)
        self.assertEqual(str(e.exception), "parts_not_allowed")
        self.co.provider_answer(pa, True, now=T0 + 20)
        with self.assertRaises(ValueError) as e: self.co.ask(made["code"], member="a", now=T0 + 30)
        self.assertEqual(str(e.exception), "nothing_due")                                    # a has nothing left to pay
        v = self.co.open(made["code"], T0 + 40)
        self.assertEqual((v["paid"], v["due"], v["members"], v["members_paid"]), (334, 666, 3, 1))
        for mb in ("b", "c"): self.co.provider_answer(self.co.ask(made["code"], member=mb, now=T0 + 50), True, now=T0 + 60)
        self.assertEqual(self.co.open(made["code"], T0 + 70)["state"], "paid")               # 334 + 333 + 333 = 1000

    def test_reminders_go_once_and_only_where_agreed(self):
        yes = self.co.make(self.m, "pay_link", "owner", amount=500, now=T0); self.co.note_payer(yes["code"], "vault:p1", "email", "fr", remind_ok=True)
        no = self.co.make(self.m, "pay_link", "owner", amount=500, now=T0); self.co.note_payer(no["code"], "vault:p2", "email", "en", remind_ok=False)
        basket = self.co.make(self.m, "basket", "owner", items=[{"ref": "x", "price": 100, "qty": 1000}], now=T0); self.co.note_payer(basket["code"], "vault:p3", "push", "en", remind_ok=True)
        group = self.co.make(self.m, "collect", "owner", amount=900, members=["a", "b", "c"], now=T0)
        for mb in ("a", "b"): self.co.note_member(group["link"], mb, f"vault:{mb}", "text", "sw")
        self.co.provider_answer(self.co.ask(group["code"], member="a", now=T0 + 5), True, now=T0 + 6)
        self.p.flow.tick("daily", [self.m], now=T0 + 23 * H)
        self.assertEqual(self.of("CheckoutReminderSent"), [])                                # too early
        self.p.flow.tick("daily", [self.m], now=T0 + 2 * D)
        sent = self.of("CheckoutReminderSent")
        self.assertEqual(sorted((x["kind"], x["link"], x["lang"]) for x in sent), sorted([("pay_link", yes["link"], "fr"), ("basket", basket["link"], "en")]))
        self.p.flow.tick("daily", [self.m], now=T0 + 3 * D + H)                              # 72 hours passed: the collection's turn
        sent = self.of("CheckoutReminderSent")
        self.assertEqual([(x["kind"], x["link"]) for x in sent if x["kind"] == "collect"], [("collect", group["link"])])   # b only: a paid, c left no way to be reached
        n = len(sent)
        self.p.flow.tick("daily", [self.m], now=T0 + 9 * D)
        self.assertEqual(len(self.of("CheckoutReminderSent")), n)                            # once each, never again
        for x in sent: self.assertEqual(set(x), {"link", "kind", "channel", "lang", "by_automation"})

    def test_a_failed_payment_sends_the_fix_link_and_trying_again_is_capped(self):
        made = self.co.make(self.m, "pay_link", "owner", amount=800, now=T0)
        p1 = self.co.ask(made["code"], contact_ref="vault:c1", channel="text", lang="fr", now=T0)
        self.assertEqual(self.co.provider_answer(p1, False, reason="insufficient_funds", now=T0 + 30), "failed")
        self.assertEqual(self.co.payment(p1)["shown"], "failed")
        sent = self.of("FixLinkSent")
        self.assertEqual([(x["payment_id"], x["reason"], x["channel"], x["lang"]) for x in sent], [(p1, "insufficient_funds", "text", "fr")])
        url = next(iter(self.p.checkout_handover.values())); code = url.split("#")[1]
        self.assertTrue(url.startswith("https://pay.lynkomni.com/fix#"))
        page = self.co.fix_open(code, T0 + 60)
        self.assertEqual((page["state"], page["advice"], page["amount"], page["tries_left"]), ("open", "add_money_or_other_way", 800, 2))   # 3 tries, 1 used
        p2 = self.co.fix_retry(code, T0 + 90)
        self.assertEqual(self.co.fix_open(code, T0 + 91)["state"], "used")
        with self.assertRaises(ValueError): self.co.fix_retry(code, T0 + 92)
        self.co.provider_answer(p2, False, reason="SOME-CODE-9", now=T0 + 120)               # the provider's own code is never shown
        self.assertEqual(self.of("FixLinkSent")[-1]["reason"], "unknown")
        code2 = list(self.p.checkout_handover.values())[-1].split("#")[1]
        p3 = self.co.fix_retry(code2, T0 + 150); self.co.provider_answer(p3, False, reason="declined", now=T0 + 180)
        code3 = list(self.p.checkout_handover.values())[-1].split("#")[1]
        self.assertEqual(self.co.fix_open(code3, T0 + 200)["state"], "no_more_tries")        # three tries were made
        self.assertEqual(self.co.open(made["code"], T0 + 300)["paid"], 0)

    def test_a_failure_with_nobody_to_reach_sends_nothing(self):
        made = self.co.make(self.m, "pay_link", "owner", amount=800, now=T0)
        self.co.provider_answer(self.co.ask(made["code"], now=T0), False, reason="network", now=T0 + 5)
        self.assertEqual(self.of("FixLinkSent"), []); self.assertEqual(len(self.of("PaymentFailed")), 1)

    def test_digital_goods_are_delivered_once_and_only_after_the_provider_confirms(self):
        made = self.co.make(self.m, "digital", "owner", amount=1200, goods=["doc-1", "doc-2"], now=T0)
        with self.assertRaises(ValueError): self.co.make(self.m, "digital", "owner", amount=1200, now=T0)
        bad = self.co.ask(made["code"], contact_ref="vault:b1", channel="email", now=T0); self.co.provider_answer(bad, False, reason="declined", now=T0 + 5)
        self.assertEqual(self.of("DigitalGoodsDelivered"), [])                               # failed: nothing delivered
        pid = self.co.ask(made["code"], contact_ref="vault:b2", channel="email", now=T0 + 10)
        self.assertEqual(self.of("DigitalGoodsDelivered"), [])                               # asked: nothing delivered
        self.co.provider_answer(pid, True, now=T0 + 20); self.co.provider_answer(pid, True, now=T0 + 25)
        got = self.of("DigitalGoodsDelivered")
        self.assertEqual([(x["payment_id"], x["link"]) for x in got], [(pid, made["link"])])
        self.assertIsNone(self.co.deliver(pid, T0 + 30))                                     # once per payment
        url = [u for u in self.p.checkout_handover.values() if "/download#" in u][0]; code = url.split("#")[1]
        first = self.co.download(code, T0 + 60)
        self.assertEqual((first["state"], first["goods"], first["left"]), ("open", ["doc-1", "doc-2"], 4))
        for _ in range(4): self.co.download(code, T0 + 70)
        self.assertEqual(self.co.download(code, T0 + 80)["state"], "used_up")                # five openings
        self.assertEqual(self.co.download("nope", T0)["state"], "unknown")
        self.assertEqual(self.co.open(made["code"], T0 + 90)["state"], "open")               # many buyers may pay one digital link

    def test_a_donation_receipt_is_never_called_a_tax_receipt_before_the_rule_is_confirmed(self):
        made = self.co.make(self.m, "donation", "owner", suggested=[500, 1000, 2500], goal=100000, now=T0)
        v = self.co.open(made["code"], T0); self.assertEqual((v["suggested"], v["goal"], v["due"]), ([500, 1000, 2500], 100000, None))
        quiet = self.co.ask(made["code"], amount=700, now=T0); self.co.provider_answer(quiet, True, now=T0 + 5)
        self.assertEqual(self.of("DonorReceiptSent"), [])                                    # did not ask for a receipt
        pid = self.co.ask(made["code"], amount=1000, contact_ref="vault:d1", channel="email", lang="en", wants_receipt=True, now=T0 + 10)
        self.co.provider_answer(pid, True, now=T0 + 20)
        sent = self.of("DonorReceiptSent")
        self.assertEqual([(x["payment_id"], x["receipt_kind"]) for x in sent], [(pid, "payment_receipt")])
        self.assertEqual(self.co.open(made["code"], T0 + 30)["paid"], 1700)                  # 700 + 1000
        self.assertNotIn("tax", json.dumps(sent))

    def test_every_checkout_automation_has_its_code_and_none_clashes(self):
        from services.flow import REGISTER
        ids = ("pay-link-reminder", "basket-reminder", "collect-reminder", "fix-my-payment-link", "digital-goods-delivery", "donor-receipt")
        for aid in ids:
            self.assertIn(aid, self.p.flow.handlers); self.assertTrue(REGISTER[aid]["implemented_by"].startswith("services/checkout_automations.py"), aid)
        self.assertEqual([c for c in self.p.flow.clashes(self.m) if c["a"] in ids or c["b"] in ids], [])


if __name__ == "__main__":
    unittest.main()
