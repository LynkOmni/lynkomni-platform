"""Items and warehouses (enterprise build step 4b, v0.176.0): catalog/stock.v1.json is sound, its TypeScript copy is current,
and every screen word of the warehouse pages exists in English."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import stock_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "stock.v1.json"), encoding="utf-8"))
EN = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
CHART = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v6.json"), encoding="utf-8"))


def walk(v):
    if isinstance(v, dict):
        for x in v.values():
            yield from walk(x)
    elif isinstance(v, list):
        for x in v:
            yield from walk(x)
    else:
        yield v


class StockRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(stock_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "stock_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_accounts_exist_in_the_chart(self):
        codes = json.dumps(CHART)
        for code in (REG["transfers"]["account"], REG["counts"]["account"], "1200"):
            self.assertIn(f'"{code}"', codes)

    def test_negative_stock_is_refused_by_default_and_the_counter_never_waits(self):
        self.assertEqual(REG["negative"]["default"], "refuse")
        self.assertIn("never blocked", REG["negative"]["rule"])

    def test_every_word_exists(self):
        for u in REG["units"]["base"]:
            self.assertIn(f"wh_u_{u}", EN)
        for k in REG["tracking"]["kinds"]:
            self.assertIn(f"wh_t_{k}", EN)
        for k in REG["costing"]["methods"]:
            self.assertIn(f"wh_c_{k}", EN)
        for k in REG["negative"]["policies"]:
            self.assertIn(f"wh_n_{k}", EN)
        for k in REG["warehouses"]["kinds"]:
            self.assertIn(f"wh_k_{k}", EN)
        for k in REG["transfers"]["states"]:
            self.assertIn(f"wh_tr_{k}", EN)
        for k in REG["counts"]["states"]:
            self.assertIn(f"wh_cn_{k}", EN)
        for k in REG["write_offs"]["reasons"]:
            self.assertIn(f"wh_r_{k}", EN)
        for a in ("1210", "5010"):
            self.assertIn(f"of_acct_{a}", EN)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
