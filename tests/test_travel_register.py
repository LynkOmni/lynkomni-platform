"""LynkBooking's flights register (section 8, blueprint 64.12) holds, agrees with the cloud's rules, and its TypeScript copy is fresh."""
import json, unittest
from unittest import mock

from tools import travel_register as T, travel_vectors as V


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copy_is_fresh(self):
        with mock.patch("sys.argv", ["x", "--check"]): self.assertEqual(T.main(), 0)

    def test_the_shared_cases_are_fresh(self):
        with mock.patch("sys.argv", ["x", "--check"]): self.assertEqual(V.main(), 0)

    def test_a_broken_rule_is_seen(self):
        with open(T.SRC, encoding="utf-8") as f: r = json.load(f)
        r["ticketing_wait_s"] = 60; r["shown_state"]["refund_due"] = "gone"; r["moves"]["failed"] = ["paid"]; r["ages"]["infant_under"] = 12
        self.assertEqual(len(T.problems(r)), 4)


if __name__ == "__main__": unittest.main()
