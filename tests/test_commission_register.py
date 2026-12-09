"""LynkCRM's sales commission (enterprise build step 5d, v0.181.0): catalog/commission.v1.json is sound, its TypeScript copy is
current, both accounts are in chart v9 and payroll clears the same payable the run accrues, every word of the commission pages
exists, the rules that protect people are written down (the organisation's own plans, never a made-up rate; nobody approves their
own run or statement and nobody settles their own dispute; a clawback is never taken from salary), and the engine never brings in
a money engine or another service's engine as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import commission_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "commission.v1.json"), encoding="utf-8"))
PAY = json.load(open(os.path.join(ROOT, "catalog", "payroll.v1.json"), encoding="utf-8"))
CHART = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v9.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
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


class CommissionRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(commission_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "commission_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_accounts_and_payroll_agree(self):
        acc = CHART["accounts"]
        self.assertEqual(acc[REG["accounts"]["expense"]]["type"], "expense")
        self.assertEqual(acc[REG["accounts"]["payable"]]["type"], "liability")
        self.assertEqual(PAY["accounts"]["commission_payable"], REG["accounts"]["payable"], "payroll clears the payable the run accrues")
        self.assertIn("commission", PAY["pay"]["taxable"])
        self.assertIn("commission", PAY["pay"]["accrued"])

    def test_rules_that_protect_people_are_written_down(self):
        self.assertIn("never invents a rate", REG["rule"])
        self.assertIn("never taken from salary", REG["clawback"]["carry_rule"])
        self.assertNotIn("rep", REG["disputes"]["who_settles"])
        self.assertTrue(set(REG["approval"]["approve"]) <= {"finance", "owner"})
        self.assertIn("who did not prepare it", REG["approval"]["rule"])

    def test_every_word_exists(self):
        for p in ("crm_commission", "crm_comp_plans", "crm_comp_credits", "acc_commission", "hr_commission"):
            self.assertIn(f"cm_page_{p}", OFFICE)
            self.assertIn(f"cm_rule_{p}", OFFICE)
        for s in REG["states"]:
            self.assertIn(f"cm_st_{s}", OFFICE)
        for s in ["open", *REG["disputes"]["outcomes"]]:
            self.assertIn(f"cm_d_{s}", OFFICE)
        for r in REG["roles"]:
            if r != "owner":
                self.assertIn(f"cm_role_{r}", OFFICE)
        for k in ("of_acct_2450", "of_acct_6360", "of_page_crm_commission", "of_page_acc_commission"):
            self.assertIn(k, OFFICE)
        for k in ("wk_page_hr_commission", "wk_commission_in_crm", "py_k_commission"):
            self.assertIn(k, WORK)

    def test_engine_never_brings_in_money_engines(self):
        money = {"acclive", "aplive", "invlive", "saleslive", "paylive", "explive", "stocklive", "glcore", "glclose", "p2plive", "workforcelive"}
        self.assertFalse(imports("comlive.ts") & money)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
