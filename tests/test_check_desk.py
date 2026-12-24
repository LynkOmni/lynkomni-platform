"""LynkCheck's staff review desk (catalog/check-desk.v1.json; build section 12, table 117.16), step by step and figure by figure."""
import json, os, subprocess, sys, unittest

from core import check_desk as CD, control_watch as W
from services.control import COMPANY
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = 1_798_113_600 // 60                                                     # noon on 24 December 2026 in UTC, in minutes
STAFF = {"ada": "check_lead", "ben": "check_reviewer", "cyr": "check_reviewer", "dia": "check_reviewer", "ola": "owner"}
ALL = ["both", "source", "shared", "registry"]


class TheDesk(unittest.TestCase):
    def desk(self, again=lambda i: False):
        d = CD.Desk(STAFF, again)
        for p in ("ada", "ben", "cyr", "dia"):
            for _ in range(10): d.train(p, True)
        return d

    def yes(self, d, who, i, at, outcome="fine", reason=None): return d.decide(who, i, outcome, reason or CD.D["outcomes"][outcome][0], "I looked", ALL, at)

    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "check_desk_vectors.py"), "--check"]).returncode, 0)

    def test_the_one_due_first_and_never_a_choice(self):
        d = self.desk(); d.open("slow", "result", "lynkhr", {"says_wrong": 1}, T); d.open("fast", "fake", "lynkfiles", {"reported": 3}, T + 5)
        self.assertEqual(d.next("ben", T + 10), ("fast", "")); self.assertEqual(d.next("ben", T + 11), ("fast", "")); self.assertEqual(d.next("cyr", T + 11), ("slow", ""))
        self.assertEqual(d.next("ola", T + 11), ("", "none")); self.assertEqual(self.yes(d, "cyr", "fast", T + 12), "case")

    def test_nobody_looks_at_their_own_or_at_someone_they_know(self):
        d = self.desk(); d.open("a", "not_me", "lynkhr", {"not_started": 1}, T, ["ben"])
        self.assertEqual(d.next("ben", T), ("", "none")); self.assertEqual(d.next("cyr", T), ("a", "")); self.assertEqual(d.know("cyr", "a", T), "")
        self.assertEqual(d.next("cyr", T), ("", "none")); self.assertEqual(d.next("dia", T), ("a", ""))

    def test_a_decision_needs_every_tick_a_reason_and_words(self):
        d = self.desk(); d.open("a", "result", "lynkhr", {"says_wrong": 1}, T); d.next("ben", T)
        self.assertEqual([d.decide("ben", "a", *x, T) for x in (("maybe", "match", "w", ALL), ("fine", "match", "w", ["both"]), ("fine", "copied", "w", ALL), ("fine", "match", "  ", ALL), ("fine", "match", "w", ALL))], ["outcome", "ticks", "reason", "words", ""])

    def test_two_people_and_a_lead_when_they_differ(self):
        d = self.desk(); d.open("a", "connected", "lynkid", {"same_device": 40}, T); d.next("ben", T); self.assertEqual(self.yes(d, "ben", "a", T), "more")
        self.assertEqual(d.next("ben", T), ("", "none")); d.next("cyr", T); self.assertEqual(self.yes(d, "cyr", "a", T, "not_fine"), "more")
        self.assertEqual(d.next("dia", T), ("", "none")); self.assertEqual(d.next("ola", T), ("a", "")); self.assertEqual(self.yes(d, "ola", "a", T, "not_fine"), "")
        x = d.cases["a"]; self.assertEqual((x["outcome"], x["state"], len(x["looks"])), ("not_fine", "closed", 3))

    def test_the_hidden_second_look(self):
        d = self.desk(lambda i: True); d.open("a", "fake", "lynkfiles", {"reported": 1}, T); d.next("ben", T); self.assertEqual(self.yes(d, "ben", "a", T), "")
        self.assertEqual(d.cases["a"]["due"], T + 7200); self.assertEqual(d.next("ben", T), ("", "none")); d.next("cyr", T); self.assertEqual(d.ask("cyr", "a", T), "second")
        self.assertEqual(self.yes(d, "cyr", "a", T, "not_fine"), "more"); self.assertEqual(d.next("ada", T), ("a", "")); self.assertEqual(self.yes(d, "ada", "a", T, "not_fine"), "")
        self.assertEqual((d.cases["a"]["outcome"], d.cases["a"]["changed"]), ("not_fine", True)); self.assertIsNone(d.board(T)["again"])
        for i in "bcde": d.open(i, "fake", "lynkfiles", {"reported": 1}, T); d.next("ben", T); self.yes(d, "ben", i, T); d.next("cyr", T); self.yes(d, "cyr", i, T)
        self.assertEqual(d.board(T)["again"], {"all": 5, "same": 4})

    def test_one_in_ten_is_looked_at_again(self): self.assertTrue(900 <= sum(CD.looked_again(f"c{i}") for i in range(10_000)) <= 1100)

    def test_training_first(self):
        d = CD.Desk(STAFF); d.open("a", "fake", "lynkfiles", {"reported": 1}, T)
        for k in range(10): self.assertEqual(d.train("ben", k > 1), False)                                  # 8 of 10
        self.assertEqual(d.next("ben", T), ("", "training")); self.assertTrue(d.train("ben", True)); self.assertEqual(d.next("ben", T), ("a", ""))   # 9 of the last 10

    def test_the_clock_stops_while_more_is_asked(self):
        d = self.desk(); d.open("a", "fake", "lynkfiles", {"reported": 1}, T); d.next("ben", T); d.ask("ben", "a", T + 10); self.assertEqual(d.board(T + 9999)["late"], 0)
        self.assertEqual(d.answered("a", T + 2010), ""); self.assertEqual(d.cases["a"]["due"], T + 1440 + 2000)
        self.assertEqual(d.next("cyr", T + 3440), ("a", "")); self.yes(d, "cyr", "a", T + 3440); self.assertEqual(d.in_time(T, T + 9999), {"good": 1, "all": 1})

    def test_held_too_long_goes_back_and_a_day_has_an_end(self):
        d = self.desk(); d.open("a", "fake", "lynkfiles", {"reported": 1}, T); d.next("ben", T); self.assertEqual(self.yes(d, "ben", "a", T + 30), "case"); self.assertEqual(d.next("cyr", T + 30), ("a", ""))
        for k in range(41): d.open(f"n{k:02d}", "result", "lynkhr", {"says_wrong": 1}, T + 40)
        for k in range(40): self.assertEqual(self.yes(d, "dia", d.next("dia", T + 41)[0], T + 41), "")
        self.assertEqual(d.next("dia", T + 42), ("", "limit")); self.assertNotEqual(d.next("dia", T + 1441)[0], "")


class InTheCloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.k = self.p.check_desk
        for p, r in STAFF.items(): self.k.staff(p, r)
        for p in ("ada", "ben", "cyr"):
            for _ in range(10): self.k.desk.train(p, True)
        self.k.desk.again = lambda i: i == "again"

    def go(self, who, i, outcome="fine", at=T): self.assertEqual(self.k.next(who, at)[0], i); return self.k.decide(who, i, outcome, CD.D["outcomes"][outcome][0], "I looked", ALL, at)

    def test_the_service_is_told_once_and_again_only_when_it_changed(self):
        got = []; self.k.when_decided("fake", lambda *x: got.append(x))
        self.k.hand_over("again", "fake", "lynkfiles", {"reported": 2}, T); self.go("ben", "again"); self.assertEqual(got, [("again", "fine", False)])
        self.go("cyr", "again", "not_fine"); self.assertEqual(len(got), 1); self.go("ola", "again", "not_fine"); self.assertEqual(got[1:], [("again", "not_fine", True)])

    def test_the_sensitive_kinds_need_two_people(self):
        self.k.result_is_wrong("a", "account.identity", "lynkid", T); self.k.result_is_wrong("b", "queue.ticket", "lynkqueue", T)
        self.assertEqual([self.k.desk.cases[i]["need"] for i in "ab"], [2, 1])

    def test_codes_only_and_every_look_is_logged(self):
        for bad in ({"reported": "Jean"}, {"reported": 0}, {"reported": True}):
            with self.assertRaises(ValueError): self.k.hand_over("x", "fake", "lynkfiles", bad, T)
        self.assertEqual(self.k.hand_over("x", "fake", "lynkfiles", {"phone": 7}, T), "sign")
        self.k.hand_over("a", "fake", "lynkfiles", {"reported": 2}, T); self.k.next("ben", T); self.k.next("ben", T); self.k.know("ben", "a", T); self.go("cyr", "a")
        kinds = [t for t in ("check.desk_opened", "check.desk_looked", "check.desk_passed", "check.desk_decided") for _ in self.p.c.store.of(COMPANY, t)]
        self.assertEqual(kinds, ["check.desk_opened", "check.desk_looked", "check.desk_looked", "check.desk_passed", "check.desk_decided"])
        self.assertNotIn("I looked", json.dumps([e["payload"] for e in self.p.c.store.of(COMPANY, "check.desk_decided")]))

    def test_someone_who_leaves_gives_their_case_back(self):
        self.k.hand_over("a", "fake", "lynkfiles", {"reported": 2}, T); self.k.next("ben", T); self.k.staff("ben", ""); self.assertEqual(self.k.next("ben", T), ("", "role")); self.assertEqual(self.k.next("cyr", T)[0], "a")
        with self.assertRaises(PermissionError): self.k.board("check_reviewer", T)

    def test_the_control_center_row(self):
        for n in range(20): self.k.hand_over(f"c{n:02d}", "fake", "lynkfiles", {"reported": 1}, T)
        for n in range(20): self.go("ben", f"c{n:02d}", at=T + (100 if n < 18 else 1441))                         # 18 of 20 by their day: 90%
        row = next(r for r in self.p.control.health("2026-12-26T12:00:00Z") if r["kind"] == "review")
        self.assertEqual(row["now"], {"good": 18, "all": 20}); self.assertEqual(W.judge(row)["state"], "look"); self.assertEqual(W.judge(row)["now"], 9000)


if __name__ == "__main__":
    unittest.main()
