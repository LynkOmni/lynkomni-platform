"""Procure to pay (enterprise build step 4a, v0.175.0): catalog/p2p.v1.json is sound and its TypeScript copy is current."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import p2p_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "p2p.v1.json"), encoding="utf-8"))


class P2PRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(p2p_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "p2p_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
