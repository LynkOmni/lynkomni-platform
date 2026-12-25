"""A long document summed up: a point is shown only when its words and figures stand on the page it names (task AST-25)."""
import os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_digest as G  # noqa: E402
from tools import rian_digest_vectors as V  # noqa: E402


class RianDigest(unittest.TestCase):
    def test_generated_files_are_current(self):
        self.assertEqual(0, subprocess.run([sys.executable, "tools/rian_digest_vectors.py", "--check"], cwd=ROOT).returncode)

    def test_only_what_stands_on_its_page_is_shown(self):
        pages, replies = V.CASES[0]
        job = G.start(pages, "French")
        r = G.result(G.take(job, replies[0]))
        # Page 2 is one passage with an order hidden in it, so the whole passage is left out. Of five points two stand: a changed figure, invented
        # words and a quote of two words do not.
        self.assertEqual([(1, "It runs for 36 months."), (3, "Either side may end it with 90 days' notice.")], [(p["page"], p["point"]) for p in r["points"]])
        self.assertEqual((3, 1, []), (r["dropped"], r["left_out"], r["unsaid"]))

    def test_pages_with_figures_and_no_point_are_named(self):
        pages, replies = V.CASES[5]
        job = G.start(pages, "French")
        for x in replies:
            G.take(job, x)
        self.assertEqual([2, 3, 4, 5, 6, 7], G.result(job)["unsaid"])


if __name__ == "__main__":
    unittest.main()
