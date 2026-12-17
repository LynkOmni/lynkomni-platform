"""LynkAcc's cash position and forecast (enterprise build step 9, Johnny's ERP-11B): catalog/treasury.v1.json is sound, its TypeScript
copy is current, every word of the pages exists in English, the rules that keep the forecast honest are written down, and the engine
never brings in another service's engine as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import treasury_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "treasury.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("acc_cash_position", "acc_cash_forecast", "stat_cash")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class TreasuryRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(treasury_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "treasury_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_problems_are_caught(self):
        bad = json.loads(json.dumps(REG))
        bad["forecast"]["weeks"] = 12; bad["read"].append("staff"); bad["minimum"]["set"].append("accountant")
        bad["rule"] = bad["rule"].replace("Scenarios never change the books", "Scenarios may change the books")
        found = treasury_register.problems(bad)
        for w in ("the forecast runs 13 weeks", "staff never read", "only the owner or a manager sets the minimum", "the rule says: Scenarios never change the books"):
            self.assertIn(w, found)

    def test_every_word_of_the_pages_exists(self):
        words = {**OFFICE, **WORK}
        view = open(os.path.join(SRC, "cashview.ts"), encoding="utf-8").read()
        same = dict(re.findall(r'^\s+(cf_[a-z0-9_]+): "([a-z0-9_]+)",$', view, re.M))
        used = set(re.findall(r'"(cf_[a-z0-9_]+)"', view + open(os.path.join(SRC, "cashlive.ts"), encoding="utf-8").read()))
        used |= {f"cf_rule_{p}" for p in PAGES} | {f"cf_kind_{k}" for k in REG["forecast"]["kinds"] if k not in ("opening",)} | {f"cf_tr_{t}" for t in REG["forecast"]["traces"] if t != "account"}
        for k in sorted(used):
            self.assertIn(same.get(k, k), words, k)
        for p in PAGES:
            self.assertIn(f"of_page_{p}", words)

    def test_the_engine_brings_in_no_other_engine(self):
        self.assertFalse(imports("cashlive.ts") & {"acclive", "glreport", "glbank", "paylive", "workforcelive", "invlive", "aplive", "colive"})
        self.assertIn("treasury.generated", imports("cashlive.ts"))


if __name__ == "__main__":
    unittest.main()
