"""The mark of a checked business (services/mail_checked.py with mail/src/checked.ts): only LynkCheck's own signature makes one, a check
that ends takes it away at once, and one business never gets the mark of another."""
import hashlib, json, os, unittest

from core.elsewhere import unb64
from services.mail_checked import HEAD, WEEK_MS, part_of
from services.mail_stops import seal
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINE, T, TEST_KEY = "k" * 40, 1_800_014_400, hashlib.sha256(b"a key for the tests only").hexdigest()


class Marks(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.t = T
        for m in ("m1", "m2"):
            self.p.register(m, "RW"); self.p.mail_checked.connect(m, LINE)
            self.p.business.create(m, "Kigali Bank", "shop", "RW", "RWF", now=T)
        self.c = self.p.mail_checked; self.c.now = lambda: self.t; self.c.signs("test1", TEST_KEY)

    def ask(self, business="m1", key=LINE, at=None, **q):
        body, at = json.dumps(q), str(at or self.t)
        return self.c.answer(business, body, at, seal(key, at, body))

    def passed(self, m, until=T + 90 * 86400):
        self.p.check_cases.good[(m, "registry")] = {"check": "x", "at": T, "until": until, "country": "RW"}

    def rows(self, domain):
        return json.loads(unb64(self.c.part(part_of(domain)).split(".")[0]))["rows"]

    def test_a_business_that_is_not_checked_gets_no_mark(self):
        self.assertEqual(self.ask(ask="put", domain="bank.example", on=True)["state"], "first")
        self.assertEqual(self.ask(ask="about", domains=["bank.example"])["rows"]["bank.example"]["state"], "first")
        self.assertEqual(self.rows("bank.example"), [])

    def test_the_mark_comes_goes_and_ends_with_the_check(self):
        self.passed("m1"); self.assertEqual(self.ask(ask="about", domains=["bank.example"])["rows"]["bank.example"]["state"], "none")
        a = self.ask(ask="put", domain="bank.example", on=True); self.assertEqual((a["state"], a["until"]), ("good", (T + 90 * 86400) * 1000))
        self.assertEqual([r["domain"] for r in self.rows("bank.example")], ["bank.example"])
        self.assertEqual(set(self.rows("bank.example")[0]), {"domain", "name", "until"}, "nothing else about a business is said")
        self.t = T + 91 * 86400; self.assertEqual(self.rows("bank.example"), []); self.assertEqual(self.ask(ask="about", domains=["bank.example"])["rows"]["bank.example"]["state"], "over")
        self.t = T; self.ask(ask="put", domain="bank.example", on=False); self.assertEqual(self.rows("bank.example"), [])

    def test_a_business_never_takes_the_mark_of_another(self):
        self.passed("m1"); self.passed("m2"); self.ask(ask="put", domain="bank.example", on=True)
        self.assertEqual(self.ask("m2", ask="put", domain="bank.example", on=True), {"state": "taken", "name": "", "until": 0})
        self.assertEqual(self.ask("m2", ask="about", domains=["bank.example"])["rows"]["bank.example"]["state"], "none", "nor hears who has it")
        self.ask("m2", ask="put", domain="bank.example", on=False); self.assertEqual(len(self.rows("bank.example")), 1)
        self.passed("m1", T - 1); self.assertEqual(self.ask("m2", ask="put", domain="bank.example", on=True)["state"], "good")
        self.c.disconnect("m2"); self.assertEqual(self.rows("bank.example"), [], "with the line the marks are gone")

    def test_only_this_business_s_own_mail_is_answered(self):
        self.passed("m1")
        for bad in ({"key": "x" * 40}, {"at": self.t - 400}, {"business": "m3"}):
            with self.assertRaises(PermissionError): self.ask(ask="about", domains=[], **bad)
        for q in ({"ask": "put", "domain": "Bank.example", "on": True}, {"ask": "put", "domain": "bank.example\n", "on": True}, {"ask": "put", "domain": "bank.example", "on": 1}, {"ask": "all"}, {"ask": "about", "domains": "x"}):
            with self.assertRaises(ValueError): self.ask(**q)
        with self.assertRaises(ValueError): self.c.part("zz")

    def test_the_mail_system_reads_what_is_signed_here(self):
        """mail/test/checked.part.json was signed here and is read by mail/test/checked.test.ts."""
        with open(os.path.join(ROOT, "mail", "test", "checked.part.json"), encoding="utf-8") as f: v = json.load(f)
        self.assertEqual(v["key"], self.c.open_key())
        body, name, _ = v["text"].split("."); was = json.loads(unb64(body)); self.passed("m1"); self.ask(ask="put", domain=v["domain"], on=True)
        now = json.loads(unb64(self.c.part(part_of(v["domain"])).split(".")[0])); self.assertEqual((name, HEAD), ("test1", "mail-checked.v1."))
        self.assertEqual([was[k] for k in ("part", "at", "ends")], [now[k] for k in ("part", "at", "ends")]); self.assertEqual(now["ends"] - now["at"], WEEK_MS)
        self.assertEqual([(r["domain"], r["until"]) for r in was["rows"]], [(r["domain"], r["until"]) for r in now["rows"]])


if __name__ == "__main__":
    unittest.main()
