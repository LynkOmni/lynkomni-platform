"""LynkCheck's yes or no questions (CHECK UPDATE, blueprint 117; services/check_yes.py)."""
import json
import unittest

from core import checks as CK
from tests.test_check_cases import Desk
from tests.test_check_codes import D, T0


class Yes(Desk):
    def setUp(self): super().setUp(); self.y = self.p.check_yes
    def passed(self, step, person="ana", country="RW"): c = self.go(person, self.flow([step]), country=country); self.answer(c, step=step); return c

    def test_the_business_learns_only_a_yes(self):
        self.passed("over_age"); r = self.y.ask(self.m, "staff", "adult", "RW", T0 + 100); self.assertEqual(self.y.look("ana", r["code"].lower().replace("-", " "), T0 + 101), {"asks": "Mama's Kitchen", "question": "adult", "country": "RW", "can": True})
        self.assertEqual(self.y.result(self.m, r["code"], T0 + 101), "waiting"); self.y.say_yes("ana", r["code"], T0 + 102); self.assertEqual(self.y.result(self.m, r["code"], T0 + 9999), "yes")
        self.assertEqual({k: v for k, v in self.of("CheckYesReceived")[-1].items() if k != "side"}, {"question": "adult"}); self.assertNotIn("ana", json.dumps(self.y.rows)); self.assertNotIn(r["code"], json.dumps(self.y.rows))
        with self.assertRaises(ValueError): self.y.say_yes("ana", r["code"], T0 + 103)                                # once
        with self.assertRaises(ValueError): self.y.result("someone", r["code"])

    def test_nobody_is_told_that_a_person_cannot_or_will_not_answer(self):
        r = self.y.ask(self.m, "staff", "adult", "RW", T0); self.assertFalse(self.y.look("ben", r["code"], T0 + 1)["can"])
        with self.assertRaises(ValueError): self.y.say_yes("ben", r["code"], T0 + 1)
        self.assertEqual(self.y.result(self.m, r["code"], T0 + 1), "waiting"); self.assertEqual(self.y.result(self.m, r["code"], T0 + 600), "over"); self.assertEqual(self.of("CheckYesReceived"), [])
        with self.assertRaises(ValueError): self.y.look("ben", r["code"], T0 + 600)
        self.y.tick(T0 + 3 * D); self.assertEqual(self.y.rows, {})

    def test_a_country_question_needs_a_check_for_that_country_and_an_ended_check_says_nothing(self):
        self.k.add_partner("ke", "KE", {"address": 60}); self.passed("address"); can = lambda c, t: self.y.look("ana", self.y.ask(self.m, "owner", "lives", c, t)["code"], t)["can"]
        self.assertTrue(can("RW", T0 + 100)); self.assertFalse(can("KE", T0 + 100)); self.assertFalse(can("RW", T0 + 400 * D))                        # an address is good for 12 months

    def test_guessing_stops_and_the_plan_counts(self):
        for i in range(10):
            with self.assertRaises(ValueError): self.y.look("eve", "AAAA-BBBB-CCCC", T0 + i)
        with self.assertRaises(PermissionError): self.y.look("eve", "AAAA-BBBB-CCCC", T0 + 11)
        o = self.shop("small.shop", "Small Shop")
        for _ in range(25): self.y.ask(o, "owner", "person", "RW", T0)
        with self.assertRaises(PermissionError): self.y.ask(o, "owner", "person", "RW", T0)
        with self.assertRaises(PermissionError): self.y.ask(self.m, "auditor", "adult", "RW", T0)

    def test_every_question_has_a_step(self): self.assertFalse(set(CK.REGISTER["yes_no"]["questions"].values()) - {s["id"] for s in CK.REGISTER["cases"]["steps"]})


del Desk
if __name__ == "__main__": unittest.main()
