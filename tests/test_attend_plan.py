"""The plan of LynkAttend (EVERY OPTION, piece 2): people/attend_plan.py on core/attend_plan.py. Every expected figure is worked out by hand."""
import unittest

from contract.tools.validate_contract import uuid4
from core import attend_plan as P
from tests.test_attendance import DAY, T0, AttendanceTests as Base

H = 3600


class Plan(unittest.TestCase):
    person, door, sync = Base.person, Base.door, Base.sync

    def setUp(self):
        Base.setUp(self); self.p1, self.pin = self.person("A6F87399"); self.p2, _ = self.person("B1112223", name="Eric"); self.pl = self.a.plan; self.d0 = self.a._local(self.a._tz(self.p1), T0)[0]; self.mon = P.monday(self.d0)
        for i, n, a, b in (("e", "Early", 360, 840), ("l", "Late", 840, 1320), ("n", "Night", 1320, 1800)): self.pl.set_shift(self.m, i, {"name": n, "start": a, "end": b}, self.boss, now=T0)
        self.pl.set_pattern(self.m, "w", {"name": "Two weeks", "days": ["e"] * 5 + [None] * 2 + ["n"] * 5 + [None] * 2}, self.boss, now=T0)

    def test_a_pattern_of_two_weeks_runs_on_and_one_day_can_change(self):
        """Week 1 early Monday to Friday, week 2 nights; the third week is week 1 again. The Monday after nights is not short: Friday's night ends Saturday 06:00."""
        self.pl.use(self.m, [self.p1, self.p2], "w", self.mon + 3, self.boss, now=T0); d = self.pl.days(self.m, self.p1, self.mon, self.mon + 14, self.boss, now=T0)
        self.assertEqual([x[2] for x in d["days"]], ["e"] * 5 + [None] * 2 + ["n"] * 5 + [None] * 2 + ["e"]); self.assertEqual(d["short_rest"], [])
        self.pl.change_day(self.m, self.p1, self.mon + 1, "l", self.boss, now=T0); self.pl.change_day(self.m, self.p1, self.mon + 3, None, self.boss, now=T0); d = self.pl.days(self.m, self.p1, self.mon, self.mon + 6, self.p1, now=T0)
        self.assertEqual([x[1:] for x in d["days"][:4]], [["shift", "e"], ["changed", "l"], ["shift", "e"], ["off", None]]); self.assertEqual([x - self.mon for x in d["short_rest"]], [2])     # late ends 22:00, early begins 06:00: 8 hours
        self.pl.change_day(self.m, self.p1, self.mon + 1, "pattern", self.boss, now=T0); self.assertEqual(self.pl.days(self.m, self.p1, self.mon + 1, self.mon + 1, self.p1, now=T0)["days"][0][1], "shift")
        for bad in (("drop_shift", "e"), ("drop_pattern", "w")): self.assertRaisesRegex(ValueError, "used", getattr(self.pl, bad[0]), self.m, bad[1], self.boss)
        self.assertRaises(PermissionError, self.pl.days, self.m, self.p1, self.mon, self.mon, self.p2)

    def test_people_for_each_hour_with_a_night_that_began_the_day_before(self):
        self.pl.use(self.m, [self.p1, self.p2], "w", self.mon, self.boss, now=T0); self.pl.set_needs(self.m, [{"from": 360, "to": 480, "people": 3}], self.boss, now=T0)
        c = {h: x for h, *x in self.pl.cover(self.m, self.mon, self.boss, now=T0)}; self.assertEqual((c[6], c[7], c[8], c[13]), ([2, 3], [2, 3], [2, 0], [2, 0])); self.assertNotIn(14, c)
        c = {h: x for h, *x in self.pl.cover(self.m, self.mon + 8, self.boss, now=T0)}; self.assertEqual((c[0], c[5], c[6], c[22]), ([2, 0], [2, 0], [0, 3], [2, 0]))

    def test_leave_for_days_or_half_a_day_and_a_warning_that_never_refuses(self):
        self.pl.set_most(self.m, 1, self.boss, now=T0); add = lambda *a, **k: self.pl.add_leave(self.m, *a, now=T0, **k); self.assertEqual(add(self.p1, self.d0, self.d0 + 4, "whole", self.boss), [])
        self.assertEqual(add(self.p2, self.d0 + 4, self.d0 + 4, "morning", self.boss), [[self.d0 + 4, 2]]); self.assertEqual(len(self.pl.leaves(self.m)), 1); self.assertEqual(add(self.p2, self.d0 + 4, self.d0 + 4, "morning", self.boss, sure=True), []); self.assertEqual(len(self.pl.leaves(self.m)), 2)
        for a, no in (((self.p1, self.d0 + 2, self.d0 + 2, "whole"), "twice"), ((self.p1, self.d0, self.d0 - 1, "whole"), "days"), ((self.p1, self.d0 + 9, self.d0 + 10, "morning"), "part")): self.assertRaisesRegex(ValueError, no, add, *a, self.boss)
        self.pl.use(self.m, [self.p2], "w", self.mon, self.boss, now=T0); self.pl.set_closed(self.m, [self.mon], self.boss, now=T0); self.assertEqual(self.pl.days(self.m, self.p2, self.mon, self.mon, self.p2)["days"][0][1], "closed")
        self.assertTrue(self.a._on_leave(self.p1, T0)); self.pl.drop_leave(self.m, self.p1, self.d0, "whole", self.boss, now=T0); self.assertFalse(self.a._on_leave(self.p1, T0))

    def test_a_missing_check_out_waits_for_the_persons_own_shift(self):
        """The place's shift ends at 17:00, so 19:00 would mark it. This person works late until 22:00: marked at midnight, not before."""
        self.pl.change_day(self.m, self.p1, self.d0, "l", self.boss, now=T0); self.a.cards.add(self.m, self.p1, self.boss, "missed_check_in", self.a._midnight(self.a._tz(self.p1), self.d0, 840), None, now=T0 + 12 * H)
        base = self.a._midnight(self.a._tz(self.p1), self.d0); self.assertEqual(self.a.mark_no_check_out(self.m, now=base + 23 * H), []); self.assertEqual(len(self.a.mark_no_check_out(self.m, now=base + 24 * H)), 1)

    def test_groups_managers_and_handing_over(self):
        kim, sam = uuid4(), uuid4(); self.a.add_manager(self.m, kim, "kim@example.org", by=self.boss, now=T0); pl = self.pl; pl.set_groups(self.m, ["Bar", "Door"], self.boss, now=T0); pl.put(self.m, self.p1, "Bar", self.boss, now=T0)
        pl.look_after(self.m, kim, ["Bar"], self.boss, now=T0); self.assertTrue(pl.may(self.m, kim, self.p1, T0)); self.assertFalse(pl.may(self.m, kim, self.p2, T0))
        pl.change_day(self.m, self.p1, self.d0, "e", kim, now=T0); self.assertRaisesRegex(PermissionError, "another group", pl.change_day, self.m, self.p2, self.d0, "e", kim, now=T0); self.assertRaisesRegex(PermissionError, "another_group", self.a.show_pin, self.m, self.p2, kim)
        self.assertRaisesRegex(ValueError, "last", pl.look_after, self.m, self.boss, ["Bar"], self.boss); self.assertRaises(PermissionError, pl.set_groups, self.m, [], kim)
        self.assertRaises(PermissionError, pl.change_day, self.m, self.p1, self.d0, None, sam, now=T0); pl.hand_over(self.m, kim, sam, self.d0, self.d0 + 2, kim, now=T0); pl.change_day(self.m, self.p1, self.d0, None, sam, now=T0)
        self.assertRaises(PermissionError, pl.change_day, self.m, self.p2, self.d0, None, sam, now=T0); self.assertRaises(PermissionError, self.a.show_pin, self.m, self.p1, sam); self.assertRaises(PermissionError, pl.change_day, self.m, self.p1, self.d0, "e", sam, now=T0 + 3 * DAY)
        self.a.cards.card(self.m, self.p1, self.d0, self.d0, sam, now=T0); self.assertRaises(PermissionError, self.a.cards.card, self.m, self.p2, self.d0, self.d0, sam, now=T0)
        pl.hand_back(self.m, kim, sam, kim, now=T0); self.assertRaises(PermissionError, pl.change_day, self.m, self.p1, self.d0, "e", sam, now=T0); self.assertRaisesRegex(ValueError, "hand", pl.hand_over, self.m, kim, kim, self.d0, self.d0, kim, now=T0)
        pl.set_groups(self.m, ["Door"], self.boss, now=T0); self.assertIsNone(pl._person(self.p1)["group"]); self.assertEqual(pl.managers(self.m)[kim], [])

    def test_deleted_details_take_the_plan_along(self):
        self.pl.use(self.m, [self.p1], "w", self.mon, self.boss, now=T0); self.pl.add_leave(self.m, self.p1, self.d0, self.d0, "morning", self.boss, now=T0); self.a._delete(self.m, self.p1, "manager", T0)
        self.assertEqual(sum(self.a.db.execute(f"select count(*) from {t} where member=?", (self.p1,)).fetchone()[0] for t in ("at_plan_person", "at_leave_part")), 0)


if __name__ == "__main__": unittest.main()
