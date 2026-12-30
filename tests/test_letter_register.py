"""LynkLetter (catch-up 9, v0.217.0; catalog/letter.v1.json): the register is sound and its TypeScript copy current, every
automation it names is registered, every state, list and check has its words, the engine brings in only its own register and
LynkBlog's shared checks, and the desk draws LynkLetter only through ts/src/blogview.ts."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import letter_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "letter.v1.json"), encoding="utf-8"))
WORDS = json.load(open(os.path.join(ROOT, "web", "blog", "strings.en.json"), encoding="utf-8"))


def read(*p):
    return open(os.path.join(ROOT, *p), encoding="utf-8").read()


class LetterRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(letter_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "letter_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_privacy_and_consent(self):
        self.assertFalse(REG["privacy"]["open_tracking"])
        self.assertFalse(REG["privacy"]["click_redirects"])
        self.assertTrue(REG["consent"]["double_opt_in"])
        self.assertFalse(REG["consent"]["imports"])
        self.assertGreaterEqual(REG["limits"]["min_group"], 5)

    def test_the_choices_page_is_private(self):
        import json
        addr = json.load(open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8")); search = read("catalog", "search.v1.json"); sitemap = read("web", "site", "sitemap.xml")
        self.assertIn("/blog/newsletter/choices", addr["website_private_paths"]["paths"]); self.assertNotIn("newsletter/choices", search); self.assertNotIn("newsletter/choices", sitemap)
        self.assertIn("https://lynkomni.com/blog/newsletter", sitemap)

    def test_every_word_exists(self):
        for s in REG["subscriber_states"]:
            self.assertIn(f"lb_lt_st_{s}", WORDS)
        for l in REG["lists"]:
            self.assertIn(f"lb_lt_list_{l}", WORDS)
        for s in REG["issue_states"]:
            self.assertTrue(f"lb_lt_is_{s}" in WORDS or f"lb_state_{s}" in WORDS, s)
        for c in REG["checks"]:
            self.assertIn(f"lb_chk_{c}", WORDS)

    def test_engine_brings_in_only_its_register_and_the_shared_checks(self):
        text = read("ts", "src", "letterlive.ts")
        imports = set(re.findall(r'^import [^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M))
        self.assertEqual(imports, {"letter.generated", "blog.generated", "bloglive", "blogmarks", "sha256"})

    def test_desk_draws_letters_only_through_blogview(self):
        app = read("web", "emulators", "blog-desk", "app.ts")
        self.assertIn("letterAct", app)
        self.assertNotIn("lb_lt_", app)


if __name__ == "__main__":
    unittest.main()
