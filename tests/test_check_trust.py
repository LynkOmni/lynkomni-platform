"""LynkCheck's fairness file, regulator's view and yearly report (catalog/check-trust.v1.json; build section 12, table 117.16), every
figure worked by hand."""
import json, os, subprocess, sys, unittest

from core import check_trust as CT, control_watch as W
from services.control import COMPANY
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAY = 20_811                                                                # 24 December 2026


def row(group, all_, passed, not_passed, look=0, asked=0, changed=0, by="way"):
    return {"kind": "k", "by": by, "group": group, "all": all_, "passed": passed, "not_passed": not_passed, "look": look, "left": all_ - passed - not_passed - look, "asked": asked, "changed": changed}


class TheRules(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "check_trust_vectors.py"), "--check"]).returncode, 0)

    def test_the_part_opens_for_the_same_people(self):
        self.assertEqual(sorted(W.RULES["parts"]["trust"]), sorted(CT.R["roles"]["see"]))

    def test_groups_beside_the_best(self):
        """1,000 on smartphones: 900 pass of 950. 400 on basic phones: 210 pass of 300, 100 stop on the way. 50 at a desk: too few."""
        a, b, c = CT.fair([row("phone", 1000, 900, 50), row("basic", 400, 210, 90), row("desk", 50, 20, 30)])
        self.assertEqual((a["group"], a["state"], a["why"], a["pass"], a["finish"]), ("basic", "look", ["pass", "finish"], 7000, 7500))    # 7,000 of 9,473 is 7,389; 7,500 of 9,500 is 7,894
        self.assertEqual((b["group"], b["state"], b["pass"]), ("desk", "few", None)); self.assertEqual((c["state"], c["pass"], c["finish"]), ("fine", 9473, 9500))

    def test_exactly_four_fifths_is_fine_and_one_step_under_is_not(self):
        self.assertEqual([r["state"] for r in CT.fair([row("a", 1000, 1000, 0), row("b", 1000, 800, 200)])], ["fine", "fine"])
        self.assertEqual([r["state"] for r in CT.fair([row("a", 1000, 1000, 0), row("b", 1000, 799, 201)])], ["fine", "look"])

    def test_results_put_right_twice_as_often(self):
        """100 asked, 20 changed: 20%. The group with 40% stands out; 19 people asking are never judged."""
        got = CT.fair([row("en", 500, 500, 0, asked=75, changed=10, by="language"), row("sw", 500, 500, 0, asked=25, changed=10, by="language")])
        self.assertEqual([(r["group"], r["state"], r["why"], r["changed"]) for r in got], [("en", "fine", [], 1333), ("sw", "look", ["changed"], 4000)])
        self.assertIsNone(CT.fair([row("a", 500, 500, 0, asked=19, changed=19)])[0]["changed"])

    def test_one_group_alone_is_never_judged(self): self.assertEqual(CT.fair([row("a", 1000, 10, 990)])[0]["state"], "fine")

    def test_only_the_outside_reviewer_answers_and_a_mend_waits_for_us(self):
        f = CT.File("2026-Q4", [row("phone", 1000, 900, 50), row("basic", 400, 210, 90)]); k = "k|way|basic"
        self.assertEqual(f.open(), [k]); self.assertEqual([f.answer(r, "x", k, "mend", "Too many steps") for r in ("owner", "check_lead", "fairness_reviewer")], ["role", "role", ""])
        self.assertEqual(f.open(), [k]); self.assertEqual([f.mend("fairness_reviewer", "x", k, "done"), f.mend("check_lead", "ada", k, " "), f.mend("check_lead", "ada", k, "Three steps now")], ["role", "words", ""]); self.assertEqual(f.open(), [])

    def test_hidden_numbers_cannot_be_worked_out(self):
        self.assertEqual(CT.shown({"RW": 40, "KE": 3, "GH": 9}), {"RW": 40, "KE": None, "GH": None})                 # 52 in all: without GH hidden, KE would be 3
        self.assertEqual(CT.shown({"RW": 40, "KE": 3, "GH": 2}), {"RW": 40, "KE": None, "GH": None}); self.assertEqual(CT.shown({"RW": 0, "KE": 5}), {"RW": 0, "KE": 5})


