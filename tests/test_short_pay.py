"""Short pay addresses for paper and QR codes (blueprint 110.6 and 110.9): one address per number, capitals on paper, any case read,
a page that shows only what the paper's holder may know, and one same answer for a wrong, unknown or private number."""
import json
import os
import subprocess
import sys
import unittest
import uuid

from core import addresses, ids, person_app, short_pay as S
from services import tracking as T

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0 = T.epoch("2026-12-26T10:00:00Z")


def pid(code, p11): return ids.fmt(code, p11 + ids.luhn_digit(p11))


class Address(unittest.TestCase):
    def test_every_kind_is_in_the_address_map_and_opens_its_page(self):
        for k, v in S.KINDS.items():
            self.assertIn(v["to"], addresses.ADDR["pay_paths"]); self.assertLessEqual(len(k), 1)
            if "id" in v: self.assertIn(v["id"][2:], ids.TYPES); self.assertEqual(set(S.SHORT["shows"][k]) & {"customer", "name", "lines", "phone", "email"}, set())
        self.assertEqual([p for p in addresses.problems() if "pay.lynkomni.com" in p], [])

    def test_paper_is_in_capitals_and_is_read_in_any_case(self):
        inv = pid("INV", "20261226001"); self.assertEqual(S.printed(inv), f"HTTPS://PAY.LYNKOMNI.COM/I/{inv}")
        for text in (S.printed(inv), S.address(inv), S.address(inv).lower()): self.assertEqual(S.read(text)["path"], f"/i/{inv}")
        with self.assertRaises(ValueError): S.address(pid("ORD", "20261226001"))                      # an order has no short address
        with self.assertRaises(ValueError): S.address(inv[:-1] + str((int(inv[-1]) + 1) % 10))        # a wrong check digit is never printed

    def test_a_pay_link_keeps_its_code_as_typed(self):
        self.assertEqual(S.read("HTTPS://PAY.LYNKOMNI.COM/L#AbCd_ef-12345678")["code"], "AbCd_ef-12345678")

    def test_the_scan_opens_the_same_page_and_the_vectors_are_current(self):
        self.assertEqual(person_app.read_code(S.printed(pid("QUO", "20261226002")))["path"], "/quotes/" + pid("QUO", "20261226002"))
        for tool in ("short_pay_register.py", "person_register.py"):
            r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", tool), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)

    def test_the_paper_code_is_smaller_in_capitals(self):
        with open(os.path.join(ROOT, "contract", "vectors", "qr.v1.json"), encoding="utf-8") as f: cases = json.load(f)["cases"]
        self.assertEqual({c["version"] for c in cases if c["text"].startswith("HTTPS://PAY.")}, {3})   # the same address in small letters needs size 4


class Opened(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.sp = self.p.short_pay
        self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0)
        self.p.invoicing.now = lambda: T0
        self.inv = self.p.invoicing.issue(self.m, "vault:customer-1", [{"name": "Chair", "qty_milli": 2000, "unit_minor": 1500, "tax_bp": 0}])

    def open(self, text, who="a", t=T0): return self.sp.open(who, text, t)

    def test_an_invoice_shows_what_is_owed_and_never_the_customer_or_the_items(self):
        got = self.open(S.printed(self.inv["id"]))                                                    # 2 x 15.00 = 30.00
        self.assertEqual((got["shows"]["shop"], got["shows"]["amount"], got["shows"]["due"], got["shows"]["state"]), ("Shop", 3000, 3000, "to_pay"))
        self.assertTrue(got["pay_ready"])
        for hidden in ("vault", "customer", "Chair", self.m): self.assertNotIn(hidden, json.dumps(got))

    def test_paying_from_paper_counts_only_on_the_provider_s_word_and_once(self):
        text = S.printed(self.inv["id"]); a, b = self.sp.pay("a", text, T0), self.sp.pay("b", text, T0)
        pay = [self.p.checkout.ask(x["code"], now=T0) for x in (a, b)]; asked = pay
        self.assertEqual(self.open(text)["shows"]["due"], 3000)
        self.p.checkout.provider_answer(asked[0], True, now=T0); self.p.checkout.provider_answer(asked[0], True, now=T0)
        got = self.open(text); self.assertEqual((got["shows"]["state"], got["shows"]["due"], got["pay_ready"]), ("paid", 0, False))
        self.p.checkout.provider_answer(asked[1], True, now=T0)                                       # two people paid the same paper
        self.assertEqual(self.p.invoicing.credit_balance(self.m, "vault:customer-1"), 3000)
        with self.assertRaises(PermissionError): self.sp.pay("a", text, T0)

    def test_wrong_unknown_and_private_numbers_get_the_same_answer_and_slow_the_asker(self):
        off = self.p.invoicing.issue(self.m, "vault:customer-2", [{"name": "Table", "qty_milli": 1000, "unit_minor": 100, "tax_bp": 0}], accepted=False)["id"]
        for text in (S.address(pid("INV", "99999999999")), S.address(off), "https://pay.lynkomni.com/i/LOINV-1111-1111-1111", "hello", ""):
            self.assertEqual(self.open(text), {"state": "not_found"})
        good = S.address(self.inv["id"]); self.assertEqual(self.open(good)["state"], "wait")          # five wrong ones: a wait of ten minutes
        self.assertEqual(self.open(good, who="b")["state"], "open"); self.assertEqual(self.open(good, t=T0 + 601)["state"], "open")
        self.assertNotIn("a", self.sp.wrong)                                                          # who asked is kept only as a digest

    def test_a_till_receipt_is_real_until_its_sale_is_cancelled(self):
        rid, sale = str(uuid.uuid4()), str(uuid.uuid4()); number = self.p.ids.assign("RCP", rid); st = self.p.c.store
        self.assertEqual(self.open(S.address(number))["state"], "not_found")                          # the sale has not reached the cloud yet
        st.append(self.m, "d", "SaleRecorded", {"sale_id": sale, "total": 450, "currency": "USD", "lines": [{"product_name": "Rice"}]}, ts="2026-12-26T09:00:00Z")
        st.append(self.m, "d", "ReceiptIssued", {"receipt_id": rid, "sale_id": sale}, ts="2026-12-26T09:00:00Z")
        got = self.open(S.printed(number)); self.assertEqual(got["shows"], {"shop": "Shop", "amount": 450, "day": "2026-12-26", "state": "real"}); self.assertFalse(got["pay_ready"])
        st.append(self.m, "d", "SaleVoided", {"sale_id": sale}); self.assertEqual(self.open(S.printed(number))["shows"]["state"], "voided")
        from services.short_pay import ShortPay
        self.assertEqual(ShortPay(self.p).open("z", S.address(number), T0)["shows"]["state"], "voided")   # read again from the log

    def test_a_quote_opens_from_its_paper(self):
        q = self.p.invoicing.quote(self.m, "vault:customer-1", [{"name": "Desk", "qty_milli": 1000, "unit_minor": 9000, "tax_bp": 0}])
        self.assertEqual(self.open(S.printed(q))["shows"], {"shop": "Shop", "amount": 9000, "state": "open"})
        self.p.invoicing.accept_quote(self.m, q); self.assertEqual(self.open(S.printed(q))["shows"]["state"], "accepted")


if __name__ == "__main__":
    unittest.main()
