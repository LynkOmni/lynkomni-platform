"""Group accounts register (catalog/group.v1.json): sound, and its TypeScript copy current."""
import copy
import json
import unittest

from tools import group_register as g


class GroupRegister(unittest.TestCase):
    def setUp(self):
        self.r = json.load(open(g.SRC, encoding="utf-8"))

    def test_sound_and_current(self):
        self.assertEqual(g.problems(self.r), [])
        self.assertEqual(open(g.TS, encoding="utf-8").read(), g.rendered(self.r))

    def test_a_forced_balance_or_a_company_account_is_refused(self):
        bad = copy.deepcopy(self.r)
        bad["packs"]["rule"] = "balanced by a line"
        bad["accounts"]["translation"]["code"] = "3100"
        self.assertTrue(any("never forced" in p for p in g.problems(bad)))
        self.assertTrue(any("3100" in p for p in g.problems(bad)))


if __name__ == "__main__":
    unittest.main()
