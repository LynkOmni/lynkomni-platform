"""LynkLayout (locked as SEAT, owner 25 December 2026): the register, its TypeScript copy, and no second place that draws seats."""
import glob
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Layouts(unittest.TestCase):
    def setUp(self):
        self.r = json.load(open(os.path.join(ROOT, "catalog", "layouts.v1.json"), encoding="utf-8"))

    def test_the_register_is_sound_and_its_copy_is_fresh(self):
        done = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "layouts_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stdout)

    def test_fifty_templates_with_words(self):
        words = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
        self.assertEqual(sum(len(k["templates"]) for k in self.r["kinds"].values()), 50)
        for k, v in self.r["kinds"].items():
            self.assertIn(f"pp_r_{k}", words)
            for t in v["templates"]:
                self.assertIn(f"pp_t_{k}_{t['id']}", words)
            for q in v["ask"]:
                self.assertIn(f"pp_q_{q}", words)

    def test_no_word_says_plan(self):
        """A plan in LynkOmni is Free, Plus, Pro or Max; here the word is layout (owner)."""
        words = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
        self.assertEqual([k for k, v in words.items() if k.startswith("pp_") and re.search(r"\bplans?\b", v.lower())], [])

    def test_only_the_shared_part_draws_a_layout(self):
        own = {"plandraw.ts", "planview.ts", "planpick.ts"}
        found = [os.path.basename(p) for p in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) if os.path.basename(p) not in own and "pp-seat" in open(p, encoding="utf-8").read()]
        self.assertEqual(found, [])


if __name__ == "__main__":
    unittest.main()
