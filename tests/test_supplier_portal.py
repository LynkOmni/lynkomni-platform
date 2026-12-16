"""LynkStock's supplier portal (enterprise step 7, v0.192.0, Johnny's STK-01B): the portal block of catalog/sourcing.v1.json
is sound, every su_ word the supplier's page uses and every sa_ word of the business's pages exist in English, the page
lives at account.lynkomni.com/buyers (ts/test/supsample.test.ts keeps the sample current)."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(ROOT, "catalog", "sourcing.v1.json"), encoding="utf-8"))
PORTAL = json.load(open(os.path.join(ROOT, "web", "portal", "strings.en.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
ADDR = json.load(open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8"))


def src(name):
    return open(os.path.join(ROOT, "ts", "src", name), encoding="utf-8").read()


class SupplierPortal(unittest.TestCase):
    def test_roles(self):
        p = REG["portal"]
        self.assertEqual(set(p["roles"]), {"supplier_admin", "bidder", "viewer"})
        self.assertIn("people", p["roles"]["supplier_admin"])
        self.assertEqual(p["roles"]["viewer"], ["view"])
        self.assertTrue(set(p["staff_roles"]) <= {"owner", "manager"})
        self.assertTrue(1 <= p["invite_days"] <= 30)

    def test_owned_by_lynkstock(self):
        own = REG["ownership"]["lynkstock"]
        for k in ("portal_people", "portal_submissions", "release_confirmations", "portal_log"):
            self.assertIn(k, own)

    def test_words_exist(self):
        for f, words in (("supplierpage.ts", PORTAL), ("supplierview.ts", {**OFFICE, **PORTAL})):
            keys = set(re.findall(r"[\"'`]((?:su|sa)_[a-z0-9_]+)[\"'`]", src(f)))
            missing = sorted(k for k in keys if k not in words)
            self.assertEqual(missing, [], f)

    def test_address(self):
        self.assertIn("/buyers", ADDR["account_paths"])

    def test_engine_never_reads_money_engines(self):
        s = src("supportal.ts")
        for m in ("acclive", "invlive", "aplive", "saleslive"):
            self.assertNotIn(m, s)
