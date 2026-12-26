"""LynkRian's own check of what a person writes in open chat: every interface language, and no false alarm in LynkOmni's own words."""
import glob, json, os, subprocess, sys, unittest

from core import rian_safe as S
from tools import rian_safe_vectors as V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Safe(unittest.TestCase):
    def test_cases_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, "tools/rian_safe_vectors.py", "--check"], cwd=ROOT).returncode, 0)

    def test_every_interface_language_has_every_kind(self):
        langs = {os.path.basename(f)[:-5] for f in glob.glob(os.path.join(ROOT, "web", "rian", "i18n", "*.json"))}
        self.assertEqual(set(S.SAFE["phrases"]), langs)
        for lang, words in S.SAFE["phrases"].items():
            self.assertEqual(set(words), set(S.SAFE["acts"]), lang)
            for kind, phrases in words.items():
                self.assertTrue(phrases, (lang, kind))
                for p in phrases:
                    self.assertIn(kind, S.found(f"Hello, {p}!"), (lang, p))

    def test_ordinary_talk_is_not_stopped_and_accents_do_not_hide_a_sign(self):
        self.assertEqual([t for t in V.CALM if S.act(t)], [])
        self.assertEqual([t for t in V.MARKED if not S.act(t)], [])
        self.assertEqual(S.act("kill myself, or I will kill you"), "help")                    # a sign of self-harm is never refused

    def test_no_false_alarm_in_anything_lynkomni_itself_says(self):
        wrong = []
        for f in glob.glob(os.path.join(ROOT, "web", "**", "i18n", "*.json"), recursive=True) + glob.glob(os.path.join(ROOT, "web", "**", "strings.en.json"), recursive=True):
            if os.sep + "dist" + os.sep in f:
                continue
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
            wrong += [(f, k) for k, v in d.get("texts", d).items() if isinstance(v, str) and "self_harm" not in k and S.found(v)]
        self.assertEqual(wrong, [])
