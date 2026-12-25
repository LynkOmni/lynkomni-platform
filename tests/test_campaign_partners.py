"""LynkGrow's live channels (enterprise step 11, GRW-03): off until signed, one message once, and only a signed notice counts."""
import json
import os
import unittest
from pathlib import Path

from core import regions
from services.campaign_partners import NOTICE_MAX_AGE_S, RULES, SandboxCampaignSender

ROOT = Path(__file__).resolve().parents[1]
load = lambda *p: json.loads(ROOT.joinpath(*p).read_text(encoding="utf-8"))


class CampaignPartners(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)          # these checks are about real users, never the sandbox

    def test_off_everywhere_until_a_partner_is_signed_and_the_business_pays(self):
        countries = load("contract", "countries.v1.json")
        codes = [c["code"] if isinstance(c, dict) else c for c in (countries.get("countries") or countries)]
        self.assertGreater(len(codes), 100)
        items = {i["id"]: i for i in load("providers", "registry.v1.json")["items"]}
        for slot in filter(None, RULES["channels"].values()):
            self.assertEqual(items[slot]["who_pays"], "user")
            for code in codes:
                with self.subTest(slot=slot, country=code):
                    self.assertFalse(regions.enabled(code, slot))

    def test_a_number_is_held_once_and_nothing_goes_without_a_way_to_stop(self):
        s = SandboxCampaignSender()
        self.assertEqual(s.send("M1", "email", "a@sample.example", "Hi", "https://stop.example")["answer"], "accepted")
        s.send("M1", "email", "a@sample.example", "Hi", "https://stop.example")
        self.assertEqual(len(s.held), 1)
        self.assertEqual(s.send("M2", "text", "+250780000001", "Hi", "")["reason"], "no_way_to_stop")
        self.assertEqual(s.send("M3", "in_app", "x", "Hi", "x")["reason"], "channel")
        s.answers = ["unknown", "later"]
        self.assertEqual(s.send("M4", "email", "b@sample.example", "Hi", "x")["answer"], "unknown")
        self.assertTrue(s.has("M4"))
        s.send("M5", "email", "c@sample.example", "Hi", "x")
        self.assertFalse(s.has("M5"))
        self.assertNotIn("sample.example", json.dumps(s.held))          # no address is kept

    def test_only_a_fresh_signed_notice_about_a_known_message_counts(self):
        s = SandboxCampaignSender()
        s.send("M1", "email", "a@sample.example", "Hi", "x")
        body = json.dumps({"id": "n1", "number": "M1", "kind": "delivered", "to": "a@sample.example"}).encode()
        sig = s.sign(body, 1000)
        self.assertEqual(s.notice(body, sig, 1000, 1000 + NOTICE_MAX_AGE_S), {"id": "n1", "number": "M1", "kind": "delivered"})
        self.assertIsNone(s.notice(body, sig, 1000, 1001 + NOTICE_MAX_AGE_S))
        self.assertIsNone(s.notice(body, "0" * 64, 1000, 1000))
        self.assertIsNone(s.notice(body.replace(b"M1", b"M9"), sig, 1000, 1000))
        for bad in ({"id": "n2", "number": "M9", "kind": "delivered"}, {"id": "n2", "number": "M1", "kind": "read_aloud"}, {"number": "M1", "kind": "delivered"}):
            b = json.dumps(bad).encode()
            self.assertIsNone(s.notice(b, s.sign(b, 1000), 1000, 1000))


if __name__ == "__main__":
    unittest.main()
