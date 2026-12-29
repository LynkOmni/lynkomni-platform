"""CruxMail (owner 2026-12-29): the group's own private mail has a folder of its own, cruxmail/. The engine in mail/ and the customers' app take
nothing from it, it never shows in LynkOmni, and what is private about it stays out of this public repository."""
import hashlib
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOME = os.path.join(ROOT, "cruxmail")
# where the name may stand: its folder, this test, the checks that run it, and LynkOmni's own records and rules
KNOWN = {".gitignore", "CLAUDE.md", ".github/workflows/mail.yml", "tests/test_cruxmail.py", "docs/lynkomni-decisions.md", "docs/lynkomni-changelog.md", "mail/README.md", "mail/RECORD.md"}
SKIP = {".git", "node_modules", "cruxmail", "__pycache__", "target", "build", ".build"}


def files(top, skip=()):
    for d, sub, names in os.walk(top):
        sub[:] = [s for s in sub if s not in SKIP and s not in skip]
        for n in names:
            yield os.path.join(d, n)


def text(p):
    with open(p, "rb") as f:
        return f.read()


class Apart(unittest.TestCase):
    def test_nothing_else_uses_or_names_it(self):
        """Not the engine, not the customers' app, and none of LynkOmni's website, menus, prices, search, catalogues or pages."""
        found = []
        for p in files(ROOT):
            here = os.path.relpath(p, ROOT).replace(os.sep, "/")
            if here in KNOWN or here.startswith(("mail/dist/", "mail/private/", "ts/dist/")) or os.path.islink(p):
                continue
            if "cruxmail" in here.lower() or b"cruxmail" in text(p).lower():
                found.append(here)
        self.assertEqual([], found)

    def test_it_uses_only_itself_and_the_engine(self):
        for p in files(HOME, ("dist", "vendor", "private")):
            if not p.endswith((".ts", ".mjs")):
                continue
            for m in re.findall(r'(?:from|import)\s*\(?\s*"([^"]+)"', text(p).decode("utf-8")):
                if m.startswith("node:"):
                    continue
                to = os.path.normpath(os.path.join(os.path.dirname(p), m))
                self.assertTrue(to.startswith((HOME + os.sep, os.path.join(ROOT, "mail") + os.sep)), f"{os.path.relpath(p, ROOT)}: {m}")

    def test_what_is_private_stays_out(self):
        """No real mailbox, no list of who forwards to whom, no private address, no price."""
        lines = text(os.path.join(ROOT, ".gitignore")).decode("utf-8").splitlines()
        self.assertIn("cruxmail/private/", lines)
        self.assertIn("cruxmail/dist/", lines)
        for p in files(HOME, ("dist", "private")):
            if p.endswith(".png"):
                continue
            s = text(p).decode("utf-8")
            for a in re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", s):
                self.assertRegex(a, r"\.(example|test|invalid)$", p)
            self.assertNotRegex(s, r"[$€£]\s?\d", p)


class Look(unittest.TestCase):
    def test_its_logo_and_colours_are_exact_copies(self):
        top = os.path.join(HOME, "vendor")
        lock = json.loads(text(os.path.join(top, "lock.v1.json")))["files"]
        there = {os.path.relpath(p, top).replace(os.sep, "/") for p in files(top)}
        there |= {f"cruxmail/{k}/{n}" for k in ("svg", "web") for n in os.listdir(os.path.join(top, "cruxmail", k))}
        self.assertEqual(there - {"lock.v1.json"}, set(lock))
        for name, h in lock.items():
            self.assertEqual(hashlib.sha256(text(os.path.join(top, name))).hexdigest(), h, name)


if __name__ == "__main__":
    unittest.main()
