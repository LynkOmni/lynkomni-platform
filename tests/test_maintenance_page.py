"""The maintenance page as one file (owner, 29 December 2026): it works when LynkOmni's own servers do not."""
import json, os, re, subprocess, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Page(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT, "web", "site", "maintenance", "index.html"), encoding="utf-8") as f: self.h = f.read()
    def test_it_is_current(self):
        if not os.path.exists(os.path.join(ROOT, "ts", "dist", "src", "maintview.js")): self.skipTest("the TypeScript is not compiled here")
        r = subprocess.run(["node", "web/maintenance.mjs", "--check"], cwd=ROOT, capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stderr)
    def test_nothing_loads_from_elsewhere(self):
        self.assertEqual(re.findall(r'(?:src|href)="(https?:[^"]*)"', self.h), ["https://status.lynkomni.com"])
        self.assertNotRegex(self.h, r"@import|url\(http|<link")
    def test_it_never_takes_an_address_out_of_search(self):
        self.assertNotIn("noindex", self.h)
    def test_every_language(self):
        with open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8") as f: langs = json.load(f)["languages"]
        self.assertEqual([l for l in langs if f'"{l}":[' not in self.h], [])
    def test_small(self):
        self.assertLess(len(self.h.encode()), 100 * 1024)


if __name__ == "__main__":
    unittest.main()
