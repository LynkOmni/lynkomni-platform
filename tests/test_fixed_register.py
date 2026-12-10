"""LynkAcc's fixed assets and leases (enterprise build step 6b, v0.185.0): catalog/fixed.v1.json is sound, its TypeScript copy is
current, chart v11 keeps v10 and adds exactly the asset and lease accounts with the right types, every word of the pages exists, the
rules that keep the register honest are written down (the organisation's own fair values, lives and rates, never made up; every
split adds up exactly; nobody approves what they prepared; a count never removes an asset by itself; the register and the ledger
agree), and the engine never brings in another service's engine as running code (LiveBooks is handed in)."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import fixed_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "fixed.v1.json"), encoding="utf-8"))
CHART = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v11.json"), encoding="utf-8"))
OLD = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v10.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("fa_cip", "fa_register", "fa_care", "acc_leases", "pj_capital", "st_assets")
NEW = {"1530", "1540", "1545", "2620", "3500", "4600", "6130", "6510", "6610", "6920"}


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


class FixedRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(fixed_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "fixed_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_chart_eleven_keeps_ten_and_adds_the_asset_and_lease_accounts(self):
        acc, old = CHART["accounts"], OLD["accounts"]
        self.assertEqual({k: v for k, v in acc.items() if k in old}, old, "every v10 account is kept as it was")
        self.assertEqual(set(acc) - set(old), NEW)
        self.assertTrue(acc["1545"].get("contra"))
        for k in NEW:
            self.assertIn(f"of_acct_{k}", OFFICE)

    def test_rules_that_keep_the_register_honest_are_written_down(self):
        for w in ("never invents a fair value", "add up exactly", "register and the ledger always agree"):
            self.assertIn(w, REG["rule"])
        self.assertTrue(set(REG["approval"]["approve"]) <= {"finance", "owner"})
        self.assertIn("never removed by the count itself", REG["verification"]["rule"])
        self.assertIn("never adds to the asset's cost", REG["maintenance"]["rule"])
        self.assertIn("never depreciated", REG["cip"]["rule"])
        self.assertIn("half away from zero", REG["leases"]["measure_rule"])

    def test_every_word_exists(self):
        for p in PAGES:
            self.assertIn(f"fa_page_{p}", OFFICE)
            self.assertIn(f"fa_rule_{p}", OFFICE)
            self.assertIn(f"fa_empty_{p}", OFFICE)
        for k, prefix in ((REG["verification"]["results"], "fa_res_"), (REG["maintenance"]["kinds"], "fa_mk_"), (REG["leases"]["exemptions"], "fa_ex_"),
                          (REG["leases"]["timings"], "fa_tm_"), (REG["leases"]["states"][1:], "fa_ls_"), (REG["cip"]["sources"], "fa_src_"), (REG["cip"]["states"], "fa_cip_")):
            for x in k:
                self.assertIn(prefix + x, OFFICE)
        for r in REG["roles"]:
            if r != "owner":
                self.assertIn(f"fa_role_{r}", OFFICE)
        for k in ("wk_page_pj_capital", "wk_capital_in_acc"):
            self.assertIn(k, WORK)
        used = set(re.findall(r'"(fa_[a-z0-9_]+)"', open(os.path.join(SRC, "fixview.ts"), encoding="utf-8").read() + open(os.path.join(SRC, "fixlive.ts"), encoding="utf-8").read()))
        self.assertEqual(sorted(used - set(OFFICE) - set(PAGES)), [])

    def test_engine_never_brings_in_other_engines(self):
        others = {"acclive", "aplive", "invlive", "saleslive", "paylive", "explive", "stocklive", "glcore", "glclose", "p2plive", "workforcelive", "comlive", "crmlive", "revlive"}
        self.assertFalse(imports("fixlive.ts") & others)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
