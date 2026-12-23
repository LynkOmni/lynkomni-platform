"""LynkSupport register (build section 6): catalog/support.v1.json keeps its promises and the TypeScript copy is current."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import support_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "support.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)


class SupportRegister(unittest.TestCase):
    def test_the_register_is_sound_and_the_copy_is_current(self):
        self.assertEqual(support_register.problems(REG), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "support_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_broken_register_is_refused(self):
        def broken(change):
            r = copy.deepcopy(REG)
            change(r)
            return support_register.problems(r)
        self.assertTrue(broken(lambda r: r["targets"]["dedicated"].update(reply=600)))       # a higher level is never slower
        self.assertTrue(broken(lambda r: r["targets"]["help"].update(reply=480.5)))          # whole minutes
        self.assertTrue(broken(lambda r: r["fast_topics"].remove("fraud")))                  # the chat register's fast lane
        self.assertTrue(broken(lambda r: r["desks"][-1].update(calendar="office")))          # the fast lane is always open
        self.assertTrue(broken(lambda r: r["desks"][-1].pop("restricted")))
        self.assertTrue(broken(lambda r: r["desks"][0]["topics"].append("billing")))         # one desk per topic
        self.assertTrue(broken(lambda r: r["wait"].update(min_waits=2)))                     # no range from two waits
        self.assertTrue(broken(lambda r: r["screen"]["never"].remove("pin")))
        self.assertTrue(broken(lambda r: r["never"].remove("complete_recovery")))
        self.assertTrue(broken(lambda r: r["consent"]["minutes"].append(10080)))             # a yes ends within a day
        self.assertTrue(broken(lambda r: r["diagnostics"]["fields"].append("customer_name")))


if __name__ == "__main__":
    unittest.main()
