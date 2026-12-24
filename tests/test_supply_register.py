"""Supply register (enterprise step 11, STK-02): catalog/supply.v1.json is sound and its TypeScript copy is current."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import supply_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "supply.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)


class Supply(unittest.TestCase):
    def test_register_is_sound(self):
        self.assertEqual(supply_register.problems(REG), [])

    def test_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "supply_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_broken_registers_are_refused(self):
        for path, value in ((("planning", "release"), ["staff"]), (("landed", "accept"), ["owner", "accountant"]), (("care", "account"), "1200"), (("changes", "rule"), "Anything goes.")):
            bad = copy.deepcopy(REG)
            at = bad
            for k in path[:-1]:
                at = at[k]
            at[path[-1]] = value
            self.assertTrue(supply_register.problems(bad), path)
