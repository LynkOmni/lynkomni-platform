"""LynkCRM's customer success (enterprise build step 6d, v0.188.0, Johnny's CRM-09): catalog/success.v1.json is sound, its
TypeScript copy is current, every word of the success pages exists in the office and work words, the rules are written down
(health is always explained and never a colour alone; a renewal opens on time and never late; nobody approves what they recorded;
revenue is earned only in LynkAcc and billed only through LynkInv), and the engine works on its own: LynkAcc, LynkInv and LynkProj
are handed in, never brought in as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import success_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "success.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("crm_success", "crm_renewals", "iv_subscriptions", "acc_subscriptions", "pj_onboarding")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class SuccessRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(success_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "success_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertIn("never a colour alone", REG["health"]["rule"])
        self.assertIn("never earlier", REG["renewal"]["rule"])
        self.assertEqual(REG["renewal"]["lead_days"], 90)
        self.assertIn("Nobody approves what they recorded", REG["approval"]["rule"])
        self.assertIn("only in LynkAcc", REG["rule"])
        self.assertIn("only through LynkInv", REG["rule"])
        self.assertNotIn("sales", REG["approval"]["approve_outcome"])

    def test_every_word_exists(self):
        for p in PAGES:
            self.assertIn(f"cs_page_{p}", OFFICE)
            self.assertIn(f"cs_rule_{p}", OFFICE)
        for p in PAGES[:4]:
            self.assertIn(f"of_page_{p}", OFFICE)
        self.assertIn("wk_page_pj_onboarding", WORK)
        for r in REG["roles"]:
            if r != "owner":
                self.assertIn(f"cs_role_{r}", OFFICE)
        for f in REG["health"]["factors"]:
            self.assertIn(f"cs_factor_{f}", OFFICE)
            self.assertIn(f"cs_reason_{f}", OFFICE)
        for o in REG["renewal"]["outcomes"]:
            self.assertIn(f"cs_out_{o}", OFFICE)
        for s in REG["onboarding"]["template"]:
            self.assertIn(f"cs_step_{s['id']}", OFFICE)
        for s in REG["expansion"]["states"]:
            self.assertIn(f"cs_es_{s}", OFFICE)
        for s in REG["success_plan"]["states"]:
            self.assertIn(f"cs_goal_{s}", OFFICE)
        for rag in ("green", "amber", "red"):
            self.assertIn(f"cs_rag_{rag}", OFFICE)
        for f in ("successlive.ts", "successview.ts"):
            text = open(os.path.join(SRC, f), encoding="utf-8").read()
            for k in set(re.findall(r'"(cs_[a-z_]+)"', text)) - {"cs_manager"}:
                self.assertIn(k, OFFICE, k)

    def test_engine_brings_in_no_other_engine(self):
        self.assertFalse(imports("successlive.ts") & {"acclive", "invlive", "revlive", "portlive", "crmlive", "saleslive"})


if __name__ == "__main__":
    unittest.main()
