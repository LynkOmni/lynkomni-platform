"""LynkAcc's enterprise posting core (enterprise step 2a, v0.161.0): catalog/gl.v1.json is sound, its TypeScript copy is current,
and every word its pages need exists in English."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import gl_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "gl.v1.json"), encoding="utf-8"))
EN = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))


class GlRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(gl_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "gl_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_a_posted_journal_is_never_edited(self):
        moves = REG["lifecycle"]["moves"]
        self.assertEqual(set(moves["posted"]) & {"draft", "submitted", "approved"}, set())
        self.assertEqual(moves["archived"], [])

    def test_every_listed_value_has_its_words(self):
        for k in REG["dimensions"]["kinds"]:
            self.assertIn(f"gl_dim_{k}", EN)
        for k in REG["ledgers"]["principles"]:
            self.assertIn(f"gl_pr_{k}", EN)
        for k in REG["lifecycle"]["states"]:
            self.assertIn(f"gl_st_{k}", EN)
        for k in REG["master_data"]["kinds"]:
            self.assertIn(f"gl_mk_{k}", EN)
        for k in REG["master_data"]["quality_checks"]:
            self.assertIn(f"gl_q_{k}", EN)
        for k in REG["currency"]["rate_sources"]:
            self.assertIn(f"gl_rs_{k}", EN)
        for k in REG["entity"]["kinds"]:
            self.assertIn(f"gl_ek_{k}", EN)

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
