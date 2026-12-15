"""LynkProj's project portfolio (enterprise build step 6c, v0.187.0, Johnny's PRJ-01): catalog/portfolio.v1.json is sound, its
TypeScript copy is current, every word of the portfolio pages exists, the rules that protect people and money are written down
(nobody approves what they prepared; overloads and overspends are shown, never blocked; every billable item is billed once; a
team member never sees rates or margins; a capital project is never billed), and the engine works on its own: LynkHR and LynkInv
are handed in, never brought in as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import portfolio_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "portfolio.v1.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("pj_portfolio", "pj_plan", "pj_resources", "pj_money", "pj_billing")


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


class PortfolioRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(portfolio_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "portfolio_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_that_protect_people_and_money_are_written_down(self):
        self.assertIn("Nobody approves what they prepared", REG["approval"]["rule"])
        self.assertIn("never blocked", REG["resources"]["rule"])
        self.assertIn("billed once", REG["billing"]["rule"])
        self.assertIn("never sees rates or margins", REG["roles"]["team_member"])
        self.assertIn("never billed", REG["capital"]["rule"])
        self.assertTrue(set(REG["approval"]["approve_bill"]) <= {"finance", "owner"})
        self.assertNotIn("team_member", REG["approval"]["approve_time"])

    def test_every_word_exists(self):
        for p in PAGES:
            self.assertIn(f"wk_page_{p}", WORK)
            self.assertIn(f"po_rule_{p}", WORK)
        for s in REG["states"]:
            self.assertIn(f"po_st_{s}", WORK)
        for r in REG["roles"]:
            self.assertIn(f"po_role_{r}", WORK)
        for k in REG["billing"]["kinds"]:
            self.assertIn(f"po_b_{k}", WORK)
            self.assertIn(f"po_due_{k}", WORK)
        for group, prefix in (("progress", "po_p_"), ("links", "po_l_"), ("resources", "po_r_"), ("budgets", "po_k_")):
            for k in REG[group]["kinds" if group != "progress" else "methods"]:
                self.assertIn(prefix + k, WORK)
        for k in REG["earned_value"]["eac_methods"]:
            self.assertIn(f"po_e_{k}", WORK)
        for k in REG["actuals"]["sources"]:
            self.assertIn(f"po_src_{k}", WORK)
        for k in ("wk_page_hr_projects", "po_door_note", "po_total", "po_col_billed_out", "po_acc_rule", "po_col_where", "po_col_over_days"):
            self.assertIn(k, WORK)
        office = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
        for k in ("of_page_acc_projects", "of_page_crm_projects", "of_page_iv_projects", "of_projects_in_proj"):
            self.assertIn(k, office)
        whys = set(re.findall(r'why: "([a-z_]+)"', open(os.path.join(SRC, "portlive.ts"), encoding="utf-8").read()))
        self.assertFalse({f"po_why_{w}" for w in whys} - set(WORK), "every refusal has its words")

    def test_engine_works_on_its_own(self):
        others = {"acclive", "invlive", "crmlive", "saleslive", "comlive", "explive", "aplive", "glcore", "revlive", "stocklive", "fixlive", "workforcelive", "paylive"}
        self.assertFalse(imports("portlive.ts") & others)
        self.assertFalse(imports("portview.ts") & others)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
