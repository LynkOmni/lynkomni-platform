"""WARNING in the cloud (services/standing.py on core/standing.py): who may decide, what a service is told, what the log holds, and the shared replay."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import violations as V  # noqa: E402
from services.control import COMPANY  # noqa: E402
from services.platform import Platform  # noqa: E402

H, D, T = 3600, 86400, 1_800_000_000


class Cloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.s = self.p.standing
        for who, role in (("ines", "safety_lead"), ("omar", "safety_staff"), ("li", "safety_staff"), ("sam", "security_staff"), ("kim", "safety_lead")):
            self.s.staff(who, role)

    def fake(self, now=T, **more):
        return self.s.found("shop1", "fake_goods", "storefront", "Blue Kettle", more.pop("ref", "LOLST-1"), T - 200 * D, now=now, **more)

    def said(self): return [(e["type"], e["payload"]) for e in self.p.c.store.since(COMPANY, 0) if e["type"].startswith("standing.")]

    def test_the_replay_is_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "standing_vectors.py"), "--check"]).returncode, 0)

    def test_a_service_is_told_what_is_stopped_and_only_that(self):
        i = self.fake()
        self.assertEqual(self.s.door("shop1", "storefront", T), [])                               # found is not decided
        self.assertEqual(self.s.give("omar", i, "limit", "The maker confirmed a copy", now=T), "")
        self.assertEqual(self.s.door("shop1", "storefront", T), ["hide", "limit_orders"])
        self.assertTrue(self.s.stops("shop1", "storefront", "limit_orders", T))
        self.assertEqual(self.s.door("shop1", "lynkpos", T), [])                                   # its till goes on selling
        self.assertEqual(self.s.door("shop2", "storefront", T), [])
        self.s.put_right("shop1", i, T + D)
        self.assertEqual(self.s.door("shop1", "storefront", T + 7 * D), [])                        # 7 days, by itself
        self.assertRaises(ValueError, self.s.door, "shop1", "nothing", T)
        self.assertRaises(ValueError, self.s.found, "shop1", "voter_pressure", "storefront", "x", "y", T, now=T)

    def test_severe_danger_stops_every_service_at_once_and_is_said_when_nobody_looks(self):
        self.s.found("shop1", "fraud", "storefront", "Payments", "acct", T - 9 * D, now=T)
        for service in V.REG["services"]:
            self.assertTrue(self.s.stops("shop1", service, "hide", T), service)
        self.s.tick(T + H); self.assertNotIn("standing.late", [k for k, _ in self.said()])
        self.s.tick(T + H + 60); self.s.tick(T + 2 * H)
        self.assertEqual([k for k, _ in self.said()].count("standing.late"), 1)                    # once

    def test_nobody_decides_about_themselves_and_only_the_desk_decides(self):
        i = self.s.found("omar", "fake_goods", "storefront", "x", "LOLST-1", T - 200 * D, now=T)
        self.assertEqual(self.s.give("omar", i, None, "", now=T), "own")
        self.assertEqual(self.s.give("shop1", i, "limit", "x", now=T), "unknown")
        self.assertRaises(ValueError, self.s.staff, "bob", "cashier")
        self.s.staff("li", ""); self.assertEqual(self.s.give("li", i, "limit", "x", now=T), "unknown")

    def test_a_missed_time_lifts_the_limit_and_says_so_once(self):
        i = self.fake(); self.s.give("omar", i, "limit", "A copy", now=T); self.s.appeal("shop1", i, "It is real", ["LOFIL-1"], T + H)
        self.assertEqual(self.s.door("shop1", "storefront", T + 25 * H), ["hide", "limit_orders"])
        self.s.tick(T + 25 * H + 60); self.s.tick(T + 26 * H)
        self.assertEqual(self.s.door("shop1", "storefront", T + 25 * H + 60), [])
        self.assertEqual([k for k, _ in self.said()].count("standing.lifted"), 1)

    def test_the_log_never_holds_words_a_label_or_an_account(self):
        i = self.fake(group="import-7"); self.s.give("omar", i, "limit", "SECRETFACT", now=T)
        self.s.appeal("shop1", i, "SECRETWORDS", now=T + H); self.s.answer("li", i, True, "SECRETWHY", now=T + 2 * H)
        text = json.dumps(self.said())
        for w in ("SECRET", "Blue Kettle", "shop1", "LOLST"):
            self.assertNotIn(w, text)
        self.assertEqual([k for k, _ in self.said()], ["standing.found", "standing.given", "standing.appealed", "standing.answered"])

    def test_one_right_appeal_puts_the_same_mistake_of_others_on_the_list(self):
        ids = [self.s.found(f"shop{k}", "false_price", "storefront", "x", f"L{k}", T - 200 * D, group="rule-12", now=T) for k in range(5)]
        for i in ids: self.s.give("omar", i, "warning", "Rule 12", now=T)
        self.s.appeal("shop0", ids[0], "It is allowed", now=T + H); self.s.answer("li", ids[0], True, "It is", now=T + 2 * H)
        self.assertEqual(self.said()[-1], ("standing.same_wrong", {"case": ids[0], "cases": ids[1:]}))

    def test_account_standing_never_names_who_decided(self):
        i = self.fake(); self.s.give("omar", i, "limit", "A copy", now=T); m = self.s.mine("shop1", T)
        self.assertEqual(m["standing"], "limited"); self.assertNotIn("omar", json.dumps(m)); self.assertEqual(m["matters"][0]["step"], "limit")


if __name__ == "__main__":
    unittest.main()
