"""LynkMotion's sample streets are cut from LynkMap's own sample, and LynkMotion's screens draw no map of their own (blueprint 120)."""
import glob
import os
import re
import unittest

from tools import motion_streets

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class MotionStreets(unittest.TestCase):
    def test_up_to_date(self):
        self.assertEqual(motion_streets.main(["--check"]), 0, "run python3 tools/motion_streets.py")

    def test_no_map_of_its_own(self):
        for path in glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts")):
            if not re.search(r"/(motion|guard|sentry)-", path):
                continue
            text = open(path, encoding="utf-8").read()
            self.assertNotIn("<svg viewBox", text, path)
            if "data-map" in text:
                self.assertIn("fleetmap.js", text, path)


if __name__ == "__main__":
    unittest.main()
