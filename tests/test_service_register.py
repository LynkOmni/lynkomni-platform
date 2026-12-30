"""LynkCRM's service desk and LynkChat's inbox (enterprise step 7a, v0.189.0, Johnny's CRM-08): catalog/service.v1.json is
sound, its TypeScript copy is current, every word of the service pages exists in the office words, the rules are written down
(business minutes only, pauses while waiting, notes never reach the customer, routing never reads a customer's value, nobody
approves or reviews their own work, results hidden below 5, a visit is accepted only by the cloud), and the engines stand alone:
the service desk takes LynkChat's inbox handed in and never brings in a money engine."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import service_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "service.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("crm_inbox", "crm_service", "crm_knowledge", "crm_portal", "crm_quality", "crm_visits")


def imports(name, with_types=False):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if with_types or not m.group(1)}


class ServiceRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(service_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "service_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertIn("only business minutes", REG["sla"]["rule"])
        self.assertIn("waiting on the customer", REG["sla"]["rule"])
        self.assertIn("a note does not count", REG["sla"]["rule"])
        self.assertIn("never reads a customer's value", REG["routing"]["rule"])
        self.assertIn("seen only by the organisation's people", REG["inbox"]["rule"])
        self.assertIn("other than its author", REG["knowledge"]["rule"])
        self.assertIn("never reviews their own conversation", REG["qa"]["rule"])
        self.assertIn("hidden below min_answers", REG["csat"]["rule"])
        self.assertEqual(REG["csat"]["min_answers"], 5)
        self.assertIn("the cloud alone accepts it", REG["visits"]["rule"])
        self.assertIn("nothing is ever de-escalated by itself", REG["escalation"]["rule"])

    def test_channels_are_channel_neutral(self):
        self.assertNotIn("whatsapp", json.dumps(REG).lower())

    def test_every_word_exists(self):
        for p in PAGES:
            self.assertIn(f"of_page_{p}", OFFICE)
        for f in ("serviceview.ts", "ccview.ts", "caview.ts"):
            text = open(os.path.join(SRC, f), encoding="utf-8").read()
            for k in set(re.findall(r'"((?:sd|cc|ca)_[a-z0-9_]+)"', text)):
                self.assertIn(k, OFFICE, k)
        for p in ("cht_board", "cht_inbox", "cht_people", "cht_queues", "cht_levels", "cht_later", "cht_assistant"):
            self.assertIn(f"of_page_{p}", OFFICE)
        same = {"asked_person": "ca_f_person", "not_helped": "ca_col_not_helped", "person_topic": "ca_f_topics"}
        for r in REG["answers_first"]["reasons"]:
            self.assertIn(same.get(r, f"ca_r_{r}"), OFFICE, r)
        for fam, items in (("cc_state_", REG["contact_centre"]["conversation_states"]), ("cc_status_", REG["contact_centre"]["statuses"]), ("cc_role_", ["agent", "lead", "observer"]),
                           ("cc_metric_", REG["contact_centre"]["metrics"]), ("cc_mode_", REG["contact_centre"]["assignment"])):
            for i in items:
                self.assertIn(fam + i, OFFICE, fam + i)

    def test_engines_stand_alone(self):
        money = {"acclive", "invlive", "revlive", "portlive", "saleslive", "aplive", "paylive", "comlive", "successlive", "crmlive"}
        self.assertFalse(imports("servicelive.ts") & (money | {"inboxlive"}), "the inbox is handed in, never brought in")
        self.assertFalse(imports("inboxlive.ts") & (money | {"servicelive"}))
        # LynkChat works on its own (Beat the leader, standalone first): its engine brings in only its register and the shared calendar
        self.assertEqual(imports("inboxlive.ts", True), {"service.generated", "bizcal", "chat.generated", "chat", "chatdesk", "chatvisit", "chatplain"})   # and LynkChat's own masking of card numbers and codes
        # the shared parts a view may use beside its own engine: the error box and the editable table (v0.209.2, work-faster basics)
        self.assertEqual(imports("ccview.ts"), {"inboxlive", "chatread", "service.generated", "errorbox", "datagrid", "caview", "chatview", "chat.generated",
                         "chatworld.generated", "chatassist", "ccwork", "chatown", "chatdesk", "chatfind", "chatlater", "chatcover", "chatplain", "chatreword", "cover.generated", "chatknown", "chatfiles", "outputs", "placeholder", "chatstyle", "bizcal", "pagemap"})   # LynkChat's own rules, search and later desk; no other product
        # the assistant that answers first (CHT-02) needs LynkChat's inbox, the registers and the shared fingerprint, and no other product
        self.assertEqual(imports("chatassist.ts"), {"inboxlive", "service.generated", "agents.generated", "bizcal", "sha256", "chatplain"})
        self.assertEqual(imports("caview.ts"), {"chatassist", "service.generated", "datagrid", "chatview", "chat.generated"})

    def test_contact_centre_rules(self):
        cc = REG["contact_centre"]
        self.assertIn("no two people ever answer the same message", cc["rule"])
        self.assertIn("never a customer's value", cc["rule"])
        self.assertEqual(set(cc["capacity"]), set(REG["channels"]))
        for m, states in cc["metrics"].items():
            self.assertNotIn("pending", states, m)
            self.assertNotIn("solved", states, m)
        self.assertIn("conversation_service_levels", REG["ownership"]["lynkchat"])


if __name__ == "__main__":
    unittest.main()
