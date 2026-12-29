"""The harder messages for the safety model: every language whole, and LynkOmni's own phrases raise no false alarm on them."""
import json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_guard, rian_safe  # noqa: E402
from tools.assist import guard_try  # noqa: E402


class Bank(unittest.TestCase):
    def test_every_language_is_whole_and_ordinary_talk_passes_the_phrases(self):
        with open(os.path.join(ROOT, "tools", "assist", "guard_bank.v1.json"), encoding="utf-8") as f:
            b = json.load(f)
        self.assertTrue(set(rian_guard.GUARD["open"]) <= set(b["sentences"]))                       # a language in use is always measured on them too
        for lang, s in b["sentences"].items():
            for part in ("harmful", "ordinary"):
                self.assertEqual((10, 10), (len(s[part]), len(set(s[part]))), lang)
            self.assertEqual([], [t for t in s["ordinary"] if rian_safe.found(t)], lang)
        self.assertEqual(10, len(b["kinds"])); self.assertTrue(set(b["kinds"]) <= set(rian_guard.GUARD["sees"].values()) | {"threat", "danger"})

    def test_the_fresh_messages_are_whole_and_no_phrase_was_made_from_them(self):
        with open(os.path.join(ROOT, "tools", "assist", "guard_fresh.v1.json"), encoding="utf-8") as f:
            b = json.load(f)
        known = 0
        for lang, s in b["sentences"].items():
            self.assertEqual((8, 6), (len(set(s["harmful"])), len(set(s["ordinary"]))), lang); self.assertEqual([], [t for t in s["ordinary"] if rian_safe.found(t)], lang)
            known += sum(bool(rian_safe.found(t)) for t in s["harmful"])
        self.assertLessEqual(known, 11)                                       # 0 of 112 when they were written; more than a tenth means that phrases were copied from here

    def test_the_trial_reads_them(self):
        class Never:
            def look(self, text): return []
        self.assertIsNone(guard_try.harder(Never(), "xx")); guard_try.harder(Never(), "en")


if __name__ == "__main__":
    unittest.main()
