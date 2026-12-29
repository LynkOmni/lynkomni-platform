"""LynkBooking's register of events and cinema (section 8, blueprint 64.12.12) holds and its TypeScript copy is fresh."""
import json, unittest
from unittest import mock

from tools import shows_register as T


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copy_is_fresh(self):
        with mock.patch("sys.argv", ["x", "--check"]): self.assertEqual(T.main(), 0)

    def test_a_broken_rule_is_seen(self):
        with open(T.SRC, encoding="utf-8") as f: r = json.load(f)
        e = r["event"]; r["roles"]["desk"] = ["staff"]; e["ends"].remove("money_back"); e["links"]["home_most"] = 10; e["crowd"]["busy_per_10m2"] = 50; e["keep_years"] = 1; r["hold_s"] = 60; r["cinema"]["key"]["warn_h"] = 1; r["cinema"]["group_pay_s"] = 5
        self.assertEqual(len(T.problems(r)), 8)


if __name__ == "__main__": unittest.main()
