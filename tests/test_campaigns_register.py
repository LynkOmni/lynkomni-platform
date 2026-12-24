"""LynkGrow's campaigns (enterprise step 8, v0.198.0, Johnny's CRM-07): catalog/campaigns.v1.json is sound, its TypeScript copy is
current, the rules are written down (consent per channel with the basis asked, suppressions always win, unsubscribing stops at once,
caps only lowered, a simulation writes and sends nothing, approval by someone other than the builder, attribution only a view),
every word of the campaign pages exists in English, and the engine works on its own: LynkCRM is handed in as doors, never brought
in as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import campaigns_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "campaigns.v1.json"), encoding="utf-8"))
CRM = json.load(open(os.path.join(ROOT, "catalog", "crm.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class CampaignsRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(campaigns_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "campaigns_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertEqual(REG["consent_basis"], "asked")
        self.assertIn("asked", CRM["consent"]["rule"])
        self.assertEqual(REG["suppressions"], REG["skip_reasons"][1:6], "suppressions are checked before consent, in this order")
        self.assertEqual(REG["skip_reasons"][0], "no_consent")
        self.assertEqual(set(REG["journey"]["exit_always"]), {"unsubscribed", "hard_bounce", "complaint", "do_not_contact"})
        self.assertNotIn("live", REG["moves"]["draft"])
        self.assertNotIn("live", REG["moves"]["testing"])
        self.assertEqual(REG["attribution"]["label"], "view")

    def test_engine_stands_alone(self):
        self.assertEqual(imports("growlive.ts"), {"campaigns.generated", "enterprise.generated", "sha256"})
        # the shared parts a view may use beside its own engine: the error box and the editable table (v0.209.2, work-faster basics)
        self.assertEqual(imports("growview.ts") - {"campaigns.generated", "growlive", "growtime", "growsend", "glcore", "errorbox", "datagrid"}, set())
        self.assertEqual(imports("c360.ts"), set(), "Customer 360 brings in no engine as running code")

    def test_every_word_exists(self):
        text = open(os.path.join(SRC, "growview.ts"), encoding="utf-8").read()
        used = set(re.findall(r'"((?:gr|c3)_[a-z0-9_]+)"', text)) - {"gr_campaigns", "gr_journey", "gr_audience", "gr_email", "gr_results", "gr_msg_"}
        self.assertEqual(sorted(k for k in used if k not in OFFICE), [])
        for prefix, values in (("gr_state_", REG["states"]), ("gr_skip_", REG["skip_reasons"]), ("gr_log_", REG["log"]), ("gr_ch_", list(REG["channels"]) + ["all"]),
                               ("gr_ev_", REG["journey"]["events"]), ("gr_step_", REG["journey"]["steps"]), ("gr_model_", REG["attribution"]["models"]),
                               ("gr_dom_", REG["domains"]["states"]), ("gr_kind_", REG["segment"]["kinds"])):
            for v in values:
                self.assertIn(prefix + v, OFFICE)
        for p in ("gr_campaigns", "gr_journey", "gr_audience", "gr_email", "gr_results", "crm_marketing"):
            self.assertIn("of_page_" + p, OFFICE)
            self.assertIn("gr_rule_" + p, OFFICE)
        for a in ("sales", "marketing", "service", "success", "billing", "usage"):
            self.assertIn("c3_area_" + a, OFFICE)


if __name__ == "__main__":
    unittest.main()
