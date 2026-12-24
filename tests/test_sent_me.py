"""Did LynkOmni send me this? (build section 6): the addresses come from the contacts and message registers, and private ones are never named."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import checks as CK  # noqa: E402


class SentMe(unittest.TestCase):
    def test_addresses_are_current_and_private_ones_are_left_out(self):
        r = subprocess.run([sys.executable, "tools/sentme_register.py", "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)
        text = open(os.path.join(ROOT, "ts", "src", "sentme.generated.ts"), encoding="utf-8").read()
        c = json.load(open(os.path.join(ROOT, "catalog", "contacts.v1.json"), encoding="utf-8"))
        self.assertNotIn(c["owner_inbox"], text)
        self.assertNotIn(c["emergency_admin"], text)

    def test_a_doubtful_message_is_for_a_person_never_called_fake_by_itself(self):
        self.assertEqual([CK.result("account.sent_me", o) for o in ("sent", "not_ours", "not_listed", "person", "choose", "offline")],
                         ["passed", "not_passed", "please_check", "please_check", "waiting", "waiting"])


if __name__ == "__main__":
    unittest.main()
