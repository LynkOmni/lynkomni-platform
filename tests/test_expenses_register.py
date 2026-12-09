"""LynkAcc's staff expenses (enterprise build step 5c, v0.180.0): catalog/expenses.v1.json is sound, its TypeScript copy is current,
every account it posts to is in chart v8, every screen word of the expenses pages exists in English, the rules that protect people
are written down (the organisation's own policy, never a made-up statutory rate; nobody approves their own claim; paid only on the
partner's confirmation), the payout partner is a ledger item, and the engine never brings in another service's engine."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import expenses_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "expenses.v1.json"), encoding="utf-8"))
PAY = json.load(open(os.path.join(ROOT, "catalog", "payroll.v1.json"), encoding="utf-8"))
CHART = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v8.json"), encoding="utf-8"))
LEDGER = json.load(open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8"))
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
    """The modules a file brings in as running code (type-only imports carry nothing at run time)."""
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class ExpensesRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(expenses_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "expenses_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_account_is_in_the_chart(self):
        codes = set(CHART["accounts"])
        for k, v in REG["accounts"].items():
            if k != "rule":
                self.assertIn(str(v), codes, k)
        for cat, code in REG["categories"].items():
            self.assertIn(code, codes, cat)
        self.assertIn(PAY["accounts"]["staff_claims"], codes)
        self.assertEqual(PAY["accounts"]["staff_claims"], REG["accounts"]["owed_to_staff"], "wages clear the same account the claim credits")

    def test_reimbursement_is_untaxed_pay(self):
        self.assertIn("reimbursement", PAY["pay"]["kinds"])
        self.assertIn("reimbursement", PAY["pay"]["untaxed"])

    def test_rules_that_protect_people_are_written_down(self):
        self.assertIn("never invents a statutory rate", REG["rule"])
        self.assertIn("nobody ever approves their own claim", REG["rule"])
        self.assertIn("only on confirmation", REG["rule"])
        self.assertIn("never takes both steps", REG["approvals"]["rule"])
        self.assertEqual(REG["approvals"]["steps"], ["manager", "finance"])
        self.assertNotIn("staff", REG["approvals"]["finance_roles"])

    def test_payout_partner_is_a_ledger_item(self):
        items = {i["id"]: i for i in LEDGER["items"]}
        item = items["bank_transfer"]
        self.assertNotIn(item["status"], ("contract_signed", "live"))
        self.assertIn("ts/src/explive.ts", json.dumps(item))

    def test_every_word_exists(self):
        for k in REG["kinds"]:
            self.assertIn(f"ex_kind_{k}", OFFICE)
        for k in REG["categories"]:
            self.assertIn(f"ex_cat_{k}", OFFICE)
        for k in REG["vehicles"]:
            self.assertIn(f"ex_vh_{k}", OFFICE)
        for k in REG["meals"]:
            self.assertIn(f"ex_meal_{k}", OFFICE)
            self.assertIn(f"ex_f_meal_{k}", OFFICE)
        for k in REG["states"]:
            self.assertIn(f"ex_st_{k}", OFFICE)
        for k in REG["approvals"]["finance_when"]:
            self.assertIn(f"ex_flag_{k}", OFFICE)
        for k in REG["approvals"]["steps"]:
            self.assertIn(f"ex_step_{k}", OFFICE)
        for p in ("exp_claims", "exp_approvals", "exp_cards", "exp_policy", "exp_spend", "hr_expenses", "pj_expenses", "crm_expenses"):
            self.assertIn(f"ex_page_{p}", OFFICE)
            self.assertIn(f"ex_rule_{p}", OFFICE)
        for k in ("wk_page_hr_expenses", "wk_page_pj_expenses", "wk_expenses_in_acc", "py_k_reimbursement"):
            self.assertIn(k, WORK)

    def test_engine_works_on_its_own(self):
        others = {"acclive", "crmlive", "saleslive", "invlive", "stocklive", "glcore", "glclose", "project", "deallive", "p2plive",
                  "aplive", "workforcelive", "paylive"}
        for f in ("explive.ts", "expview.ts"):
            self.assertFalse(imports(f) & others, f)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
