"""Tax returns (enterprise step 11, TAX-003): filing is off in every country until a connection is signed, a person files, and the
register keeps review apart from preparing."""
import json
import unittest
from pathlib import Path

from core import regions
from services.tax_filing_partners import SandboxTaxFiling

ROOT = Path(__file__).resolve().parents[1]
GL = json.loads((ROOT / "catalog" / "gl.v1.json").read_text(encoding="utf-8"))
LEDGER = json.loads((ROOT / "providers" / "registry.v1.json").read_text(encoding="utf-8"))
ENGINE = (ROOT / "ts" / "src" / "taxreturnlive.ts").read_text(encoding="utf-8")
RETURN = {"id": "TR-1001.1", "country": "RW", "number": "SAMPLE-1", "from": "2026-11-01", "to": "2026-11-30", "boxes": [{"id": "T3", "amount": 603650}]}


class TaxReturns(unittest.TestCase):
    def setUp(self):
        import os
        os.environ.pop("LYNK_MODE", None)          # these checks are about real users, never the sandbox

    def test_off_everywhere_until_a_connection_is_signed(self):
        countries = json.loads((ROOT / "contract" / "countries.v1.json").read_text(encoding="utf-8"))
        codes = [c["code"] if isinstance(c, dict) else c for c in (countries.get("countries") or countries)]
        self.assertGreater(len(codes), 100)
        for code in codes:
            with self.subTest(country=code):
                self.assertFalse(regions.enabled(code, "tax_filing"))

    def test_the_ledger_names_the_partner_and_who_pays(self):
        item = next(i for i in LEDGER["items"] if i["id"] == "tax_filing")
        self.assertEqual(item["who_pays"], "user")
        self.assertEqual(GL["tax_returns"]["partner"], "tax_filing")

    def test_the_register_keeps_staff_out_and_the_states_in_order(self):
        t = GL["tax_returns"]
        for roles in ("prepare_roles", "review_roles", "file_roles"):
            self.assertNotIn("staff", t[roles])
        self.assertEqual(t["states"], ["draft", "in_review", "approved", "sent", "accepted", "confirmed", "failed", "outside"])
        self.assertEqual(set(t["answers"]), {"accepted", "confirmed", "failed"})
        self.assertEqual(set(t["closed"]), {"confirmed", "outside"})
        self.assertIn("never as filed by LynkOmni", t["rule"])

    def test_the_engine_writes_no_country_rate_or_authority(self):
        code = "\n".join(l for l in ENGINE.splitlines() if not l.strip().startswith(("/**", "*", "//")))
        for word in ("VAT", "GST", "rate_bp:", "Revenue", "HMRC"):
            self.assertNotIn(word, code)
        self.assertNotRegex(code, r'country === "[A-Z]{2}"')
        self.assertNotIn("Math.round", code)        # tax comes from the tax book's own rounding, whole minor units only

    def test_the_sandbox_never_accepts_and_takes_a_return_once(self):
        door = SandboxTaxFiling(["RW"])
        self.assertEqual(door.submit(RETURN)["state"], "pending")
        self.assertEqual(door.submit(RETURN)["reason"], "already_sent")
        self.assertEqual(door.submit({**RETURN, "id": "TR-1002.1", "country": "KE"})["reason"], "country_not_signed")
        self.assertEqual(door.submit({**RETURN, "id": "TR-1003.1", "boxes": [{"id": "T3", "amount": 6036.5}]})["reason"], "whole_minor_units_only")
        self.assertEqual(door.submit({**RETURN, "id": "TR-1004.1", "number": ""})["reason"], "return_incomplete")
        self.assertEqual(len(door.got), 1)


if __name__ == "__main__":
    unittest.main()
