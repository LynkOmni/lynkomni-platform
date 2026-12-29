"""What LynkBooking asks a customer (section 8): the register holds, every service says what it asks, and its TypeScript copy is fresh."""
import json, unittest
from unittest import mock

from tools import details_register as D


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copy_is_fresh(self):
        with mock.patch("sys.argv", ["x", "--check"]): self.assertEqual(D.main(), 0)

    def test_a_service_that_says_nothing_or_too_much_is_seen(self):
        with open(D.SRC, encoding="utf-8") as f: r = json.load(f)
        del r["services"]["bus"]; r["services"]["table"]["always"] = ["doc"]; r["services"]["hotel"]["ask"].append("salary"); r["later"].remove("licence")
        self.assertEqual(len(D.problems(r)), 4)


if __name__ == "__main__": unittest.main()
