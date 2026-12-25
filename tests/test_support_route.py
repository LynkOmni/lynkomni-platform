"""LynkSupport's routing, right person first time (SUPPORT, 2026-12-25): the shared examples are current, every service and country has a
route, and the server gives a ticket only to someone who can solve it."""
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import support_route as S  # noqa: E402


class SupportRoute(unittest.TestCase):
    def test_the_shared_examples_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "support_route_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_every_issue_reaches_the_desk_of_its_topic(self):
        for i in S.R["issues"]:
            d = next(x["id"] for x in S.REG["desks"] if i["topic"] in x["topics"])
            self.assertEqual(S.desk(i["topic"]), d, i["id"])
            self.assertTrue(S.needs(i["topic"], i.get("service", "lynkpos"), i["id"])["skill"], i["id"])

    def test_a_complaint_and_an_urgent_matter_never_follow_who_asks(self):
        for topic in S.REG["fast_topics"] + ["complaint"]:
            for asks in S.REG["asks"]:
                for side in ("internal", "external"):
                    self.assertEqual(S.desk(topic, side, asks, "lynktrace"), S.desk(topic))

    def test_being_free_is_never_enough(self):
        t = {"account": "a", "desk": "payments", "skill": "payouts", "right": "payout_view", "country": "RW", "region": "africa", "lang": "en"}
        free = {"id": "x", "desk": "payments", "langs": ["en"], "load": 0, "last": 0, "skills": ["billing"]}
        self.assertEqual(S.choose(t, [free]), (None, "lead"))
        self.assertEqual(S.choose(t, [free, {**free, "id": "y", "load": 4, "skills": ["payouts"], "rights": []}]), (None, "lead"))      # the skill without the right
        self.assertEqual(S.choose(t, [free, {**free, "id": "y", "load": 4, "skills": ["payouts"], "rights": ["payout_view"]}]), ("y", "any_country"))

    def test_the_server_uses_it(self):
        from services.platform import Platform
        os.environ.pop("LYNK_MODE", None)
        p = Platform()
        p.support.register_agent("pay", "support_agent", "payments", ["en"], skills=["cards"])
        conv = p.support.open_conversation("someone", "payments", "en", issue="payout_missing", country="RW")
        self.assertEqual(p.support.get(conv)["owner"], "queue:payments")          # free, but not able to solve it
        p.support.register_agent("pay2", "support_agent", "payments", ["fr"], skills=["payouts"])
        conv = p.support.open_conversation("someone", "payments", "en", issue="payout_missing", country="RW")
        self.assertEqual(p.support.get(conv)["owner"], "pay2")                    # able, with translation
        for topic, dept in (("fraud", "security"), ("access", "security"), ("complaint", "complaints"), ("orders", "storefront")):
            c = p.support.open_conversation("someone", topic, "en")
            self.assertEqual(p.support.get(c)["owner"], f"queue:{dept}")


if __name__ == "__main__":
    unittest.main()
