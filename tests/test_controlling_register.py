"""LynkAcc's controlling (enterprise build step 9, v0.200.0): catalog/controlling.v1.json is sound, its TypeScript copy is current,
chart v12 keeps v11 and adds exactly the two controlling accounts, the new dimensions are in LynkAcc's register, every word of the
controlling pages exists, the rules that keep controlling honest are written down (shares add up exactly, a run only on its
simulation and undone only by its reversal, management agrees to the financial books, a real cost is never refused), and the engine
never brings in another service's engine as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import controlling_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "controlling.v1.json"), encoding="utf-8"))
GL = json.load(open(os.path.join(ROOT, "catalog", "gl.v1.json"), encoding="utf-8"))
CHART = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v12.json"), encoding="utf-8"))
OLD = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v11.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("acc_centres", "acc_cycles", "acc_budgets", "acc_profit", "stat_controlling", "crm_profit", "pj_orders", "hr_centres")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class ControllingRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(controlling_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "controlling_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_chart_twelve_keeps_eleven_and_adds_the_controlling_accounts(self):
        acc, old = CHART["accounts"], OLD["accounts"]
        self.assertEqual({k: v for k, v in acc.items() if k in old}, old, "every v11 account is kept as it was")
        self.assertEqual(set(acc) - set(old), {"6950", "6960"})
        for k in ("6950", "6960"):
            self.assertEqual(acc[k]["type"], "expense")
            self.assertIn(f"of_acct_{k}", OFFICE)

    def test_new_dimensions_are_in_the_ledger(self):
        for k in ("channel", "region", "segment", "internal_order"):
            self.assertIn(k, GL["dimensions"]["kinds"])
            self.assertIn(f"gl_dim_{k}", OFFICE)

    def test_rules_that_keep_controlling_honest_are_written_down(self):
        for w in ("add up exactly", "simulation", "reversal", "agree to the financial books", "never refused", "never sends costs back"):
            self.assertIn(w, REG["rule"])
        self.assertNotIn("accountant", REG["cycles"]["approve"], "an accountant prepares, someone else approves")
        self.assertNotIn("staff", REG["budgets"]["exception_approve"])

    def test_every_word_of_the_pages_exists(self):
        text = open(os.path.join(SRC, "coview.ts"), encoding="utf-8").read() + open(os.path.join(SRC, "colive.ts"), encoding="utf-8").read()
        same = dict(re.findall(r'(co_[a-z0-9_]+): "([a-z]+_[a-z0-9_]+)"', text))
        for k in set(re.findall(r'"(co_[a-z0-9_]+)"', text)) - set(same):
            self.assertIn(k, OFFICE, k)
        for k, v in same.items():
            self.assertNotIn(k, OFFICE, f"{k} reuses {v}, so it is never written twice")
            self.assertIn(v, {**OFFICE, **WORK}, v)
        families = {"co_kind_": REG["centres"]["kinds"], "co_okind_": REG["orders"]["kinds"], "co_ck_": REG["cycles"]["kinds"], "co_basis_": REG["cycles"]["bases"],
                    "co_group_": list(REG["budgets"]["groups"]), "co_ver_": REG["budgets"]["versions"], "co_unit_": REG["key_figures"]["units"], "co_fk_": REG["key_figures"]["kinds"],
                    "co_pl_": REG["profit"]["levels"], "co_os_": REG["orders"]["states"], "co_lvl_": ["ok", "warn", "over", "none"]}
        for p, vals in families.items():
            for v in vals:
                k = p + v
                self.assertTrue(k in OFFICE or k in same, k)
        for page in PAGES:
            self.assertTrue(f"of_page_{page}" in OFFICE or f"wk_page_{page}" in WORK, page)
            self.assertIn(f"co_rule_{page}", OFFICE)
        for d in REG["cycles"]["receiver_dimensions"] + REG["profit"]["by"]:
            self.assertIn(f"gl_dim_{d}", OFFICE)

    def test_the_engine_is_standalone(self):
        self.assertFalse(imports("colive.ts") - {"controlling.generated", "books", "sha256"}, "the engine brings in only its register, the books' arithmetic and sha256")
        self.assertFalse(imports("coview.ts") & {"acclive", "p2plive", "workforcelive"}, "LynkAcc, LynkStock and LynkHR are handed in")


if __name__ == "__main__":
    unittest.main()
