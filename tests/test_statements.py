"""Bank statement files (LynkAcc test 001, fix 4): core/statements.py reads CSV, OFX, CAMT.053 and MT940 into the Move in rows
of bank_statement, ts/src/statements.ts agrees on the shared vectors, and every read goes through the same check report."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))
from core import enterprise as E, statements as S  # noqa: E402
import statements_vectors  # noqa: E402


class Statements(unittest.TestCase):
    def test_vectors_are_current(self):
        with open(os.path.join(ROOT, "contract", "vectors", "statements.v1.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), json.loads(json.dumps(statements_vectors.build())), "run python3 tools/statements_vectors.py")

    def test_bank_layouts_are_read(self):
        self.assertEqual([S.read_amount(x) for x in ("$15,000", "($8,500)", "8,500-", "1.234,56", "45 DR")], ["15000", "-8500", "-8500", "1234.56", "-45"])
        self.assertEqual(S.read_date("Dec 03", year=2026), "2026-12-03")
        self.assertIsNone(S.read_date("12/31/2026"))   # day first unless the person says month first: never guessed
        self.assertEqual(S.read_date("12/31/2026", month_first=True), "2026-12-31")

    def test_every_format_goes_through_the_check_report(self):
        for case in json.load(open(os.path.join(ROOT, "contract", "vectors", "statements.v1.json"), encoding="utf-8"))["files"]:
            got = case["expect"]
            if got["missing"]:
                continue
            r = E.check("bank_statement", got["header"], got["rows"])
            self.assertTrue(r["ok"], (got["format"], r["errors"]))
        bad = E.check("bank_statement", S.HEADER, [["2026-13-01", "abc", "", "", "other"]])
        self.assertEqual({e["issue"] for e in bad["errors"]}, {"bad_date", "bad_amount"})


if __name__ == "__main__":
    unittest.main()
