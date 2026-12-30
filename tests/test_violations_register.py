"""WARNING (owner, locked 2026-12-30): catalog/violations.v1.json keeps its promises, every service has answered it, and the copies are current."""
import copy
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import violations_vectors  # noqa: E402
from core import violations as V  # noqa: E402


class ViolationsRegister(unittest.TestCase):
    def test_the_register_is_sound_and_the_copies_are_current(self):
        self.assertEqual(violations_vectors.problems(V.REG), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "violations_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_broken_register_is_refused(self):
        def broken(change):
            r = copy.deepcopy(V.REG)
            change(r)
            return violations_vectors.problems(r)
        self.assertTrue(broken(lambda r: r["services"].append("lynknew")))                          # a new service answers first
        self.assertTrue(broken(lambda r: r["services"].remove("lynkpos")))
        self.assertTrue(broken(lambda r: r["violations"].pop("voter_pressure") and r["violations"].pop("false_voter_list")))
        self.assertTrue(broken(lambda r: r["violations"]["spam"].update(reason="nothing")))
        self.assertTrue(broken(lambda r: r["severities"]["minor"].update(highest="closed")))         # no account lost over something small
        self.assertTrue(broken(lambda r: r["steps"]["closed"].update(people=1)))
        self.assertTrue(broken(lambda r: r["appeal"].update(first_days=30)))
        self.assertTrue(broken(lambda r: r["appeal"].update(hours_blocked=48)))
        self.assertTrue(broken(lambda r: r["new_start"].update(never=[])))
        self.assertTrue(broken(lambda r: r["never_taken"].remove("money_earned")))
        self.assertTrue(broken(lambda r: r["actions"]["hide"].update(undo=False)))

    def test_nothing_small_ever_costs_an_account(self):
        """Fifty times the same small thing, one a day: never more than a limit."""
        at, marks = 29_500_000, []
        for n in range(50):
            p = V.propose("wrong_details", "storefront", at + n * V.DAY, at - 400 * V.DAY, marks)
            self.assertIn(p["step"], ("reminder", "warning", "final_warning", "limit"))
            marks.append({"id": str(n), "violation": "wrong_details", "service": "storefront", "step": p["step"], "days": p["days"], "at": at + n * V.DAY, "state": "on", "group": ""})


if __name__ == "__main__":
    unittest.main()
