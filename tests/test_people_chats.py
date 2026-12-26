"""LynkChat for people, the cloud's rule (core/people_chats.py): the shared cases are current, and the register keeps its promises."""
import json
import os
import unittest

from core import people_chats as P
from tools import people_chats_register as R

ROOT = P.ROOT


class PeopleChats(unittest.TestCase):
    def test_the_shared_cases_and_the_device_register_are_current(self):
        with open(os.path.join(ROOT, "contract", "vectors", "people-chats.v1.json"), encoding="utf-8") as f: self.assertEqual(json.load(f)["reach"], R.cases(), "run python3 tools/people_chats_register.py")
        with open(os.path.join(ROOT, "ts", "src", "peoplechats.generated.ts"), encoding="utf-8") as f: self.assertIn(json.dumps(R.device_register(), ensure_ascii=False, separators=(",", ":")), f.read(), "run python3 tools/people_chats_register.py")

    def test_a_block_and_a_child_come_before_everything(self):
        for a, (go, why) in R.cases():
            if a["blocked"] or (a["child"] and not a["approved"]): self.assertEqual(go, "quiet", a)
            if go == "no": self.assertIn(why, ("wait_for_yes", "too_many_new"), "a writer is never told of a block, a no or a child")

    def test_it_stays_closed_until_its_reviews_are_done(self):
        self.assertFalse(P.RULES["opens"]["open"]); self.assertIn("crypto_review", P.RULES["opens"]["needs"]); self.assertFalse(P.RULES["assist"]["on"]); self.assertFalse(P.RULES["reach"]["phone_shown"])


if __name__ == "__main__":
    unittest.main()
