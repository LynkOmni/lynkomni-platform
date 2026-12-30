"""What a person types on the LynkHR, LynkProj and LynkFiles pages reaches their engine in the Business app and in the browser.

Found on 30 December 2026: the Business app took only drop-downs on these pages, so every typed box was lost on Save."""
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class WorkTyping(unittest.TestCase):
    def test_typed_boxes_reach_the_work_pages(self):
        for page in ("merchant-phone", "owner-web"):
            with open(os.path.join(ROOT, "web", "emulators", page, "app.ts"), encoding="utf-8") as f:
                s = f.read()
            calls = [s[max(0, m.start() - 160):m.end()] for m in re.finditer(r"WV\.input\(", s)]
            typed = [c for c in calls if 'tagName === "SELECT"' not in c.split("\n")[-1]]
            self.assertTrue(typed, f"{page}: only drop-downs reach the work pages; typed text is lost")


if __name__ == "__main__":
    unittest.main()
