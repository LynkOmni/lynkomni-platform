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
TS_PAGES = ("acc_debt", "acc_investments", "acc_hedging", "acc_ladder")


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

    def test_the_treasury_instrument_problems_are_caught(self):
        """ERP-13: instruments are approved by an owner or manager, hedges need a validated policy in the 80 to 125 per cent band,
        credit loss inputs are never invented, covenant breaches never hidden, and every posting account exists in the chart."""
        bad = json.loads(json.dumps(REG))
        i = bad["instruments"]
        i["approve"].append("staff"); i["derivatives"]["effective_band_bp"] = [7000, 13000]
        i["derivatives"]["rule"] = "A hedge exists."; i["investment"]["rule"] = "Probabilities may be estimated."
        i["accounts"]["hedge_reserve"] = "9999"
        found = treasury_register.problems(bad)
        for w in ("an owner or manager approves treasury instruments; staff never set them up", "effectiveness is tested in the 80 to 125 per cent band",
                  "a hedge needs a validated policy", "credit loss inputs are never invented and breaches are never hidden", "account hedge_reserve 9999 is in the chart"):
            self.assertIn(w, found)

    def test_every_word_of_the_treasury_pages_exists(self):
        words = {**OFFICE, **WORK}
        view = open(os.path.join(SRC, "trsview.ts"), encoding="utf-8").read()
        same = dict(re.findall(r'^\s+(ts_[a-z0-9_]+): "([a-z0-9_]+)",$', view, re.M))
        used = set(re.findall(r'"(ts_[a-z0-9_]+)"', view + open(os.path.join(SRC, "trslive.ts"), encoding="utf-8").read()))
        used |= {f"ts_rule_{p}" for p in TS_PAGES}
        for k in sorted(used):
            self.assertIn(same.get(k, k), words, k)
        for p in TS_PAGES:
            self.assertIn(f"of_page_{p}", words)

    def test_the_treasury_engine_brings_in_no_other_engine(self):
        self.assertFalse(imports("trslive.ts") & {"acclive", "glreport", "glbank", "paylive", "workforcelive", "invlive", "aplive", "colive", "cashlive"})
        self.assertIn("treasury.generated", imports("trslive.ts"))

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
