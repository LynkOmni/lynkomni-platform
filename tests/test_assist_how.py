"""The public page "How LynkAssist works" (ASSIST UPDATE, master blueprint 75.7; build section 6): it says what the registers say."""
import json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from tools import assist_how as H  # noqa: E402


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f: return json.load(f)


class Page(unittest.TestCase):
    def test_the_figures_are_current_and_only_what_is_built_counts(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "assist_how.py"), "--check"]).returncode, 0)
        acts = load("catalog/assist.v1.json")["actions"]
        self.assertEqual(sum(H.build()["kinds"].values()), len([a for a in acts if a["status"] == "built"]))

    def test_what_it_never_does_is_never_done_by_itself(self):
        """The page says it never moves money, changes a password, finishes a recovery or files: no such action may sit in A, B or C."""
        reg = load("catalog/assist.v1.json")
        for a in reg["actions"]:
            if set(a["touches"]) & set(reg["only_hand_over"]): self.assertEqual(a["class"], "D", a["id"])
        for topic in ("password", "codes_and_keys", "full_card_number", "other_person_data"): self.assertEqual(reg["topics"][topic]["class"], 5)

    def test_the_log_has_its_words_in_order_and_no_day_in_the_future_of_another(self):
        log, en = H.build()["log"], load("web/emulators/help-center/strings.en.json")
        self.assertEqual([x["day"] for x in log], sorted((x["day"] for x in log), reverse=True))
        for x in log: self.assertIn(x["words"], en); self.assertRegex(x["day"], r"^\d{4}-\d\d-\d\d$")
        self.assertGreaterEqual(len(log), 3)

    def test_every_word_the_page_uses_exists(self):
        src = open(os.path.join(ROOT, "ts", "src", "assisthow.ts"), encoding="utf-8").read(); en = load("web/emulators/help-center/strings.en.json")
        c = load("catalog/assist-trust.v1.json")["certainty"]
        self.assertEqual(json.loads(re.search(r"SURE_WORDS = (\[.*?\]);", src).group(1)), [c["words"][x] for x in c["levels"]])
        for k in re.findall(r'"(ah_[a-z_]+)"', src): self.assertIn(k, en)


if __name__ == "__main__":
    unittest.main()
