"""Every word that a part of LynkBooking's page names is on the page, in every language. The parts arrive later than the page itself, so tests/test_words_guard.py does not see them: a
booking for a table once showed the name of a word in place of the word."""
import glob
import json
import os
import re
import unittest

from web.emulators import build_data as B

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Words(unittest.TestCase):
    def test_every_word_of_every_part_is_on_the_page(self):
        with open(os.path.join(ROOT, "web", "build.mjs"), encoding="utf-8") as f: line = next(x for x in f if 'id: "booking-page"' in x)
        words = set()
        for p in glob.glob(os.path.join(ROOT, "web", "*", "strings.en.json")):
            with open(p, encoding="utf-8") as f: words |= set(json.load(f))
        used = {}
        for m in re.findall(r'"ts/src/([a-z0-9]+)\.js"', line):
            with open(os.path.join(ROOT, "ts", "src", f"{m}.ts"), encoding="utf-8") as f:
                for w in re.findall(r"[\"'`]([a-z][a-z0-9]*_[a-z0-9_]+)[\"'`]", f.read()):
                    if w in words: used.setdefault(w, m)
        for lang, pack in B.language_packs("booking-page").items(): self.assertEqual({w: m for w, m in used.items() if w not in pack["texts"]}, {}, lang)


if __name__ == "__main__": unittest.main()
