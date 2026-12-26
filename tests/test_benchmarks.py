"""LynkSurvey beside others in the same field (core/benchmarks.py, people/benchmarks.py): the middle and the half around it, and never one business."""
import json, os, subprocess, sys, unittest, uuid

from core import benchmarks as B
from people.benchmarks import Benchmarks

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SEP = 1_788_220_800 + 2 * 86400                # 3 September 2026


class Rules(unittest.TestCase):
    def rows(self, n, **k): return [{"id": f"b{i}", "field": "retail", "country": "KE", "metric": "csat", "good": 10 * i, "bad": 0, "n": 200, **k} for i in range(n)]
    def test_the_vectors_are_current(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "benchmark_vectors.py"), "--check"]).returncode, 0)
    def test_the_middle_and_the_half_around_it(self):
        """Ten others: 5, 10 ... 50 percent. A quarter of nine steps is 2.25: between 15 and 20, 16.25, told as 16.3; the middle 27.5; the upper 38.8."""
        r = B.beside(self.rows(11), "b0", "csat", "retail", "KE"); self.assertEqual(r, {"state": "shown", "where": "country", "businesses": 10, "low": 163, "mid": 275, "high": 388, "mine": 0, "stands": "below"})
        self.assertEqual(B.beside(self.rows(11), "b10", "csat", "retail", "KE")["stands"], "above"); self.assertEqual(B.value("nps", 1, 2, 40), -25)
    def test_nine_others_are_too_few_and_then_the_world_counts(self):
        self.assertEqual(B.beside(self.rows(10), "b0", "csat", "retail", "KE"), {"state": "few", "needs": 10}); far = [{**r, "id": "f" + r["id"], "country": "FR"} for r in self.rows(9)]
        self.assertEqual({k: v for k, v in B.beside(self.rows(10) + far, "b0", "csat", "retail", "KE").items() if k in ("where", "businesses")}, {"where": "world", "businesses": 10}); self.assertEqual(B.beside(self.rows(30), "x", "csat", "retail", "KE"), {"state": "waits"})


class Cloud(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.t = SEP; self.b = self.p.benchmarks; self.b.now = lambda: self.t; self.M = [str(uuid.UUID(int=i + (4 << 76) + (8 << 60))) for i in range(11)]
        for i, m in enumerate(self.M): self.p.register(m, "KE"); self.b.join(m, "owner", "retail"); self.b.give(m, "2026-08", "csat", 50 + 10 * i, 5, 200)
    def test_only_the_owner_shares_and_only_a_finished_month_with_enough_answers(self):
        for f in (lambda: self.b.join(self.M[1], "manager", "retail"), lambda: self.b.leave(self.M[1], "staff"), lambda: self.b.give("zz", "2026-08", "csat", 1, 1, 40)):
            with self.assertRaises(PermissionError): f()
        with self.assertRaises(ValueError): self.b.join(self.M[1], "owner", "casino")
        with self.assertRaises(ValueError): self.b.give(self.M[1], "2026-09", "csat", 20, 5, 40)
        self.assertFalse(self.b.give(self.M[1], "2026-07", "csat", 20, 5, 29)); self.assertFalse(self.b.give(self.M[1], "2026-07", "csat", 30, 15, 40))
    def test_a_comparison_never_moves_within_its_month_so_nobody_is_found_by_leaving(self):
        self.assertEqual(self.b.seen(self.M[0], "csat"), {"state": "waits"}); self.assertTrue(self.b.work_out()); before = self.b.seen(self.M[0], "csat"); self.assertEqual((before["state"], before["businesses"]), ("shown", 10))
        self.assertTrue(self.b.leave(self.M[10], "owner")); self.assertFalse(self.b.work_out()); self.assertEqual(self.b.seen(self.M[0], "csat"), before); self.assertEqual(self.b.seen(self.M[10], "csat"), {"state": "off"}); self.assertFalse(any(k[0] == self.M[10] for k in self.b.given))
        self.t += 30 * 86400; self.assertTrue(self.b.work_out()); self.assertEqual(self.b.seen(self.M[0], "csat"), {"state": "few", "needs": 10}); self.assertEqual(list(self.b.kept), ["2026-10"])
    def test_the_automation_gives_customers_scores_once_and_never_the_staffs(self):
        self.p.survey.add_role(self.M[0], "boss", "owner"); self.p.billing.set_plan(self.M[0], "lynksurvey", "max"); sv, q = self.p.survey, [{"id": "q", "type": "score", "text": "How likely are you to recommend us?"}]; ask = {k: sv.create(self.M[0], "boss", k, q) for k in ("recommend", "staff_pulse")}
        for k, scores in (("recommend", [10] * 25 + [7] * 5 + [3] * 10), ("staff_pulse", [0] * 50)):
            for i, x in enumerate(scores): sv.db.execute("insert into sv_answers(answer_id, merchant, survey_id, version, answers, result, test, deleted, at) values(?,?,?,?,?,'accepted',0,0,?)", (f"{k}{i}", self.M[0], ask[k], 1, json.dumps([{"q": "q", "number": x}]), SEP - 20 * 86400))
        self.b.give(self.M[0], "2026-08", "csat", 50, 5, 200); f = self.p.flow; f.set_on(self.M[0], "survey-benchmark-totals", True) if hasattr(f, "set_on") else None; f.tick("daily", [self.M[0]], now=self.t)
        self.assertEqual(self.b.given[(self.M[0], "2026-08", "nps")], (25, 10, 40)); self.assertEqual(self.b.given[(self.M[0], "2026-08", "csat")], (50, 5, 200)); self.assertEqual(self.b.seen(self.M[0], "csat")["state"], "shown"); self.assertEqual(self.b.seen(self.M[0], "nps"), {"state": "few", "needs": 10})
    def test_nothing_is_worked_out_before_the_months_third_day(self):
        self.assertFalse(self.b.work_out(SEP - 86400)); self.assertTrue(self.b.work_out(SEP))
    def test_old_months_fall_out_and_no_answer_names_a_business(self):
        self.t += 230 * 86400; self.b.work_out(); self.assertEqual(self.b.seen(self.M[0], "csat"), {"state": "waits"})
        self.assertNotIn(self.M[3], json.dumps(self.b.seen(self.M[0], "csat"))); self.assertEqual([e["payload"] for e in self.p.c.store.of(self.M[0], "survey.totals_shared")], [{"on": True, "field": "retail"}])
