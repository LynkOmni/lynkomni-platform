"""LynkCRM's partner channel (enterprise build step 9, v0.202.0, Johnny's CRM-06): catalog/partners.v1.json is sound, its TypeScript
copy is current, chart of accounts v13 keeps v12 and adds exactly the two partner fee accounts, every word of the pages exists, the
rules that keep the channel honest are written down (a partner is approved only by someone who did not ask, a conflict is never
approved by itself, nobody decides their own registration, deal protection is honoured, fees are rounded once and earned once and
never converted by guess, a statement is approved by someone who did not prepare it, posted once and paid only on the partner's
confirmation, a partner's people see only their own records), and the engine never brings in another service's engine as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import partners_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "partners.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
V12 = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v12.json"), encoding="utf-8"))
V13 = json.load(open(os.path.join(ROOT, "contract", "chart-of-accounts.v13.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("crm_partners", "crm_registrations", "crm_partner_fees", "crm_partner_portal", "acc_partner_fees", "crm_partner_leads", "crm_partner_funds", "crm_partner_community")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class PartnersRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(partners_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "partners_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_chart_v13_keeps_v12_and_adds_the_partner_accounts(self):
        added = set(V13["accounts"]) - set(V12["accounts"])
        self.assertEqual(added, {"2460", "6370"})
        for code, acc in V12["accounts"].items():
            self.assertEqual(V13["accounts"][code], acc, code)
        self.assertEqual(V13["postings"], V12["postings"])
        self.assertEqual(V13["accounts"]["2460"]["type"], "liability")
        self.assertEqual(V13["accounts"]["6370"]["type"], "expense")
        for code in added:
            self.assertIn(f"of_acct_{code}", OFFICE)

    def test_staff_never_decide(self):
        for roles in (REG["onboarding"]["approve"], REG["registration"]["decide"], REG["fees"]["approve"], REG["tiers"]["set"]):
            self.assertNotIn("staff", roles)
        self.assertNotIn("decide", REG["roles"]["staff"])
        for rights in REG["portal"]["roles"].values():
            self.assertFalse({"decide", "approve"} & set(rights), "a partner's people never decide")

    def test_every_word_of_the_pages_exists(self):
        text = open(os.path.join(SRC, "partnerview.ts"), encoding="utf-8").read() + open(os.path.join(SRC, "partnerlive.ts"), encoding="utf-8").read()
        same = dict(re.findall(r'(pt_[a-z0-9_]+): "([a-z]+_[a-z0-9_]+)"', text))
        for k in set(re.findall(r'"(pt_[a-z0-9_]+)"', text)) - set(same):
            self.assertIn(k, OFFICE, k)
        for k, v in same.items():
            self.assertNotIn(k, OFFICE, f"{k} reuses {v}, so it is never written twice")
            self.assertIn(v, {**OFFICE, **WORK}, v)
        families = {"pt_kind_": REG["kinds"], "pt_st_": REG["states"], "pt_tier_": REG["tiers"]["order"], "pt_step_": REG["onboarding"]["steps"], "pt_rs_": REG["registration"]["states"],
                    "pt_out_": REG["registration"]["outcomes"], "pt_reason_": REG["registration"]["reject_reasons"], "pt_role_": list(REG["portal"]["roles"]), "pt_fs_": REG["fees"]["states"],
                    "pt_ps_": ["waiting", "invited", "active", "removed"], "pt_s_ref_": REG["onboarding"]["steps"],
                    "pt_ls_": REG["leads"]["states"], "pt_dr_": REG["leads"]["decline_reasons"], "pt_cs_": REG["funds"]["claim_states"], "pt_pk_": REG["funds"]["proof_kinds"],
                    "pt_pkind_": REG["community"]["kinds"], "pt_pst_": REG["community"]["states"], "pt_rr_": REG["community"]["remove_reasons"], "pt_aud_": REG["community"]["audience"]}
        for p, vals in families.items():
            for v in vals:
                self.assertTrue(p + v in OFFICE or p + v in same, p + v)
        for page in PAGES:
            self.assertIn(f"of_page_{page}", OFFICE)
            self.assertIn(f"pt_rule_{page}", OFFICE)

    def test_the_engine_is_standalone(self):
        self.assertFalse(imports("partnerlive.ts") - {"partners.generated", "books", "crm"}, "the engine brings in only its register, whole-number arithmetic and LynkCRM's rules")
        self.assertFalse(imports("partnerview.ts") & {"acclive", "crmlive", "deallive"}, "LynkCRM's records and LynkAcc are handed in")


if __name__ == "__main__":
    unittest.main()
