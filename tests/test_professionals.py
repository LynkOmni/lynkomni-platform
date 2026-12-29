"""Ask a professional (CONNECT UPDATE 71.9, section 7): its register and the licence check behind it (services/professionals.py)."""
import json
import os
import subprocess
import sys
import unittest

from core import regions
from services.platform import Platform
from services.professionals import KIND, RULES, Professionals
from core import checks as CK

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAY = 86400
NOW = 1798761600          # 1 January 2027


class Licence(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.x = self.p.professionals = Professionals(self.p, now=lambda: NOW, ready=lambda c: c == "KE")

    def ask(self, business="b1", profession="lawyer", country="KE", role="owner", price=True, **kw):
        return self.x.ask(business, profession, country, "vault:number-9", "vault:name-9", role, price, **kw)

    def test_the_register_file_is_whole_and_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "professionals_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout), (0, ""))
        self.assertFalse(any("medical" in p["topics"] for p in RULES["professions"]))

    def test_off_everywhere_until_a_register_is_signed(self):
        real = Professionals(self.p)
        for c in ("RW", "CM", "CZ", "US"):
            self.assertEqual(real.offer(c), {"open": False, "message": "Coming to your country soon."})
            self.assertFalse(regions.enabled(c, "licence_register"))
        with self.assertRaises(LookupError):
            self.ask(country="RW")

    def test_who_asks_the_price_first_and_never_offline(self):
        for err, kw in ((PermissionError, {"role": "manager"}), (ValueError, {"price": False}), (ValueError, {"profession": "bookkeeper"}), (ConnectionError, {"online": False})):
            with self.assertRaises(err):
                self.ask(**kw)
        self.assertEqual(self.ask()["lover"], self.ask()["lover"], "asked twice, one check and one price")

    def test_only_a_clear_yes_with_its_last_day_shows_and_it_ends_by_itself(self):
        self.assertIsNone(self.x.shows("b1", "lawyer", "KE"))
        a = self.ask()["lover"]
        self.assertIsNone(self.x.shows("b1", "lawyer", "KE"), "waiting is not a yes")
        with self.assertRaises(ValueError):
            self.x.answer(a, True)
        self.assertEqual(self.x.answer(a, True, "2027-01-31")["result"], "passed")
        self.assertEqual(self.x.answer(a, False)["result"], "passed", "a second answer changes nothing")
        self.assertEqual(self.x.shows("b1", "lawyer", "KE"), {"checked": "2027-01-01", "until": "2027-01-31"})
        self.assertEqual(self.x.shows("b1", "lawyer", "KE", NOW + 30 * DAY), {"checked": "2027-01-01", "until": "2027-01-31"})
        self.assertIsNone(self.x.shows("b1", "lawyer", "KE", NOW + 31 * DAY))
        for other in (("b2", "lawyer", "KE"), ("b1", "notary", "KE"), ("b1", "lawyer", "UG")):
            self.assertIsNone(self.x.shows(*other))
        self.assertEqual(self.x.shows("b1", "bookkeeper", "KE"), {"checked": None, "until": None})

    def test_anything_else_is_please_check_and_accuses_nobody(self):
        for n, (valid, until) in enumerate(((False, None), (None, None), (True, "2026-12-31"))):
            got = self.x.answer(self.ask(f"b{n}")["lover"], valid, until)
            self.assertEqual((got["result"], got["acts_alone"]), ("please_check", False))
            self.assertIsNone(self.x.shows(f"b{n}", "lawyer", "KE"))
            self.assertEqual([c["kind"] for c in self.p.checks.please_check(f"b{n}")], [KIND])
        self.assertEqual(CK.result(KIND, "sent"), "waiting")

    def test_no_event_carries_a_number_or_a_name(self):
        self.x.answer(self.ask()["lover"], True, "2027-06-30")
        text = json.dumps([e["payload"] for e in self.p.c.store.since("b1")])
        self.assertIn("lawyer", text)
        self.assertNotIn("vault:", text)


if __name__ == "__main__":
    unittest.main()
