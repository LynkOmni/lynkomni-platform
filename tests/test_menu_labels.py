"""No two pages in one service's menu share a name (v0.192.0): the office and work menus of ts/src/officepages.ts each show
every page under its own words, so a person never sees two buttons with the same label."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = open(os.path.join(ROOT, "ts", "src", "officepages.ts"), encoding="utf-8").read()
WORDS = {}
for f in ("web/office/strings.en.json", "web/work/strings.en.json"):
    WORDS.update(json.load(open(os.path.join(ROOT, f), encoding="utf-8")))


def label(i):
    return WORDS.get(f"of_page_{i}") or WORDS.get(f"wk_page_{i}") or WORDS.get(f"wk_{i}")


class MenuLabels(unittest.TestCase):
    def test_no_two_pages_share_a_label(self):
        for m in re.finditer(r"(\w+):\s*\[(.*?)\]", PAGES, re.S):
            seen = {}
            for i in re.findall(r'id:\s*"(\w+)"', m.group(2)):
                lab = label(i)
                if lab is None:
                    continue
                self.assertNotIn(lab, seen, f"{m.group(1)}: {i} and {seen.get(lab)} are both called {lab!r}")
                seen[lab] = i
