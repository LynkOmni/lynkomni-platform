"""Sourcing (enterprise build step 4c, v0.177.0): catalog/sourcing.v1.json is sound, its TypeScript copy is current, every screen
word of the sourcing pages exists in English, and the screening partner is in the provider ledger."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import sourcing_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "sourcing.v1.json"), encoding="utf-8"))
EN = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
LEDGER = json.load(open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8"))


def walk(v):
    if isinstance(v, dict):
        for x in v.values():
            yield from walk(x)
    elif isinstance(v, list):
        for x in v:
            yield from walk(x)
    else:
        yield v


class SourcingRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(sourcing_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "sourcing_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_bids_are_sealed_and_decisions_take_two_people(self):
        self.assertIn("Bids are sealed", REG["events"]["rule"])
        self.assertIn("two different people", REG["events"]["rule"])
        self.assertIn("did not recommend", REG["award"]["rule"])
        self.assertIn("did not register", REG["registration"]["rule"])
        self.assertIn("never an accusation", REG["registration"]["rule"])

    def test_screening_partner_is_in_the_ledger_and_off_until_signed(self):
        item = next(i for i in LEDGER["items"] if i["id"] == REG["screening"]["partner"])
        self.assertEqual(item["who_pays"], "user")
        self.assertIn(item["status"], ("sandbox", "planned"))
        from unittest import mock
        from core import regions
        self.assertIn("supplier_screening", regions.SERVICES)
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("LYNK_MODE", None)                                     # outside the developer sandbox
            self.assertFalse(regions.enabled("GB", "supplier_screening"), "off until a screening partner is signed there")

    def test_every_word_exists(self):
        for k in REG["registration"]["checks"]:
            self.assertIn(f"sc_ck_{k}", EN)
        for k in REG["certificates"]["kinds"]:
            self.assertIn(f"sc_cert_{k}", EN)
        for k in REG["events"]["kinds"]:
            self.assertIn(f"sc_k_{k}", EN)
        for k in REG["events"]["states"]:
            self.assertIn(f"sc_e_{k}", EN)
        for k in REG["agreements"]["kinds"]:
            self.assertIn(f"sc_a_{k}", EN)
        for k in ("pending", "approved", "revalidate", "certificate_expired", "review", "rejected"):
            self.assertIn(f"sc_st_{k}", EN)
        for p in ("st_registration", "st_sourcing", "st_agreements", "st_spend"):
            self.assertIn(f"of_page_{p}", EN)

    def test_no_floats_in_the_register(self):
        self.assertFalse([v for v in walk(REG) if isinstance(v, float)])


if __name__ == "__main__":
    unittest.main()
