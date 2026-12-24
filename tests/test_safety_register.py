"""LynkSafety register (build section 6): catalog/safety.v1.json keeps its promises and the TypeScript copy is current."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import safety_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "safety.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)


class SafetyRegister(unittest.TestCase):
    def test_the_register_is_sound_and_the_copy_is_current(self):
        self.assertEqual(safety_register.problems(REG), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "safety_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_broken_register_is_refused(self):
        def broken(change):
            r = copy.deepcopy(REG)
            change(r)
            return safety_register.problems(r)
        self.assertTrue(broken(lambda r: r["reasons"]["danger"].update(urgency="usual")))    # danger first
        self.assertTrue(broken(lambda r: r["reasons"]["child"].update({"not": ["email"]})))  # about anything
        self.assertTrue(broken(lambda r: r["things"]["offer"].update(id="XYZ")))             # a real identifier
        self.assertTrue(broken(lambda r: r["decisions"]["close_account"].pop("two_people")))
        self.assertTrue(broken(lambda r: r["decisions"]["hide"].update(told=False)))         # everyone affected is told
        self.assertTrue(broken(lambda r: r["appeal"].update(days=30)))
        self.assertTrue(broken(lambda r: r["interim"].update(max_minutes=20000)))
        self.assertTrue(broken(lambda r: r["totals"].update(hide_below=2)))
        self.assertTrue(broken(lambda r: r["reporters"].update(limit_after=1)))


if __name__ == "__main__":
    unittest.main()
