"""LynkCRM's territories, quotas and forecast (enterprise build step 9, v0.201.0): catalog/forecast.v1.json is sound, its TypeScript
copy is current, every word of the pages exists, the rules that keep the forecast honest are written down (overlays never count
twice, a model goes live only on its simulation and only by someone who did not prepare it, quotas are rounded once, every figure
adds up exactly, an override keeps what it replaced, a snapshot works out to the same figures and fingerprint, no currency is
converted by guess), and the engine never brings in another service's engine as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import forecast_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "forecast.v1.json"), encoding="utf-8"))
CRM = json.load(open(os.path.join(ROOT, "catalog", "crm.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("crm_territories", "crm_quotas", "crm_forecast", "stat_forecast", "hr_quotas")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class ForecastRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(forecast_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "forecast_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_stage_has_a_category(self):
        self.assertEqual(set(REG["forecast"]["by_stage"]), set(CRM["pipelines"]["stages"]))

    def test_staff_never_approve(self):
        for k in ("models", "reassign", "quotas"):
            self.assertNotIn("staff", REG[k]["approve"])
        self.assertNotIn("approve", REG["roles"]["staff"])
        self.assertNotIn("override", REG["roles"]["staff"])

    def test_every_word_of_the_pages_exists(self):
        text = open(os.path.join(SRC, "forecastview.ts"), encoding="utf-8").read() + open(os.path.join(SRC, "forecastlive.ts"), encoding="utf-8").read()
        same = dict(re.findall(r'(fc_[a-z0-9_]+): "([a-z]+_[a-z0-9_]+)"', text))
        text += open(os.path.join(SRC, "terrmap.ts"), encoding="utf-8").read()
        for k in set(re.findall(r'"(fcm?_[a-z0-9_]+)"', text)) - set(same):
            self.assertIn(k, OFFICE, k)
        for k, v in same.items():
            self.assertNotIn(k, OFFICE, f"{k} reuses {v}, so it is never written twice")
            self.assertIn(v, {**OFFICE, **WORK}, v)
        families = {"fc_kind_": REG["territories"]["kinds"], "fc_ms_": REG["models"]["states"], "fc_reason_": REG["reassign"]["reasons"], "fc_sc_": REG["quotas"]["scenarios"],
                    "fc_ps_": REG["quotas"]["states"], "fc_cat_": REG["forecast"]["categories"], "fc_mv_": ["waiting", "approved", "refused"], "fc_src_": REG["rates"]["sources"]}
        for p, vals in families.items():
            for v in vals:
                self.assertTrue(p + v in OFFICE or p + v in same, p + v)
        for page in PAGES:
            self.assertTrue(f"of_page_{page}" in OFFICE or f"wk_page_{page}" in WORK, page)
            self.assertIn(f"fc_rule_{page}", OFFICE)
        self.assertIn("wk_quotas_in_crm", WORK)

    def test_the_engine_is_standalone(self):
        self.assertFalse(imports("forecastlive.ts") - {"forecast.generated", "books", "sha256", "glcore"}, "the engine brings in only its register, whole-number arithmetic, LynkAcc's exact currency conversion and sha256")
        self.assertFalse(imports("forecastview.ts") & {"comlive", "workforcelive", "acclive"}, "LynkHR and the commission engine are handed in")


if __name__ == "__main__":
    unittest.main()
