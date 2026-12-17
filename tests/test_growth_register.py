"""LynkGrow's brand kits, landing pages, forms and account programmes (enterprise step 8, v0.199.0, Johnny's GRW-01):
catalog/growth.v1.json is sound, its TypeScript copy is current, the rules are written down (versions approved by someone other than
their maker and never changed, consent never pre-ticked or required and recorded with its wording, email only once confirmed, a
programme never contacting anyone), every word of the pages exists in English, and the engine works on its own: LynkGrow's campaigns
and LynkCRM's deals are handed in as doors, never brought in as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import growth_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "growth.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class GrowthRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(growth_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "growth_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertFalse(REG["forms"]["pre_ticked"])
        self.assertFalse(REG["forms"]["consent_required"])
        self.assertIn("email", REG["forms"]["double_opt_in"])
        self.assertEqual(REG["moves"]["approved"], ["retired"], "an approved version never goes back to a draft")
        self.assertGreaterEqual(REG["brand"]["min_contrast_x100"], 450)
        self.assertEqual(REG["abm"]["stages"][-1], "opportunity")

    def test_engine_stands_alone(self):
        self.assertEqual(imports("growthlive.ts"), {"growth.generated", "enterprise.generated", "sha256"})
        self.assertEqual(imports("growthview.ts") - {"growth.generated", "growthlive", "datagrid", "errorbox", "hints"}, set())

    def test_every_word_exists(self):
        text = open(os.path.join(SRC, "growthview.ts"), encoding="utf-8").read()
        used = set(re.findall(r'"((?:gw)_[a-z0-9_]+)"', text))
        self.assertEqual(sorted(k for k in used if k not in OFFICE), [])
        why = re.search(r"GW_WHY = new Set\(\[(.*?)\]\)", text, re.S).group(1)
        for w in re.findall(r'"([a-z_]+)"', why):
            self.assertIn("gw_why_" + w, OFFICE)
        for prefix, values in (("gw_fld_", REG["forms"]["fields"]), ("gw_consent_", REG["forms"]["consent_channels"]), ("gw_colour_", REG["brand"]["colour_roles"]),
                               ("gw_stage_", REG["abm"]["stages"]), ("gw_role_", REG["abm"]["roles"]), ("gw_cs_", ["given", "pending", "withdrawn"])):
            for v in values:
                self.assertIn(prefix + v, OFFICE)
        for f in REG["forms"]["fields"]:
            if f not in ("email", "phone", "country"):
                self.assertIn("gw_hint_fld_" + f, OFFICE, "word hints; email, phone and country show their format")
        for p in ("gr_brand", "gr_pages", "gr_forms", "gr_abm", "crm_abm"):
            self.assertIn("of_page_" + p, OFFICE)
            self.assertIn("gw_rule_" + p, OFFICE)


if __name__ == "__main__":
    unittest.main()
