"""LynkAssist and NOTICE (services/assist_notice.py): fixed rules, only the person's own, danger and security never lowered."""
import json, unittest
from core import notice as N
from services import assist_register as AR
from services.assist_notice import NOTICE_SKILLS, NoticeAssist
from tests._signup import confirm_contacts
from tests.test_market_care import Care, T0


class Ask(Care):
    def setUp(self):
        super().setUp(); a = self.p.account; self.who = a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True)["person"]; confirm_contacts(a, self.who, T0)
        a.finish_sign_up(self.who, "pk-1", "Grace's phone", "pii_1", "pii_2", password="river stones under moonlight", now=T0)
        self.c = self.p.notice_care; self.x = NoticeAssist(a, self.c)

    def send(self, kind, ev, who=None, **k): return self.c.notify(kind, who or self.who, ev, T0, business="b1", **k)["nid"]

    def test_every_skill_is_registered_and_changes_need_a_yes(self):
        for s in NOTICE_SKILLS: self.assertEqual((AR.ACTIONS[s]["status"], AR.ACTIONS[s]["roles"]), ("built", ["person"]), s)
        self.assertEqual(self.x.do(self.who, "notice_quieter", how_much="danger", now=T0)["needs"], "confirm"); self.assertEqual(self.c.of(self.who)["how_much"], "everything")

    def test_why_and_what_did_i_miss(self):
        a, b, c, d = (self.send(k, f"e{i}") for i, k in enumerate(("order_step", "protection_alert", "staff_request", "booking_confirmed")))
        r = self.x.do(self.who, "notice_why", nid=a, now=T0)["result"]; self.assertEqual((r["event"], r["basis"]), (N.KINDS["order_step"]["trigger"], N.KINDS["order_step"]["basis"]))
        m = self.x.do(self.who, "notice_missed", since=T0 - 60, now=T0)["result"]; self.assertEqual((m["three"][0], len(m["three"])), (b, 3)); self.assertGreaterEqual(m["new"], 4); self.assertIn(c, m["waiting"])
        with self.assertRaises(ValueError): self.x.do(self.who, "notice_why", nid=self.send("order_step", "x", who="other"), now=T0)

    def test_quieter_never_lowers_danger_or_security_and_can_be_undone(self):
        r = self.x.do(self.who, "notice_quieter", confirmed=True, how_much="danger", now=T0)
        for k in ("protection_alert", "new_sign_in"): self.assertEqual(self.c.rings(self.who, k, 0, 600), "ring")
        self.assertEqual(self.c.rings(self.who, "order_step", 0, 600), "chosen"); self.assertTrue(self.x.undo(self.who, r["entry"], T0 + 5)); self.assertEqual(self.c.rings(self.who, "order_step", 0, 600), "ring")
        with self.assertRaises(PermissionError): self.x.do(self.who, "notice_quieter", confirmed=True, kind="new_sign_in", now=T0)

    def test_tell_me_when_tells_once_and_ends(self):
        self.x.do(self.who, "notice_tell_when", confirmed=True, tracker="queue_ticket", record="T1", step="called", now=T0)
        self.assertEqual(self.c.reached("queue_ticket", "T1", "waiting", T0 + 1), []); self.assertEqual(self.c.reached("queue_ticket", "T1", "called", T0 + 2), [self.who]); self.assertEqual(self.c.reached("queue_ticket", "T1", "called", T0 + 3), [])
        r = self.x.do(self.who, "notice_tell_when", confirmed=True, tracker="delivery", record="D1", now=T0); self.x.undo(self.who, r["entry"], T0 + 1); self.assertEqual(self.c.reached("delivery", "D1", "delivered", T0 + 2, over=True), [])

    def test_the_history_holds_no_words(self):
        self.x.do(self.who, "notice_why", nid=self.send("order_step", "e1", facts={"n": 1}), now=T0); self.assertNotIn("facts", json.dumps(self.x.history))


if __name__ == "__main__":
    unittest.main()
