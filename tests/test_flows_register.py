"""LynkFlow's automation builder (enterprise step 7, v0.197.0, Johnny's FLW-01): catalog/flows.v1.json is sound, its TypeScript
copy is current, the rules are written down (approval by someone other than the builder, money approved by a different person
again, published versions never change, runs once per event and steps once per key, loops, depth and fan-out stop for a person,
dead letters retried or discarded with a reason), every word of the automation pages exists in English, and the engine works on
its own: LynkCRM and LynkAcc are handed in as doors, never brought in as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import flows_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "flows.v1.json"), encoding="utf-8"))
ENT = json.load(open(os.path.join(ROOT, "catalog", "enterprise.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class FlowsRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(flows_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "flows_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertEqual(set(REG["roles"]), set(ENT["roles"]["base"]))
        self.assertEqual(REG["states"][0], "draft")
        self.assertNotIn("draft", REG["moves"]["published"])          # a published version never goes back to a draft
        self.assertEqual(REG["limits"]["max_depth"], 3)
        self.assertGreater(REG["limits"]["fan_out_max"], 0)
        waits = REG["retry"]["waits_minutes"]
        self.assertEqual(waits, sorted(waits))
        self.assertTrue(set(REG["lasting"]) >= {"rights", "accounting", "consent"})
        money = [k for k, s in REG["steps"].items() if s.get("money")]
        self.assertEqual(sorted(money), ["draft_bill", "draft_journal"])   # money steps only ever write drafts
        for phrase in ("approved by someone other than its builder", "never changes", "never past their rights", "once per event",
                       "never does anything twice", "comes back to itself", "waits for a person", "discards with a reason"):
            self.assertIn(phrase, REG["rule"])

    def test_engine_stands_alone(self):
        self.assertEqual(imports("flowlive.ts"), {"flows.generated", "enterprise.generated", "sha256"})
        self.assertEqual(imports("flowview.ts") - {"flows.generated", "flowlive", "errorbox", "datagrid", "codefield"}, set())

    def test_every_word_exists(self):
        text = open(os.path.join(SRC, "flowview.ts"), encoding="utf-8").read()
        used = set(re.findall(r'"((?:fw|of|acl|sd)_[a-z0-9_]+)"', text))
        pages = {"fw_flows", "fw_builder", "fw_runs", "fw_tests", "fw_dead", "fw_log", "fw_recipes"}
        self.assertEqual(sorted(k for k in used if k not in OFFICE and k not in pages), [])
        why = re.search(r"const FW_WHY = new Set\(\[([^\]]*)\]", text).group(1)
        for prefix, values in (("fw_role_", REG["roles"]), ("fw_state_", REG["states"]), ("fw_trigger_", REG["triggers"]), ("fw_step_", REG["steps"]),
                               ("fw_op_", REG["operators"]), ("fw_log_", REG["audit"]), ("fw_stop_", REG["stop_reasons"]), ("fw_out_", REG["outcomes"]),
                               ("fw_run_", ["running", "waiting", "held", "retrying", "done", "stopped", "dead"]), ("fw_dead_", ["open", "retried", "discarded"]),
                               ("fw_why_", re.findall(r'"([a-z_]+)"', why)), ("fw_often_", REG["schedule"]["every"]),
                               ("fw_change_", REG["record_changes"]["changes"]), ("fw_end_", REG["tests"]["ends"]), ("fw_wd_", [str(d) for d in range(1, 8)])):
            for v in values:
                self.assertIn(prefix + v, OFFICE)
        for p in (*sorted(pages), "crm_flows"):
            self.assertIn("of_page_" + p, OFFICE)
            self.assertIn("fw_new_rule" if p == "fw_recipes" else "fw_rule_" + p, OFFICE)   # the library says what a new automation says


class FlowsCatchUp(unittest.TestCase):
    """Catch-up 3 (FLW-02 to FLW-20): decisions, schedules, sub-automations, saved tests and record changes are written down."""
    def test_new_parts_are_registered(self):
        self.assertTrue({"schedule", "subflow", "record_changed"} <= set(REG["triggers"]))
        self.assertTrue({"branch", "end", "call"} <= set(REG["steps"]))
        self.assertEqual(REG["schedule"]["every"], ["day", "week", "month"])
        self.assertLessEqual(REG["schedule"]["month_days_max"], 28)
        for phrase in ("only ever jump forward", "never made up", "runs as the person of the automation that calls it", "every test passes"):
            self.assertIn(phrase, REG["rule"])

    def test_record_kinds_come_from_the_data_dictionary(self):
        dd = json.load(open(os.path.join(ROOT, "catalog", "data-dictionary.v1.json"), encoding="utf-8"))
        self.assertEqual(flows_register.record_codes(), sorted(x["code"] for x in dd["records"]))


if __name__ == "__main__":
    unittest.main()
