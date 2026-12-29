"""Numbers and addresses in an email open their place (mail/src/spots.ts): the way there comes only from the registers."""
import json, os, subprocess, sys, unittest

from core import ids

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import mail_spots  # noqa: E402

PRIVATE = ("ID", "MEM", "CRD", "TXN", "BLT", "VC", "PC", "CNS", "VER", "STF", "RSP")            # these never become something to press in an email


class MailSpots(unittest.TestCase):
    def test_the_list_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "mail_spots.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_a_tracker_comes_first_and_private_numbers_never(self):
        s = mail_spots.spots()
        for k in ("DLV", "ORD", "SHP", "TKT"):
            self.assertEqual(s[k]["at"], "https://shop.lynkomni.com/track/")
        self.assertFalse([k for k in PRIVATE if k in s])
        self.assertTrue(set(s) <= set(ids.TYPES))

    def test_every_way_of_the_list_is_built(self):
        with open(os.path.join(ROOT, "catalog", "mail-links.v1.json"), encoding="utf-8") as f:
            d = json.load(f)
        self.assertEqual([k for k, w in d["ways"].items() if w["state"] != "built"], [])


if __name__ == "__main__":
    unittest.main()
