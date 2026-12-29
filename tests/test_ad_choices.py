"""The register of choices (ADS piece 1): true to itself, never held by a page, nobody followed on LynkOmni, and nothing widens in silence."""
import glob, os, re

from core import ad_choices as C
from tests.test_ad_automations import BRIEF, ROOT, World as Base

US = {"countries": ["US"]}


class Choices(Base):
    def test_the_register_is_sound_and_every_entry_names_its_source_and_day(self):
        self.assertEqual(C.problems(), []); self.assertEqual(C.stale("2026-12-26"), []); self.assertTrue(C.stale("2027-07-01"))
        for s in C.R["sources"].values(): self.assertTrue(s.startswith("https://") or s.startswith("catalog/"), s)

    def test_nobody_is_followed_on_lynkomni(self):
        self.assertEqual(list(C.offered(["lynkomni"])), ["country"])
        for c in C.R["choices"]:
            if c.get("person"): self.assertEqual(C.way("lynkomni", c["id"])[0], "no", c["id"])

    def test_by_hand(self):
        self.assertEqual(C.way("x", "pin", "", ["US", "JP"]), ["exact", ""]); self.assertEqual(C.way("x", "pin", "", ["US", "CM"]), ["no", "country"])      # X gives distance in two countries only
        self.assertEqual(C.way("google", "channels", "seen"), ["exact", ""]); self.assertEqual(C.way("google", "channels", "sales"), ["no", "goal"])
        self.assertEqual(C.way("meta", "interests"), ["hint", ""]); self.assertEqual(C.way("reddit", "age"), ["no", "platform"]); self.assertEqual(C.way("naver", "age"), ["no", "unknown"])
        self.assertEqual(C.misses("meta", {**US, "near": {"place": "Austin", "km": 81}}), [["pin", "km"]])
        own, less, no = C.turn("meta", {**US, "near": {"place": "Austin", "km": 81}, "regions": ["r"] * 201}); self.assertEqual((len(own["regions"]), "near" in own, less, no), (200, False, [["region", "most", 1], ["pin", "km", 1]], []))      # less than chosen, never more
        self.assertEqual(C.misses("snapchat", {**US, "cities": ["Austin"]}), [["city", "unknown"]]); self.assertNotIn("city", C.offered(["snapchat", "linkedin"]))      # not looked at there, so it cannot show

    def _go(self, who, formats, goal="visits"):
        return self.x.campaign("una", {"name": "Bread", "goal": goal, "total": 20_000, "start": 100, "end": 106, "groups": [{"formats": formats, "weight": 1, "hours": [], "who": who}]}, BRIEF, "https://bakery.example/", today=100)

    def test_a_platform_that_cannot_keep_to_a_choice_never_gets_the_ad(self):
        self.x.connect("una", "x", "a-x"); self.x.connect("una", "linkedin", "a-li")
        i, bad, left = self._go({"countries": ["RW"], "near": {"place": "Huye", "km": 12}}, ["google_search", "linkedin_text"])
        self.assertEqual(bad, []); self.assertEqual(sorted(self.x.camps[i]["by"]), ["google"]); self.assertEqual(left["linkedin_text"], [["who", "pin", "unknown"]])
        self.assertEqual(sum(self.x.camps[i]["first"].values()), 20_000)                                                    # its part goes to the one that can, and not a cent more
        i, bad, _ = self._go({"countries": ["RW"], "near": {"place": "Huye", "km": 12}}, ["linkedin_text"]); self.assertIsNone(i); self.assertEqual(bad, [[0, "who", "choice", "linkedin", "pin", "unknown"]])

    def test_no_page_holds_such_a_list_itself(self):
        """The fields of a choice are only in the register, its two readers and the page that asks them."""
        words = [c["id"] for c in C.R["choices"] if c["id"] in ("postcode", "places_out", "left_out", "channels", "interests")]
        for f in glob.glob(os.path.join(ROOT, "ts", "src", "ad*.ts")):
            t = open(f, encoding="utf-8").read()
            if os.path.basename(f) in ("adchoices.generated.ts", "adchoices.ts", "adchoicesview.ts"): continue
            self.assertFalse(re.search(r"\[(\s*\"(" + "|".join(words) + r")\",?){2,}", t), f)


del Base
