"""LynkRian compares two documents (improvement 29): every planted change is listed, and the list rebuilds both documents."""
import os, subprocess, sys, unittest

from core import rian_compare as C
from tools import rian_compare_vectors as V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Compare(unittest.TestCase):
    def test_cases_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, "tools/rian_compare_vectors.py", "--check"], cwd=ROOT).returncode, 0)

    def test_every_planted_change_in_a_contract(self):
        r = C.compare(V.LEASE, V.CHANGED)["rows"]
        self.assertEqual([(x["kind"], x["figure"]) for x in r], [("changed", True), ("moved", False), ("changed", True), ("removed", False), ("added", True)])
        self.assertEqual(r[0]["parts"], [[0, "The rent is"], [-1, "150,000"], [1, "165,000"], [0, "RWF a month, paid on the first day."]])
        self.assertEqual([p for p in r[2]["parts"] if p[0]], [[-1, "14"], [1, "41"]])
        self.assertEqual((r[1]["was"], r[3]["was"], r[4]["now"]), ("The tenant pays for water.", "Pets are allowed.", "A late payment costs 2 percent."))

    def test_nothing_is_missing_from_the_list(self):
        flat = lambda s: s.replace(" ", "")  # noqa: E731
        for one, two in V.pairs():
            rows, a, b = C.compare(one, two)["rows"], C.units(one), C.units(two)
            gone, new = {r["a"] for r in rows if "a" in r}, {r["b"] for r in rows if "b" in r}
            self.assertEqual([u for i, u in enumerate(a) if i not in gone], [u for i, u in enumerate(b) if i not in new])
            for r in rows:
                if r["kind"] == "changed":
                    self.assertEqual((flat("".join(t for k, t in r["parts"] if k <= 0)), flat("".join(t for k, t in r["parts"] if k >= 0))), (flat(r["was"]), flat(r["now"])))

    def test_spacing_alone_is_no_difference_and_a_long_contract_is_quick(self):
        self.assertTrue(C.compare(V.LEASE, V.LEASE.replace("\n", "\n\n  "))["same"])
        long = [f"Clause {i}: the party pays {i * 7} RWF within {i % 30} days." for i in range(6000)]
        other = long[:3000] + long[3001:-1] + [long[-1].replace("RWF", "USD")]
        self.assertEqual([r["kind"] for r in C.compare("\n".join(long), "\n".join(other))["rows"]], ["removed", "changed"])
        self.assertEqual(C.compare("x\n" * 3000, "y\n" * 3000)["why"], "too_long")
