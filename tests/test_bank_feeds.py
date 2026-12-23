"""Bank feeds (enterprise step 11, BNK-002): off in every country until a provider is signed, and never without the business's consent."""
import json
import unittest
from pathlib import Path

from core import regions
from services.bank_feed_partners import SandboxBankFeed

ROOT = Path(__file__).resolve().parents[1]
GL = json.loads((ROOT / "catalog" / "gl.v1.json").read_text(encoding="utf-8"))
LEDGER = json.loads((ROOT / "providers" / "registry.v1.json").read_text(encoding="utf-8"))


class BankFeeds(unittest.TestCase):
    def setUp(self):
        import os
        os.environ.pop("LYNK_MODE", None)          # these checks are about real users, never the sandbox (another test may have switched it on)

    def test_off_everywhere_until_a_provider_is_signed(self):
        countries = json.loads((ROOT / "contract" / "countries.v1.json").read_text(encoding="utf-8"))
        codes = [c["code"] if isinstance(c, dict) else c for c in (countries.get("countries") or countries)]
        self.assertGreater(len(codes), 100)
        for code in codes:
            with self.subTest(country=code):
                self.assertFalse(regions.enabled(code, "bank_feeds"))

    def test_the_ledger_names_the_partner_and_who_pays(self):
        item = next(i for i in LEDGER["items"] if i["id"] == "bank_feeds")
        self.assertEqual(item["who_pays"], "user")
        self.assertEqual(GL["bank_feeds"]["partner"], "bank_feeds")

    def test_the_register_keeps_consent_short_and_role_bound(self):
        f = GL["bank_feeds"]
        self.assertLessEqual(f["max_days"], 180)
        self.assertNotIn("staff", f["ask_roles"])
        self.assertEqual(set(f["states"]), {"asked", "live", "expired", "revoked", "refused"})

    def test_the_sandbox_never_claims_a_consent_and_hands_over_only_its_own_lines(self):
        bank = SandboxBankFeed()
        self.assertEqual(bank.start("req-1", "RW")["state"], "pending")
        self.assertFalse(bank.start("", "RW")["ok"])
        self.assertFalse(bank.start("req-1", "Rwanda")["ok"])
        bank.sample["ref-1"] = [{"id": "a", "date": "2026-11-02", "amount": 100}, {"id": "b", "date": "2026-11-09", "amount": -40}]
        self.assertEqual([x["id"] for x in bank.lines("ref-1", "2026-11-05")], ["b"])
        self.assertEqual(bank.lines("someone-else", "2026-01-01"), [])

if __name__ == "__main__":
    unittest.main()
"""Bank feeds (enterprise step 11, BNK-002): off in every country until a provider is signed, and never without the business's consent."""
import json
import unittest
from pathlib import Path

from core import regions
from services.bank_feed_partners import SandboxBankFeed

ROOT = Path(__file__).resolve().parents[1]
GL = json.loads((ROOT / "catalog" / "gl.v1.json").read_text(encoding="utf-8"))
LEDGER = json.loads((ROOT / "providers" / "registry.v1.json").read_text(encoding="utf-8"))


class BankFeeds(unittest.TestCase):
    def test_off_everywhere_until_a_provider_is_signed(self):
        countries = json.loads((ROOT / "contract" / "countries.v1.json").read_text(encoding="utf-8"))
        codes = [c["code"] if isinstance(c, dict) else c for c in (countries.get("countries") or countries)]
        self.assertGreater(len(codes), 100)
        for code in codes:
            with self.subTest(country=code):
                self.assertFalse(regions.enabled(code, "bank_feeds"))

    def test_the_ledger_names_the_partner_and_who_pays(self):
        item = next(i for i in LEDGER["items"] if i["id"] == "bank_feeds")
        self.assertEqual(item["who_pays"], "user")
        self.assertEqual(GL["bank_feeds"]["partner"], "bank_feeds")

    def test_the_register_keeps_consent_short_and_role_bound(self):
        f = GL["bank_feeds"]
        self.assertLessEqual(f["max_days"], 180)
        self.assertNotIn("staff", f["ask_roles"])
        self.assertEqual(set(f["states"]), {"asked", "live", "expired", "revoked", "refused"})

    def test_the_sandbox_never_claims_a_consent_and_hands_over_only_its_own_lines(self):
        bank = SandboxBankFeed()
        self.assertEqual(bank.start("req-1", "RW")["state"], "pending")
        self.assertFalse(bank.start("", "RW")["ok"])
        self.assertFalse(bank.start("req-1", "Rwanda")["ok"])
        bank.sample["ref-1"] = [{"id": "a", "date": "2026-11-02", "amount": 100}, {"id": "b", "date": "2026-11-09", "amount": -40}]
        self.assertEqual([x["id"] for x in bank.lines("ref-1", "2026-11-05")], ["b"])
        self.assertEqual(bank.lines("someone-else", "2026-01-01"), [])

if __name__ == "__main__":
    unittest.main()
