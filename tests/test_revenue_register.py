"""LynkAcc's revenue under contracts (enterprise build step 6a, v0.184.0): catalog/revenue.v1.json is sound, its TypeScript copy is
current, its accounts are in chart v10 with the right types, every word of the revenue pages exists, the rules that keep revenue
honest are written down (the organisation's own selling prices, never a made-up price; every split adds up exactly; nobody approves
what they set up; billing never recognises revenue by itself), and the engine never brings in another service's engine as running
code (LynkInv and LynkAcc are handed in)."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import revenue_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "revenue.v1.json"), encoding="utf-8"))
CHART = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v10.json"), encoding="utf-8"))
OLD = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v9.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("acc_revenue", "acc_rev_schedule", "iv_contracts", "crm_revenue", "pj_revenue")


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


class RevenueRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(revenue_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "revenue_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_chart_ten_keeps_nine_and_adds_the_revenue_accounts(self):
        acc, old = CHART["accounts"], OLD["accounts"]
        self.assertEqual({k: v for k, v in acc.items() if k in old}, old, "every v9 account is kept as it was")
        self.assertEqual(set(acc) - set(old), {"1160", "2520", "4010", "4020", "4030", "4040"})
        self.assertEqual(acc[REG["accounts"]["contract_asset"]]["type"], "asset")
        self.assertEqual(acc[REG["accounts"]["contract_liability"]]["type"], "liability")
        for k in REG["kinds"].values():
            self.assertEqual(acc[k["account"]]["type"], "income")

    def test_rules_that_keep_revenue_honest_are_written_down(self):
        for w in ("never invents a price", "add up exactly", "billing never recognises revenue"):
            self.assertIn(w, REG["rule"])
        self.assertTrue(set(REG["approval"]["approve"]) <= {"finance", "owner"})
        self.assertIn("who did not prepare them", REG["approval"]["rule"])
        self.assertIn("highly probable", REG["variable"]["rule"])

    def test_every_word_exists(self):
        for p in PAGES:
            self.assertIn(f"rv_page_{p}", OFFICE)
            self.assertIn(f"rv_rule_{p}", OFFICE)
        for s in REG["states"]:
            self.assertIn(f"rv_st_{s}", OFFICE)
        for k in REG["kinds"]:
            self.assertIn(f"rv_kind_{k}", OFFICE)
        for k in [*REG["modifications"]["kinds"], "estimate"]:
            self.assertIn(f"rv_ch_{k}", OFFICE)
            self.assertIn(f"rv_rule_ch_{k}", OFFICE)
        for m in REG["variable"]["methods"]:
            self.assertIn(f"rv_m_{m}", OFFICE)
        for r in REG["roles"]:
            if r != "owner":
                self.assertIn(f"rv_role_{r}", OFFICE)
        for a in ("1160", "2520", "4010", "4020", "4030", "4040"):
            self.assertIn(f"of_acct_{a}", OFFICE)
        for p in ("acc_revenue", "acc_rev_schedule", "iv_contracts", "crm_revenue"):
            self.assertIn(f"of_page_{p}", OFFICE)
        for k in ("wk_page_pj_revenue", "wk_revenue_in_acc"):
            self.assertIn(k, WORK)
        used = set(re.findall(r'"(rv_[a-z0-9_]+)"', open(os.path.join(SRC, "revview.ts"), encoding="utf-8").read() + open(os.path.join(SRC, "revlive.ts"), encoding="utf-8").read()))
        self.assertEqual(sorted(used - set(OFFICE)), [])

    def test_engine_never_brings_in_other_engines(self):
        others = {"acclive", "aplive", "invlive", "saleslive", "paylive", "explive", "stocklive", "glcore", "glclose", "p2plive", "workforcelive", "comlive", "crmlive"}
        self.assertFalse(imports("revlive.ts") & others)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
