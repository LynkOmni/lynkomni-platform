"""The e-invoice network's ready-made connection (services/einvoice.py ConnectedEInvoiceNetwork) and the open UBL format (core/ubl.py).
Made-up answers in the partner's published shape; never run against the partner yet."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import ubl
from providers import connect
from services.einvoice import ConnectedEInvoiceNetwork, next_state

SELLER = {"name": "Hill & Sons <Ltd>", "tax_number": "GB123456789", "country": "GB", "street": "1 Dock Road", "city": "Leeds", "postcode": "LS1 1AA", "endpoint": {"scheme": "9932", "id": "GB123456789"}}
BUYER = {"name": "Marché Bleu", "country": "FR", "tax_number": "FR40303265045"}


def doc(**more):
    # by hand: 3 at 33.33 = 99.99, 20% = 20.00 (19.998); 1.5 at 10.00 = 15.00, 20% = 3.00; net 114.99, tax 23.00, total 137.99
    return {"kind": "invoice", "no": "A-7", "day": "2026-12-29", "due": "2027-01-12", "currency": "EUR", "seller": SELLER, "buyer": BUYER, "order": "PO-1",
            "lines": [{"text": "Rice", "qty": 3000, "net": 9999, "tax": 2000, "total": 11999, "tax_bp": 2000}, {"text": "Oil", "qty": 1500, "net": 1500, "tax": 300, "total": 1800, "tax_bp": 2000}],
            "net_minor": 11499, "tax_minor": 2300, "total_minor": 13799, **more}


class Ubl(unittest.TestCase):
    def test_what_is_written_reads_back_exactly(self):
        x = ubl.write(doc()); r = ubl.read(x)
        self.assertEqual({k: r[k] for k in ("kind", "supplier", "supplier_tax_id", "number", "date", "currency", "net", "tax_bp", "total")},
                         {"kind": "invoice", "supplier": "Hill & Sons <Ltd>", "supplier_tax_id": "GB123456789", "number": "A-7", "date": "2026-12-29", "currency": "EUR", "net": 11499, "tax_bp": 2000, "total": 13799})
        self.assertEqual(r["lines"], [{"item": "Rice", "po": "PO-1", "qty": 3000, "price": 3333}, {"item": "Oil", "po": "PO-1", "qty": 1500, "price": 1000}])
        self.assertIn("Marché Bleu".encode(), x); self.assertIn(b'<cbc:PayableAmount currencyID="EUR">137.99</cbc:PayableAmount>', x)
        self.assertEqual(ubl.read(ubl.write(doc(kind="credit_note", of="A-6")))["kind"], "credit_note")

    def test_money_without_cents_and_with_three_places(self):
        self.assertIn(b">11499</cbc:TaxExclusiveAmount>", ubl.write(doc(currency="RWF"))); self.assertIn(b">11.499</cbc:TaxExclusiveAmount>", ubl.write(doc(currency="KWD")))

    def test_what_is_missing_is_named_and_a_wrong_sum_is_refused(self):
        self.assertEqual(ubl.missing(doc()), []); self.assertEqual(ubl.missing(doc(buyer={"name": "B"})), ["buyer_country"]); self.assertIn("of", ubl.missing(doc(kind="credit_note")))
        free = {"text": "Bread", "qty": 1000, "net": 100, "tax": 0, "total": 100, "tax_bp": 0}
        self.assertEqual(ubl.missing(doc(lines=[free])), ["line_1_tax_kind"]); self.assertEqual(ubl.missing(doc(lines=[{**free, "tax_kind": "E"}])), ["line_1_tax_reason"]); self.assertEqual(ubl.missing(doc(lines=[{**free, "tax_kind": "Z"}])), [])
        for bad in (doc(total_minor=13800), doc(net_minor=114.99), doc(tax_minor=2299)):
            self.assertFalse(ubl.adds_up(bad))
            with self.assertRaises(ValueError): ubl.write(bad)

    def test_a_harmful_or_unclear_file_is_never_read_as_a_bill(self):
        x = ubl.write(doc())
        self.assertEqual(ubl.read(b'<!DOCTYPE a [<!ENTITY b "c">]>' + x)["why"], "not_allowed"); self.assertEqual(ubl.read(x.decode().encode("utf-16"))["why"], "not_allowed")
        self.assertEqual(ubl.read(b"<a/>")["why"], "not_an_invoice"); self.assertEqual(ubl.read(b"<a")["why"], "not_readable"); self.assertEqual(ubl.read(b" " * 5_000_001)["why"], "too_large")
        self.assertEqual(ubl.read(x.replace(b">137.99</cbc:TaxInclusive", b">137.995</cbc:TaxInclusive"))["why"], "amounts_not_exact")
        two = doc(); two["lines"][1] = {**two["lines"][1], "tax_bp": 1000, "tax": 150, "total": 1650}; two.update(tax_minor=2150, total_minor=13649); self.assertEqual(ubl.read(ubl.write(two))["why"], "several_tax_rates")
        self.assertNotIn("lines", ubl.read(x.replace(b">33.33<", b">33.34<").replace(b">99.99</cbc:PriceAmount", b">99.98</cbc:PriceAmount")))


class Network(unittest.TestCase):
    def net(self, *answers, seen=()):
        """Each answer is (part of the address, status, body), used once and in order; the sign-in is answered by itself."""
        store = connect.MemorySecrets(); refs = {}
        for n in connect.key_names("avalara_einvoicing"):
            refs[n] = connect.secret_ref("avalara_einvoicing", "test", n); store.put(refs[n], "co-1" if n == "company_id" else f"value-of-{n}")
        left, self.sent = list(answers), []
        def transport(method, url, headers, body, timeout=20):
            if url.endswith("/connect/token"):
                self.assertEqual(url, "https://ai-sbx.avlr.sh/connect/token"); return 200, {}, b'{"access_token":"T","expires_in":3600}'
            self.sent.append((method, url, headers, body)); part, status, said = left.pop(0); self.assertIn(part, url)
            if status == 0: raise OSError("no line")
            return status, {}, said if isinstance(said, bytes) else json.dumps(said).encode()
        return ConnectedEInvoiceNetwork(connect.Connector("avalara_einvoicing", "test", refs, store, transport), "GB", "GB-B2B-PEPPOL", lambda d: {"seller": SELLER, "buyer": BUYER}, seen)

    NONE = ("flow=out", 200, {"value": []})

    def test_an_invoice_is_handed_over_once(self):
        n = self.net(self.NONE, ("/einvoicing/documents", 200, {"id": "d-1"})); self.assertEqual(n.submit(doc()), {"state": "sent", "ref": "d-1"})
        m, url, h, body = self.sent[1]; self.assertEqual((m, h["Authorization"], h["avalara-version"]), ("POST", "Bearer T", "1.4")); line = h["Content-Type"].split("boundary=")[1].encode()
        parts = body.split(b"--" + line); self.assertEqual(len(parts), 4); self.assertEqual(json.loads(parts[1].split(b"\r\n\r\n", 1)[1]), {"workflowId": "partner-einvoicing", "dataFormat": "ubl-invoice", "dataFormatVersion": "2.1", "countryCode": "GB", "countryMandate": "GB-B2B-PEPPOL"})
        self.assertEqual(ubl.read(parts[2].split(b"\r\n\r\n", 1)[1][:-2])["total"], 13799)

    def test_a_lost_answer_is_looked_up_before_a_second_sending(self):
        n = self.net(self.NONE, ("/einvoicing/documents", 0, {}), ("flow=out", 200, {"value": [{"id": "x", "documentNumber": "A-7", "companyId": "someone-else", "status": "Pending"}, {"id": "d-1", "documentNumber": "A-7", "companyId": "co-1", "status": "Pending"}]}))
        first = n.submit(doc()); self.assertEqual(first["state"], "queued"); self.assertEqual(next_state("queued", first), "queued"); self.assertEqual(n.submit(doc()), {"state": "sent", "ref": "d-1"}); self.assertEqual(len(self.sent), 3)
        n = self.net(("flow=out", 503, {})); self.assertEqual(n.submit(doc())["state"], "queued"); self.assertEqual(len(self.sent), 1)                 # not knowing is no reason to send
        n = self.net(("flow=out", 200, {"value": [{"id": "d-1", "documentNumber": "A-7", "companyId": "co-1", "status": "Error"}]}), ("/documents", 200, {"id": "d-2"})); self.assertEqual(n.submit(doc())["ref"], "d-2")
        n = self.net(self.NONE, ("/documents", 400, {})); self.assertEqual(n.submit(doc()), {"state": "failed", "reason": "refused_by_network"})
        n = self.net(); self.assertEqual(n.submit(doc(day=""))["reason"], "missing_day"); self.assertEqual(n.submit(doc(total_minor=1))["reason"], "totals_do_not_add_up"); self.assertEqual(self.sent, [])

    def test_only_the_network_moves_it_on(self):
        ask = lambda said, status=200: self.net(("/d-1/status", status, said)).poll("d-1")
        self.assertEqual(ask({"id": "d-1", "status": "Pending"})["state"], "accepted"); self.assertEqual(ask({"id": "d-1", "status": "Complete"})["state"], "confirmed"); self.assertEqual(ask({"id": "d-9", "status": "Complete"})["state"], "sent"); self.assertEqual(ask({}, 503)["state"], "sent")
        self.assertEqual(ask({"id": "d-1", "status": "Error", "events": [{"message": "started"}, {"message": "Buyer number unknown"}]}), {"state": "failed", "reason": "refused_by_network", "said": "Buyer number unknown"}); self.assertEqual(ask({"id": "d-1", "status": "Something new"})["state"], "sent")

    def test_supplier_bills_come_once_and_none_is_lost(self):
        row = lambda i, co="co-1": {"id": i, "companyId": co, "status": "Complete"}
        n = self.net(("flow=in", 200, {"value": [row("a"), row("b"), row("c"), row("d", "other"), row("e"), row("old")]}), ("/a/$download", 200, ubl.write(doc())), ("/b/", 200, b"<a/>"), ("/c/", 200, ubl.write(doc(kind="credit_note", of="A-6"))), ("/e/", 503, b""),
                     ("flow=in", 200, {"value": [row("a"), row("e")]}), ("/e/", 200, ubl.write(doc(no="A-8"))), seen=["old"])
        got = n.receive(); self.assertEqual([(g["id"], g["number"], g["total"]) for g in got], [("a", "A-7", 13799)]); self.assertEqual([(u["id"], u["why"]) for u in n.unread], [("b", "not_an_invoice"), ("c", "credit_note")])
        self.assertEqual([g["number"] for g in n.receive()], ["A-8"])


class Office(unittest.TestCase):
    def test_an_issued_invoice_hands_over_every_line(self):
        from tests.test_invoicing import T
        t = T(); t.setUp(); inv, p = t.p.invoicing, t.p
        for kw in ({}, {"included": True}, {"taxes": [{"kind": "sales", "rate_bp": 700}]}, {"taxes": [{"kind": "reverse_charge", "rate_bp": 1800}]}):
            r = inv.issue("m1", "c1", [{"description": "Rice", "qty_milli": 2000, "unit_minor": 1000}, {"description": "Oil", "qty_milli": 1500, "unit_minor": 333}], **kw); d = inv.e_document("m1", r["id"])
            self.assertEqual((d["net_minor"], d["tax_minor"], d["total_minor"]), (r["net_minor"], r["tax_minor"], r["total_minor"]), kw); self.assertTrue(ubl.adds_up(d)); self.assertEqual(ubl.missing({**d, "seller": SELLER, "buyer": BUYER}), [])


if __name__ == "__main__":
    unittest.main()
