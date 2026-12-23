"""Bills by e-invoice or photo (enterprise step 11, AP-002): the reader is off until signed, only suggests, and never rounds."""
import json
import unittest
from pathlib import Path

from core import regions
from services.document_reading_partners import SandboxDocReader

ROOT = Path(__file__).resolve().parents[1]
P2P = json.loads((ROOT / "catalog" / "p2p.v1.json").read_text(encoding="utf-8"))
LEDGER = json.loads((ROOT / "providers" / "registry.v1.json").read_text(encoding="utf-8"))


class BillsIn(unittest.TestCase):
    def test_reading_is_off_everywhere_until_a_partner_is_signed(self):
        packs = sorted(p.stem for p in (ROOT / "contract" / "country-packs").glob("*.json"))
        self.assertGreater(len(packs), 100)
        for code in packs:
            with self.subTest(country=code):
                self.assertFalse(regions.enabled(code.upper(), "document_reading"))

    def test_the_ledger_names_the_partner_and_who_pays(self):
        item = next(i for i in LEDGER["items"] if i["id"] == "document_reading")
        self.assertEqual(item["who_pays"], "user")
        self.assertEqual(P2P["bills_in"]["partner"], "document_reading")
        self.assertEqual(P2P["bills_in"]["e_invoice_partner"], "e_invoice_network")

    def test_an_e_invoice_keeps_every_figure_and_a_draft_has_three_states(self):
        b = P2P["bills_in"]
        self.assertEqual(set(b["e_invoice_fixed"]), set(b["fields"]))
        self.assertEqual(b["states"], ["to_check", "confirmed", "refused"])
        self.assertNotIn("program", b["photo_types"])
        self.assertGreaterEqual(b["sure_from_bp"], 9000)

    def test_the_sandbox_reader_gives_whole_amounts_or_nothing(self):
        r = SandboxDocReader()
        self.assertEqual(r.read(b"unknown")["reason"], "unreadable")
        r.put(b"paper", {"supplier": "Sample", "net": 250000, "tax_bp": 1000, "total": 275000}, {"net": 9800, "total": 7000})
        got = r.read(b"paper")
        self.assertEqual((got["fields"]["net"], got["fields"]["total"], got["sure"]["total"]), (250000, 275000, 7000))
        r.put(b"float", {"net": 2500.5}, {"net": 9900})
        self.assertEqual(r.read(b"float")["reason"], "amount_not_whole")
        r.put(b"sure", {"net": 1}, {"net": 10001})
        self.assertEqual(r.read(b"sure")["reason"], "sure_out_of_range")


if __name__ == "__main__":
    unittest.main()
