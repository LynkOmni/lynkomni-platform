"""Which LynkRian model answers, what it counts and what may be shown."""
import os, subprocess, sys, unittest
from fractions import Fraction

from core import rian_choice as C
from tools.rian_choice_vectors import ASK, NOW, SOURCES

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def pick(ask=None, **now):
    r = C.choose(dict(ASK, **(ask or {})), dict(NOW, **now))
    return r["do"], r["model"], r["place"], r["counts"], r["why"]


class Choice(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, "tools/rian_choice_vectors.py", "--check"], cwd=ROOT).returncode, 0)

    def test_the_smallest_first_and_the_larger_when_it_was_unsure(self):
        self.assertEqual(pick({"zap": "sure"}), ("answer", "zap", "device", False, None))
        self.assertEqual(pick(), ("answer", "flex", "device", False, None))
        self.assertEqual(pick({"unsure": ["flex"]}), ("answer", "volt", "lynkomni_server", True, None))

    def test_own_computers_come_first_and_never_count(self):
        self.assertEqual(pick({"kind": "document"}, own={"business_computer": ["volt"]}, online=False), ("answer", "volt", "business_computer", False, None))

    def test_crux_only_when_asked_for_and_paid(self):
        for a, n in ((a, n) for a in ({}, {"kind": "document"}, {"unsure": ["flex"]}) for n in C.P):
            self.assertNotEqual(pick(a, plan=n)[1], "crux")
        self.assertEqual(pick({"crux": True}, plan="pro")[4], "plan")
        self.assertEqual(pick({"crux": True}, plan="max")[1], "crux")
        self.assertEqual(pick({"crux": True}, plan="max", used={"volt_day": 0, "crux_month": 30})[4], "month_used")

    def test_the_ceiling_stops_only_free_plans(self):
        for ceiling in ({"limit": None, "used": 0}, {"limit": 10, "used": 10}):
            self.assertEqual(pick({"kind": "document"}, plan="free", ceiling=ceiling)[4], "free_paused")
            self.assertEqual(pick({"kind": "document"}, plan="plus", ceiling=ceiling)[0], "answer")

    def test_only_on_this_device_means_only_here(self):
        for a in ({}, {"kind": "document"}, {"crux": True}, {"unsure": ["flex"]}, {"lang": "sw"}):
            self.assertIn(pick(a, only_here=True, plan="max", own={"business_computer": ["volt", "crux"]})[2], ("device", None))

    def test_zap_is_never_switched_off(self):
        self.assertEqual(pick({"zap": "sure"}, off=["all"], rules={"on": False}, online=False)[:2], ("answer", "zap"))
        self.assertEqual(pick(off=["all"])[4], "paused")

    def test_one_question_back_uses_nothing(self):
        self.assertEqual(pick({"kind": "document", "clear": False}), ("ask_back", "volt", "lynkomni_server", False, None))
        self.assertEqual(pick({"kind": "document", "clear": False, "asked_back": True})[0], "answer")

    def test_a_planted_wrong_figure_is_held(self):
        self.assertEqual(C.check("Kivu Paper owes 235,000 RWF.", SOURCES, "money")["show"], None)
        self.assertEqual(C.check("They owe 230,000 RWF: {{230000 / 2}} now.", SOURCES, "money")["show"], "They owe 230,000 RWF: 115,000 now.")
        self.assertEqual(C.check("Try {{2 +}}", SOURCES, "ideas")["state"], "held")

    def test_a_right_sum_without_its_braces_is_found_and_a_wrong_one_is_not(self):
        shop = [{"name": "you", "text": "What do 3 bottles cost?"}, {"name": "Today", "text": "Sales yesterday 186,500 RWF, the day before 142,000 RWF. Oil 12,500 RWF."}]
        r = C.check("It is 44,500 RWF more.", shop, "records")
        self.assertEqual(("checked", [["186500 - 142000", "44500"]]), (r["state"], r["sums"]))
        self.assertTrue(C.check("They pay 37,500 RWF.", shop, "records")["yours"])                                      # the 3 is only the person's
        for wrong in ("It is 45,500 RWF more.", "They pay 25,000 RWF.", "They pay 50,000 RWF."):
            self.assertEqual("held", C.check(wrong, shop, "records")["state"], wrong)
        self.assertEqual("held", C.check("It is 44,500 RWF more.", shop[1:], "records")["state"])                       # a summary of papers never works out by itself
        many = [{"name": "you", "text": "How much?"}, {"name": "Today", "text": " ".join(str(n * 1000 + 137 * n % 911) for n in range(1, 24))}]
        self.assertEqual("held", C.check("It is 7,777 RWF.", many, "records")["state"])
        self.assertIsNone(C.found_sum(Fraction(3000), [Fraction(1000), Fraction(2000)], [Fraction(3)]))                 # two sums could give it, and too few digits

    def test_the_approved_limits(self):
        self.assertEqual([(p["volt_day"], p["crux_month"], p["pages"], p["own_computers"], p["history_days"]) for p in C.P.values()], [(3, 0, 5, 0, 30), (20, 0, 50, 1, 365), (100, 0, 200, 3, 1825), (250, 30, 500, None, None)])


if __name__ == "__main__":
    unittest.main()
