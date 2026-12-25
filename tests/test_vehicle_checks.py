"""LynkCheck's vehicle ownership check for LynkMotion (CHECK UPDATE 117, section 7B; services/vehicle_checks.py)."""
import json
import unittest

from core import regions
from services.platform import Platform
from services.vehicle_checks import VehicleChecks


class Vehicle(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.v = self.p.vehicle_checks = VehicleChecks(self.p, now=lambda: 1000, ready=lambda c: c == "KE")

    def ask(self, unit="van-1", m="m1", role="owner", **kw):
        return self.v.ask(m, unit, kw.pop("country", "KE"), "vault:vehicle-9", "vault:holder-9", role, kw.pop("price_seen", True), **kw)

    def test_it_is_off_everywhere_until_a_register_is_signed(self):
        real = VehicleChecks(self.p)
        for c in ("RW", "CM", "CZ", "US"):
            self.assertEqual(real.offer(c), {"open": False, "message": "Coming to your country soon."})
            self.assertFalse(regions.enabled(c, "vehicle_register"))
        with self.assertRaises(LookupError):
            self.ask(country="RW")

    def test_who_asks_the_price_first_and_never_offline(self):
        with self.assertRaises(PermissionError):
            self.ask(role="cashier")
        with self.assertRaises(ValueError):
            self.ask(price_seen=False)
        with self.assertRaises(ConnectionError):
            self.ask(online=False)
        a = self.ask()
        self.assertEqual((a["result"], a["acts_alone"], self.ask()["lover"]), ("waiting", False, a["lover"]), "asked twice, one check and one price")
        self.assertNotEqual(self.ask(m="m2")["lover"], a["lover"])

    def test_only_a_clear_yes_passes_and_nothing_else_accuses_or_stops(self):
        want = {(True, False): "passed", (False, False): "please_check", (True, True): "please_check", (None, False): "please_check", (True, None): "please_check", (None, None): "please_check"}
        for n, (said, result) in enumerate(want.items()):
            lover = self.ask(f"u{n}")["lover"]
            got = self.v.answer(lover, *said)
            self.assertEqual((got["result"], got["acts_alone"]), (result, result == "passed"), said)
            self.assertEqual(self.v.answer(lover, True, False)["result"], result, "a second answer changes nothing")
        self.assertEqual(len(self.p.checks.please_check("m1")), 5)
        self.assertEqual(self.p.checks.please_check("m2"), [])
        with self.assertRaises(ValueError):
            self.v.answer(self.ask("u9")["lover"], "yes", False)

    def test_a_person_looks_and_it_leaves_the_list_with_the_answer_kept(self):
        lover = self.ask()["lover"]
        with self.assertRaises(ValueError):
            self.v.look("m1", lover, "ann", "owner", "Fine")
        self.v.answer(lover, False, False)
        for m, role, note, err in (("m2", "owner", "x", KeyError), ("m1", "cashier", "x", PermissionError), ("m1", "owner", " ", ValueError)):
            with self.assertRaises(err):
                self.v.look(m, lover, "ann", role, note)
        self.v.look("m1", lover, "ann", "owner", "Bought last week, the register is late")
        self.assertEqual(self.p.checks.please_check("m1"), [])
        self.assertEqual((self.v.of_unit("m1", "van-1")["result"], self.v.of_unit("m1", "van-1")["looked"]), ("please_check", True))
        self.assertIsNone(self.v.of_unit("m2", "van-1"))

    def test_no_event_carries_a_number_a_note_or_a_stolen_mark(self):
        lover = self.ask()["lover"]
        self.v.answer(lover, True, True)
        self.v.look("m1", lover, "ann", "owner", "Police file closed")
        text = json.dumps([e["payload"] for e in self.p.c.store.since("m1") if e["type"].startswith("vehicle_check")])
        self.assertIn(lover, text)
        for word in ("vault:", "stolen", "Police", "ann"):
            self.assertNotIn(word, text)


if __name__ == "__main__":
    unittest.main()
