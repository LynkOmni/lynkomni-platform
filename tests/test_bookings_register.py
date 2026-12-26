"""LynkBooking's register (section 8) holds, agrees with the commission rule and the contract, and its TypeScript copy is fresh."""
import unittest

from tools import bookings_register as T


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copy_is_fresh(self):
        self.assertEqual(T.main(["--check"]), 0)

    def test_a_broken_rule_is_seen(self):
        r = T.load(T.SRC); r["hold"]["pay_s"] = 3600; r["moves"]["cancelled"] = ["confirmed"]; r["cancel"]["standard"]["free_until_s"] = 0
        self.assertEqual(len(T.problems(r)), 3)


if __name__ == "__main__":
    unittest.main()
