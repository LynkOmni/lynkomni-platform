"""LynkRian's one-tap tasks on real records (improvement 12). Every expected figure below is worked by hand."""
import os, subprocess, sys, unittest

from core import rian_tasks as T
from tools import rian_tasks_vectors as V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Tasks(unittest.TestCase):
    def test_cases_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, "tools/rian_tasks_vectors.py", "--check"], cwd=ROOT).returncode, 0)

    def test_late_payers(self):
        r = T.chase_late(*V.CASES["chase_late"][0])
        kivu = next(d for d in r["drafts"] if d["customer"] == "Kivu" and d["currency"] == "RWF")
        self.assertEqual((kivu["total"], kivu["days"]), (170005, 25))                      # 50,000 + 120,000 + 5; 30 November to 25 December
        self.assertEqual([i["id"] for i in kivu["invoices"]], ["INV-0", "INV-2", "INV-1"])
        self.assertEqual([d["total"] for d in r["drafts"] if d["currency"] == "USD"], [900])   # never added to the francs
        self.assertEqual(r["left_out"], {"dispute": 1, "plan": 1, "incomplete": 4})
        self.assertNotIn("INV-5", str(r["drafts"]))                                           # due today is not late

    def test_stock_for_tomorrow(self):
        r = T.tomorrow_stock(*V.CASES["tomorrow_stock"][0])
        by = {x["item"]: x for x in r["order"]}
        self.assertEqual((by["rice"]["need"], by["rice"]["order"]), (9750, 750))              # (10 + 12 + 9 + 8) / 4 = 9.75, 9 there
        self.assertEqual(by["oil"]["order"], 500)                                             # (8 + 7) / 2 = 7.5; 5 there and 2 arriving tomorrow
        self.assertEqual((by["tea"]["need"], by["tea"]["order"]), (1001, 1001))               # 1.00025 rounded up; below nothing counts as none
        self.assertEqual(r["too_new"], ["soap", "salt"])
        self.assertEqual((by["milk"]["need"], by["milk"]["order"]), (250, 150))                # first sold on 10 December: (0.5 + 0) / 2, 0.1 there

    def test_the_week(self):
        w = {x["currency"]: x for x in T.week_summary(*V.CASES["week_summary"][0])["weeks"]}
        self.assertEqual((w["RWF"]["sales"], w["RWF"]["before"], w["RWF"]["left"]), (615000, 300001, 525000))   # 186,500 + 142,000 + 100,000 + 186,500
        self.assertEqual(w["RWF"]["change_bp"], 10500)                                        # 314,999 / 300,001 = 104.9993 percent
        self.assertEqual(w["RWF"]["best"], "2026-12-19")                                      # two equal best days: the first
        self.assertEqual(w["USD"]["left"], -50)
        self.assertIsNone(w["USD"]["change_bp"])

    def test_money_that_went_back(self):
        w = T.week_summary([{"day": "2026-12-24", "amount": 900, "currency": "RWF"}, {"day": "2026-12-23", "amount": -50, "currency": "RWF"}, {"day": "2026-12-17", "amount": -7, "currency": "RWF"}], [], "2026-12-25")["weeks"][0]
        self.assertEqual((w["sales"], w["before"], w["change_bp"], w["best"]), (850, -7, None, "2026-12-24"))   # no percent from a week below nothing

    def test_bookings_rent_and_price(self):
        b = T.tomorrow_bookings(*V.CASES["tomorrow_bookings"][0])
        self.assertEqual([x["id"] for x in b["rows"] if x["clash"]], ["a", "b"])
        self.assertEqual([x["id"] for x in b["rows"] if x["to_confirm"]], ["a"])
        r = T.rent_due(*V.CASES["rent_due"][0])
        self.assertEqual([x["id"] for x in r["rows"]], ["r0", "r1", "r4", "r2"])
        self.assertEqual(r["totals"], [{"currency": "RWF", "left": 240001}, {"currency": "USD", "left": 200}])
        p = T.price_change(28000, 20000, 24000)
        self.assertEqual((p["change"], p["change_bp"], p["above_cost"], p["below_cost"]), (-8000, -2857, -4000, True))   # 28.571 percent less

    def test_every_task_that_reads_records_is_a_ready_task(self):
        from core import rian_zap
        ready = {t["id"] for t in rian_zap.ZAP["tasks"]["ready"]}
        self.assertLessEqual(set(V.CASES), ready)
