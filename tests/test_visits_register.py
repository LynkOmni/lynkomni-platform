"""LynkBooking's register of tours, tables, appointments, classes and spaces (section 8, blueprint 64.12.12) holds and its TypeScript copy is fresh."""
import json, unittest
from unittest import mock

from tools import visits_register as T


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copy_is_fresh(self):
        with mock.patch("sys.argv", ["x", "--check"]): self.assertEqual(T.main(), 0)

    def test_a_broken_rule_is_seen(self):
        with open(T.SRC, encoding="utf-8") as f: r = json.load(f)
        r["roles"]["desk"] = ["staff"]; r["tour"]["dive_fly_h"] = 12; r["tour"]["missing"]["call_min"] = 40; r["table"]["hold_min"] = 5; r["class"]["last_hour_answer_min"] = 60; r["visit"]["group_least"] = 1
        self.assertEqual(len(T.problems(r)), 6)


if __name__ == "__main__": unittest.main()
