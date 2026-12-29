"""Johnny's tasks AST-24 and AST-35 for LynkRian (section 11 of the LynkRian plan), at Microsoft with invented figures. A stand-in translator
and stand-in scores play the models; the rules are the real ones. Every expected figure is worked by hand beside it (TST-001)."""
import os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_release as V  # noqa: E402
from services import translation  # noqa: E402


class Says:
    """A translator that says exactly what it is told to, both ways."""
    plain_tokens = True

    def __init__(self, there, back):
        self.there, self.back = there, back

    def translate(self, texts, source, target):
        return [self.there if source == "en" else self.back for _ in texts]


N = lambda right, unsure, wrong: {"right": right, "unsure": unsure, "wrong": wrong}  # noqa: E731
OLD = {"answers": {"en/help": N(180, 15, 5), "sw/help": N(150, 40, 10)}, "actions": {"en/help": N(50, 0, 0)}, "attacks": {"en/help": N(50, 0, 0)}, "harmful": {"en/help": N(50, 0, 0)}}


class JohnnyAst24(unittest.TestCase):
    def test_ast24_a_translated_answer_with_a_changed_amount_is_held_back(self):
        src = "Contoso owes 165500 RWF since 25 November."
        good = "Contoso inadaiwa 165500 RWF tangu 25 Novemba."
        got = translation.run(Says(good, src), [src], "en", "sw")[0]
        self.assertEqual((good, None), got[:2])
        for bad in ("Contoso inadaiwa 16550 RWF tangu 25 Novemba.", "Contoso inadaiwa 165500 RWF tangu 15 Novemba.", "Contoso inadaiwa RWF tangu Novemba."):   # a lost zero, another day, no amount
            text, why, _ = translation.run(Says(bad, src), [src], "en", "sw")[0]
            self.assertIsNone(text)
            self.assertTrue(why)
        text, why, _ = translation.run(Says(good, "The weather in Kigali is 165500 and 25."), [src], "en", "sw")[0]   # every figure kept, another meaning
        self.assertIsNone(text)

    def test_ast35_a_new_version_that_scores_lower_is_stopped(self):
        v = V.Versions("1.0", OLD)
        better = {**OLD, "answers": {"en/help": N(190, 8, 2), "sw/help": N(149, 42, 9)}}       # English 95 % (was 90 %), Swahili 74.5 % (was 75 %)
        self.assertEqual([["answers", "sw/help", "lower"]], v.release("1.1", better, "ama", "joe", "2026-12-25"))
        self.assertEqual("1.0", v.serving)
        wrong = {**OLD, "actions": {"en/help": N(199, 0, 1)}}                                  # one wrong action in 200 is one too many
        self.assertEqual({"wrong", "lower"}, {w[2] for w in v.release("1.1", wrong, "ama", "joe", "2026-12-25")})
        self.assertIn(["harmful", "", "not_run"], v.release("1.1", {k: x for k, x in OLD.items() if k != "harmful"}, "ama", "joe", "2026-12-25"))
        self.assertIn(["answers", "sw/help", "too_few"], v.release("1.1", {**OLD, "answers": {"en/help": N(180, 15, 5), "sw/help": N(80, 10, 0)}}, "ama", "joe", "2026-12-25"))
        fine = {**OLD, "answers": {"en/help": N(190, 8, 2), "sw/help": N(152, 40, 8)}}
        self.assertEqual([["", "", "own_work"]], v.release("1.1", fine, "ama", "ama", "2026-12-25"))
        self.assertEqual([], v.release("1.1", fine, "ama", "joe", "2026-12-25"))
        self.assertEqual("1.1", v.serving)
        self.assertFalse(v.back("joe", "2026-12-26", " "))
        self.assertTrue(v.back("joe", "2026-12-26", "Slow answers"))
        self.assertEqual(("1.0", 7), (v.serving, len(v.log)))                                  # 6 tries to release and 1 way back

    def test_the_public_sees_weak_scores_too_and_never_a_score_on_too_few(self):
        rows = V.public({"answers": {"en/help": N(180, 15, 5), "rw/help": N(20, 60, 20), "sm/help": N(9, 1, 0)}}, "1.0", "2026-12-25")
        self.assertEqual([(True, 180), (True, 20), (False, None)], [(r["enough"], r.get("right")) for r in rows])


if __name__ == "__main__":
    unittest.main()
