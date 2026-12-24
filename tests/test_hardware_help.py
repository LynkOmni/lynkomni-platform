"""Fix this and Report a problem (DRIVER UPDATE D25, D30, D76): plain steps on every hardware warning, and a report that opens one case at
the technical desk with only the facts the person saw. Expected answers are written out by hand."""
import os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import drivers as D  # noqa: E402
from services.platform import Platform  # noqa: E402


class FixThis(unittest.TestCase):
    def test_steps_by_hand(self):
        self.assertEqual(D.fix_steps("receipt_printer", "paper_out"), ["paper"])
        self.assertEqual(D.fix_steps("scanner", "broken"), ["power", "cable", "clean", "restart", "pair"])
        self.assertEqual(D.fix_steps("receipt_printer", "broken"), ["power", "cable", "restart", "pair"])
        self.assertEqual(D.fix_steps("scanner", "connected"), [])

    def test_the_register_refuses_a_warning_without_steps_and_a_step_that_opens_something(self):
        old = D.FIX["steps"]["paper_out"]
        try:
            D.FIX["steps"]["paper_out"] = []
            self.assertTrue(any("without its Fix this" in p for p in D.validate()))
            D.FIX["steps"]["paper_out"] = ["open_drawer"]
            self.assertTrue(any("never opens" in p for p in D.validate()))
        finally:
            D.FIX["steps"]["paper_out"] = old
        self.assertEqual(D.validate(), [])


class ReportAProblem(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.s = self.p.support

    def test_one_report_opens_one_case_at_the_technical_desk(self):
        r = D.problem_report("scanner", "broken", "pos.terminal", ["restart", "power", "open_drawer"])
        self.assertEqual(r["tried"], ["power", "restart"])
        a = self.s.hardware_problem("person-1", r, "rep-1")
        self.assertEqual(self.s.hardware_problem("person-1", r, "rep-1"), a)              # sent twice, one case
        self.assertNotEqual(self.s.hardware_problem("person-2", r, "rep-1"), a)           # another person's report is never joined to it
        c = self.s.get(a)
        self.assertEqual(c["category"], "technical")

    def test_anything_more_than_the_facts_is_refused(self):
        r = D.problem_report("scanner", "broken", "pos.terminal", [])
        for bad in ({**r, "customer": "Ama"}, {k: v for k, v in r.items() if k != "tried"}, {**r, "device": "Grace's tablet"}, {**r, "driver": "9.9.9"},
                    {**r, "tried": ["pair", "power"]}, {**r, "role": "toaster"}, {**r, "condition": "connected"}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.s.hardware_problem("person-1", bad, "rep-2")


class HelpPages(unittest.TestCase):
    """D77: one page for each kind, made only from the register."""

    def test_every_kind_has_a_page_and_unknown_standards_are_refused(self):
        self.assertEqual(len(D.REGISTER["kinds"]), len([D.help_page(k) for k in D.KINDS]))
        k = D.KINDS["scale"]; old = k["standards"]
        try:
            k["standards"] = ["made_up"]
            self.assertTrue(any("one published name" in p for p in D.validate()))
        finally:
            k["standards"] = old

    def test_two_pages_by_hand(self):
        self.assertEqual(D.help_page("receipt_printer"), {"id": "receipt_printer", "connections": ["usb", "bluetooth", "network", "serial"], "standards": ["ESC/POS"], "partner": False,
                         "stand_in": "screen_receipt", "rule": None, "file": None, "paper": None, "installer": False, "steps": ["power", "cable", "restart", "pair", "paper", "charge"]})
        g = D.help_page("gate_controller")
        self.assertEqual((g["rule"], g["file"], g["paper"], g["installer"], g["steps"]), ("by_hand_with_pin", "paper_log", "gate_log", True, []))

    def test_a_licensed_path_is_never_called_an_open_standard(self):
        for k in ("card_reader", "fiscal_device", "satellite_tracker"):
            p = D.help_page(k); self.assertTrue(p["partner"]); self.assertEqual(p["standards"], [])


if __name__ == "__main__":
    unittest.main()
