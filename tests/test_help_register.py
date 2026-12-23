"""LynkFAQ register (build section 6): catalog/help.v1.json keeps its promises and the TypeScript copy is current."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import help_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "help.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)


class HelpRegister(unittest.TestCase):
    def test_the_register_is_sound_and_the_copy_is_current(self):
        self.assertEqual(help_register.problems(REG), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "help_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_broken_register_is_refused(self):
        def broken(change):
            r = copy.deepcopy(REG)
            change(r)
            return help_register.problems(r)
        self.assertTrue(broken(lambda r: r["roles"]["writer"].append("approve")))            # a writer never approves
        self.assertTrue(broken(lambda r: r["moves"]["draft"].append("published")))           # nothing published before approval
        self.assertTrue(broken(lambda r: r["helpful"].update(hide_below=3)))                 # hidden below 5
        self.assertTrue(broken(lambda r: r["search"].update(title=1)))                       # a title counts most
        self.assertTrue(broken(lambda r: r["kinds"].update(money=400)))                      # money is reviewed soonest
        self.assertTrue(broken(lambda r: r["answer"].update(min_score=1)))
        self.assertTrue(broken(lambda r: r["kinds"].update(about=1.5)))                      # no decimals


if __name__ == "__main__":
    unittest.main()
