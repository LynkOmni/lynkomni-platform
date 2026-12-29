"""LynkPOS's till register (catalog/till.v1.json): its promises hold and its TypeScript copy is up to date."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import till_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "till.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)


class Till(unittest.TestCase):
    def test_the_register_keeps_its_promises(self):
        self.assertEqual(till_register.problems(REG), [])

    def test_a_broken_register_is_refused(self):
        bad = copy.deepcopy(REG)
        bad["ways"]["at_once"].append("card")
        bad["limits"]["discount_bp"]["cashier"] = 9000
        bad["rule"] = bad["rule"].replace("never an accusation", "")
        self.assertEqual(len(till_register.problems(bad)), 3)

    def test_the_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "till_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
