"""LynkAssist's quality desk (catalog/assist-quality.v1.json; build section 12, table 75.9): what people read, the scores, the release
gate and the safety switches, with every figure worked by hand."""
import json, os, subprocess, sys, unittest

from core import assist_quality as A
from services import assist_register as AR
from services.assist_account import AccountAssist
from services.assist_business import BusinessAssist, Books
from services.control import COMPANY
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, B = "2026-W52", "2026-W51"


class Quality(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.q = self.p.assist_quality
        self.addCleanup(AR.set_staff_off, frozenset)

    def fill(self, week, solved, service="queue", language="sw", answers=1000, **more):
        self.q.receive(week, service, language, {"answers": answers, "solved": solved, **more})

    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "assist_quality_vectors.py"), "--check"]).returncode, 0)

    def test_scores_and_the_release_gate(self):
        self.fill(B, 700); self.fill(W, 690); self.fill(B, 800, "survey", "en"); self.fill(W, 800, "survey", "en")
        self.assertEqual([(c["id"], c["state"], c["now"]["solved_alone"]) for c in self.q.scorecards("assist_staff", "service", W, B)], [("queue", "fine", 6900), ("survey", "fine", 8000)])
        self.assertEqual(self.q.release(W, B), {"go": True, "worse": []})
        self.q.receive(W, "queue", "sw", {"answers": 100, "solved": 0})                                       # 690 of 1,100: 62.72%
        self.assertEqual(self.q.scorecards("owner", "service", W, B)[0]["now"]["solved_alone"], 6272)
        self.assertEqual(self.q.release(W, B), {"go": False, "worse": ["service:queue", "language:sw"]})
        with self.assertRaises(PermissionError): self.q.scorecards("feedback_lead", "service", W, B)

    def test_totals_only(self):
        for bad in ({"person": 1}, {"answers": -1}, {"answers": 1.5}, {"answers": True}):
            with self.assertRaises(ValueError): self.q.receive(W, "queue", "sw", bad)
        with self.assertRaises(ValueError): self.q.receive(W, "queue", "xx", {"answers": 1})

    def test_the_sample(self):
        ids = [f"a{i}" for i in range(2500)]
        self.assertEqual(len(A.pick(W, ids)), 50); self.assertEqual(len(A.pick(W, ids[:300])), 20); self.assertEqual(len(A.pick(W, ids[:7])), 7)
        self.assertEqual(len(A.pick(W, [str(i) for i in range(20_000)])), 200)
        self.assertEqual(A.pick(W, ids), A.pick(W, ids[::-1])); self.assertNotEqual(A.pick(W, ids), A.pick(B, ids))

    def offer(self, i, cls=1, q="How do I print?"): return self.q.offer(W, i, "queue", "sw", cls, "Printing", q, ["Open the menu."], "printer", 1)

    def test_only_public_help_is_read_and_contacts_are_hidden(self):
        self.assertFalse(self.offer("own", 2)); self.assertFalse(self.offer("figures", 4))
        self.assertTrue(self.offer("a", 1, "Call +250 788 123 456 or me@shop.rw in 2 days"))
        self.assertEqual(self.q.draw(W), 1)
        self.assertEqual(self.q.items["a"]["question"], "Call +•••• or •••• in 2 days"); self.assertEqual(self.q.pool, {})
        self.assertNotIn("+250", json.dumps(self.q.items))

    def test_reading_counts_and_is_forgotten_after_the_week(self):
        for i in "abc": self.offer(i)
        self.q.draw(W)
        self.assertEqual([self.q.read("theo", "assist_staff", i, v) for i, v in (("a", "right"), ("b", "fact"), ("c", "hard"), ("a", "old"), ("z", "right"))], ["", "", "", "already", "missing"])
        x = self.q.rows("service", W, B)[0]["now"]; self.assertEqual((x["read"], x["wrong"]), (3, 1))        # hard to follow is not wrong
        self.assertEqual(self.q.draw("2027-W01"), 0); self.assertEqual(self.q.items, {})
        for e in self.p.c.store.of(COMPANY, "assist.answer_read"): self.assertEqual(set(e["payload"]), {"answer", "service", "language", "verdict", "by"})

    def test_a_switch_works_at_once_everywhere(self):
        x = BusinessAssist("b1", "o1", books=Books(), country="KE"); x.books.prices["rice"] = 1500
        go = lambda: x.do("d1", "m1", "manager", "correct_price", confirmed=True, product="rice", price_minor=1400)["why"]
        self.assertNotEqual(go(), "switched off")
        for target in ("correct_price", "stock", "country:KE", "all"):
            self.assertEqual(self.q.switch_off("theo", "assist_staff", target, "wrong prices", 1), ""); self.assertEqual(go(), "switched off", target)
            self.assertEqual(self.q.switch_on("theo", "assist_staff", target, "fixed"), "role"); self.assertEqual(self.q.switch_on("mina", "assist_lead", target, "fixed"), "")
            self.assertNotEqual(go(), "switched off", target)
        self.q.switch_off("theo", "assist_staff", "country:RW", "law", 1); self.assertNotEqual(go(), "switched off")
        self.assertEqual(self.q.switch_off("theo", "assist_staff", "country:ZZ", "x", 1), "target")

    def test_answers_follow_the_switches_too(self):
        class A2(AccountAssist):
            def _where(self, person): return {"language": "sw", "country": "KE"}
        a = A2(self.p.account)
        self.assertTrue(a.ask("p", "price", False)["answered"])
        for target in ("topic:price", "language:sw", "country:KE"):
            self.q.switch_off("theo", "assist_staff", target, "wrong", 1); self.assertEqual(a.ask("p", "price", False)["why"], "switched off")
            self.q.switches.off_.clear()

    def test_what_was_queued_waits_while_it_is_off(self):
        x = BusinessAssist("b1", "o1", books=Books()); x.books.stock["rice"] = 24000
        self.assertEqual(x.do("d1", "m1", "manager", "correct_stock_quantity", confirmed=True, online=False, product="rice", qty_milli=20000)["state"], "queued")
        self.q.switch_off("theo", "assist_staff", "stock", "wrong counts", 1)
        self.assertEqual(x.settle("d1"), []); self.assertEqual(x.books.stock["rice"], 24000)
        self.q.switch_on("ola", "owner", "stock", "fixed")
        self.assertEqual(x.settle("d1"), [("correct_stock_quantity", "done")]); self.assertEqual(x.books.stock["rice"], 20000)

    def test_a_language_comes_back_only_when_it_passes(self):
        self.q.switch_off("theo", "assist_staff", "language:sw", "odd words", 1)
        self.fill(W, 599, read=50, wrong=1); self.assertEqual(self.q.switch_on("mina", "assist_lead", "language:sw", "better", W), "bar")
        self.q.receive(W, "queue", "sw", {"solved": 1}); self.assertEqual(self.q.switch_on("mina", "assist_lead", "language:sw", "better", W), "")

    def test_a_restart_never_forgets_a_switch(self):
        self.q.switch_off("theo", "assist_staff", "queue", "wrong times", 1); self.q.switch_off("theo", "assist_staff", "stock", "x", 1); self.q.switch_on("ola", "owner", "stock", "ok")
        again = type(self.q)(self.p)
        self.assertEqual(again.switches.targets(), {"queue"}); self.assertEqual(again.switch_on("theo", "assist_lead", "queue", "x"), "same")


if __name__ == "__main__":
    unittest.main()
