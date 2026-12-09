"""LynkHR's working records (enterprise build step 5a, v0.178.0): catalog/workforce.v1.json is sound, its TypeScript copy is
current, every screen word of the workforce pages exists in English, the rules that protect people are written down, and the engine
works on its own (it never brings in a money engine or another service's engine)."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import workforce_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "workforce.v1.json"), encoding="utf-8"))
HR = json.load(open(os.path.join(ROOT, "catalog", "hr.v1.json"), encoding="utf-8"))
EN = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")


def walk(v):
    if isinstance(v, dict):
        for x in v.values():
            yield from walk(x)
    elif isinstance(v, list):
        for x in v:
            yield from walk(x)
    else:
        yield v


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class WorkforceRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(workforce_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "workforce_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_that_protect_people_are_written_down(self):
        self.assertIn("Nobody approves their own", REG["rule"])
        self.assertIn("never invents a legal minimum", REG["rule"])
        self.assertIn("never hires, rejects, rates or ranks", REG["rule"])
        self.assertIn("needs a reason", REG["rule"])
        self.assertIn("sealed until every named interviewer", REG["recruiting"]["rule"])
        self.assertIn("never a forced curve", REG["reviews"]["rule"])
        self.assertIn("never by the person", REG["skills"]["rule"])
        self.assertTrue(set(REG["reviews"]["reviewed_kinds"]) <= set(HR["on_payroll"]), "contractors and volunteers are never reviewed as staff")

    def test_every_word_exists(self):
        for k in REG["org"]["unit_kinds"]:
            self.assertIn(f"wf_unit_{k}", EN)
        for k in REG["org"]["position_states"]:
            self.assertIn(f"wf_pos_{k}", EN)
        for k in REG["changes"]["kinds"]:
            self.assertIn(f"wf_ch_{k}", EN)
        for k in ("waiting", "in_force", "refused", "corrected"):
            self.assertIn(f"wf_cs_{k}", EN)
        for k in REG["leave"]["weekdays"]:
            self.assertIn(f"wf_day_{k}", EN)
        for k in REG["leave"]["accruals"]:
            self.assertIn(f"wf_acc_{k}", EN)
        for k in REG["recruiting"]["requisition_states"]:
            self.assertIn(f"wf_rq_{k}", EN)
        for k in REG["recruiting"]["stages"] + REG["recruiting"]["ends"]:
            self.assertIn(f"wf_st_{k}", EN)
        for k in REG["reviews"]["phases"]:
            self.assertIn(f"wf_ph_{k}", EN)
        for k in HR["leave"]["kinds"]:
            self.assertIn(f"wk_leave_{k}", EN)
        for p in ("hr_org", "hr_changes", "hr_balances", "hr_hiring", "hr_cycles", "hr_skills"):
            self.assertIn(f"wk_page_{p}", EN)
            self.assertIn(f"wf_rule_{p}", EN)

    def test_engine_works_on_its_own(self):
        for f in ("workforcelive.ts", "workforceview.ts"):
            self.assertFalse(imports(f) & {"acclive", "crmlive", "saleslive", "invlive", "stocklive", "glcore", "project", "deallive"}, f)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
