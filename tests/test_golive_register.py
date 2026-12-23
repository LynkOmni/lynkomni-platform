"""Go-live register (enterprise step 11, PLT-01): catalog/golive.v1.json is sound, its TypeScript copy is current, and its packs name
pages and words that exist."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import golive_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "golive.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)


class GoLive(unittest.TestCase):
    def test_register_is_sound(self):
        self.assertEqual(golive_register.problems(REG), [])

    def test_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "golive_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_broken_registers_are_refused(self):
        for path, value in ((("roles", "approve"), ["owner", "nobody"]), (("support", "longest_minutes"), 600), (("access", "review_open_days"), 120), (("apps", "hook", "secret_min"), 8),
                            (("apps", "notice_months"), 3), (("migration", "sums", "deals"), ["price"]), (("industry", "retail", "stages"), {"qualified": 8000, "proposal": 5000}), (("restore", "point_minutes"), 0)):
            bad = copy.deepcopy(REG)
            at = bad
            for k in path[:-1]:
                at = at[k]
            at[path[-1]] = value
            self.assertTrue(golive_register.problems(bad), path)

    def test_packs_have_pages_and_words(self):
        en = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
        for k, p in REG["industry"].items():
            need = [f"gvp_{k}"] + [f"of_page_{x}" for x in p["pages"]] + [f"gvc_{x}" for x in p["cases"]]
            for f in (f for fs in p["fields"].values() for f in fs):
                need += [f"gvf_{f['id']}"] + [f"gvo_{o}" for o in f.get("options", [])]
            self.assertEqual([w for w in need if w not in en], [], k)

    def test_the_reference_is_never_shown_as_a_certificate(self):
        shown = " ".join(v for k, v in json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8")).items() if k.startswith("gv"))
        for word in ("ASVS", "OWASP", "certified", "unhackable"):
            self.assertNotIn(word.lower(), shown.lower())


if __name__ == "__main__":
    unittest.main()
