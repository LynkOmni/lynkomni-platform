"""Emergency numbers in the country packs and where the report form is (build section 6, LynkSafety): a number only from an official
source that was read, never a guess, and every kind of thing that can be reported has its places listed."""
import glob, json, os, re, unittest

from tools import country_safety as C

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class CountrySafety(unittest.TestCase):
    def test_every_pack_is_current_and_shows_no_unread_number(self):
        self.assertEqual(C.main(["--check"]), 0)
        for f in glob.glob(os.path.join(C.PACKS, "*.json")):
            p = json.load(open(f, encoding="utf-8")); s = p["safety"]
            self.assertEqual(bool(s["emergency"]), s["confirmed"], p["code"])
            if s["confirmed"]:
                self.assertTrue(s["source"].startswith("https://") and s["read"], p["code"])
                self.assertTrue(all(re.fullmatch(r"\d{2,6}", n) for n in s["emergency"]), p["code"])

    def test_every_thing_has_a_place_and_a_built_place_carries_the_form(self):
        S = json.load(open(os.path.join(ROOT, "catalog", "safety.v1.json"), encoding="utf-8"))
        self.assertEqual({p["thing"] for p in S["places"]}, set(S["things"]))
        for p in S["places"]:
            self.assertEqual(p["built"], bool(p["file"]), p["where"])
            if p["built"]:
                self.assertIn("safetyview.js", open(os.path.join(ROOT, p["file"]), encoding="utf-8").read())


if __name__ == "__main__":
    unittest.main()
