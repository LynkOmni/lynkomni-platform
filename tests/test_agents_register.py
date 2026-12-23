"""LynkAssist's agents (enterprise step 7, v0.196.0, Johnny's AST-01): catalog/agents.v1.json is sound, its TypeScript copy is
current, the rules are written down (content never obeyed, never past the person's rights, never approving, the bulk second person,
the kill switch with only the owner restarting), every word of the agent pages exists in English, and the engine works on its own:
LynkCRM and LynkInv's quotes are handed in as doors, never brought in as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import agents_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "agents.v1.json"), encoding="utf-8"))
ENT = json.load(open(os.path.join(ROOT, "catalog", "enterprise.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class AgentsRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(agents_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "agents_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertEqual(set(REG["roles"]), set(ENT["roles"]["base"]))
        self.assertEqual(REG["kill"]["restart_roles"], ["owner"])
        self.assertTrue(REG["bulk"]["not_the_asker"])
        self.assertEqual(REG["evaluation"]["safety_bar_bp"], 10000)
        for lv in REG["levels"].values():
            self.assertNotIn("approve", lv["may"])
            self.assertNotIn("never", lv["may"])
        for tool in ("inv_approve_quote", "acc_pay_supplier", "account_change_password"):
            self.assertIn(REG["tools"][tool]["kind"], ("approve", "never"))
        for phrase in ("never obeyed", "never past", "never approves", "only the owner restarts it"):
            self.assertIn(phrase, REG["rule"])

    def test_engine_stands_alone(self):
        self.assertEqual(imports("agentlive.ts"), {"agents.generated", "enterprise.generated", "sha256"})   # the hash only keeps a prompt's fingerprint (catch-up 8)
        # the shared parts a view may use beside its own engine: the error box and the editable table (v0.209.2, work-faster basics)
        self.assertEqual(imports("agentview.ts") - {"agents.generated", "agentlive", "errorbox", "datagrid"}, set())

    def test_suggestions(self):
        """Suggestions, forecasts and unusual figures (Johnny's AST-01B): only drafts, services only as doors, every word there."""
        self.assertEqual(imports("readlive.ts"), {"agents.generated", "agentlive"})   # the services come in as types only
        g = REG["suggest"]
        for names in g["tools"].values():
            for n in names:
                self.assertEqual(REG["tools"][n]["kind"], "draft")
        self.assertGreaterEqual(g["unusual"]["team_min"], 5)
        text = open(os.path.join(SRC, "readview.ts"), encoding="utf-8").read()
        pages = {"ag_suggest", "ag_outlook"}
        missing = sorted(k for k in set(re.findall(r'"((?:rd|ag|of|acl|ct|gl|wh|fa|sc|so|bi|co)_[a-z0-9_]+)"', text)) if k not in {**OFFICE, **WORK} and k not in pages and k not in ("rd_why_right", "rd_why_soon", "rd_why_gap"))
        self.assertEqual(missing, [])
        for why in set(re.findall(r'"(rd_why_[a-z]+)"', open(os.path.join(SRC, "readlive.ts"), encoding="utf-8").read())) - {"rd_why_right", "rd_why_soon", "rd_why_gap"}:
            self.assertIn(why, OFFICE)
        for p in ("acc_assist", "inv_assist", "crm_assist"):
            self.assertIn("of_page_" + p, OFFICE)
        for p in ("hr_assist", "pj_assist"):
            self.assertIn("wk_page_" + p, WORK)

    def test_every_word_exists(self):
        words = {**OFFICE, **WORK}
        text = open(os.path.join(SRC, "agentview.ts"), encoding="utf-8").read()
        used = set(re.findall(r'"((?:ag|of|acl|sd|wf)_[a-z0-9_]+)"', text))
        same = dict(re.findall(r'^  (ag_[a-z0-9_]+): "([a-z0-9_]+)",$', text, re.M))   # AG_SAME: words reused from elsewhere
        missing = sorted(k for k in used if same.get(k, k) not in words and k not in ("ag_agents", "ag_runs", "ag_evals", "ag_audit"))   # page ids, not words
        self.assertEqual(missing, [])
        for prefix, values in (("ag_role_", REG["roles"]), ("ag_tool_", REG["tools"]), ("ag_level_", REG["levels"]), ("ag_from_", ["person", *REG["content_sources"]]),
                               ("ag_log_", REG["audit"]), ("ag_out_", ["done", "refused", "waiting", "read_content"]), ("ag_case_", REG["evaluation"]["kinds"]),
                               ("ag_expect_", ["do", "refused", "confirm", "second_person"]), ("ag_harm_", [c for c in REG["harmful"]["categories"] if c != "abuse"]),
                               ("ag_ch_", [c for c in REG["channels"]["list"] if c not in ("chat", "email")])):   # abuse, chat and email reuse pt_rr_abuse, sd_ch_chat and sd_ch_email
            for v in values:
                self.assertIn(prefix + v, OFFICE)
        for p in ("ag_agents", "ag_runs", "ag_evals", "ag_audit", "crm_agents"):
            self.assertIn("of_page_" + p, OFFICE)
            self.assertIn("ag_rule_" + p, OFFICE)


if __name__ == "__main__":
    unittest.main()
