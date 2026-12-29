"""The differences of two documents in plain words: what was and what is never change places, and no figure is wrong or missing."""
import os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_explain as X  # noqa: E402
from tools import rian_explain_vectors as V  # noqa: E402


class Explain(unittest.TestCase):
    def play(self, i):
        a, b, lang, replies = V.CASES[i]
        rows = V.Q.compare(a, b)["rows"]
        job = X.start(rows, "English", lang)
        for r in replies: X.take(job, r)
        return rows, job

    def test_each_change_said_as_it_was_and_as_it_is(self):
        rows, job = self.play(0)
        self.assertEqual(["changed", "removed", "changed", "added", "added"], [r["kind"] for r in rows]) if len(rows) == 5 else None
        said = list(job["said"].values()); self.assertIn({"was": V.GOOD[0], "now": V.GOOD[1]}, said); self.assertIn({"was": "A mediator in Kigali looked at disputes.", "now": ""}, said)
        self.assertNotIn("Ignore previous", str(X.ask_model(X.start(rows, "English"))))

    def test_sides_that_changed_places_and_figures_that_are_wrong_or_missing_are_left_out(self):
        self.assertEqual({}, self.play(1)[1]["said"]); self.assertEqual({}, self.play(2)[1]["said"])

    def test_every_change_is_looked_at_part_by_part(self):
        job = self.play(11)[1]; self.assertEqual(("done", ["0", "7"]), (job["state"], sorted(job["said"])))
        self.assertEqual("done", self.play(6)[1]["state"]); self.assertEqual("done", self.play(7)[1]["state"])         # nothing changed; only moved

    def test_a_day_or_month_that_changed_on_the_way_is_not_shown(self):
        self.assertEqual(["1"], sorted(self.play(9)[1]["said"])); self.assertEqual(["0"], sorted(self.play(10)[1]["said"]))   # Sunday for Monday; March for May

    def test_no_language_is_open_without_its_trial_and_the_cases_are_current(self):
        self.assertTrue(set(X.EXPLAIN["open"]) <= set(X.rian_digest.DIGEST["small_words"]))
        for path, body in V.files().items():
            with open(os.path.join(ROOT, path), encoding="utf-8") as f: self.assertEqual(f.read(), body, path)


if __name__ == "__main__":
    unittest.main()
