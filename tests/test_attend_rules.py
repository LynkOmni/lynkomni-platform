"""Timecards of LynkAttend (EVERY OPTION, piece 1): core/attend_rules.py and people/timecards.py. What is changed keeps its old line, nobody
approves or changes the own record, rounding never takes time from a person, and an answer counts only for the card as it was."""
import json, subprocess, sys, unittest

from contract.tools.validate_contract import uuid4
from core import attend_rules as A
from tests.test_attendance import DAY, T0, AttendanceTests as Base

H = 3600


class Timecards(unittest.TestCase):
    def setUp(self):
        Base.setUp(self); self.member, _ = Base.person(self, "A6F87399"); self.c = self.a.cards; self.d0 = self.a._local(self.a._tz(self.member), T0)[0]
        self.base = self.a._midnight(self.a._tz(self.member), self.d0)
    def add(self, start, end, day=0, why="missed_check_in", now=T0 + 9 * DAY): return self.c.add(self.m, self.member, self.boss, why, self.base + day * DAY + start * H, None if end is None else self.base + day * DAY + end * H, now=now)
    def card(self, by=None): return self.c.card(self.m, self.member, self.d0, self.d0 + 6, by or self.boss)

    def test_the_generated_files_are_current(self): subprocess.run([sys.executable, "tools/attend_rules_vectors.py", "--check"], check=True)

    def test_a_card_adds_up_its_days_and_a_night_belongs_to_the_day_it_began(self):
        self.add(8, 17); self.add(22, 30, day=1); c = self.card(self.member)
        self.assertEqual([(d["day"] - self.d0, d["exact"]) for d in c["days"]], [(0, 540), (1, 480)]); self.assertEqual((c["counted"], c["open"], c["state"]), (1020, 0, "waiting"))

    def test_the_meal_and_the_rounding_are_the_places_own_and_never_cost_the_person_more(self):
        self.add(8 + 8 / 60, 17 + 7 / 60); self.c.set_rule(self.m, self.place, self.boss, {"step": 15, "meal": {"after": 360, "minutes": 30}}, now=T0)
        c = self.card(); self.assertEqual((c["exact"], c["rounded"], c["counted"]), (509, 495, 509))
        self.c.whole_day(self.m, self.member, self.d0, self.boss, "agreed", now=T0); self.assertEqual(self.card()["exact"], 539)
        with self.assertRaisesRegex(ValueError, "step"): self.c.set_rule(self.m, self.place, self.boss, {"step": 7})
        with self.assertRaises(PermissionError): self.c.set_rule(self.m, self.place, uuid4(), {})

    def test_a_change_needs_a_reason_keeps_the_old_line_and_a_double_is_crossed_out(self):
        a = self.add(8, 17)
        for args, no in (((8, 17), "twice"), ((9, 9), "order")):
            with self.assertRaisesRegex(ValueError, no): self.add(*args)
        with self.assertRaisesRegex(ValueError, "ahead"): self.add(8, 17, day=2, now=T0)
        with self.assertRaisesRegex(ValueError, "reason_missing"): self.c.change(self.m, a, self.boss, "late", self.base, None)
        self.c.change(self.m, a, self.boss, "wrong_time", self.base + 8 * H, self.base + 16 * H, now=T0 + 9 * DAY)
        old = json.loads(self.a.db.execute("select history from at_records where record_id=?", (a,)).fetchone()[0]); self.assertEqual([x["minutes"] for x in old], [None, 540]); self.assertEqual(self.card()["exact"], 480)
        self.c.cross_out(self.m, a, self.boss, "double", now=T0 + 9 * DAY); c = self.card(); self.assertEqual((c["exact"], c["records"][0]["gone"]), (0, True)); self.add(8, 17)
        self.assertEqual({e["payload"]["reason"] for e in self.p.c.store.of(self.m, "AttendanceCorrected")}, {"other"})
        for e in self.p.c.store.of(self.m, "AttendanceCorrected"): self.assertEqual(set(e["payload"]) - {"side", "came_in", "intake_id"}, {"record_id", "by", "reason"})

    def test_two_answers_and_a_change_makes_both_wait_again(self):
        a, first, last, later = self.add(8, 17), self.d0, self.d0 + 6, T0 + 9 * DAY
        with self.assertRaisesRegex(ValueError, "not_over"): self.c.answer(self.m, self.member, first, last, self.boss, True, now=T0 + DAY)
        self.c.answer(self.m, self.member, first, last, self.member, False, now=later); self.assertEqual(self.card()["state"], "person")
        with self.assertRaises(PermissionError): self.c.answer(self.m, self.member, first, last, uuid4(), True, now=later)
        self.assertEqual(self.c.answer_many(self.m, [self.member], first, last, self.boss, now=later), {self.member: None}); self.assertEqual(self.card()["state"], "both")
        self.c.change(self.m, a, self.boss, "agreed", self.base + 8 * H, self.base + 18 * H, now=later); c = self.card(); self.assertEqual((c["state"], c["difference"]), ("changed", 60))
        self.add(8, None, day=5); self.assertEqual(self.c.answer_many(self.m, [self.member], first, last, self.boss, now=later), {self.member: "open"})
        with self.assertRaisesRegex(ValueError, "reason_missing"): self.c.take_back(self.m, self.member, first, last, self.boss, True, "")
        self.c.take_back(self.m, self.member, first, last, self.boss, True, "agreed"); self.c.take_back(self.m, self.member, first, last, self.member, False, ""); self.assertEqual(self.card()["state"], "waiting")

    def test_nobody_touches_or_approves_the_own_card_and_no_other_business_sees_it(self):
        self.a.db.execute("insert into at_managers values(?,?,?)", (self.m, self.member, "x"))
        with self.assertRaises(PermissionError): self.c.add(self.m, self.member, self.member, "agreed", self.base, self.base + H, now=T0 + DAY)
        with self.assertRaisesRegex(ValueError, "own"): self.c.answer(self.m, self.member, self.d0, self.d0, self.member, True, now=T0 + 9 * DAY)
        with self.assertRaises(PermissionError): self.c.card(uuid4(), self.member, self.d0, self.d0, self.member)
        with self.assertRaises(PermissionError): self.c.card(self.m, self.member, self.d0, self.d0, uuid4())

    def test_deleted_details_take_the_answers_along_and_a_crossed_out_day_is_not_billed(self):
        a = self.add(8, 17); month = (T0 - 5 * DAY, T0 + 20 * DAY); self.assertEqual(self.a.billable(self.m, *month)["people"], 1)
        self.c.cross_out(self.m, a, self.boss, "double", now=T0 + 9 * DAY); self.assertEqual(self.a.billable(self.m, *month)["people"], 0)
        self.c.answer(self.m, self.member, self.d0, self.d0, self.member, False, now=T0 + 9 * DAY); self.a._delete(self.m, self.member, "manager", T0 + 9 * DAY)
        self.assertEqual(sum(self.a.db.execute(f"select count(*) from {t}").fetchone()[0] for t in ("at_answers", "at_gone", "at_whole_days")), 0)


if __name__ == "__main__": unittest.main()
