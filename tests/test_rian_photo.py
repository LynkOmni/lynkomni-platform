"""LynkRian reads photos and scans: a figure that may be misread is never used before the person confirms it."""
import os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_photo as P  # noqa: E402
from tools import rian_photo_vectors as V  # noqa: E402

WHY = lambda r: {w["text"]: w["why"] for row in r["rows"] for w in row}  # noqa: E731


class RianPhoto(unittest.TestCase):
    def test_generated_files_are_current(self):
        self.assertEqual(0, subprocess.run([sys.executable, "tools/rian_photo_vectors.py", "--check"], cwd=ROOT).returncode)

    def test_count_times_price_proves_a_line(self):
        r = WHY(P.read(V.words(V.BILL, 70), V.words(V.BILL, 70)))
        self.assertEqual([r["12"], r["18,500"], r["222,000"]], ["sum"] * 3)
        self.assertEqual([r["65,160"], r["427,160"]], ["check"] * 2)   # a total that adds up proves nothing

    def test_a_figure_misread_twice_in_the_same_way_is_still_found(self):
        bad = V.words(V.swap(V.BILL, {(2, 3): "62,900"}))
        self.assertEqual("check", WHY(P.read(bad, bad))["62,900"])

    def test_an_unconfirmed_figure_is_never_in_the_text(self):
        for a, b in V.readings():
            r = P.read(a, b)
            if r["ok"]:
                doubt = sum(w["why"] == "check" for row in r["rows"] for w in row)
                self.assertEqual(doubt, P.text(r["rows"], {}).count("[?]"))
                self.assertEqual(doubt, len(P.to_check(r["rows"])))

    def test_a_picture_that_is_mostly_unclear_is_refused(self):
        self.assertEqual({"ok": False, "why": "unclear"}, P.read(V.words([["a", "b"]], 10), V.words([["a", "b"]], 10)))

    def test_a_poor_picture_asks_every_figure_no_sum_proves(self):
        sheet = [["Rice", "12", "18,500", "222,000"], ["Tax", "39,960"], ["Paid", "5,000"]]
        good, bad = V.words(sheet), V.words(sheet)
        self.assertEqual({"39,960": "both", "5,000": "both"}, {k: v for k, v in WHY(P.read(good, good)).items() if k in ("39,960", "5,000")})
        next(w for w in bad if w["text"] == "5,000")["sure"] = 10
        r = WHY(P.read(good, bad))
        self.assertEqual((r["12"], r["18,500"], r["222,000"], r["39,960"], r["5,000"]), ("sum", "sum", "sum", "check", "check"))

    def test_a_figure_written_as_nobody_writes_it_is_asked(self):
        odd = V.words([["Total", "3.492,800"], ["Rice", "3,492,800"]])
        self.assertEqual(("check", "3.492,800"), next((w["why"], w["text"]) for row in P.read(odd, odd)["rows"] for w in row if "." in w["text"]))

    def test_a_figure_cut_at_its_comma_is_one_figure(self):
        cut = V.words([["Total", "443,", "000"]])
        self.assertIn("443,000", P.text(P.read(cut, cut)["rows"], {}))

    def test_a_computer_without_the_reader_says_so(self):
        from unittest import mock
        from services import rian_reader as R
        with mock.patch.object(R.shutil, "which", return_value=None):
            self.assertEqual({"ok": False, "why": "language"}, R.read_photo(2, 2, [0] * 4, "en"))
        with mock.patch.object(R, "installed", return_value={"en"}):
            self.assertEqual("too_big", R.read_photo(3, 3, [0] * 4, "en")["why"])

    def test_every_language_it_names_is_ours(self):
        from services import rian_reader as R
        packs = {f[:-5] for f in os.listdir(os.path.join(ROOT, "web", "rian", "i18n"))}
        self.assertEqual(set(), set(R.LANGS) - packs)


if __name__ == "__main__":
    unittest.main()
