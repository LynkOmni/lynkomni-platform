"""The Control Center's health part and its hourly alerts (catalog/control.v1.json; build section 12). Figures worked by hand."""
import json, os, subprocess, sys, unittest

from core import control_watch as W
from services.control import COMPANY
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOW = "2026-12-22T12:00:00Z"


class Watching(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.cc = self.p.control; self.put = self.p.c.store.append

    def income(self, day, amounts):
        for i, a in enumerate(amounts): self.cc.record_revenue(f"m{i}", "subscription", a, "USD", "RW", f"2026-12-{day:02d}T09:00:00Z")

    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "control_vectors.py"), "--check"]).returncode, 0)

    def test_income_is_this_week_against_the_week_before(self):
        self.income(10, [1000, 1000, 1000]); self.income(20, [900, 800, 700])                 # 3000, then 2400: exactly a fifth less
        r = W.judge(self.cc.health(NOW)[0])
        self.assertEqual((r["state"], r["now"], r["before"], r["drop"]), ("look", 2400, 3000, 2000))

    def test_two_businesses_are_never_shown(self):
        self.income(10, [1000, 1000]); self.income(20, [100, 100, 100])
        self.assertEqual(W.judge(self.cc.health(NOW)[0]), {"kind": "revenue", "id": "all", "state": "few", "now": None, "before": None, "drop": 0})

    def test_the_edge_between_two_weeks_counts_once(self):
        for i in range(3): self.cc.record_revenue(f"m{i}", "subscription", 100, "USD", "RW", "2026-12-15T12:00:00Z")
        row = self.cc.health(NOW)[0]
        self.assertEqual((row["now"]["cents"], row["before"]["cents"]), (0, 300))

    def test_orders_emails_and_partners(self):
        t = "2026-12-20T10:00:00Z"
        for i in range(60): self.put("m1", "server", "service.fulfilled" if i < 54 else "service.refund_due", {"order_id": str(i), "reason": "fulfilment failed"}, ts=t)
        self.put("m1", "server", "service.refund_due", {"order_id": "x", "amount_minor": 1, "reason": "cancelled"}, ts=t)         # a person's own cancelling is no failure
        for i in range(100): self.put("m1", "server", "notification.state", {"nid": str(i), "kind": "k", "state": "sent" if i < 96 else "failed", "channel": "email"}, ts=t)
        self.put("m1", "server", "notification.state", {"nid": "b", "kind": "k", "state": "failed", "channel": "push"}, ts=t)
        for i in range(20): self.put("m1", "server", "payment.attempt", {"provider": "a", "attempt": 1, "ok": i < 18}, ts=t)
        got = {(r["kind"], r["id"]): (r["state"], r["now"]) for r in self.cc.view("founder", "health", now=NOW)}
        self.assertEqual(got, {("revenue", "all"): ("few", None), ("delivery", "all"): ("look", 9000), ("email", "all"): ("fine", 9600), ("review", "all"): ("few", None), ("partner", "a"): ("fine", 9000)})

    def test_a_fall_is_told_once_and_its_end_once_and_nobody_is_named(self):
        self.income(10, [1000, 1000, 1000]); self.income(20, [100, 100, 100])
        self.assertEqual([x["kind"] for x in self.cc.watch(NOW)["told"]], ["revenue"])
        self.assertEqual(self.cc.watch("2026-12-22T13:00:00Z"), {"told": [], "over": []})
        self.income(22, [2000, 2000, 2000]); self.assertEqual([x["kind"] for x in self.cc.watch("2026-12-22T14:00:00Z")["over"]], ["revenue"])
        es = [e["payload"] for e in self.p.c.store.of(COMPANY, "control.alert")]
        self.assertEqual([e["what"] for e in es], ["told", "over"]); self.assertNotIn("m1", json.dumps(es))

    def test_only_the_roles_of_the_register(self):
        for role in ("finance", "support", "country_lead:RW"):
            with self.assertRaises(PermissionError): self.cc.view(role, "health", now=NOW)
        self.assertTrue(W.may("owner", "health")); self.assertFalse(W.may("feedback_lead", "health")); self.assertFalse(W.may("cashier", "names")); self.assertFalse(W.may("owner", "nothing"))

    def test_a_partner_with_no_first_week_is_still_judged(self):
        r = W.judge({"kind": "partner", "id": "a", "now": {"good": 17, "all": 20}, "before": {"good": 1, "all": 1}})
        self.assertEqual((r["state"], r["now"], r["before"]), ("look", 8500, None))


if __name__ == "__main__":
    unittest.main()
