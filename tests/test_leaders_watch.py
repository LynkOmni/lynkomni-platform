"""LynkChat's comparison with its field's leader is looked at again every quarter (CHAT 75; services/leaders_watch.py)."""
import datetime
import unittest

from services import leaders_watch as L
from services.platform import Platform


class LeadersWatch(unittest.TestCase):
    def test_only_a_comparison_older_than_a_quarter_is_named_with_its_open_gaps(self):
        rows = [{"id": "lynkchat", "compared": "2026-12-16", "gaps": [{"id": "b", "built": False}, {"id": "a", "built": True}]}, {"id": "lynkpos", "compared": "2020-01-01", "gaps": []}]
        self.assertEqual(L.due("2027-03-15", rows), []); self.assertEqual(L.due("2027-03-16", rows), [{"id": "lynkchat", "compared": "2026-12-16", "days": 90, "open": ["b"]}]); self.assertEqual(L.due("2026-12-17", [{"id": "lynkchat", "gaps": []}])[0]["days"], None)
        self.assertEqual([e["id"] for e in L.entries() if e["id"] in L.WATCHED], list(L.WATCHED))

    def test_the_team_is_told_and_nobody_else(self):
        p = Platform(); last = next(e["compared"] for e in L.entries() if e["id"] == "lynkchat"); at = lambda n: (datetime.datetime.fromisoformat(last).replace(tzinfo=datetime.timezone.utc) + datetime.timedelta(days=n)).timestamp()
        told = lambda n, who: [r for r in p.flow.tick("quarterly", [who], at(n)) if r and "chat-leaders-check" in str(r)]
        self.assertFalse(any("'due'" in str(r) for r in told(10, "lynkomni"))); self.assertTrue(told(110, "lynkomni")); self.assertFalse(any("'due'" in str(r) for r in told(110, "shop")))


if __name__ == "__main__":
    unittest.main()
