"""One part of the Python tests (v0.475.2): python tools/ci/reference.py 2/4 runs every fourth test file, starting with the second.
Together the parts run every tests/test_*.py once (tests/test_ci_together.py). One job took over an hour and was stopped by GitHub."""
import sys, unittest, warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def part(k, n):
    return [f"tests.{p.stem}" for i, p in enumerate(sorted((ROOT / "tests").glob("test_*.py"))) if i % n == k - 1]


if __name__ == "__main__":
    k, n = (int(x) for x in sys.argv[1].split("/"))
    sys.path.insert(0, str(ROOT))
    warnings.simplefilter("ignore", ResourceWarning)      # tens of thousands of lines that hid the one that mattered
    ok = unittest.TextTestRunner(verbosity=1, warnings="ignore").run(unittest.defaultTestLoader.loadTestsFromNames(part(k, n))).wasSuccessful()
    sys.exit(0 if ok else 1)
