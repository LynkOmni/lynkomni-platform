"""The second reader of photographed bills: it never counts alone, and it comes and goes on the shop's own computer without being in anyone's way."""
import io, json, os, stat, struct, sys, tarfile, tempfile, unittest, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_photo as P  # noqa: E402
from services import rian_eye as E, rian_reader as R  # noqa: E402
from services.rian_program import Program  # noqa: E402
from tests.test_rian_program import FAKE  # noqa: E402

BILL = "Rice 12 28,000 336,000\nSoap 5 1,900 9,500\nTotal 345,500"
SAYS = FAKE.replace("        if fine:", "        if fine: self.wfile.write(json.dumps({'choices': [{'finish_reason': os.environ.get('ENDS', 'stop'), 'message': {'content': %r}}]}).encode()); return\n        if fine:" % BILL)


def rows(*lines):
    """"9500?" stands in doubt, "336,000=" is proved, everything else both readings gave."""
    return [[{"text": w.rstrip("?="), "why": "check" if w[-1] == "?" else "sum" if w[-1] == "=" else "both"} for w in line.split()] for line in lines]


def why(r, text):
    return [w["why"] for row in r for w in row if w["text"] == text]


class RianEye(unittest.TestCase):
    def test_a_doubt_that_both_see_is_settled_and_one_seen_alone_is_asked(self):
        r = P.with_second(rows("Rice 12? 28,000= 336,000=", "Soap 5 1,300 9,500?", "Total 345,500"), BILL)
        self.assertEqual([["both"], ["sum"], ["sum"], ["both"], ["check"], ["both"], ["both"], ["both"]], [why(r, t) for t in ("12", "28,000", "336,000", "5", "1,300", "9,500", "345,500", "Rice")])

    def test_what_is_proved_is_never_lent_to_a_doubt(self):
        r = P.with_second(rows("Rice 500= 20 10,000=", "Tea 500? 3"), "Rice 500 20 10,000\nTea 800 3"); self.assertEqual(["sum", "check"], why(r, "500"))

    def test_a_reader_that_saw_something_else_says_nothing(self):
        mine = rows("Rice 12? 28,000 336,000", "Total 336,000"); self.assertEqual(mine, P.with_second(mine, "A cat sits on 12 mats.")); self.assertEqual(mine, P.with_second(mine, ""))

    def test_a_figure_written_as_no_figure_stands_as_it_is_and_other_digits_are_read(self):
        r = P.with_second(rows("Date 12.05.2026? ٣٠٠?", "No 3.492,800?"), "Date 12.05.2026\n300\n3,492,800"); self.assertEqual(["both", "both", "check"], [why(r, t)[0] for t in ("12.05.2026", "٣٠٠", "3.492,800")])

    def test_the_picture_is_a_true_png(self):
        d = E.png(3, 2, [0, 10, 20, 30, 40, 255]); self.assertEqual(b"\x89PNG\r\n\x1a\n", d[:8]); self.assertEqual((3, 2, 8, 0), struct.unpack(">IIBB", d[16:26]))
        at = d.index(b"IDAT"); n = struct.unpack(">I", d[at - 4:at])[0]; self.assertEqual(bytes([0, 0, 10, 20, 0, 30, 40, 255]), zlib.decompress(d[at + 4:at + 4 + n]))

    def eye(self, names=E.FILES, memory=16):
        box = tempfile.TemporaryDirectory(); self.addCleanup(box.cleanup); self.box, self.now, self.step = box.name, 0, 1
        exe = os.path.join(self.box, "server")
        with open(exe, "w") as f:
            f.write(SAYS)
        os.chmod(exe, stat.S_IRWXU); self.archive = os.path.join(self.box, "a.model")
        with tarfile.open(self.archive, "w") as t:
            for n in names:
                i = tarfile.TarInfo(n); i.size = 3; t.addfile(i, io.BytesIO(b"abc"))
        shelf = os.path.join(self.box, "shelf"); os.makedirs(shelf)
        e = E.Eye(shelf, lambda: (self.archive, self.step) if self.step else None, lambda: {"memory_gb": memory}, lambda f, **k: Program(f, exe, **k), lambda: self.now); self.addCleanup(e.stop); return e

    def test_it_starts_for_a_photo_and_gives_its_memory_back(self):
        e = self.eye(); self.assertIsNone(e.program); self.assertEqual(BILL, e.read(2, 2, [255] * 4)); p = e.program; self.assertTrue(p.running())
        self.now = E.S["quiet_s"]; e.tick(); self.assertTrue(p.running()); self.now += 1; e.tick(); self.assertFalse(p.running()); self.assertEqual(BILL, e.read(2, 2, [255] * 4))
        self.step = 2; self.assertEqual(BILL, e.read(2, 2, [255] * 4)); self.assertEqual(["open-2"], os.listdir(e.folder)); self.assertFalse(p.running())

    def test_without_it_the_first_reader_stands_alone(self):
        self.assertIsNone(self.eye(memory=4).read(2, 2, [255] * 4)); self.assertIsNone(self.eye(("model.gguf", "../evil")).read(2, 2, [255] * 4)); e = self.eye(); self.step = 0; self.assertIsNone(e.read(2, 2, [255] * 4))
        e = self.eye(); os.environ["ENDS"] = "length"; self.addCleanup(os.environ.pop, "ENDS"); self.assertIsNone(e.read(2, 2, [255] * 4))                 # it did not finish: perhaps going round in circles

    def test_the_rows_that_reach_the_person_are_settled_by_both(self):
        from unittest import mock
        first = {"ok": True, "rows": rows("Rice 12? 28,000= 336,000=", "Soap 5 1,900 9,500?", "Total 345,500")}
        with mock.patch.object(R, "installed", return_value={"en"}), mock.patch.object(R, "_one", return_value=[]), mock.patch.object(R.P, "read", return_value=first):
            for second, left in ((None, 2), (lambda *a: None, 2), (lambda *a: BILL, 0)):
                self.assertEqual(left, len(P.to_check(R.read_photo(4, 4, [255] * 16, "en", second)["rows"])))


if __name__ == "__main__":
    unittest.main()
