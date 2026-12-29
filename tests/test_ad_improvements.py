"""The honest list of LynkAds' 233 improvements (build section 12): a row says built or part only while its code exists."""
import json, os, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "ad-improvements.v1.json"), encoding="utf-8") as _f: ALL = json.load(_f)
ROWS, BUTTON = ALL["improvements"], ALL["one_button"]


class List(unittest.TestCase):
    def test_every_row_is_true(self):
        self.assertEqual([r["n"] for r in ROWS], list(range(1, 234))); self.assertEqual([r["n"] for r in BUTTON], list(range(1, 23)))
        for r in ROWS + BUTTON:
            with self.subTest(n=r["n"], left=r.get("left")):
                self.assertIn(r["state"], ("built", "part", "open", "waits")); self.assertEqual("file" in r, r["state"] in ("built", "part"))
                if "file" in r:
                    with open(os.path.join(ROOT, r["file"]), encoding="utf-8") as f: self.assertIn(r["marker"], f.read())
                self.assertEqual("waits_on" in r, r["state"] == "waits"); self.assertEqual("left" in r, r["state"] in ("part", "open"))


if __name__ == "__main__": unittest.main()
