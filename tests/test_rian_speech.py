"""Speech on LynkOmni's own parts: a language opens only on what was measured, and nothing heard is used unseen."""
import os, stat, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_speech as S  # noqa: E402
from services import rian_speech as H  # noqa: E402

BOTH = lambda m: {"whisper-large-v3-turbo": m, "buzz-sw": m}  # noqa: E731
class Div(list):
    def __truediv__(self, n): return [x / n for x in self]


LOUD = [0, 9000, -9000, 4000] * 4000


class RianSpeech(unittest.TestCase):
    def program(self, body):
        d = tempfile.mkdtemp()
        p, m = os.path.join(d, "hear"), os.path.join(d, "model.bin")
        with open(p, "w") as f:
            f.write("#!/bin/sh\n" + body)
        os.chmod(p, os.stat(p).st_mode | stat.S_IXUSR)
        open(m, "w").close()
        return p, m

    def test_errors_are_counted_by_hand(self):
        self.assertEqual((0, 4), S.wrong("The rent is due!", "the RENT is due"))
        self.assertEqual((2, 5), S.wrong("pay 500 francs on Monday", "pay 900 francs Monday"))      # one changed, one left out
        self.assertEqual((1, 6), S.wrong("明天付房租吧", "明天付房租"))                                  # letters, where words are not parted
        self.assertEqual((0, 2), S.wrong("عاصفة مُسماة", "عاصفة مسماة"))
        self.assertEqual("ljubav i džep", S.one_script("Љубав и џеп", "sr"))
        self.assertEqual((0, 2), S.wrong("می\u200cشود", "می شود"))
        self.assertEqual((0, 2), S.wrong("L'été arrive", "l’été arrive"))
        self.assertEqual({"clips": 1, "errors_bp": 4000, "opens": False}, S.score([("pay 500 francs on Monday", "pay 900 francs Monday")]))

    def test_a_language_opens_only_on_enough_recordings_and_few_errors(self):
        good = [("a b c d e f g h i j", "a b c d e f g h i j")] * 99 + [("a b", "x y")]
        self.assertTrue(S.score(good)["opens"])
        self.assertFalse(S.score(good[:99])["opens"])
        self.assertFalse(S.score([("a b c d e", "a b c d x")] * 100)["opens"])                       # 20 percent
        rule = S.SPEECH["opens"]
        self.assertEqual(sorted(S.SPEECH["open"]), sorted(S.SPEECH["measured"]))                      # nothing is open before it is measured
        for lang, m in S.SPEECH["measured"].items():
            self.assertTrue(m["clips"] >= rule["clips_least"] and m["errors_bp"] <= rule["errors_most_bp"] and m["model"] in [S.SPEECH["model"]["id"]] + [o["id"] for o in S.SPEECH["others"]], lang)

    def test_what_is_heard_comes_with_its_figures_marked(self):
        p, m = self.program('echo " Pay 12,500 francs"; echo "by 3 May."\n')
        r = H.hear(LOUD, "en", BOTH(m), p, trial=True)
        self.assertEqual("Pay 12,500 francs by 3 May.", r["text"])
        self.assertEqual(["12,500", "3"], [r["text"][a:b] for a, b in r["look"]])

    def test_every_way_it_cannot_hear_is_said(self):
        p, m = self.program("exit 3\n")
        self.assertEqual("language", H.hear(LOUD, "ha", BOTH(m), p)["why"])          # it has a reader and has not passed its trial
        self.assertEqual("language", H.hear(LOUD, "sm", BOTH(m), p, trial=True)["why"])
        self.assertEqual("machine", H.hear(LOUD, "en", BOTH(m), p, trial=True)["why"])
        self.assertEqual("nothing", H.hear([3, -3] * 500, "en", BOTH(m), p, trial=True)["why"])
        self.assertEqual("no_reader", H.hear(LOUD, "en", BOTH(m), "no-such-program", trial=True)["why"])
        self.assertEqual("too_long", H.hear(range(301 * 16000), "en", BOTH(m), p, trial=True)["why"])

    def test_a_quiet_voice_is_made_louder_and_silence_is_nothing(self):
        self.assertIsNone(S.louder([3, -29]))
        self.assertEqual([24000, -12000, 0], S.louder([100, -50, 0]))
        self.assertEqual(LOUD[:4], [0, 9000, -9000, 4000])
        self.assertEqual([30000, 1], S.louder([30000, 1]))

    def test_serbian_is_shown_in_its_own_letters(self):
        self.assertEqual("Љубав и џеп, 12 Њива у Wizz", S.written("Ljubav i džep, 12 Njiva u Wizz", "sr"))
        self.assertEqual("Ljubav", S.written("Ljubav", "hr"))

    def test_each_language_has_its_reader(self):
        self.assertEqual(("buzz-sw", "sw"), S.reader("sw"))
        self.assertIsNone(S.reader("rw"))
        self.assertEqual(("whisper-large-v3-turbo", "no"), S.reader("nb"))
        self.assertIsNone(S.reader("sm"))
        p, m = self.program('echo "$@"\n')
        self.assertIn("-l sw ", H.hear(LOUD, "sw", {"buzz-sw": m}, p, trial=True)["text"])
        self.assertEqual("no_reader", H.hear(LOUD, "sw", {"whisper-large-v3-turbo": m}, p, trial=True)["why"])

    def test_a_model_with_its_own_word_list_runs_through_the_second_program(self):
        import sys, types
        from unittest import mock
        seen = []

        class Fake:
            def __init__(self, folder, **k): seen.append((folder, k["local_files_only"]))
            def transcribe(self, sound, language, **k): seen.append((len(sound), language)); return iter([types.SimpleNamespace(text=" ኪራይ 500 "), types.SimpleNamespace(text="ብር")]), None
        d = tempfile.mkdtemp()
        with mock.patch.dict(sys.modules, {"faster_whisper": types.SimpleNamespace(WhisperModel=Fake), "numpy": types.SimpleNamespace(float32="f", asarray=lambda x, dtype: Div(x))}):
            for _ in range(2): r = H.hear(LOUD, "am", {"buzz-am": d}, trial=True)
        self.assertEqual(("ኪራይ 500 ብር", [(d, True), (16000, "am"), (16000, "am")]), (r["text"], seen))   # loaded once, from this computer only
        self.assertEqual("nothing", H.hear([0] * 16000, "am", {"buzz-am": d}, trial=True)["why"])
        with mock.patch.dict(sys.modules, {"faster_whisper": None}): self.assertEqual("no_reader", H.hear(LOUD, "am", {"buzz-am": d}, trial=True)["why"])

    def test_the_sound_is_gone_afterwards(self):
        log = os.path.join(tempfile.mkdtemp(), "at")
        p, m = self.program(f'for a in "$@"; do case "$a" in *.wav) test -f "$a" && echo "$a" > {log};; esac; done; echo hello\n')
        self.assertTrue(H.hear(LOUD, "en", BOTH(m), p, trial=True)["ok"])
        with open(log) as f:
            self.assertFalse(os.path.exists(f.read().strip()))


class Cases(unittest.TestCase):
    def test_cases_are_current(self):
        import subprocess
        self.assertEqual(0, subprocess.run([sys.executable, os.path.join(ROOT, "tools", "rian_speech_vectors.py"), "--check"], cwd=ROOT).returncode)


class Recordings(unittest.TestCase):
    def test_the_trial_reads_whole_and_fractional_sound(self):
        import struct
        from tools.assist.speech_try import samples
        wav = lambda code, bits, body, ch=1: b"RIFF" + struct.pack("<I", 36 + len(body)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, code, ch, 16000, 16000 * bits // 8, bits // 8, bits) + b"data" + struct.pack("<I", len(body)) + body
        self.assertEqual([0, 16384, -32767, 32767], list(samples(wav(3, 32, struct.pack("<4f", 0, 0.5, -1, 2)))))
        self.assertEqual([5, -5], list(samples(wav(1, 16, struct.pack("<2h", 5, -5)))))
        self.assertIsNone(samples(wav(1, 16, b"\0" * 8, 2)))
        self.assertIsNone(samples(b"not sound"))


if __name__ == "__main__":
    unittest.main()
