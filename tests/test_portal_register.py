"""LynkInv's customer portal (enterprise build step 7, v0.191.0, Johnny's ERP-03B): catalog/portal.v1.json is sound, its
TypeScript copy is current, every word of the portal exists (pt_ in web/portal, pa_ in web/office), the rules are written down
(nobody else's records are ever shown; a payment counts only when the provider confirms it; never cash on the portal; a buyer
never sees a draft quote), the buyer's page on the account site carries no engine, and the engine brings in no other service's
engine as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import portal_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "portal.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
PORTAL = json.load(open(os.path.join(ROOT, "web", "portal", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
# words the business pages share with other pages: written once, under the other key (portalview.ts PA_SAME)
_view = open(os.path.join(SRC, "portalview.ts"), encoding="utf-8").read()
SAME = dict(re.findall(r'(pa_[a-z0-9_]+): "([a-z0-9_]+)"', _view[_view.index("const PA_SAME"):_view.index("};", _view.index("const PA_SAME"))]))


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class PortalRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(portal_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "portal_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_rules_are_written_down(self):
        self.assertNotIn("cash", REG["ways"])
        self.assertIn("nobody else's records are ever shown", REG["rule"])
        self.assertIn("counts only when the provider confirms it", REG["rule"])
        self.assertNotIn("draft", REG["quote_states_shown"])
        self.assertEqual(REG["roles"]["viewer"], ["view", "download"])

    def test_breaking_the_register_is_caught(self):
        bad = json.loads(json.dumps(REG))
        bad["ways"] = bad["ways"] + ["cash"]
        bad["quote_states_shown"] = bad["quote_states_shown"] + ["draft"]
        self.assertEqual(len(portal_register.problems(bad)), 2)

    def test_every_word_exists(self):
        for f in ("portallive.ts", "portalbuyer.ts", "portalview.ts"):
            text = open(os.path.join(SRC, f), encoding="utf-8").read()
            for k in set(re.findall(r'"(pt_[a-z0-9_]+)"', text)):
                self.assertIn(k, PORTAL, f"{f}: {k}")
            for k in set(re.findall(r'"(pa_[a-z0-9_]+)"', text)):
                self.assertIn(SAME.get(k, k), OFFICE, f"{f}: {k}")
        for r in REG["roles"]:
            self.assertIn(f"pt_role_{r}", PORTAL)
        for w in REG["ways"]:
            self.assertIn(f"pt_way_{w}", PORTAL)
        for s in REG["dispute_reasons"]:
            self.assertIn(f"pt_reason_{s}", PORTAL)
        for p in ("iv_portal", "iv_portal_buyer", "iv_portal_join", "iv_portal_collect"):
            self.assertIn(f"of_page_{p}", OFFICE)
        # the word families the pages build from the register
        for c in REG["delivery"]["channels"]:
            self.assertIn(SAME.get(f"pa_ch_{c}", f"pa_ch_{c}"), OFFICE, c)
        for k in REG["certificates"]["kinds"]:
            self.assertIn(f"pt_cert_{k}", PORTAL)
        for k in ("autopay_soon", "autopay_sent", "autopay_over_cap", "certificate_ends", "delivery_failed"):
            self.assertIn(f"pt_n_{k}", PORTAL)
        for s in ("asked", "joined", "turned_down", "ended"):
            self.assertIn(SAME.get(f"pa_join_{s}", f"pa_join_{s}"), OFFICE)
        for w in ("domains", "ask_join", "decide_join", "sign_in", "company_sign_in", "autopay", "autopay_stop", "remittance", "remittance_used", "certificate"):
            self.assertIn(f"pa_did_{w}", OFFICE)
        for v in SAME.values():
            self.assertIn(v, OFFICE)

    def test_new_parts_follow_the_rules(self):
        self.assertNotIn("cash", REG["autopay"]["ways"])
        self.assertEqual(REG["surcharge"]["ways"], ["card"])
        self.assertEqual(REG["surcharge"]["default"], "off")
        self.assertEqual(REG["join"]["role"], "viewer")
        self.assertEqual(REG["autopay"]["automation"], "standing-collection")
        autos = json.load(open(os.path.join(ROOT, "catalog", "automations.v1.json"), encoding="utf-8"))
        a = [x for x in (autos.get("automations") or autos.get("items")) if x["id"] == "standing-collection"][0]
        self.assertTrue(a["standing_instruction"])
        self.assertIn("portallive.ts", a["implemented_by"])
        # the pay step never takes the business's look
        brand = json.load(open(os.path.join(ROOT, "catalog", "branding.v1.json"), encoding="utf-8"))
        self.assertIn("customer_portal", brand["themed_places"])
        self.assertIn("payment", brand["never_themed"])

    def test_engine_brings_in_no_other_engine(self):
        self.assertFalse(imports("portallive.ts") & {"acclive", "saleslive", "crmlive", "revlive", "successlive", "servicelive"})
        self.assertFalse(imports("portalbuyer.ts") & {"portallive", "invlive", "saleslive", "acclive"})


if __name__ == "__main__":
    unittest.main()
