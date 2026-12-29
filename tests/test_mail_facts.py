"""The facts beside an automatic email's words (services/mail_facts.py), read by the mail itself (mail/src/card.ts)."""
import json, os, re, unittest
from contract.tools.validate_contract import uuid4
from services.emails import EmailDesk, SandboxEmailDoor
from services.mail_facts import MailFacts, card, script
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0 = 1796720400                                                              # 8 December 2026, 09:00 UTC


class Facts(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p, self.m, self.other = Platform(), uuid4(), uuid4()
        for m in (self.m, self.other):
            self.p.register(m, "US")
        self.door = SandboxEmailDoor()
        self.p.notifier.sender = EmailDesk(self.door, lambda who: {"to": "nadia@far.example", "business": "Corner </script> Shop"}, facts=self.p.mail_facts)

    def ev(self, type_, **p):
        self.p.c.store.append(self.m, "server", type_, p)

    def sent(self, kind, record, m=None, key="k"):
        self.p.notifier.notify(kind, "rec1", key, T0, business=m or self.m, record=record, contacts=("email",))
        page = self.door.sent[-1][1].get_body(("html",)).get_content()
        got = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)
        return page, [json.loads(x) for x in got]

    def book(self):
        self.ev("BookingConfirmed", booking_id="b1", kind="appointment", place_id=uuid4(), starts_at="2026-12-09T15:00:00Z", minutes=90, guests=1, source="own_link", total=5050, currency="USD")

    def sale(self):
        self.ev("SaleRecorded", sale_id="s1", receipt_number_local="KD-0007", lines=[{"name": "Something private"}], subtotal=5050, discount_total=0, tax_total=0, tax_mode="none", total=5050, currency="USD")
        self.ev("ReceiptIssued", receipt_id="r1", sale_id="s1", receipt_number_local="KD-0007", copy_number=1, validity="provisional")

    def test_a_receipt_leaves_with_its_facts(self):
        self.sale()
        page, (c,) = self.sent("receipt", "r1")
        self.assertEqual((c["@type"], c["confirmationNumber"], c["totalPaymentDue"]["price"], c["totalPaymentDue"]["priceCurrency"]), ("Invoice", "KD-0007", "50.50", "USD"))
        self.assertTrue(c["paymentStatus"].endswith("PaymentComplete"))
        self.assertEqual(c["provider"]["name"], "Corner </script> Shop")
        self.assertEqual(page.count("</script>"), 1, "a name can't end the facts early")
        self.assertNotIn("Something private", page, "what somebody bought is theirs")
        self.assertEqual(self.sent("receipt", "nothing", key="k2")[1], [], "the email still goes out")
        self.assertEqual(self.sent("receipt", "r1", m=self.other, key="k3")[1], [])

    def test_a_booking_with_its_new_time(self):
        self.book(); self.ev("BookingRescheduled", booking_id="b1", starts_at="2026-12-09T23:00:00Z", by="business")
        c = self.p.mail_facts.of(self.m, "booking_confirmed", "b1", "Shop")
        self.assertEqual((c["@type"], c["totalPrice"], c["priceCurrency"]), ("EventReservation", "50.50", "USD"))
        self.assertEqual((c["reservationFor"]["startDate"], c["reservationFor"]["endDate"]), ("2026-12-09T23:00:00Z", "2026-12-10T00:30:00Z"), "90 minutes from 23:00")
        self.ev("BookingCancelled", booking_id="b1", by="customer", fee=0, currency="USD")
        self.assertTrue(self.p.mail_facts.of(self.m, "booking_reminder", "b1", "Shop")["reservationStatus"].endswith("Cancelled"))

    def test_an_invoice_part_paid_and_paid(self):
        self.p.billing.set_plan(self.m, "lynkinv", "pro")
        i = self.p.invoicing.issue(self.m, "rec1", [{"qty_milli": 1000, "unit_minor": 20000}])
        rec = self.p.invoicing.inv[i["id"]]
        self.p.invoicing.record_payment(self.m, i["id"], "cash", 5000)
        c = self.p.mail_facts.of(self.m, "document", i["id"], "Shop")
        self.assertEqual((c["totalPaymentDue"]["price"], c["confirmationNumber"]), ("150.00" if rec["currency"] == "USD" else None, rec["number"]), "200.00 less 50.00")
        self.p.invoicing.record_payment(self.m, i["id"], "cash", 15000)
        self.assertTrue(self.p.mail_facts.of(self.m, "document", i["id"], "Shop")["paymentStatus"].endswith("PaymentComplete"))

    def test_nothing_is_made_up_and_nobody_elses_record_is_told(self):
        self.book()
        for args in ((self.other, "booking_confirmed", "b1"), (self.m, "booking_confirmed", "b2"), (self.m, "receipt", "nothing"), (self.m, "account_created", "b1"), (None, "booking_confirmed", "b1")):
            self.assertIsNone(self.p.mail_facts.of(*args, "Shop"), args)
        for bad in (dict(total=1.5, currency="USD"), dict(total=-1, currency="USD"), dict(total=100, currency="XXX"), dict(total=True, currency="USD")):
            self.assertIsNone(card("bill", "7", "Shop", "paid", **bad), bad)

    def test_the_shared_examples(self):
        """contract/vectors/mail-facts.v1.json holds for both: this side writes them so, and the mail (mail/test/facts.test.ts) reads them so."""
        with open(os.path.join(ROOT, "contract", "vectors", "mail-facts.v1.json"), encoding="utf-8") as f:
            for x in json.load(f)["cases"]:
                self.assertEqual(script(card(**x["facts"])), x["html"])


if __name__ == "__main__":
    unittest.main()
