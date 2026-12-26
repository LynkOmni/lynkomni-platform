"""LynkSurvey's global feedback programme (enterprise step 7, v0.194.0, Johnny's SRV-01): catalog/feedback.v1.json is sound, its
TypeScript copy is current, every word of the feedback pages exists in English, the rules are written down (results hidden below
5, anonymous answers carry nobody, approval by someone other than the builder, nothing closes by itself), and the engine works on
its own: LynkCRM's service desk is handed in, never brought in as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import feedback_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "feedback.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class FeedbackRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(feedback_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "feedback_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertEqual(REG["anonymity"]["min_group"], 5)
        self.assertNotIn("contact_ok", REG["survey"]["anonymous_keys"])
        self.assertIn("never by itself", REG["rule"])
        self.assertIn("someone other than its builder", REG["rule"])

    def test_engine_stands_alone(self):
        self.assertEqual(imports("feedlive.ts"), {"feedback.generated", "books"})
        # the shared parts a view may use beside its own engine: the error box, the editable table (v0.209.2, work-faster basics) and the one map (MAP)
        self.assertEqual(imports("feedview.ts") - {"feedback.generated", "feedlive", "feedbench", "asktag.generated", "books", "errorbox", "datagrid", "placebook", "placemap", "mapworld"}, set())

    def test_every_word_exists(self):
        words = {**OFFICE, **WORK}
        text = open(os.path.join(SRC, "feedview.ts"), encoding="utf-8").read()
        used = set(re.findall(r'"((?:fb|of|acl|sd|wf)_[a-z0-9_]+)"', text))
        missing = sorted(k for k in used if k not in words and k not in ("fb_programme", "fb_surveys", "fb_results", "fb_loop", "fb_drivers", "fb_topics", "fb_plans"))   # page ids, not words
        self.assertEqual(missing, [])
        for prefix, values in (("fb_role_", REG["roles"]), ("fb_reason_", REG["survey"]["reasons"]), ("fb_outcome_", REG["loop"]["outcomes"]), ("fb_loop_", REG["loop"]["states"]),
                               ("fb_state_", REG["survey"]["states"]), ("fb_key_", REG["survey"]["keys"]), ("fb_kind_", REG["units"]["kinds"]), ("fb_kindsv_", REG["kinds"])):
            for v in values:
                self.assertIn(prefix + v, OFFICE)
        for m in ("nps", "csat", "ces"):
            self.assertIn("fb_metric_" + m, OFFICE)
        for prefix, values in (("fb_pstate_", REG["plans"]["states"]), ("fb_astate_", REG["plans"]["action_states"]), ("fb_focus_", REG["plans"]["focus"]),
                               ("fb_q_", REG["drivers"]["quadrants"])):
            for v in values:
                self.assertIn(prefix + v, OFFICE)
        for p in ("fb_programme", "fb_surveys", "fb_results", "fb_loop", "fb_drivers", "fb_topics", "fb_plans", "crm_feedback"):
            self.assertIn("of_page_" + p, OFFICE)
            self.assertIn("fb_rule_" + p, OFFICE)


class FeedbackCatchUp(unittest.TestCase):
    """Catch-up 4 (v0.212.0, Johnny's SRV-02 to SRV-19): attributes, key drivers, topics in comments and action plans."""

    def test_rules_are_written_down(self):
        self.assertEqual((REG["attributes"]["min"], REG["attributes"]["max"]), (1, 5))
        self.assertEqual(REG["drivers"]["quadrants"], ["fix_first", "keep", "watch", "less_urgent"])
        self.assertEqual(REG["topics"]["max_topics"], 50)
        self.assertIn("Han", REG["topics"]["no_space_scripts"])
        self.assertIn("owner", REG["plans"]["makers"])
        for words in ("never guessed from", "someone other than", "a view, never proof"):
            self.assertIn(words, REG["rule"])

    def test_pages_are_registered(self):
        pages = open(os.path.join(SRC, "officepages.ts"), encoding="utf-8").read()
        app = json.load(open(os.path.join(ROOT, "catalog", "business-app.v1.json"), encoding="utf-8"))
        text = json.dumps(app)
        for p in ("fb_drivers", "fb_topics", "fb_plans"):
            self.assertIn('"' + p + '"', pages)
            self.assertIn(p, text)

    def test_johnny_tasks_are_recorded(self):
        req = json.load(open(os.path.join(ROOT, "catalog", "requirements.v1.json"), encoding="utf-8"))
        tasks = {t["id"]: t for t in req["tasks"]}
        for n in range(2, 20):
            t = tasks["SRV-%02d" % n]
            self.assertEqual(t["status"], "passed")
            self.assertIn("johnny_srv_more", t["report"])
