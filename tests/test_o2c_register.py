"""Order to cash (enterprise build step 3, v0.160.0): catalog/o2c.v1.json is sound, its TypeScript copy is current, and every
screen word of the order-to-cash pages exists in English."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import o2c_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "o2c.v1.json"), encoding="utf-8"))
EN = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))


class O2CRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(o2c_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "o2c_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_asker_never_approves_and_small_discounts_need_none(self):
        lv = REG["discounts"]["levels"]
        self.assertEqual(lv[0]["approvals"], 0)
        self.assertGreaterEqual(lv[-1]["approvals"], 2, "the deepest discounts need two different people")

    def test_every_state_reason_and_tax_kind_has_its_words(self):
        for s in REG["quote"]["states"]:
            self.assertIn(f"so_q_{s}", EN)
        for s in REG["order"]["states"]:
            self.assertIn(f"so_o_{s}", EN)
        for s in REG["returns"]["reasons"]:
            self.assertIn(f"so_ret_{s}", EN)
        for k in REG["tax"]["kinds"]:
            self.assertIn(f"tx_k_{k}", EN)

    def test_no_floats_in_the_register(self):
        def walk(x):
            if isinstance(x, float):
                self.fail(f"a float in the register: {x}")
            if isinstance(x, dict):
                for v in x.values():
                    walk(v)
            if isinstance(x, list):
                for v in x:
                    walk(v)
        walk(REG)


if __name__ == "__main__":
    unittest.main()
