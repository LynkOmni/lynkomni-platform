"""The cloud side of SUPPORT part 2 gives the same answers as ts/test/support_people.test.ts (rules: catalog/support.v1.json routing)."""
import json, time, unittest
from core import support_route
from services.platform import Platform
from services.support_people import blank

R = support_route.R

class People(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.s = self.p.support; self.q = self.s.people
        self.s.register_agent("ana", "support_agent", "technical"); self.s.register_agent("lea", "support_lead", "technical"); self.s.set_available("lea", False)
        self.ama, self.kofi = (self.p.idp.register_person()["internal"] for _ in range(2))
    def conv(self, category="technical", who=None): return self.s.open_conversation(who or self.ama, category)
    def log(self): return json.dumps([e["payload"] for e in self.p.c.store.of("_support", "support.audit")])

    def test_needs_only_with_a_yes_and_twice_the_time(self):
        self.assertEqual(self.q.set_needs(self.ama, ["more_time"], False), []); self.assertEqual(self.q.idle_days(self.ama), {"remind": [3, 7], "solve": 10})
        self.assertEqual(self.q.set_needs(self.ama, ["more_time", "other"], True), ["more_time"]); self.assertEqual(self.q.idle_days(self.ama), {"remind": [6, 14], "solve": 20})
        c = self.conv(); self.assertEqual(self.q.needs_for("ana", c), ["more_time"])
        with self.assertRaises(PermissionError): self.q.needs_for("lea", c)
        self.assertNotIn("more_time", self.log()); self.assertEqual(self.q.set_needs(self.ama, [], True), [])

    def test_a_hurtful_message_is_covered_and_the_person_reminded_and_paused_but_never_on_what_cannot_wait(self):
        c, T = self.conv(), 1799139600; h = lambda m, mins, conv=None: self.q.heard(conv or c, self.ama, m, "You idiot", T + mins * 60)
        self.assertEqual([h("1", 0), h("2", 0), h("3", 4), h("4", 8)], ["remind", "", "last", "pause"]); self.assertEqual(self.q.covered(c), ["1", "2", "3", "4"])
        self.assertEqual((self.q.waits(c, self.ama, "Hello", T + 600), self.q.waits(c, self.ama, "I want to end my life", T + 600), self.q.waits(c, self.ama, "Hello", T + 1500)), ("paused", "", ""))
        self.assertTrue(self.q.not_hurtful("ana", c, self.ama, "4", T + 660)); self.assertEqual(self.q.waits(c, self.ama, "Hello", T + 660), ""); self.assertEqual(self.q.told(c)[-1][1], "sorry"); self.assertNotIn("idiot", self.log())
        s = self.conv("complaint", self.kofi); self.assertEqual([self.q.heard(s, self.kofi, str(n), "You idiot", T + n * 300) for n in range(3)], ["polite", "polite", "lead"]); self.assertEqual(self.q.waits(s, self.kofi, "Hello", T + 700), "")
        self.assertEqual(self.q.heard(c, self.ama, "9", "Thank you for your kind words", T), "")

    def test_someone_else_only_after_both_said_yes_and_never_on_a_personal_one(self):
        c = self.conv()
        for cat in R["with_you"]["never"]:
            with self.assertRaises(PermissionError, msg=cat): self.q.invite(self.ama, self.conv(cat), "kofi")
        with self.assertRaises(PermissionError): self.q.invite(self.kofi, c, "kofi")
        self.assertEqual(self.q.invite(self.ama, c, "@Kofi", "for_me"), self.q.invite(self.ama, c, "nobody_at_all"))        # the same answer either way
        self.assertFalse(self.q.may_read("kofi", c)); self.q.answer_invite("kofi", c, True); self.assertTrue(self.q.may_write("kofi", c))
        with self.assertRaises(PermissionError): self.q.let_go("ana", c, "kofi")
        self.q.let_go(self.ama, c, "kofi"); self.assertFalse(self.q.may_read("kofi", c)); self.assertNotIn("kofi", self.log().lower())
        for w in ("b1", "b2", "b3", "b4"): self.q.invite(self.ama, c, w)
        with self.assertRaises(ValueError): self.q.invite(self.ama, c, "b5")

    def test_a_time_instead_of_waiting_goes_to_its_helper_and_is_told_once(self):
        MON = 1799139600; self.s.set_available("ana", False); a, b = self.conv(), self.conv(who=self.kofi); free = self.q.free_times(self.ama, a, MON); self.assertGreaterEqual(free[0] * 60 - MON, 3600)
        with self.assertRaises(PermissionError): self.q.free_times(self.kofi, a, MON)
        with self.assertRaises(PermissionError): self.q.choose_time(self.kofi, a, free[0], MON)
        for bad in (True, "9", free[0] + 1): self.assertFalse(self.q.choose_time(self.ama, a, bad, MON)["ok"])
        self.assertTrue(self.q.choose_time(self.ama, a, free[1], MON)["ok"]); self.assertTrue(self.q.choose_time(self.kofi, b, free[1], MON)["ok"]); self.assertNotIn(free[1], self.q.free_times(self.ama, self.conv(), MON))      # two helpers, two talks
        self.assertNotIn(a, self.s.queue("technical")); self.s.set_available("ana", True)
        with self.assertRaises(PermissionError): self.s.take_from_queue("ana", a)
        self.assertTrue(self.q.give_back_time(self.kofi, b)["ok"]); self.assertFalse(self.q.give_back_time(self.kofi, b)["ok"]); self.assertIn(b, self.s.queue("technical"))
        told, real = [], self.p.notifier.notify; self.p.notifier.notify = lambda kind, who, key, *x, **y: (kind == "support_time" and told.append((who, key))) or real(kind, who, key, *x, **y); at = free[1] * 60
        for t in (at - 3600, at - 600, at - 540): self.p.flow.tick("minutely", ["m1"], t)
        self.assertEqual([w for w, _ in told], [self.ama]); self.assertEqual(self.s.get(a)["state"], "queued"); self.p.flow.tick("minutely", ["m1"], at); self.assertEqual(self.s.get(a)["owner"], "ana"); self.assertNotIn(self.ama, self.log())
        u = self.conv("security"); self.assertEqual(self.q.free_times(self.ama, u, MON), [])                               # urgent: helped now, never put off

    def test_a_skill_is_earned_after_five_good_answers_a_lead_read(self):
        self.s.register_agent("newt", "support_agent", "technical", skills=["printing"]); self.s.set_available("newt", False); done = []
        for i in range(5):
            c = self.conv(); done.append(c)
            with self.assertRaises(ValueError): self.q.sample("newt", "devices", c, "x")                                    # not solved yet
            self.s._state(c, "in_progress"); self.s.resolve(c, "ana", True)
            sid = self.q.sample("newt", "devices", c, "Call +233 20 000 1111 or ama@shop.example"); self.assertEqual(self.s.db.execute("select text from support_practice where id=?", (sid,)).fetchone()[0], "Call … or …")
            with self.assertRaises(ValueError): self.q.judge("lea", sid, True)
            self.q.send_sample("newt", sid, "Turn it off and on")
            for other in ("newt", "ana"):
                with self.assertRaises(PermissionError): self.q.judge(other, sid, True)
            self.assertEqual(self.q.judge("lea", sid, True), i == 4)
        self.assertEqual(self.q._skills("newt"), ["devices", "printing"])
        with self.assertRaises(ValueError): self.q.sample("newt", "devices", done[0], "x")

    def test_covered_stays_the_lead_knows_and_a_rest_ends_by_itself(self):
        c = self.conv(); self.assertFalse(self.q.may_rest("ana"))
        with self.assertRaises(PermissionError): self.q.cover("lea", c, "m1")
        self.q.cover("ana", c, "m1"); self.q.cover("ana", c, "m1"); self.assertEqual(self.q.covered(c), ["m1"]); self.assertEqual(self.log().count("covered"), 1); self.assertEqual(self.q.rough("lea"), [c])
        self.q.rest("ana"); self.assertFalse(self.q.may_rest("ana")); w = self.conv(); self.assertEqual(self.s.get(w)["owner_kind"], "queue")
        self.assertFalse(self.q.resting("ana", time.time() + R["rest"]["minutes"] * 60 + 1)); self.q.ready("ana"); self.assertEqual(self.s.get(self.conv())["owner"], "ana")

    def test_a_rest_follows_a_hard_ticket_not_an_easy_one(self):
        c = self.conv(); self.s._state(c, "in_progress"); self.s.resolve(c, "ana", True); self.assertFalse(self.q.may_rest("ana"))
        self.p.billing.set_plan("vip", "lynkpos", "max"); self.p.register("vip", "RW"); h = self.s.open_conversation(self.kofi, "technical", account="vip")
        self.s._state(h, "in_progress"); self.s.resolve(h, "ana", True); self.assertTrue(self.q.may_rest("ana")); self.assertFalse(self.q.may_rest("ana", time.time() + R["rest"]["within"] * 60 + 5))

    def test_a_changed_problem_waits_until_someone_practised_it(self):
        ask = lambda: self.s.open_conversation(self.ama, "technical", issue="printer")
        self.assertEqual(self.s.get(ask())["owner"], "ana"); self.assertEqual(self.q.fresh_for("ana"), [])
        with self.assertRaises(ValueError): self.q.release(["printer", "no_such_problem"])
        self.assertFalse(self.q.is_fresh("printer")); self.q.release(["printer"]); w = ask(); self.assertEqual(self.s.get(w)["owner_kind"], "queue")
        with self.assertRaises(PermissionError): self.s.take_from_queue("ana", w)
        self.assertEqual(self.s.get(self.conv())["owner"], "ana")                                                   # every other ticket still comes
        with self.assertRaises(ValueError): self.q.sample_fresh("ana", "printer")
        with self.assertRaises(PermissionError): self.q.write_sample("ana", "printer", "x")
        self.q.write_sample("lea", "printer", "The printer stopped, call +233 20 000 1111"); self.assertEqual(self.q.fresh_for("lea"), []); self.assertEqual(self.q.fresh_for("ana"), [{"issue": "printer", "sample": True}])
        a = self.q.sample_fresh("ana", "printer"); self.q.send_sample("ana", a, "Turn it off"); self.assertFalse(self.q.judge("lea", a, False))
        with self.assertRaises(PermissionError): self.s.take_from_queue("ana", w)
        b = self.q.sample_fresh("ana", "printer"); self.assertNotEqual(a, b); self.q.send_sample("ana", b, "Update the driver, then print a test page"); self.assertTrue(self.q.judge("lea", b, True))
        self.s.take_from_queue("ana", w); self.assertEqual(self.s.get(w)["owner"], "ana"); self.assertEqual(self.s.get(ask())["owner"], "ana")
        self.q.release(["printer"]); self.assertEqual(self.s.get(ask())["owner_kind"], "queue")                       # changed again: practised again

    def test_only_someone_who_can_solve_it_takes_it_from_the_line(self):
        self.s.set_available("ana", False); w = self.s.open_conversation(self.ama, "technical", issue="printer"); self.s.register_agent("newt", "support_agent", "technical", skills=["printing"])
        with self.assertRaises(PermissionError): self.s.take_from_queue("newt", w)
        self.s.take_from_queue("lea", w); self.assertEqual(self.s.get(w)["owner"], "lea")

    def test_blank_takes_out_everything_personal(self):
        self.assertEqual(blank("LOCASE-2101-7710-0042 @kofi.shop 4111 1111 1111 1111"), "… … …")

if __name__ == "__main__": unittest.main()
