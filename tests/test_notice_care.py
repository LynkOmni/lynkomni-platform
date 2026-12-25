"""NOTICE for people, teams and guests (services/notice_care.py)."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import notice as N  # noqa: E402
from services.messages import Notifier  # noqa: E402
from services.notice_care import NoticeCare, UndoFirst  # noqa: E402
from services.notify_settings import Settings  # noqa: E402

MON10 = 1_800_266_400 - (1_800_266_400 % 86400) + 10 * 3600           # ten in the morning, UTC


class Care(unittest.TestCase):
    def setUp(self):
        self.n = Notifier(); self.off = {}; self.told = []
        self.c = NoticeCare(self.n, Settings(self.n), on_shift=lambda p: self.off.get(p), emit=lambda *a: self.told.append(a))

    def send(self, kind, person, ev, now=MON10, **kw):
        return self.c.notify(kind, person, ev, now, **{"business": "b1", **kw})

    def test_how_much_never_lowers_danger_or_security(self):
        self.c.set_how_much("ama", "danger")
        self.assertEqual(self.send("order_step", "ama", "e1")["channels"], ["bell"])
        self.assertEqual(self.send("new_sign_in", "ama", "e2", business=None)["rings"], "ring")
        self.assertEqual(self.send("protection_alert", "ama", "e3")["rings"], "ring")

    def test_off_shift_waits_and_the_sender_sees_it_first(self):
        self.off["jean"] = False
        self.assertEqual(self.send("staff_request", "jean", "e1")["rings"], "off_shift")
        self.assertEqual(self.c.before_sending("ama", "jean", "staff_request", MON10 + 9)["start"], "then")
        self.assertEqual(self.c.before_sending("ama", "jean", "protection_alert")["start"], "now")
        self.c.send_at("jean", "staff_request", "e9", MON10 + 9, business="b1"); self.c.send_at("jean", "staff_request", "e10", MON10 + 9, business="b1")
        self.assertEqual(self.c.withdraw("e9"), 1); self.assertEqual(self.c.due(MON10), []); self.off["jean"] = True
        self.assertEqual([r["rings"] for r in self.c.due(MON10 + 9)], ["ring"])

    def test_everything_about_one_thing_stops_at_once(self):
        r = self.send("booking_confirmed", "ama", "e1", record="B7")
        self.c.pause_about("ama", ["B7"])
        self.assertTrue(self.n.lines[r["nid"]]["cleared"])
        self.assertEqual(self.send("booking_reminder", "ama", "e2", record="B7")["state"], "suppressed")
        self.c.start_again("ama", ["B7"]); self.assertNotEqual(self.send("booking_reminder", "ama", "e3", record="B7")["state"], "suppressed")

    def test_a_copy_only_after_a_yes(self):
        self.c.ask_copy("ama", "ben"); self.send("protection_alert", "ama", "e1")
        self.assertFalse([l for l in self.n.lines.values() if l["person"] == "ben"])
        self.c.answer_copy("ben", "ama", True); self.send("protection_alert", "ama", "e2"); self.send("order_step", "ama", "e3")
        self.assertEqual([l["kind"] for l in self.n.lines.values() if l["person"] == "ben"], ["protection_alert"])
        self.c.end_copy("ama", "ben"); self.send("protection_alert", "ama", "e4")
        self.assertEqual(len([l for l in self.n.lines.values() if l["person"] == "ben"]), 1)

    def test_not_for_me_goes_to_the_right_person_and_only_suggests(self):
        r = self.send("staff_request", "ama", "e1", role="manager")
        self.c.not_for_me(r["nid"], "ama", "ben", MON10)
        self.assertEqual(self.n.lines[r["nid"]]["done_by"], "ben"); self.assertEqual(self.told[0][1], "suggestion")
        own = self.send("new_sign_in", "ama", "e2", business=None)
        with self.assertRaises(PermissionError):
            self.c.not_for_me(own["nid"], "ama", "ben", MON10)

    def test_one_cause_one_line_and_no_person_in_the_noise_report(self):
        facts = [{"id": i, "kind": "device_health", "place": "shop", "device": d, "at": MON10 + i} for i, d in enumerate(("till", "camera", "fridge", "printer"))]
        out = self.c.one_line("b1", facts, "manager", ["ama"], MON10)
        self.assertEqual([(w, k) for w, k, _ in out], [("cause", 4)])
        self.send("staff_request", "ama", "x1", role="cashier")
        self.assertNotIn("ama", str(self.c.noise("b1", MON10)))

    def test_too_many_for_the_job_tells_the_role_not_the_person(self):
        for i in range(N.REG["team"]["job_limit_an_hour"]["rider"] + 1):
            self.c.rung.append({"person": "ben", "role": "rider", "business": "b1", "kind": "staff_request", "at": MON10, "nid": str(i)})
        self.assertEqual(self.c.over_limit("b1", MON10 + 60), ["rider"])

    def test_must_read_drill_trial_and_last_week(self):
        self.c.must_read("b1", "notice1", ["ama", "ben"]); self.c.have_read("b1", "notice1", "ama")
        self.assertEqual(self.c.unread("b1", "notice1"), ["ben"])
        d = self.c.drill("leak", MON10, [{"seconds": None}, {"seconds": 40}]); self.assertEqual((d["answered_at_step"], d["practice"]), (2, True))
        self.assertFalse(self.c.drill_due("leak", MON10 + 86400)); self.assertTrue(self.c.drill_due("leak", MON10 + 31 * 86400))
        self.assertEqual([self.c.trial(5, 5), self.c.trial(100, 9), self.c.trial(100, 10)], ["trying", "open_to_all", "stopped"])
        self.send("order_step", "ama", "e1"); self.send("new_sign_in", "ama", "e2", business=None)
        self.assertEqual((self.c.last_week("ama", MON10 + 60), self.c.last_week("ama", MON10 + 60, "danger")), (2, 1))

    def test_a_guest_is_told_about_one_thing_until_it_is_over(self):
        self.c.tell_me("queue_ticket", "T1", "push:1", MON10)
        self.assertEqual(self.c.guest_step("queue_ticket", "T1", MON10 + 1), "push:1"); self.assertIsNone(self.c.guest_step("queue_ticket", "T2", MON10 + 1))
        self.assertEqual(self.c.guest_step("queue_ticket", "T1", MON10 + 2, over=True), "push:1"); self.assertIsNone(self.c.guest_step("queue_ticket", "T1", MON10 + 3))
        with self.assertRaises(ValueError):
            self.c.tell_me("vote", "V1", "push:1", MON10)

    def test_ten_seconds_to_undo(self):
        done = []; u = UndoFirst(lambda n, a: done.append((n, a)))
        u.act("1", "approve", 100); self.assertTrue(u.undo("1")); u.act("2", "deny", 100); u.tick(109); self.assertEqual(done, [])
        u.tick(110); self.assertEqual(done, [("2", "deny")]); self.assertEqual(u.act("3", "acknowledge", 100, danger=True), "done")

    def test_quiet_times_need_a_reason_a_day_and_two_times(self):
        for bad in (("party", [0], 1, 2), ("sleep", [], 1, 2), ("sleep", [7], 1, 2), ("sleep", [0], 5, 5)):
            with self.assertRaises(ValueError):
                self.c.add_quiet("ama", *bad)


T0 = 1_800_000_000


class LastPieces(Care):
    def test_fewer_like_this_waits_in_the_bell_and_never_for_danger(self):
        self.c.fewer("ama", "order_step"); r = self.c.notify("order_step", "ama", "e1", T0, business="b", contacts=("bell", "push")); self.assertEqual((r["rings"], r["channels"]), ("fewer", ["bell"]))
        self.c.fewer("ama", "order_step", False); self.assertEqual(self.c.notify("order_step", "ama", "e2", T0, business="b", record="2", contacts=("bell", "push"))["rings"], "ring")
        for k in ("protection_alert", "new_sign_in"): self.assertRaises(PermissionError, self.c.fewer, "ama", k)

    def test_not_for_me_without_a_name_goes_to_who_hands_out_the_work(self):
        r = self.c.notify("staff_request", "ben", "e", T0, business="b"); self.assertRaises(PermissionError, self.c.not_for_me, r["nid"], "ben")
        self.c.lead = lambda b, p: "ama"; self.c.not_for_me(r["nid"], "ben", now=T0); self.assertEqual(self.c.n.lines[r["nid"]]["done_by"], "ama")

    def test_put_off_until_it_is_done_and_never_danger(self):
        r = self.c.notify("staff_request", "ama", "e", T0, business="b"); self.c.snooze(r["nid"], "ama", 30, T0, until_done=True)
        self.assertEqual([self.c.ring_again(T0 + m * 60) for m in (29, 30, 45, 60)], [[], [r["nid"]], [], [r["nid"]]]); self.c.n.act(r["nid"], "ama"); self.assertEqual(self.c.ring_again(T0 + 7200), [])
        d = self.c.notify("protection_alert", "ama", "d", T0, business="b"); self.assertRaises(PermissionError, self.c.snooze, d["nid"], "ama", 30, T0); self.assertRaises(ValueError, self.c.snooze, r["nid"], "ama", 1, T0)

    def test_after_a_disaster_only_danger_uses_the_line(self):
        self.c.set_disaster("RW", True); f = lambda k, e, c: self.c.notify(k, "ama", e, T0, business="b", record=e, country=c, contacts=("bell", "push"))
        self.assertEqual([f("order_step", "1", "RW")["channels"], "push" in f("protection_alert", "2", "RW")["channels"], "push" in f("order_step", "3", "CM")["channels"]], [["bell"], True, True])
        self.c.set_disaster("RW", False); self.assertIn("push", f("order_step", "4", "RW")["channels"])

    def test_a_proof_shows_any_later_change_and_carries_no_words_or_person(self):
        for i in range(3): self.c.prove(self.c.notify("staff_request", "secret-ama", f"e{i}", T0 + i, business="b", record=str(i), facts={"n": f"Secret {i}"})["nid"])
        self.assertIsNone(self.c.proofs_hold()); self.assertNotIn("ecret", str(self.c.proofs))
        self.c.proofs[1]["at"] -= 3600; self.assertEqual(self.c.proofs_hold(), 1)

    def test_rotas_and_rules_come_in_and_wait_for_another_person(self):
        self.assertEqual(self.c.move_in("b", "on_call", [{"ref": "1", "team": "night", "staff": "ama", "from": "2026-12-25", "to": "2026-12-26", "step": 1}, {"ref": "2", "team": "night", "staff": "ben", "from": "2026-12-25", "to": "2026-12-26", "step": 2}], "boss")["to_match"], [])
        self.assertEqual(self.c.on_call_now("b", "night", "2026-12-25"), []); self.assertRaises(PermissionError, self.c.approve_moved, "b", "on_call", "boss")
        self.c.approve_moved("b", "on_call", "omar"); self.assertEqual([self.c.on_call_now("b", "night", d, s) for d, s in (("2026-12-26", 1), ("2026-12-26", 2), ("2026-12-27", 1))], [["ama"], ["ben"], []])
        self.assertEqual(self.c.move_in("b", "notice_rules", [{"ref": "1", "kind": "device_health", "team": "it", "after_s": 0}, {"ref": "2", "kind": "disk full", "team": "it", "after_s": 0}], "boss")["to_match"], ["disk full"]); self.assertRaises(ValueError, self.c.approve_moved, "b", "notice_rules", "omar")


class TheApi(unittest.TestCase):
    def test_a_business_app_tells_its_own_people_only_and_once(self):
        from tests.test_api_routes import Base
        t = Base("setUp"); t.setUp(); sid = t.p.hr.add("m1", "boss", "permanent", "2026-01-01", "x"); body = {"person": sid, "kind": "task_assigned", "about": "job-17"}
        self.assertEqual(t.ok("chat:notices.write", "POST", body=body), {"id": "job-17", "person": sid, "state": "taken"})
        self.assertEqual(len([l for l in t.p.notifier.lines.values() if l["person"] == sid]), 1)
        self.assertEqual(t.ok("chat:notices.write", "POST", body=body)["state"], "told_before"); self.assertEqual(len([l for l in t.p.notifier.lines.values() if l["person"] == sid]), 1)
        t.p.notice_care.set_how_much(sid, "danger"); self.assertEqual(t.ok("chat:notices.write", "POST", body={**body, "about": "job-18"})["state"], "taken")   # their choice is never told to the app
        other = t.p.hr.add("m2", "boss", "permanent", "2026-01-01", "y"); self.assertEqual(t.ask("chat:notices.write", "POST", body={**body, "person": other})[0], 404)
        for bad in ("protection_alert", "new_sign_in", "order_step"): self.assertEqual(t.ask("chat:notices.write", "POST", body={**body, "kind": bad})[0], 422, bad)


if __name__ == "__main__":
    unittest.main()
