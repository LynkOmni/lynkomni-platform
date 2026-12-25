"""LynkCheck's trust page and the list of checked issuers (CHECK UPDATE, blueprint 117.8 and 117.10; services/check_trust_page.py)."""
import json
import os
import unittest

from core import checks as CK
from tests.test_check_cases import Desk
from tests.test_check_codes import D, T0

T, ROOT = CK.REGISTER["trust"], os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Trust(Desk):
    def setUp(self): super().setUp(); self.t = self.p.check_trust_page
    def good(self, step, until, m=None): self.p.check_cases.good[(m or self.m, step)] = {"check": "c", "at": T0, "until": until}

    def test_only_what_passed_is_good_and_was_chosen(self):
        self.good("registry", T0 + 300 * D); self.good("insurance", T0 + 10 * D); self.good("owners", T0 + 300 * D)
        self.assertEqual(self.t.page(self.m, T0)["marks"], [])                                          # nothing shows until the business chooses
        for role, steps, err in (("staff", ["registry"], PermissionError), ("owner", ["owners"], ValueError), ("owner", ["licence"], ValueError)):
            with self.assertRaises(err): self.t.choose(self.m, role, steps, T0)
        self.t.choose(self.m, "manager", ["registry", "insurance"], T0); self.assertEqual([x["what"] for x in self.t.page(self.m, T0)["marks"]], ["registry", "insurance"])
        self.assertEqual([x["what"] for x in self.t.page(self.m, T0 + 10 * D)["marks"]], ["registry"])   # the insurance ended today, so it left the page by itself
        self.assertEqual(set(self.t.page(self.m, T0)["marks"][0]), {"what", "checked", "until"}); self.assertEqual(self.of("CheckTrustChanged")[-1]["shown"], 2)

    def test_an_issuer_needs_its_registry_check_and_two_people(self):
        t, m = self.t, self.m
        with self.assertRaises(ValueError): t.ask(m, "owner", "university", "LODOC-1", T0)                # not checked itself yet
        self.good("registry", T0 + 300 * D)
        with self.assertRaises(ValueError): t.ask(m, "owner", "university", "", T0)
        t.ask(m, "owner", "university", "LODOC-1", T0); self.assertEqual(t.decide("zoe", m, True, now=T0), "asked"); self.assertEqual(t.directory(now=T0), [])
        with self.assertRaises(PermissionError): t.decide("zoe", m, True, now=T0)
        self.assertEqual(t.decide("yan", m, True, now=T0 + D), "listed"); name = self.p.market.shop_name(m)
        self.assertEqual(t.directory(name[:4].upper(), "university", T0 + D), [{"business": name, "kind": "university", "since": T0 + D}]); self.assertEqual(t.directory("zzz", now=T0 + D), []); self.assertEqual(t.directory(kind="school", now=T0 + D), [])
        self.assertNotIn("LODOC", json.dumps([t.page(m, T0 + D), t.directory(now=T0 + D)])); self.assertEqual(t.page(m, T0 + D)["issuer"], {"kind": "university", "since": T0 + D})
        self.assertEqual(t.directory(now=T0 + 300 * D), []); self.assertIsNone(t.page(m, T0 + 300 * D)["issuer"])       # its own check ended: off the list the same day
        t.leave(m, "owner"); self.assertEqual(t.directory(now=T0 + D), [])

    def test_a_no_has_its_reason(self):
        self.good("registry", T0 + 300 * D); self.t.ask(self.m, "owner", "other", "LODOC-1", T0)
        with self.assertRaises(ValueError): self.t.decide("zoe", self.m, False, now=T0)
        self.assertEqual(self.t.decide("zoe", self.m, False, "proof_unclear", T0), "refused"); self.t.ask(self.m, "owner", "other", "LODOC-2", T0 + D)

    def test_the_register(self):
        self.assertFalse(set(T["may_show"]) & set(T["never_show"])); steps = {s["id"] for s in CK.REGISTER["cases"]["steps"] if s["subject"] == "business"}; self.assertEqual(set(T["may_show"]) | set(T["never_show"]), steps)


class Words(unittest.TestCase):
    def test_every_message_about_a_check_has_its_words(self):
        msg = json.load(open(os.path.join(ROOT, "catalog", "messages.v1.json"), encoding="utf-8"))["kinds"]; w = json.load(open(os.path.join(ROOT, "web", "check", "strings.en.json"), encoding="utf-8"))
        kinds = [k["id"] for k in msg if k["id"].startswith("check_")]; self.assertEqual(len(kinds), 12); self.assertEqual([k for k in kinds if f"mm_{k}" not in w], [])


del Desk
if __name__ == "__main__": unittest.main()
