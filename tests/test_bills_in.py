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


class Connected(unittest.TestCase):
    """The ready-made reader connection, against made-up answers in the shape the partner publishes; never run against the partner yet."""

    def reader(self, said, status=200):
        import json
        from providers import connect
        store = connect.MemorySecrets(); refs = {}
        for n in connect.key_names("aws_textract"):
            refs[n] = connect.secret_ref("aws_textract", "test", n); store.put(refs[n], "eu-west-1" if n == "region" else f"value-of-{n}")
        self.sent = []
        def transport(method, url, headers, body, timeout=20): self.sent.append((method, url, headers, body)); return status, {}, json.dumps(said).encode()
        from services.document_reading_partners import ConnectedDocReader
        return ConnectedDocReader(connect.Connector("aws_textract", "test", refs, store, transport))

    @staticmethod
    def paper(*docs):
        one = lambda k, text, sure=99.123, cur=None: {"Type": {"Text": k, "Confidence": 99.9}, "ValueDetection": {"Text": text, "Confidence": sure}, **({"Currency": {"Code": cur, "Confidence": 98.5}} if cur else {})}
        return {"ExpenseDocuments": [{"SummaryFields": [one(*x) for x in d]} for d in docs]}

    BILL = [("VENDOR_NAME", "Hill\nSupplies"), ("INVOICE_RECEIPT_ID", "A-77"), ("INVOICE_RECEIPT_DATE", "29 Dec 2026"), ("SUBTOTAL", "$1,000.00", 97.2, "USD"), ("TAX", "$180.00", 99, "USD"), ("TOTAL", "$1,180.00", 99.99, "USD")]

    def test_a_bill_is_read_exactly_and_the_key_is_never_sent(self):
        r = self.reader(self.paper(self.BILL)).read(b"\x89PNG and more"); self.assertTrue(r["ok"])
        # by hand: 1,000.00 = 100000 cents, 1,180.00 = 118000; 180 of 1,000 is 18% = 1800 basis points
        self.assertEqual(r["fields"], {"currency": "USD", "supplier": "Hill Supplies", "number": "A-77", "date": "2026-12-29", "net": 100000, "total": 118000, "tax_bp": 1800})
        self.assertEqual((r["sure"]["number"], r["sure"]["net"], r["sure"]["total"]), (9912, 9720, 9850))      # an amount is never surer than its currency
        m, url, h, body = self.sent[0]; self.assertEqual((m, url, h["X-Amz-Target"]), ("POST", "https://textract.eu-west-1.amazonaws.com/", "Textract.AnalyzeExpense")); self.assertNotIn("value-of-secret_access_key", str(h) + body.decode())

    def test_what_can_be_read_in_two_ways_is_left_out(self):
        from services.document_reading_partners import amount_on_paper as a, day_on_paper as d
        for text, cur, want in (("1.234,50 €", "EUR", 123450), ("1 234,5", "EUR", 123450), ("CHF 1'234.50", "CHF", 123450), ("RWF 12,500", "RWF", 12500), ("12.500", "EUR", 1250000), ("1,234", "KWD", None), ("1,234.5678", "USD", None),
                                ("1.234.567", "RWF", 1234567), ("12,34,567", "INR", None), ("(50.00)", "USD", None), ("-50.00", "USD", None), ("Rs. 50.00", "INR", None), ("50", "XXX", None), ("abc", "USD", None)):
            self.assertEqual(a(text, cur), want, (text, cur))
        for text, want in (("2026-12-29", "2026-12-29"), ("29/12/2026", "2026-12-29"), ("12/29/2026", "2026-12-29"), ("03/04/2026", None), ("04.04.2026", "2026-04-04"), ("December 9, 2026", "2026-12-09"), ("31 Feb 2026", None), ("soon", None)):
            self.assertEqual(d(text), want, text)

    def test_two_bills_two_currencies_and_sums_that_do_not_agree(self):
        self.assertEqual(self.reader(self.paper(self.BILL, self.BILL)).read(b"%PDF-1")["reason"], "several_bills")
        r = self.reader(self.paper([*self.BILL[:4], ("TOTAL", "€1,180.00", 99, "EUR")])).read(b"%PDF-1"); self.assertNotIn("currency", r["fields"]); self.assertNotIn("total", r["fields"])
        r = self.reader(self.paper([*self.BILL[:5], ("TOTAL", "$1,190.00", 99, "USD")])).read(b"%PDF-1"); self.assertNotIn("tax_bp", r["fields"]); self.assertEqual((r["sure"]["net"], r["sure"]["total"]), (0, 0))
        self.assertEqual(self.reader({}, 503).read(b"%PDF-1")["reason"], "partner_down"); self.assertEqual(self.reader({}).read(b"RIFFxxxxWEBP")["reason"], "file_not_taken"); self.assertEqual(self.sent, [])

    def test_the_signature_is_the_one_in_the_partners_own_example(self):
        """Amazon's published test case "get-vanilla" for request signing."""
        from providers.connect import aws_sign
        h = aws_sign("GET", "https://example.amazonaws.com/", {}, b"", "AKIDEXAMPLE", "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", "us-east-1", "service", "20150830T123600Z")
        self.assertTrue(h["Authorization"].endswith("SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31"), h["Authorization"])


if __name__ == "__main__":
    unittest.main()
