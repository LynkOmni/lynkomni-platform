"""LynkRian's training examples: only LynkOmni's own approved words and invented shops, every sum right, and none of the tests' questions."""
import os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from tools.assist import examples as E  # noqa: E402


class Examples(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts, cls.left = E.make(["en", "sw"], 300)

    def test_what_goes_in(self):
        rows = self.parts["train"] + self.parts["held"]
        self.assertEqual(0, self.left["wrong_sum"])
        self.assertEqual(len(rows), len({x["id"] for x in rows}))
        self.assertEqual({"LynkOmni help", "invented shop"}, {x["source"] for x in rows})
        self.assertEqual({"en", "sw"}, {x["lang"] for x in rows})
        self.assertTrue(5 <= len(rows) // len(self.parts["held"]) <= 20)
        for x in rows:
            self.assertEqual(["system", "user", "assistant"], [m["role"] for m in x["messages"]])
            self.assertNotIn("a month: Free $", x["messages"][-1]["content"])

    def test_a_worked_out_figure_is_a_sum_and_never_the_result(self):
        r = E.random.Random(3)
        for _ in range(200):
            text, q, a, value = E.shop(r)
            if value is None:
                self.assertNotIn("{{", a)
            else:
                self.assertIn("{{", a)
                self.assertEqual(value, eval(a.split("{{")[1].split("}}")[0], {"__builtins__": {}}))     # LynkOmni's own text, only numbers and signs
                self.assertNotIn(E.group(value) + " RWF", a)

    def test_no_question_of_the_tests_and_the_same_each_time(self):
        asked = E.tests()
        self.assertTrue(E.near("What is all the rice we have left worth?", asked))
        for x in self.parts["train"]:
            q = x["messages"][1]["content"].split("Question:\n")[-1]
            self.assertFalse(E.near(q, asked), q)
        again, _ = E.make(["sw"], 0)
        self.assertEqual([x["id"] for x in again["train"]], [x["id"] for x in self.parts["train"] if x["lang"] == "sw"])

    def test_a_contact_or_a_harmful_word_never_goes_in(self):
        self.assertIsNone(E.one("en", "English", "x", "Call +250 788 123 456.", "Who do I call?", "Call +250 788 123 456."))
        self.assertIsNotNone(E.one("en", "English", "x", "Open the page.", "What do I do?", "Open the page."))


if __name__ == "__main__":
    unittest.main()
