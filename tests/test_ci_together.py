"""tools/ci/together.sh runs test modules side by side for the screen checks (v0.404.1): every module's result is shown, and one failure
fails the whole part, whichever ends first."""
import os
import re
import subprocess
import sys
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


class SharedOut(unittest.TestCase):
    def test_every_language_and_every_dark_device_is_checked_by_exactly_one_part(self):
        root = Path(__file__).resolve().parents[1]; parts = int(re.search(r"LAYOUT_SHARD: \"\$\{\{ matrix\.part \}\}/(\d+)\"", (root / ".github/workflows/ci.yml").read_text(encoding="utf-8")).group(1))
        code = "from tests import test_layout_i18n as L; print('|'.join(L.DEVICE_LANGS)); print('|'.join(e for i, e in enumerate(L.DEVICES) if i % L._N == L._K - 1))"
        def ask(shard):
            r = subprocess.run([sys.executable, "-c", code], cwd=root, capture_output=True, text=True, env={**os.environ, "LAYOUT_SHARD": shard}); self.assertEqual(r.returncode, 0, r.stderr)
            return [[x for x in line.split("|") if x] for line in r.stdout.split("\n")[:2]]
        whole, shared = ask("1/1"), [ask(f"{k}/{parts}") for k in range(1, parts + 1)]
        for i in (0, 1): self.assertEqual(sorted(x for part in shared for x in part[i]), sorted(whole[i]))


if __name__ == "__main__":
    unittest.main()
