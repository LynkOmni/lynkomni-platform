"""LynkAcademy's register (catalog/academy.v1.json) and what real Python prints for its practice programs (contract/vectors/academy-code.v1.json)."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from tools import academy_register as R  # noqa: E402

with open(R.SRC, encoding="utf-8") as f:
    REG = json.load(f)


class AcademyRegister(unittest.TestCase):
    def test_register_is_sound_and_its_copies_are_current(self):
        self.assertEqual(R.problems(REG), [])
        for tool in ("academy_register.py", "academy_code_vectors.py"):
            r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", tool), "--check"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_a_broken_rule_is_caught(self):
        def bad(change):
            r = json.loads(json.dumps(REG)); change(r); return R.problems(r)
        self.assertTrue(bad(lambda r: r.update(min_group=4)))
        self.assertTrue(bad(lambda r: r["roles"]["author"].update(approves=True)))
        self.assertTrue(bad(lambda r: r["course"]["moves"]["draft"].append("published")))
        self.assertTrue(bad(lambda r: r["assist"]["does"].append("final_mark")))
        self.assertTrue(bad(lambda r: r["certificate"]["shows"].append("mark")))
        self.assertTrue(bad(lambda r: r["market"].update(refund_days=7)))

    def test_the_plans_come_from_billing(self):
        from services import billing
        p = R.plans()
        self.assertEqual([p[t]["learners_included"] for t in billing.MT], [10, 50, 250, 1000])
        self.assertIsNone(p["free"]["extra_100_learners_cents"])

    def test_the_engine_runs_nobody_elses_code_and_no_other_service(self):
        for name in ("academy", "academycode", "academylive", "academyshop"):
            with open(os.path.join(ROOT, "ts", "src", name + ".ts"), encoding="utf-8") as f:
                s = f.read()
            code = "\n".join(x for x in s.splitlines() if not x.lstrip().startswith(("*", "/**", "//")))
            for word in ("eval(", "new Function", "fetch(", "innerHTML", "document.", "window.", "localStorage"):
                self.assertNotIn(word, code, name)
            for line in code.splitlines():
                if line.startswith("import {"):
                    self.assertRegex(line, r'"\./(academy\w*|academy\.generated|books|sha256)\.js"', name)


if __name__ == "__main__":
    unittest.main()
