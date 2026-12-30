"""LynkBlog (owner 2026-12-17; catalog/blog.v1.json): the register is sound and its TypeScript copy current, every automation,
message and LynkAssist action it names is registered (LynkLetter only with opt-in, LynkAssist only labelled drafts and answers from
the post), every word the pages use exists in English, the engine stands alone (no other service's engine is brought in), and the
desk and the public pages are drawn only by ts/src/blogview.ts."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import blog_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "blog.v1.json"), encoding="utf-8"))
WORDS = json.load(open(os.path.join(ROOT, "web", "blog", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")


def read(*p):
    return open(os.path.join(ROOT, *p), encoding="utf-8").read()


class BlogRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(blog_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "blog_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_thirty_two_improvements(self):
        self.assertEqual(len(REG["improvements"]), 32)
        self.assertEqual([int(x.split(" ")[0]) for x in REG["improvements"]], list(range(1, 33)))

    def test_letter_and_assist(self):
        autos = {a["id"]: a for a in json.load(open(os.path.join(ROOT, "catalog", "automations.v1.json"), encoding="utf-8"))["automations"]}
        for a in REG["automations"]:
            self.assertEqual(autos[a]["area"], "LynkBlog")
            if autos[a]["customer_message"]:
                self.assertEqual(autos[a].get("consent"), "opt_in", a)
            if autos[a]["assist"] == "draft":
                self.assertEqual(autos[a]["level"], "draft", f"{a}: a LynkAssist draft waits for a person")
        acts = {a["id"]: a for a in json.load(open(os.path.join(ROOT, "catalog", "assist.v1.json"), encoding="utf-8"))["actions"]}
        self.assertEqual(acts["blog_draft"]["class"], "B")
        self.assertEqual(acts["blog_ask"]["class"], "A")

    def test_leaders_names_never_reach_a_public_page(self):
        """Leaders' names stay internal: only the staff's blog desk, which refuses them in a post, carries the list (found by the watch, 24 December 2026)."""
        import glob
        sys.path.insert(0, os.path.join(ROOT, "tools"))
        import blog_register as BR
        # names an ordinary page may say for another reason: the places an ad can be sent to, and what LynkOmni connects to
        names = [n for n in BR.leaders() if n not in {"Amazon", "WordPress"}]
        self.assertGreater(len(names), 40)
        for path in sorted(glob.glob(os.path.join(ROOT, "web", "emulators", "dist", "**", "*.html"), recursive=True)):
            if "blog-desk" in path:
                continue
            with open(path, encoding="utf-8") as f:
                page = f.read()
            for n in names:
                if n in page:
                    self.assertNotRegex(page, r"(?<!\w)" + re.escape(n) + r"(?!\w)", f"{os.path.basename(path)} holds the leader's name {n}")

    def test_every_word_exists(self):
        used = set()
        for f in ("blogview.ts", "blogdesk.ts"):
            used |= set(re.findall(r'["`](lb_[a-z0-9_]+)["`]', read("ts", "src", f)))
        used |= set(re.findall(r'["`](lb_[a-z0-9_]+)["`]', read("web", "emulators", "blog-desk", "app.ts")))
        self.assertEqual(sorted(used - set(WORDS)), [])
        for t in REG["topics"]:
            self.assertIn(f"lb_topic_{t}", WORDS)
        for k in REG["kinds"]:
            self.assertIn(f"lb_kind_{k}", WORDS)
        for s in REG["states"]:
            self.assertIn(f"lb_state_{s}", WORDS)
        for c in REG["checks"]:
            self.assertIn(f"lb_chk_{c}", WORDS)
        for e in REG["events"]:
            self.assertIn(f"lb_ev_{e}", WORDS)

    def test_engine_stands_alone(self):
        text = read("ts", "src", "bloglive.ts")
        imports = set(re.findall(r'^import [^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M))
        self.assertEqual(imports, {"blog.generated", "blogmarks"}, "LynkBlog's engine brings in only its own register and the reader of marks")

    def test_pages_only_from_blogview(self):
        for app in ("website", "blog-desk"):
            text = read("web", "emulators", app, "app.ts")
            self.assertNotIn("bl-card", text)
            self.assertIn("blogview.js", text)

    def test_reading_figures_hidden_below_five(self):
        self.assertGreaterEqual(REG["limits"]["min_group"], 5)
        self.assertIn("groups under 5 hidden", REG["rule"])


if __name__ == "__main__":
    unittest.main()
