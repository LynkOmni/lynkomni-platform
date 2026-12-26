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
        self.assertEqual((3, 1), (r["dropped"], r["left_out"]))

    def test_a_point_that_drops_a_figure_gives_way_to_the_documents_words(self):
        job = G.start(V.LEASE, "Swahili", "fr")
        G.take(job, V.PT(("Unadumu miaka mitatu.", 1, "runs for 36 months")))
        self.assertEqual([("", "runs for 36 months")], [(p["point"], p["quote"]) for p in G.result(job)["points"]])

    def test_a_language_that_has_not_passed_shows_only_the_documents_words(self):
        job = G.start(V.LEASE, "Swahili", "sw")
        G.take(job, V.PT(("Mkulima analipa kwa miezi 36.", 1, "runs for 36 months")))   # "the farmer pays": every figure right, the meaning wrong
        self.assertEqual([""], [p["point"] for p in G.result(job)["points"]])

    def test_every_page_with_figures_is_accounted_for(self):
        pages, replies = V.CASES[6]
        job = G.start(pages, "French")
        for x in replies:
            G.take(job, x)
        r = G.result(job)
        # 8 pages say the same sentence 14 times, 112 in all; the quote of page 1 covers its 7 sentences of that passage, the quote of page 8 its 7.
        self.assertEqual({2, 3, 4, 5, 6, 7}, {x["page"] for x in r["unsaid"]} - {1, 8})

    def test_a_sentence_with_a_figure_is_never_dropped_in_silence(self):
        pages = ["The price is 1,150 RWF a kilo. After 12 months it may rise by 4 percent. It is paid in cash."]
        job = G.start(pages, "English")
        G.take(job, V.PT(("The price is 1,150 RWF a kilo.", 1, "price is 1,150 RWF a kilo")))
        self.assertEqual([{"page": 1, "text": "After 12 months it may rise by 4 percent."}], G.result(job)["unsaid"])


if __name__ == "__main__":
    unittest.main()
