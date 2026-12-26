"""LynkCheck's papers, badges, access reviews, inspections, sealed bids and draws (CHECK UPDATE, blueprint 117)."""
import unittest

from core import checksealed as Z
from tests.test_check_cases import Desk
from tests.test_check_codes import T0


class Papers(Desk):
    def setUp(self): super().setUp(); self.r = self.p.check_papers

    def test_a_paper_waits_for_a_person_and_says_why_not(self):
        self.r.need(self.m, "owner", "rider", ["insurance"]); self.r.join(self.m, "ana", "rider"); i = self.r.add(self.m, "ana", "insurance", "ab", 50, "ana"); self.assertEqual(self.r.lacks(self.m, "ana", 1), ["insurance"])
        with self.assertRaises(PermissionError): self.r.decide(self.m, "bo", "cashier", i, True)
        with self.assertRaises(ValueError): self.r.decide(self.m, "bo", "manager", i, False)
        with self.assertRaises(ValueError): self.r.decide(self.m, "bo", "manager", i, True, day=50)
        self.r.decide(self.m, "bo", "manager", i, True, day=49); self.assertTrue(self.r.marked(self.m, "ana", 49)); self.assertFalse(self.r.marked(self.m, "ana", 50)); self.assertIsNone(self.r.lacks(self.m, "nobody", 1))
        self.assertEqual(self.r.day(self.m, 38)["remind"], [{"holder": "ana", "kind": "insurance", "days": 12}]); self.assertEqual(self.r.day(self.m, 40)["remind"], [])                      # the 30 and 14 day reminders were missed: told once, with the days that are left

    def test_a_badge_changes_and_stops_at_once(self):
        b = self.r.badge(self.m, "owner", "ana", "staff"); f = self.r.face(b, T0); self.assertEqual(len(f), 6); yes = lambda code, t: self.r.works_here(b, code, 1, t)["yes"]; self.assertEqual([yes(f, T0 + x) for x in (0, 30, 60)], [True, True, False]); self.assertNotEqual(f, self.r.face(b, T0 + 30))
        r = self.r.works_here(b, f, 1, T0); self.assertEqual(r, {"yes": True, "business": "Mama's Kitchen", "kind": "staff"}); n = self.r.badge(self.m, "owner", "ana", "staff"); self.assertFalse(yes(f, T0)); self.assertEqual(self.r.left(self.m, "ana"), 1)
        self.assertEqual(self.r.works_here(n, self.r.face(n, T0), 1, T0), {"yes": False, "business": None, "kind": None}); self.assertEqual(self.r.works_here("made-up", "AAAAAA", 1, T0)["yes"], False)

    def test_is_this_agent_real(self):
        b = self.r.badge(self.m, "owner", "kofi", "agent"); n = self.r.badges[b]["number"]; self.assertEqual(len(n), 8); ask = lambda who="a", proof=None, num=n, day=1, t=T0: self.r.ask(num, who, day, proof, t); say = lambda **k: (ask(**k)["native"], ask(**k)["result"])
        self.assertEqual(ask(), {"native": "number_only", "result": "please_check", "business": "Mama's Kitchen", "kind": "agent"})                                   # a number can be copied, so it is never a yes
        p = self.r.proof(self.m, "kofi", b, T0); self.assertEqual((len(p["numbers"]), p["seconds_left"]), (6, 30 - T0 % 30)); self.assertEqual(ask(proof=f"{p['numbers'][:3]} {p['numbers'][3:]}"), {"native": "here", "result": "passed", "business": "Mama's Kitchen", "kind": "agent"})
        self.assertEqual([say(proof=p["numbers"], t=T0 + x)[0] for x in (110, 190)], ["here", "wrong_proof"]); self.assertEqual(say(who="b", num=n[:-1] + str((int(n[-1]) + 1) % 10)), ("mistyped", "not_passed")); self.assertEqual(ask(who="b", num="12")["native"], "mistyped")
        with self.assertRaises(PermissionError): self.r.proof(self.m, "ama", b, T0)
        self.assertEqual([ask(who="guess")["native"] for _ in range(21)][-2:], ["number_only", "too_many"]); self.assertEqual(ask(who="guess", day=2)["native"], "number_only")
        self.r.leaves(self.m, "kofi", 3, 1); self.assertEqual([say(who="c", day=d) for d in (3, 4)], [("number_only", "please_check"), ("not_here", "not_passed")]); self.r.left(self.m, "kofi"); self.assertEqual(ask(who="d", day=3), {"native": "not_here", "result": "not_passed", "business": None, "kind": None})

    def test_a_copied_badge_is_told_once_and_never_names_anyone(self):
        b = self.r.badge(self.m, "owner", "kofi", "agent"); n = self.r.badges[b]["number"]; seen = lambda: [e["payload"] for e in self.p.c.store.of(self.m, "BadgeMaybeCopied")]; p = self.r.proof(self.m, "kofi", b, T0)["numbers"]; bad = f"{(int(p) + 500_000) % 1_000_000:06d}"
        for who in ("a", "a", "a", "b"): self.r.ask(n, who, 1, bad, T0)
        self.assertEqual((seen(), self.r.copies(self.m, "owner")), ([], []))
        for who in ("c", "d", "e"): self.assertEqual(self.r.ask(n, who, 1, bad, T0)["business"], None)
        self.assertEqual((seen(), self.r.copies(self.m, "owner")), ([{"kind": "agent", "day": 1}], [n])); self.assertEqual([(x["kind"], x["record"], x["check"]) for x in self.p.checks.please_check(self.m)], [("person.works_here", n, "please_check")]); new = self.r.badges[self.r.badge(self.m, "owner", "kofi", "agent")]["number"]; self.assertEqual([self.r.ask(x, "f", 1, None, T0)["native"] for x in (n, new)], ["not_here", "number_only"])

    def test_an_inspection(self):
        i = self.r.item(self.m, "owner", "Fryer", "equipment", [{"id": "clean"}, {"id": "gas", "picture": True}], 90, ["cook"], 10); do = lambda who="ivy", a=(True, True), pic=True, sign=True, day=10: self.r.inspect(i, who, {"clean": a[0], "gas": a[1]}, {"gas": "vault:1"} if pic else {}, sign, day)
        self.assertEqual([self.r.item_state(i, d) for d in (9, 10)], ["waiting", "overdue"])
        with self.assertRaises(PermissionError): do("cook")
        for bad in ({"pic": False}, {"sign": False}):
            with self.assertRaises(ValueError): do(**bad)
        self.assertEqual(do(a=(True, False))["not_right"], ["gas"]); self.assertEqual(self.r.item_state(i, 11), "not_passed"); do(day=12); self.assertEqual([self.r.item_state(i, d) for d in (12, 101, 102)], ["passed", "passed", "overdue"]); self.assertEqual(self.r.due(self.m, 88), [{"item": i, "name": "Fryer", "days": 14, "state": "passed"}])

    def test_a_draw_anyone_can_work_out_again(self):
        z = self.p.check_sealed; d = z.draw(self.m, "owner", "Market prize", T0 + 100, 3, now=T0); [z.enter(d["draw"], f"e{i}", T0 + 1) for i in range(500)]; z.enter(d["draw"], "e7", T0 + 2); self.assertFalse(z.enter(d["draw"], "late", T0 + 100))
        with self.assertRaises(PermissionError): z.finish(d["draw"], ["rain today"], T0 + 99)
        with self.assertRaises(ValueError): z.finish(d["draw"], [], T0 + 100)
        x = z.finish(d["draw"], ["rain today", "seven"], T0 + 100); self.assertEqual((len(x["entries"]), len(set(x["winners"]))), (500, 3)); self.assertEqual(Z.digest(x["secret"]), d["fixed"]); self.assertEqual(Z.order(x["secret"], x["entries"], x["witnesses"])[:3], x["winners"])
        self.assertNotEqual(Z.order(x["secret"], x["entries"], ["rain today", "eight"])[:3], x["winners"]); self.assertEqual(z.finish(d["draw"], ["other words"], T0 + 101), x)                       # once shown it never changes

    def test_plans(self):
        o = self.shop("free.shop", "Free")
        with self.assertRaises(PermissionError): self.r.badge(o, "owner", "ana", "staff")
        with self.assertRaises(PermissionError): self.p.check_sealed.tender(o, "owner", "A", T0 + 9, ["a", "b"], now=T0)


if __name__ == "__main__": unittest.main()
