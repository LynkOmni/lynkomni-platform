"""The deal room (enterprise step 11, COL-001): email and calendar are off until approved, and only a person's own consent opens them."""
import json
import os
import re
import unittest
from pathlib import Path

from core import regions
from services.mail_calendar_partners import SandboxMailCalendar

ROOT = Path(__file__).resolve().parents[1]
load = lambda *p: json.loads(ROOT.joinpath(*p).read_text(encoding="utf-8"))
ROOM = load("catalog", "crm.v1.json")["deal_room"]


class DealRoom(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)          # these checks are about real users, never the sandbox

    def test_off_everywhere_until_a_provider_is_approved(self):
        countries = load("contract", "countries.v1.json")
        codes = [c["code"] if isinstance(c, dict) else c for c in (countries.get("countries") or countries)]
        self.assertGreater(len(codes), 100)
        for code in codes:
            with self.subTest(country=code):
                self.assertFalse(regions.enabled(code, "mail_calendar"))

    def test_the_ledger_names_the_partner_and_that_nobody_pays(self):
        item = next(i for i in load("providers", "registry.v1.json")["items"] if i["id"] == "mail_calendar")
        self.assertEqual((item["who_pays"], ROOM["partner"]), ("none", "mail_calendar"))

    def test_both_messages_are_registered_and_carry_no_words(self):
        kinds = {k["id"]: k for k in load("catalog", "messages.v1.json")["kinds"]}
        for m in ROOM["messages"].values():
            self.assertIn(m, kinds)
        self.assertEqual(kinds["deal_mention"]["lock_screen"], "neutral")
        event = next(v for v in [load("merchant", "events.v1.json")] + list(load("merchant", "events.v1.json").values()) if isinstance(v, dict) and "DealMentioned" in v)["DealMentioned"]
        self.assertEqual(event["payload"], ["deal", "note", "mentioned"])

    def test_the_sandbox_never_claims_consent_and_never_hands_over_a_message(self):
        door = SandboxMailCalendar()
        self.assertEqual(door.ask("r1", "email")["state"], "pending")
        self.assertFalse(door.ask("", "email")["ok"])
        self.assertFalse(door.ask("r1", "contacts")["ok"])
        door.sample["ref"] = [{"uid": "a", "seq": 0, "subject": "Old", "at": "2027-01-01T09:00Z", "people": []},
                              {"uid": "b", "seq": 0, "subject": "New", "at": "2027-01-12T09:00Z", "people": [], "body": "secret words", "attachments": ["x"]}]
        got = door.items("ref", "email", "2027-01-11")
        self.assertEqual([x["uid"] for x in got], ["b"])
        self.assertNotIn("body", got[0]); self.assertNotIn("attachments", got[0])
        self.assertEqual(door.items("someone-else", "email", "2027-01-01"), [])

    def test_every_line_on_a_customers_timeline_has_words(self):
        engines = "".join((ROOT / "ts" / "src" / f).read_text(encoding="utf-8") for f in ("deallive.ts", "leadlive.ts"))
        kinds = {f"deal_{k}" for k in re.findall(r'this\.step\(d, who, "([a-z_]+)"', engines)} | set(re.findall(r'crm\.record\([^,]+, "([a-z_]+)"', engines)) | {"deal_slipped", "deal_close", "deal_meeting", "deal_email"}
        lines = re.search(r"const DEAL_LINE[^=]*= \{(.*?)\};", (ROOT / "ts" / "src" / "crmview.ts").read_text(encoding="utf-8"), re.S).group(1)
        self.assertEqual(sorted(k for k in kinds if f"{k}: [" not in lines), [])


if __name__ == "__main__":
    unittest.main()
