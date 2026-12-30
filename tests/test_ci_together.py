"""tools/ci/together.sh runs test modules side by side for the screen checks (v0.404.1): every module's result is shown, and one failure
fails the whole part, whichever ends first."""
import ast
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


class Libraries(unittest.TestCase):
    """v0.433.0: two tests needed a library the reference job never installs, so they only ran on machines that happened to have it."""
    NAMES = {"pillow": "PIL", "argon2-cffi": "argon2", "fonttools": "fontTools"}

    def test_the_four_python_parts_run_every_test_file_once(self):
        sys.path.insert(0, str(TOOL.parent)); import reference
        parts = [reference.part(k, 4) for k in range(1, 5)]; every = sorted(f"tests.{p.stem}" for p in (TOOL.parents[2] / "tests").glob("test_*.py"))
        self.assertEqual(sorted(sum(parts, [])), every)
        self.assertIn("matrix: {part: [1, 2, 3, 4]}", (TOOL.parents[2] / ".github/workflows/ci.yml").read_text(encoding="utf-8"))

    def test_the_reference_job_installs_what_the_tests_import(self):
        root = TOOL.parents[2]
        jobs = (root / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        line = next(x for x in jobs.splitlines() if "tools/ci/reference.py" in x)
        have = {self.NAMES.get(p.split("==")[0], p.split("==")[0]) for p in re.search(r"pip install ([^}]+)}", line).group(1).split()}
        ours = {p.stem if p.is_file() else p.name for p in root.iterdir()} | {p.stem for p in (root / "tests").glob("*.py")}
        ours |= {p.stem for d in ("web/emulators", "tools", "contract/tools", "visuals", "design/fonts", "brand", "providers", "tools/translation", "tools/assist", "tools/security", "tools/ci") for p in (root / d).glob("*.py")}
        missing = {}
        for f in sorted((root / "tests").glob("test_*.py")):
            tree = ast.parse(f.read_text(encoding="utf-8"))
            optional = {n for t in ast.walk(tree) if isinstance(t, ast.Try) for n in ast.walk(t)}   # a try with its own way out
            for n in ast.walk(tree):
                if n in optional: continue
                names = [a.name for a in n.names] if isinstance(n, ast.Import) else [n.module] if isinstance(n, ast.ImportFrom) and n.module and not n.level else []
                for name in names:
                    top = name.split(".")[0]
                    if top not in sys.stdlib_module_names and top not in ours and top not in have: missing.setdefault(top, set()).add(f.name)
        missing.pop("play" + "wright", None)   # the screen checks have their own job (layout) and skip themselves everywhere else; the name is split so this file is not taken for one
        self.assertEqual(missing, {}, "add the library to the python-reference job's pip install, or import it inside a try")
