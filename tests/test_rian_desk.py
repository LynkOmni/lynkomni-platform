"""LynkRian's server: only the owner sets what it may cost, free chats wait at the limit and paid ones go on, and a switch works at once."""
import os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_choice, rian_desk as D  # noqa: E402


class RianDesk(unittest.TestCase):
    def test_cases_are_current(self):
        self.assertEqual(0, subprocess.run([sys.executable, "tools/rian_desk_vectors.py", "--check"], cwd=ROOT).returncode)

    def test_the_limit(self):
        c = D.Ceiling()
        self.assertEqual(("none", "role"), (c.state("2027-01"), c.set("mina", "assist_lead", 5000, "x")))
        self.assertEqual("", c.set("ola", "owner", 5000, "x"))
        c.spend("2027-01", 3999)
        self.assertEqual("fine", c.state("2027-01"))
        c.spend("2027-01", 1)                                                 # 4,000 of 5,000 is 80 percent
        self.assertEqual("near", c.state("2027-01"))
        c.spend("2027-01", 1000)
        self.assertEqual(("reached", "fine"), (c.state("2027-01"), c.state("2027-02")))

    def test_a_switch_of_the_desk_reaches_the_choice(self):
        ask = {"lang": "sw", "country": "RW", "kind": "document"}
        self.assertTrue(rian_choice.switched_off(D.off(["language:sw"]), "volt", ask))
        self.assertTrue(rian_choice.switched_off(D.off(["model:volt"]), "volt", ask))
        self.assertFalse(rian_choice.switched_off(D.off(["model:volt"]), "flex", ask))
        self.assertFalse(rian_choice.switched_off(D.off(["all"]), "zap", ask))
        self.assertFalse(rian_choice.switched_off(D.off(["stock"]), "volt", ask))


if __name__ == "__main__":
    unittest.main()