class InTheCloud(unittest.TestCase):
    def setUp(self): self.p = Platform(); self.t = self.p.check_trust

    def test_a_quarter_from_the_first_check_to_the_seal(self):
        for n in range(200): self.t.ended("partner.paper", "fine" if n % 10 else "ended", "RW", "rw", "phone", DAY)
        for n in range(150): self.t.ended("partner.paper", "fine" if n % 2 else "ended", "KE", "sw", "basic", DAY)
        f = self.t.close_quarter("2026-Q4"); self.assertEqual(self.t.rows, {}); self.assertEqual(len(self.t.seals["2026-Q4"]), 64)
        self.assertIn("partner.paper|way|basic", f.open()); self.assertRaises(ValueError, self.t.close_quarter, "2026-Q4")
        self.assertRaises(ValueError, self.t.ended, "partner.paper", "waiting", "RW", "rw", "phone", DAY); self.assertRaises(ValueError, self.t.left, "partner.paper", "RW", "rw", "a guess")

    def view(self): return self.t.ask("legal_reviewer", "lea", "v1", "The data authority", "LODOC-7", "RW", ["fake", "result"], DAY - 10, DAY + 10, 7)

    def test_a_regulator_sees_codes_of_one_country_and_only_while_it_is_open(self):
        d, at = self.p.check_desk, DAY * 1440
        for w in ("ben", "cyr"): d.staff(w, "check_reviewer"); [d.desk.train(w, True) for _ in range(10)]
        d.desk.again = lambda i: False
        for i, c in (("a", "RW"), ("b", "KE"), ("c", "")): d.hand_over(i, "fake", "lynkfiles", {"reported": 3}, at, country=c)
        for i in "abc": got, _ = d.next("ben", at); self.assertEqual(d.decide("ben", got, "fine", "match", "secret words", ["both", "source", "shared", "registry"], at + 5), "")
        self.assertEqual(self.view(), ""); self.assertIsNone(self.t.look("v1", at)); self.assertEqual(self.t.approve("legal_reviewer", "lea", "v1", at), "same_person"); self.assertEqual(self.t.approve("owner", "ola", "v1", at), "")
        self.assertEqual(self.t.look("v1", at + 1), [{"case": "a", "topic": "fake", "service": "lynkfiles", "opened": DAY, "closed": DAY, "outcome": "fine", "reason": "match", "people": 1, "changed": False}])
        self.assertIsNotNone(self.t.look("v1", at + 7 * 1440 - 1)); self.assertIsNone(self.t.look("v1", at + 7 * 1440)); self.assertEqual(len(self.t.views.all["v1"]["looks"]), 2)
        self.assertEqual([e["payload"]["open"] for e in self.p.c.store.of(COMPANY, "check.view_looked")], [False, True, True, False])
        self.assertNotIn("ben", json.dumps(self.t.views.lines(self.t.views.all["v1"], [{**x, "country": "RW"} for x in d.desk.cases.values()])))

    def test_a_view_can_be_stopped_at_once(self):
        self.view(); self.t.approve("owner", "ola", "v1", 0); self.assertEqual(self.t.stop("owner", "ola", "v1"), ""); self.assertIsNone(self.t.look("v1", 1)); self.assertEqual(self.t.approve("owner", "ola", "v1", 2), "view")

    def test_the_year_becomes_public_with_two_people_and_never_changes(self):
        for _ in range(12): self.t.ended("partner.paper", "fine", "RW", "rw", "desk", DAY)
        for _ in range(3): self.t.ended("partner.paper", "ended", "RW", "rw", "desk", DAY)
        for c, n in (("RW", 6), ("KE", 2)): [self.t.authority(c, "received", DAY) for _ in range(n)]
        self.assertEqual(self.t.due(DAY), 0); jan = CT.R_day(2027); self.assertEqual(self.t.due(jan), 2026); self.assertEqual(self.t.draft("owner", 2026, jan - 1), "year"); self.assertEqual(self.t.draft("owner", 2026, jan), "")
        self.assertEqual([self.t.publish("owner", "ola", 2026, jan), self.t.publish("owner", "ola", 2026, jan), self.t.publish("legal_reviewer", "lea", 2026, jan + 1)], ["more", "same_person", ""])
        r = self.t.reports.public[0]["report"]; self.assertEqual(r["checks"], {"businesses": {"passed": None, "not_passed": None, "look": 0}})                 # 3 is hidden, so 12 goes too
        self.assertEqual(r["authority"], {"total": {"received": 8, "answered": 0, "refused": 0}, "countries": {"KE": None, "RW": None}})
        self.t.authority("RW", "received", DAY); self.assertEqual(self.t.reports.public[0]["report"], r); self.assertEqual(self.t.due(jan + 2), 0)
        self.assertEqual(self.t.draft("owner", 2026, jan + 2), "reason"); self.assertEqual(self.t.draft("owner", 2026, jan + 2, "One request was counted late"), "")


if __name__ == "__main__":
    unittest.main()
