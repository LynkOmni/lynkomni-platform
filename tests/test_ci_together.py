"""tools/ci/together.sh runs test modules side by side for the screen checks (v0.404.1): every module's result is shown, and one failure
fails the whole part, whichever ends first."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

TOOL = Path(__file__).resolve().parents[1] / "tools" / "ci" / "together.sh"


class Together(unittest.TestCase):
    def run_all(self, **modules):
        with tempfile.TemporaryDirectory() as d:
            for name, passes in modules.items():
                Path(d, f"{name}.py").write_text(f"import unittest\nclass T(unittest.TestCase):\n    def test_it(self): self.assertTrue({passes})\n", encoding="utf-8")
            return subprocess.run(["bash", str(TOOL), *modules], cwd=d, capture_output=True, text=True, env={**os.environ, "PYTHONPATH": d})

    def test_all_pass(self):
        r = self.run_all(one=True, two=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn("one: passed", r.stdout); self.assertIn("two: passed", r.stdout)

    def test_one_failure_fails_and_is_named(self):
        for first, second in ((False, True), (True, False)):
            r = self.run_all(one=first, two=second)
            self.assertEqual(r.returncode, 1); self.assertIn(f"one: {'passed' if first else 'FAILED'}", r.stdout); self.assertIn(f"two: {'passed' if second else 'FAILED'}", r.stdout)

    def test_a_module_that_does_not_exist_and_no_module_at_all_both_fail(self):
        self.assertEqual(subprocess.run(["bash", str(TOOL)], capture_output=True).returncode, 2)
        self.assertEqual(subprocess.run(["bash", str(TOOL), "not_a_module_at_all"], capture_output=True).returncode, 1)


if __name__ == "__main__":
    unittest.main()
