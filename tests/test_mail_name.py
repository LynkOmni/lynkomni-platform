"""Receipts, orders, invoices and bookings go out in the business's own name, and from LynkOmni's sender whenever that can't be."""
import hashlib, hmac, json, unittest

from core import emails as E
from services.emails import EmailDesk, SandboxEmailDoor
from services.mail_name import MailNames
from services.messages import Notifier

KEY, URL, NOW = "k" * 40, "https://mail.shop.example/api/side/send", 1_800_000_000


class OwnMail:
    """The business's own mail, as mail/src/api.ts answers."""
    def __init__(s):
        s.got, s.no, s.away, s.asked = {}, "", 0, 0

    def post(s, url, head, body):
        s.asked += 1
        if s.away:
            s.away -= 1
            raise OSError("no answer")
        good = hmac.new(KEY.encode(), f"{head['x-mail-time']}.{body}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(good, head["x-mail-seal"]):
            return 403, '{"error":"not_from_here"}'
        if s.no:
            return 200, json.dumps({"sent": False, "no": s.no})
        q = json.loads(body)
        s.got.setdefault(q["key"], q)
        return 200, '{"sent":true,"no":""}'


class MailNameTests(unittest.TestCase):
    def setUp(self):
        self.mail, self.door = OwnMail(), SandboxEmailDoor()
        self.names = MailNames(self.mail.post, lambda: NOW)
        self.desk = EmailDesk(self.door, lambda p: {"to": "nadia@far.example", "word": "Mango", "business": "Group Shop", "record": "LOORD-1024"}, own=self.names)
        self.n = Notifier(self.desk)

    def tell(self, kind="receipt", event="e1", business="shop"):
        return self.n.notify(kind, "nadia", event, NOW, business=business, contacts=("email",))

    def test_a_receipt_goes_out_in_the_business_s_own_name(self):
        self.names.connect("shop", KEY, URL)
        self.tell()
        (q,) = self.mail.got.values()
        self.assertEqual((q["company"], q["kind"], q["to"]["address"], q["about"]), ("shop", "receipts", "nadia@far.example", "LOORD-1024"))
        self.assertFalse(self.door.sent)
        for part in (q["subject"], q["text"], q["html"]):
            self.assertNotIn("Mango", part)                                # the secret word is LynkOmni's own sign
            self.assertNotIn("cid:", part)
        self.assertIn("Group Shop", q["html"])
        self.assertNotIn("LynkOmni", q["text"].replace("account.lynkomni.com", ""))

    def test_whatever_can_t_go_that_way_goes_out_at_once_from_lynkomni(self):
        self.tell()
        self.assertEqual(len(self.door.sent), 1)                           # not joined
        self.names.connect("shop", KEY, URL)
        for i, no in enumerate(("off", "domain", "full", "address", "wrong", "something else")):
            self.mail.no = no
            self.tell(event=f"r{i}")
            self.assertEqual(len(self.door.sent), 2 + i)
        self.assertEqual(self.names.why[("shop", "wrong")], 2)
        self.mail.no, self.mail.away, asked = "", 9, self.mail.asked
        self.tell(event="away")
        self.assertEqual((len(self.door.sent), self.mail.asked - asked), (8, 2))
        self.names.connect("shop", "z" * 40, URL)
        self.mail.away = 0
        self.tell(event="key")
        self.assertEqual(self.names.why[("shop", "not_from_here")], 1)

    def test_one_silence_is_asked_again_with_the_same_key(self):
        self.names.connect("shop", KEY, URL)
        self.mail.away = 1
        self.tell()
        self.assertEqual((len(self.mail.got), len(self.door.sent)), (1, 0))

    def test_offers_betting_and_lynkomni_s_own_emails_never_go_that_way(self):
        kinds = {k for k in E.KINDS if E.own_kind(k)}
        self.assertTrue({"receipt", "order_step", "booking_confirmed"} & kinds)
        for k in kinds:
            self.assertEqual(E.KINDS[k]["audience"], "customer")
            self.assertNotIn(E.KINDS[k]["area"], ("betting", "marketing"))
            self.assertFalse(E.stream_of(E.KINDS[k]["sender"])["optional"])
            self.assertIn(E.own_kind(k), ("receipts", "orders", "invoices", "bookings", "notices"))
        with self.assertRaises(ValueError):
            E.compose("merchant_offer", "en", 2026, to="a@b.example", business="Shop", own=True, stop_url="https://account.lynkomni.com/x")
        with self.assertRaises(ValueError):
            E.compose("receipt", "en", 2026, to="a@b.example", own=True)

    def test_every_kind_can_be_written_in_every_language(self):
        for lang in ("en", "fr", "ar", "ja"):
            for k in (k for k in E.KINDS if E.own_kind(k) and E.has_words(k)):
                m = E.compose(k, lang, 2026, to="a@b.example", business="Mama Nkechi", own=True)
                self.assertTrue(str(m["From"]).startswith("Mama Nkechi <"))
                self.assertNotIn("CruxOmni", m.get_body(("html",)).get_content())

    def test_the_line_is_locked_and_the_key_long(self):
        for key, url in (("short", URL), (KEY, "http://mail.shop.example")):
            with self.assertRaises(ValueError):
                self.names.connect("shop", key, url)


if __name__ == "__main__":
    unittest.main()
