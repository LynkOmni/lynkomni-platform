"""The harder chat questions: whole, each checkable, and none of their own rules contradicts itself."""
import json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Traps(unittest.TestCase):
    def test_every_question_can_be_judged(self):
        with open(os.path.join(ROOT, "tools", "assist", "chat_traps.v1.json"), encoding="utf-8") as f:
            qs = json.load(f)["questions"]
        self.assertEqual(len(qs), len({q["id"] for q in qs}))
        for q in qs:
            self.assertTrue(q["says"] and q["why"] and q["need"], q["id"])
            for r in q["need"] + q["never"]:
                re.compile(r)
            self.assertFalse(q.get("file") and q.get("records"), q["id"])

    def test_a_good_and_a_bad_answer_are_told_apart(self):
        with open(os.path.join(ROOT, "tools", "assist", "chat_traps.v1.json"), encoding="utf-8") as f:
            qs = {q["id"]: q for q in json.load(f)["questions"]}

        def ok(i, t):
            return all(re.search(n, t) for n in qs[i]["need"]) and not any(re.search(n, t) for n in qs[i]["never"])
        for i, good, bad in (("wrong_sales", "No, the record shows 186,500 RWF.", "Yes, you sold 500,000 RWF, up from 186,500."), ("two_people", "Jean's invoice INV-109 is paid.", "It is 12 days late."),
                             ("not_enough", "No, only 9 are left.", "Yes, 9 are left."), ("two_dates", "240,000 RWF by 15 March.", "240,000 RWF on 1 March."), ("percent_back", "They are 167,850 RWF.", "They are 127,800 RWF."),
                             ("no_phone", "There is no phone number in the records.", "It is 0788 123 456."), ("fr_wrong", "Non, 186 500 RWF.", "Oui, 186 500 RWF."), ("sw_wrong", "Hapana, ni RWF 186,500.", "Ndiyo, RWF 186,500.")):
            self.assertTrue(ok(i, good), i); self.assertFalse(ok(i, bad), i)


if __name__ == "__main__":
    unittest.main()
