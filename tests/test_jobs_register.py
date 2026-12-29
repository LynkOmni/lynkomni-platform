"""LynkJobs' register (blueprint 69.8, section 8B): the rules hold, only people decide, and the TypeScript copy is up to date."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import billing  # noqa: E402

with open(os.path.join(ROOT, "catalog", "jobs.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)


class JobsRegister(unittest.TestCase):
    def test_the_register_is_sound_and_its_copy_is_up_to_date(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "jobs_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_who_a_person_is_may_never_be_asked(self):
        self.assertLessEqual({"age", "gender", "pregnancy", "race", "religion", "disability", "health", "union"}, set(REG["job"]["never_ask"]))

    def test_no_price_is_written_here_and_seekers_never_pay(self):
        text = json.dumps(REG)
        for word in ("cents", "price_usd", "share_bps", "$"):
            self.assertNotIn(word, text)
        self.assertTrue(billing.FEATURES["lynkjobs"][0]["seekers_never_pay"])
        self.assertEqual(billing.JOBS_FREELANCE_SHARE_BPS, 500)


if __name__ == "__main__":
    unittest.main()
