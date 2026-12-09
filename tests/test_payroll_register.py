"""LynkHR's time and pay (enterprise build step 5b, v0.179.0): catalog/payroll.v1.json is sound, its TypeScript copy is current,
every account it posts to is in the chart, every screen word of the pay pages exists in English, the rules that protect people are
written down, tax rates come only from the country payroll engine, and the engine never brings in another service's engine (LynkAcc
is reached only through the LiveBooks type it is handed)."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import payroll_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "payroll.v1.json"), encoding="utf-8"))
CHART = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v7.json"), encoding="utf-8"))
LEDGER = json.load(open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8"))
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
    """The modules a file brings in as running code (type-only imports carry nothing at run time)."""
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


def chart_codes():
    return set(CHART["accounts"])


class PayrollRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(payroll_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "payroll_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_account_is_in_the_chart(self):
        codes = chart_codes()
        for k, v in REG["accounts"].items():
            if k != "rule":
                self.assertIn(str(v), codes, k)

    def test_rules_that_protect_people_are_written_down(self):
        self.assertIn("never edited", REG["rule"])
        self.assertIn("never invents a statutory rate", REG["rule"])
        self.assertIn("labelled Sample", REG["rule"])
        self.assertIn("someone other than its preparer", REG["rule"])
        self.assertIn("never by a manager", REG["rule"])
        self.assertNotIn("manager", REG["self_service"]["sees_pay"])
        self.assertEqual(REG["time"]["rest_minutes_between_shifts"], 11 * 60)
        self.assertEqual(REG["time"]["longest_shift_minutes"], 12 * 60)

    def test_engine_is_a_ledger_partner(self):
        items = {i["id"]: i for i in LEDGER["items"]}
        item = items[REG["engine"]["partner"]]
        self.assertEqual(item["who_pays"], "user")
        self.assertNotIn(item["status"], ("contract_signed", "live"))

    def test_every_word_exists(self):
        for k in REG["pay"]["kinds"]:
            self.assertIn(f"py_k_{k}", EN)
        for k in REG["runs"]["states"]:
            self.assertIn(f"py_st_{k}", EN)
        for k in ("waiting", "in_force", "refused"):
            self.assertIn(f"py_rs_{k}", EN)
        for k in REG["time"]["timesheet_states"]:
            self.assertIn(f"py_ts_{k}", EN)
        for p in ("hr_comp", "hr_time", "hr_payroll"):
            self.assertIn(f"wk_page_{p}", EN)
            self.assertIn(f"py_rule_{p}", EN)

    def test_engine_works_on_its_own(self):
        others = {"acclive", "crmlive", "saleslive", "invlive", "stocklive", "glcore", "glclose", "project", "deallive", "p2plive", "aplive"}
        for f in ("paylive.ts", "payview.ts"):
            self.assertFalse(imports(f) & others, f)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
