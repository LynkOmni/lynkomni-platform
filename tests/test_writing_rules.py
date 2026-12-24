"""The writing rules of docs/lynkomni-standards.md on the words people outside LynkOmni read: the website, the emails, the plans and the blog (blueprint 81.4)."""
import json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = ("web/emulators/website", "web/email", "web/plans", "web/fields", "web/ideas")
EMPTY = re.compile(r"\b(seamless(ly)?|leverage|cutting[- ]edge|world[- ]class|revolutionary|game[- ]chang\w+|best[- ]in[- ]class|synerg\w+)\b", re.I)


class WritingRules(unittest.TestCase):
    def test_public_words_follow_the_rules(self):
        bad = []
        for pack in PACKS:
            with open(os.path.join(ROOT, pack, "strings.en.json"), encoding="utf-8") as f: words = json.load(f)
            for k, v in words.items():
                if re.search(r"[—–]|\s-\s|--", v): bad.append((k, "a dash as punctuation"))
                if "!" in v: bad.append((k, "an exclamation mark"))
                if EMPTY.search(v): bad.append((k, "an empty word"))
        self.assertEqual(bad, [])


if __name__ == "__main__":
    unittest.main()
