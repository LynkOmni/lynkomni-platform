"""Linked businesses and Ask a professional on screen (CONNECT UPDATE 71.9): the registers are current and every word they need exists."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def words():
    out = {}
    for pack in ("office", "shell", "fields", "work", "tracking"):
        with open(os.path.join(ROOT, "web", pack, "strings.en.json"), encoding="utf-8") as fh:
            out.update(json.load(fh))
    return out


class BizLinks(unittest.TestCase):
    def test_the_register_file_is_whole_and_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "bizlink_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout), (0, ""))

    def test_every_word_on_the_two_screens_exists(self):
        have = words()
        for name in ("bizlinkview.ts", "prosview.ts"):
            with open(os.path.join(ROOT, "ts", "src", name), encoding="utf-8") as fh:
                used = set(re.findall(r'"((?:bl|px|acl|of|bu|sc|cw|fw|wk|wh|sa|dr|ct|pt|wf|mq|ln|tc|rd|rc|fa|crl|fb|pl|so|sd|bd|cm|cu|cc|fc|gr|hb|cd|pa|pp|mk)_[a-z0-9_]+)"', fh.read()))
            self.assertEqual(sorted(k for k in used if k not in have and k not in ("so_links",)), [], name)

    def test_the_engine_brings_in_no_service_and_moves_no_money(self):
        with open(os.path.join(ROOT, "ts", "src", "bizlink.ts"), encoding="utf-8") as fh:
            src = fh.read()
        self.assertEqual(sorted(re.findall(r'from "\./([a-z0-9.]+)\.js"', src)), ["bizlink.generated", "books", "sha256"])


if __name__ == "__main__":
    unittest.main()
