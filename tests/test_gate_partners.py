"""LynkGate's two partner parts: off until signed, a trip sent once, a class never guessed (services/gate_partners.py; GATE UPDATE 90)."""
import unittest

import providers
from core import regions
from core.gate import REG
from services import gate_partners as G


class GatePartners(unittest.TestCase):
    def test_both_parts_are_off_until_a_partner_is_signed_and_the_gate_itself_needs_none(self):
        for part in ("toll_network", "emission_register"):
            self.assertIn(part, regions.SERVICES); self.assertFalse(regions.DEFAULT_FLAGS[part])
            for c in ("RW", "IN", "GB", "NL"): self.assertFalse(providers.ready(part, c)[0])
            item = next(i for i in providers.items() if i["id"] == part)
            self.assertEqual((item["status"], item["who_pays"]), ("sandbox", "user"))

    def test_a_trip_is_sent_once_and_a_changed_one_is_refused(self):
        n = G.SandboxTollNetwork(); h = n.home("SAMPLE-7")["home"]
        self.assertFalse(n.home("X-1")["known"])
        self.assertEqual(n.trip(h, "t1", 450, "EUR", 10), n.trip(h, "t1", 450, "EUR", 99)); self.assertEqual(len(n.sent), 1)
        self.assertEqual(n.trip(h, "t1", 460, "EUR", 10)["reason"], "already_sent_differently")
        for bad in (4.5, 0, -1, True): self.assertEqual(n.trip(h, "t2", bad, "EUR", 10)["state"], "failed", bad)
        self.assertEqual(n.answers(0), [])                                                                    # nothing is ever claimed as paid

    def test_the_sample_class_is_labelled_and_nothing_is_kept(self):
        r = G.SandboxEmissionRegister()
        self.assertEqual([r.ask("GB", p)["emission"] for p in ("sample 1", "AB12 CDE")], ["low", "unknown"]); self.assertEqual(r.ask("GB", "x")["source"], "Sample")
        self.assertEqual(r.ask("GB", " ")["reason"], "nothing_asked"); self.assertEqual(vars(r), {})

    def test_what_registers_write_becomes_one_of_our_words_and_is_never_guessed(self):
        for euro, fuel, want in (("EURO 6", "PETROL", "low"), ("Euro VI d", "Diesel", "low"), ("6d", "", "low"), ("5", "Diesel", "standard"), ("Euro 4", "", "standard"), ("EURO 3", "", "high"), ("0", "", "high"),
                                 ("", "ELECTRICITY", "zero"), ("EURO 6", "Hydrogen", "zero"), ("", "PETROL", "unknown"), ("Z", "", "unknown"), (None, None, "unknown"), ("2019", "", "unknown"), ("EURO 9", "", "unknown")):
            self.assertEqual(G.euro_class(euro, fuel), want, (euro, fuel)); self.assertIn(want, REG["emissions"])


if __name__ == "__main__": unittest.main()
