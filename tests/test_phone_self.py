"""A person's own things on a phone with no apps (blueprint 103.9 and 69.14; services/phone_self.py): names, leave, and an invoice held on
paper paid by its 12 digits."""
import json
import os
import unittest
import uuid

from core import ids
from services import tracking as T

T0 = T.epoch("2026-12-26T10:00:00Z")
DAY = 86400


class OnTheMenu(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.s, a = self.p.phone_self, self.p.account
        self.ama = a.begin_sign_up("ama.shop", "en", T0, adult_confirmed=True)["person"]
        a.set_legal_name(self.ama, "Ama Serwaa Mensa", self.p.vault.put(self.ama, "legal_name", "Ama Serwaa Mensa")); a.set_display_name(self.ama, "Ama", now=T0)
        self.p.idp.enroll_pin(self.ama, "471926")
        self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Green Court", "shop", "XX", "USD", now=T0); self.p.invoicing.now = lambda: T0
        self.inv = self.p.invoicing.issue(self.m, "vault:tenant-9", [{"name": "Rent, January", "qty_milli": 1000, "unit_minor": 24000, "tax_bp": 0}])["id"]
        self.digits = self.inv[6:].replace("-", "")

    def test_names_follow_the_account_s_own_rules(self):
        self.assertEqual(self.s.names(self.ama, T0), {"shown": "Ama", "username": "ama.shop", "fix": True, "often": False, "asked": None})
        self.assertFalse(self.s.names(self.ama, T0 + 8 * DAY)["fix"])                              # seven days for a typing mistake, then the ID check
        for i, name in enumerate(("Ama S.", "Ama of the market", "Tantie Ama")): self.assertTrue(self.s.act(self.ama, {"show_name": name}, now=T0 + i)["ok"])
        self.assertTrue(self.s.names(self.ama, T0 + 10)["often"])                                  # three changes in 30 days
        self.assertFalse(self.s.act(self.ama, {"show_name": "Again"}, now=T0 + 11)["ok"]); self.assertEqual(self.s.names(self.ama, T0 + 12)["shown"], "Tantie Ama")

    def test_a_typing_mistake_in_the_legal_name_goes_to_the_vault_and_never_to_an_event(self):
        self.assertTrue(self.s.act(self.ama, {"fix_legal": "Ama Serwaa Mensah"}, now=T0 + DAY)["ok"])
        self.assertFalse(self.s.act(self.ama, {"fix_legal": "Somebody Else"}, now=T0 + 9 * DAY)["ok"])
        log = json.dumps([r[0] for r in self.p.c.store.db.execute("select payload from events")]); self.assertNotIn("Mensah", log); self.assertNotIn("Serwaa", log)

    def test_leave_is_only_the_person_s_own_and_only_days(self):
        sid = self.p.hr.add(self.m, "owner", "permanent", "2026-01-05", {"person": self.ama}); other = self.p.hr.add(self.m, "owner", "permanent", "2026-01-05", "Kofi")
        self.p.hr.set_entitlement(self.m, sid, "annual", 24); self.p.hr.set_entitlement(self.m, other, "annual", 40)
        self.assertEqual(self.s.leave(self.ama), [("annual", 24)])                                 # 24 half days = 12 days
        self.assertEqual(self.s.leave("somebody"), [])

    def test_an_invoice_on_paper_is_found_by_its_12_digits_and_paid_once_on_the_provider_s_word(self):
        b = self.s.bill(self.ama, self.digits, T0); self.assertEqual((b["who"], b["amount"], b["currency"], b["payable"]), ("Green Court", 24000, "USD", True))
        self.assertNotIn("tenant", json.dumps(b)); self.assertNotIn("Rent", json.dumps(b))
        self.assertFalse(self.s.act(self.ama, {"pay_bill": self.inv, "pin": "0000"}, now=T0)["ok"])   # the account checks the PIN itself
        one, two = (self.s.act(self.ama, {"pay_bill": self.inv, "pin": "471926"}, now=T0) for _ in range(2))
        self.assertEqual(one["payment"], two["payment"]); self.assertEqual(self.p.invoicing.outstanding(self.inv), 24000)
        self.p.checkout.provider_answer(one["payment"], True, now=T0); self.assertEqual(self.p.invoicing.outstanding(self.inv), 0)
        self.assertFalse(self.s.bill(self.ama, self.digits, T0)["payable"]); self.assertFalse(self.s.act(self.ama, {"pay_bill": self.inv, "pin": "471926"}, now=T0)["ok"])

    def test_wrong_numbers_wait_and_a_duress_pin_changes_and_pays_nothing(self):
        bad = self.digits[:-1] + str((int(self.digits[-1]) + 1) % 10); other = "9" * 11; other += ids.luhn_digit(other)
        for d in (bad, "12", "", other, "abc"): self.assertIsNone(self.s.bill(self.ama, d, T0))
        self.assertEqual(self.s.bill(self.ama, self.digits, T0 + 60), 10)                          # ten minutes from the first wrong one, 9 min 1 s left, rounded up
        self.assertEqual(self.s.act(self.ama, {"pay_bill": self.inv, "pin": "864213", "duress": True}, now=T0), {"ok": True}); self.assertEqual(self.p.checkout.pays, {})
        self.s.act(self.ama, {"show_name": "Forced", "duress": True}, now=T0); self.assertEqual(self.s.names(self.ama, T0)["shown"], "Ama")


if __name__ == "__main__":
    unittest.main()
