"""Speech on LynkOmni's own parts: a language opens only on what was measured, and nothing heard is used unseen."""
import os, stat, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_speech as S  # noqa: E402
from services import rian_speech as H  # noqa: E402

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
        self.assertEqual((0, 2), S.wrong("L'été arrive", "l’été arrive"))
        self.assertEqual({"clips": 1, "errors_bp": 4000, "opens": False}, S.score([("pay 500 francs on Monday", "pay 900 francs Monday")]))

    def test_a_language_opens_only_on_enough_recordings_and_few_errors(self):
        good = [("a b c d e f g h i j", "a b c d e f g h i j")] * 99 + [("a b", "x y")]
        self.assertTrue(S.score(good)["opens"])
        self.assertFalse(S.score(good[:99])["opens"])
        self.assertFalse(S.score([("a b c d e", "a b c d x")] * 100)["opens"])                       # 20 percent
        self.assertEqual([], S.SPEECH["open"])                                                      # nothing is open before it is measured

    def test_what_is_heard_comes_with_its_figures_marked(self):
        p, m = self.program('echo " Pay 12,500 francs"; echo "by 3 May."\n')
        r = H.hear(LOUD, "en", m, p, trial=True)
        self.assertEqual("Pay 12,500 francs by 3 May.", r["text"])
        self.assertEqual(["12,500", "3"], [r["text"][a:b] for a, b in r["look"]])

    def test_every_way_it_cannot_hear_is_said(self):
        p, m = self.program("exit 3\n")
        self.assertEqual("language", H.hear(LOUD, "en", m, p)["why"])
        self.assertEqual("language", H.hear(LOUD, "rw", m, p, trial=True)["why"])
        self.assertEqual("machine", H.hear(LOUD, "en", m, p, trial=True)["why"])
        self.assertEqual("nothing", H.hear([3, -3] * 500, "en", m, p, trial=True)["why"])
        self.assertEqual("no_reader", H.hear(LOUD, "en", m, "no-such-program", trial=True)["why"])
        self.assertEqual("too_long", H.hear(range(301 * 16000), "en", m, p, trial=True)["why"])

    def test_the_sound_is_gone_afterwards(self):
        log = os.path.join(tempfile.mkdtemp(), "at")
        p, m = self.program(f'for a in "$@"; do case "$a" in *.wav) test -f "$a" && echo "$a" > {log};; esac; done; echo hello\n')
        self.assertTrue(H.hear(LOUD, "en", m, p, trial=True)["ok"])
        with open(log) as f:
            self.assertFalse(os.path.exists(f.read().strip()))


if __name__ == "__main__":
    unittest.main()
