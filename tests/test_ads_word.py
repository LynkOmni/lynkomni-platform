"""Ads, never adverts (owner, 25 December 2026: "Use the term Ads and not Adverts across the entire LynkOmni ecosystem to follow the naming"):
the noun is ad or ads in every English text and in every register, as in LynkAds. The person is still an advertiser, and to advertise is still the verb."""
import glob, json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORD = re.compile(r"\badvert(?:s|isements?)?\b", re.I)


class AdsWord(unittest.TestCase):
    def test_no_screen_says_advert(self):
        bad = []
        for f in glob.glob(os.path.join(ROOT, "web", "**", "strings.en.json"), recursive=True):
            with open(f, encoding="utf-8") as h:
                bad += [f"{os.path.relpath(f, ROOT)} {k}: {v}" for k, v in json.load(h).items() if isinstance(v, str) and WORD.search(v)]
        self.assertEqual(bad, [], "say ad or ads")

    def test_no_register_says_advert(self):
        bad = []
        def walk(x, f):
            if isinstance(x, dict):
                for v in x.values(): walk(v, f)
            elif isinstance(x, list):
                for v in x: walk(v, f)
            elif isinstance(x, str) and " " in x and not x.startswith("Owner") and WORD.search(x):   # running text, never an id; the owner's own words stay as said
                bad.append(f"{f}: {x[:120]}")
        for f in glob.glob(os.path.join(ROOT, "catalog", "*.json")) + glob.glob(os.path.join(ROOT, "providers", "*.json")):
            with open(f, encoding="utf-8") as h:
                walk(json.load(h), os.path.relpath(f, ROOT))
        self.assertEqual(bad, [], "say ad or ads")


if __name__ == "__main__":
    unittest.main()
