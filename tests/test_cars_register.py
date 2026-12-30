"""LynkBooking's register of rented vehicles (section 8, blueprint 64.12.12) holds and its TypeScript copy is fresh."""
import json, unittest
from unittest import mock

from tools import cars_register as T


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copy_is_fresh(self):
        with mock.patch("sys.argv", ["x", "--check"]): self.assertEqual(T.main(), 0)

    def test_a_broken_rule_is_seen(self):
        with open(T.SRC, encoding="utf-8") as f: r = json.load(f)
        r["roles"]["desk"] = ["staff"]; r["accident"] = ["report", "help"]; r["risk"]["ask_from"] = 1; r["kinds"]["bicycle"]["helmet"] = False
        self.assertEqual(len(T.problems(r)), 4)


if __name__ == "__main__": unittest.main()
