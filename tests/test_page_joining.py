"""The page builder drops whole-line comments and never any code (29 December 2026: a comment with code after it cut a page's code away)."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


@unittest.skipUnless(shutil.which("node"), "needs node")
class CommentsOnly(unittest.TestCase):
    def strip(self, js: str) -> str:
        src = re.search(r"function stripComments\(js\) \{.*?\n\}", (ROOT / "web/build.mjs").read_text(encoding="utf-8"), re.S).group(0)
        return subprocess.run(["node", "-e", f"{src}\nprocess.stdout.write(stripComments({json.dumps(js)}))"], capture_output=True, text=True, check=True).stdout

    def test_code_after_a_comment_stays(self):
        js = 'class A {\n    /** Money. */ cur = "";\n    stops() { return 1; }\n    /** Next. */\n    b() {}\n}\n'
        out = self.strip(js)
        self.assertIn('cur = "";', out)
        self.assertIn("stops()", out)
        self.assertIn("b() {}", out)
        self.assertNotIn("Next.", out)

    def test_long_comments_go(self):
        self.assertEqual(self.strip("/* one\n * two\n */\n// three\nconst a = 1;\n"), "const a = 1;\n")
