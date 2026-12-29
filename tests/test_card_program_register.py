"""LynkVCard's card programme (catalog/card-program.v1.json): its promises hold and its TypeScript copy is up to date."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import card_program_register as reg  # noqa: E402

with open(os.path.join(ROOT, "catalog", "card-program.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)


class CardProgram(unittest.TestCase):
    def test_the_register_keeps_its_promises(self):
        self.assertEqual(reg.problems(REG), [])

    def test_a_broken_register_is_refused(self):
        bad = copy.deepcopy(REG)
        bad["approve"]["two_from"] = 1
        bad["risk"]["stop_from"] = 100
        bad["over_bp"]["usual"] = 500
        bad["rule"] = bad["rule"].replace("never an accusation", "")
        self.assertEqual(len(reg.problems(bad)), 4)

    def test_the_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "card_program_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
