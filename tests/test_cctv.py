"""LynkCCTV (CCTV UPDATE, master blueprint section 89): the register holds, core/cctv.py is the reference for areas, storage and
seals, and the shared cases and the TypeScript copy are in step."""
import copy
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import cctv as C  # noqa: E402
from tools import cctv_vectors as V  # noqa: E402


class Cctv(unittest.TestCase):
    def test_register_and_generated_files(self):
        r = subprocess.run([sys.executable, "tools/cctv_vectors.py", "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_check_really_catches_a_broken_register(self):
        self.assertEqual(V.problems(C.REG), [])
        for change in (lambda r: r["limits"]["cameras"].reverse(), lambda r: r["roles"]["decide"].append("guard"), lambda r: r["roles"]["operate"].append("installer"),
                       lambda r: r["alarm_kinds"].append("shouting"), lambda r: r["alarm"]["answer_s"].pop("urgent"), lambda r: r.update(rule="It watches.")):
            r = copy.deepcopy(C.REG)
            change(r)
            self.assertTrue(V.problems(r))

    def test_worked_by_hand(self):
        self.assertEqual(C.bytes_a_day(2048, 1440, 10_000), 22_118_400_000)               # 256 000 bytes a second for 86 400 seconds
        self.assertEqual(C.days_on_disk(2 * 10**12, 4 * 22_118_400_000), 22)
        self.assertIsNone(C.days_on_disk(5, 0))
        self.assertEqual(C.keep_days(90, 30), 30)
        self.assertEqual(C.keep_days(14, 30), 14)
        self.assertEqual(C.gaps([[0, 20], [40, 60]], 0, 60), [[20, 40]])
        with self.assertRaises(ValueError):
            C.bytes_a_day(1.5, 1440, 10_000)

    def test_a_changed_or_missing_piece_is_found(self):
        pieces, before = [], ""
        for i in range(4):
            before = C.seal("k", before, "c", i, i + 1, "%064x" % i)
            pieces.append(dict(camera="c", start=i, end=i + 1, digest="%064x" % i, seal=before))
        self.assertIsNone(C.chain_break("k", pieces))
        self.assertIsNotNone(C.chain_break("k", pieces[:1] + pieces[2:]))
        self.assertIsNotNone(C.chain_break("k", [dict(pieces[0], end=9)] + pieces[1:]))
        self.assertIsNotNone(C.chain_break("other", pieces))

    def test_no_country_currency_or_chance_in_the_engines(self):
        for f in ("cctv", "camlive", "camalarmlive", "camwatchlive"):
            with open(os.path.join(ROOT, "ts", "src", f + ".ts"), encoding="utf-8") as h:
                src = h.read()
            self.assertIsNone(re.search(r'"(USD|EUR|XAF|RWF|NGN|KES)"', src), f)
            self.assertNotIn("Math.random", src)


if __name__ == "__main__":
    unittest.main()
