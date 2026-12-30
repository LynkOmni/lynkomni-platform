"""The owner's own rules for a section and a place (LynkQueue, EVERY OPTION piece 1): every figure is worked out by hand beside it."""
import json, subprocess, sys, os
from datetime import timedelta

from core import queue_rules as X
from dv.box import LocalRejection
from people.queue import DAY
from tests.test_queue import AT, PHONE, T0, QueueTests as Base

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Rules(Base):
    def again(self, now=T0): self.k.setup(self.q.pack(self.dev, now=now))
    def rule(self, code, **r): self.assertEqual(self.q.set_rules(self.m, self.place, code, r, self.boss, now=T0), []); self.again()
    def at(self, t): self.box.clock = AT(t)
    def refused(self, section="GEN"):
        with self.assertRaises(LocalRejection) as e: self.k.issue(section)
        return str(e.exception)

    def test_vectors_and_page_are_up_to_date(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "queue_rules_vectors.py"), "--check"]).returncode, 0)

    def test_only_a_manager_and_nothing_wrong_is_kept(self):
        with self.assertRaises(PermissionError): self.q.set_rules(self.m, self.place, "GEN", {"most": 5}, self.staff)
        self.assertEqual(self.q.set_rules(self.m, self.place, "GEN", {"most": 0, "goal": 4, "vip": 1}, self.boss), ["vip", "most", "goal"]); self.assertNotIn("rules", self.q._sections(self.place)[0])
        self.assertEqual(self.q.set_calling(self.m, self.place, {"order": "vip"}, self.boss), ["order"]); self.assertEqual(self.q.name_counter(self.m, self.c1, "x" * 21, self.boss), ["name"])
        self.assertEqual(self.q.name_counter(self.m, self.c1, " Room  4 ", self.boss), []); self.assertEqual(self.q._counters(self.place)[0]["name"], "Room 4")
        with self.assertRaises(ValueError): self.q.set_rules(self.m, self.place, "ZZZ", {}, self.boss)

    def test_the_most_tickets_of_a_day_and_no_new_ones(self):
        """At most 2 today: the third is refused on the device and on the phone; tomorrow there are 2 again. Then a stop: nobody new, but who waits is served."""
        self.rule("GEN", most=2); self.give(2); self.assertEqual(self.refused(), "day_full"); self.sync(); self.assertEqual(self.q.join(self.m, self.place, "GEN", "link", PHONE, now=T0)["reason"], "day_full"); self.k.issue("LAB")
        self.at(T0 + DAY); self.give(2); self.assertEqual(self.refused(), "day_full")
        self.rule("GEN", stop=True); self.assertEqual(self.refused(), "no_new_tickets"); self.assertEqual(self.q.join(self.m, self.place, "GEN", "link", PHONE, now=T0 + DAY)["reason"], "no_new_tickets")
        self.k.counter_state(self.c1, "open"); self.assertTrue(self.k.call_next(self.c1)["number"].startswith("GEN-"))

    def test_other_hours_on_other_days(self):
        """The day of T0 is open 8 to 17, the day after is closed, the day after that 20:00 to 02:00 (its last two hours fall on the fourth day)."""
        from people import common
        wd = common.weekday(common.local("UTC", T0)[0]); days = [None] * 7; days[wd] = [480, 1020]; days[(wd + 2) % 7] = [1200, 120]; self.rule("GEN", days=days)
        t = self.k.issue("GEN")["ticket_id"]; self.assertEqual(self.k.tickets[t]["until"] - self.k._abs(), 2 * 1440 + 1200 - 540)              # 09:00 today until 20:00 in two days
        for add, open_ in ((DAY, False), (2 * DAY, False), (2 * DAY + 11 * 3600 + 60, True), (2 * DAY + 16 * 3600, True), (2 * DAY + 18 * 3600, False)):   # 09:00, 09:00, 20:01, 01:00, 03:00
            self.at(T0 + add); self.assertEqual(self.q.join(self.m, self.place, "GEN", "link", f"+2376500{add}", now=T0 + add).get("reason"), None if open_ else "section_closed", add)
            if open_: self.k.issue("GEN")
            else: self.assertEqual(self.refused(), "section_closed")

    def test_who_is_called_next(self):
        """GEN at 09:00 and 09:10, LAB at 09:05. In the list: GEN, GEN, LAB. Longest wait: 09:00, 09:05, 09:10. Goals GEN 30 and LAB 10 minutes:
        LAB is due 09:15, GEN 09:30 and 09:40: LAB comes first. Between 9 and 10 the place follows the goal, after that the list."""
        self.q.set_counter_sections(self.m, self.c1, ["GEN", "LAB"], self.boss); a = self.k.issue("GEN")["ticket_id"]; self.at(T0 + 300); b = self.k.issue("LAB")["ticket_id"]; self.at(T0 + 600); c = self.k.issue("GEN")["ticket_id"]
        line = lambda: self.k.order(sections=["GEN", "LAB"])  # noqa: E731
        self.assertEqual(line(), [a, c, b]); self.assertEqual(self.q.set_calling(self.m, self.place, {"order": "longest"}, self.boss), []); self.again(); self.assertEqual(line(), [a, b, c])
        self.rule("GEN", goal=30); self.rule("LAB", goal=10); self.q.set_calling(self.m, self.place, {"order": "list", "hours": [[540, 600, "goal"]]}, self.boss); self.again(); self.assertEqual(line(), [b, a, c])
        self.k.counter_state(self.c1, "open"); self.assertEqual(self.k.call_next(self.c1)["ticket_id"], b); self.k.served(self.c1); self.at(T0 + 3600); self.assertEqual(line(), [a, c]); self.assertEqual(self.k.order("GEN"), [a, c])

    def test_priority_keeps_its_place_whatever_the_way(self):
        self.q.set_calling(self.m, self.place, {"order": "longest"}, self.boss); self.again(); one = [self.k.issue("GEN")["ticket_id"] for _ in range(4)]; p = self.k.issue("GEN", priority=True, by=self.boss)["ticket_id"]
        self.assertEqual(self.k.order(sections=["GEN", "LAB"]), one[:3] + [p] + one[3:])

    def test_the_usual_time_the_goal_and_when_the_turn_is_near(self):
        """12 minutes typed: 1 person before you and one open counter is 24 minutes. A goal of 15: after 16 minutes LynkAssist says open another counter."""
        self.rule("GEN", usual=12, goal=15, near=2); self.k.counter_state(self.c1, "open"); g = [self.k.issue("GEN", via="smartphone", phone_mark=f"m{n}")["ticket_id"] for n in range(3)]
        self.assertEqual(self.k.wait(g[1]), 24); self.assertEqual(self.k.please_come(), g[:2]); self.sync(); self.assertFalse(self.q.live(self.m, self.place, now=T0 + 15 * 60)["sections"][0]["suggest_open_counter"]); self.assertTrue(self.q.live(self.m, self.place, now=T0 + 16 * 60)["sections"][0]["suggest_open_counter"])
        self.k.learn["GEN"] = 900; self.again(); self.assertEqual(self.k.learn["GEN"], 900); self.rule("GEN", usual=20); self.assertEqual(self.k.avg["GEN"], 20)              # what was learned stays until the owner types another time


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Rules, n, None)
