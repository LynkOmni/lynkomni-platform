"""How full a place is (build section 13): the shared cases and the cloud side, with every number worked by hand."""
import json, os, unittest
from core import occupancy as O
from people import common
from people.attendance import DAY
import tests.test_attendance as TA
from tools import occupancy_vectors as OV

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()
H = 3600


class Shared(unittest.TestCase):
    def test_generated_files_are_fresh(self):
        self.assertEqual(read("ts/src/occupancy.generated.ts"), OV.register()); self.assertEqual(json.loads(read("contract/vectors/occupancy.v1.json")), json.loads(json.dumps(OV.cases())))
    def test_one_hour_by_hand(self):
        """9:00 to 10:00: A the whole hour, B 9:30 to 9:45, C from 9:44:59. A and B and C are inside together for one second: 3. Seconds: 3600 + 900 + 901."""
        self.assertEqual(O.day_hours([[9, 9 * H, 10 * H]], [[9 * H, 10 * H], [9 * H + 1800, 9 * H + 2700], [9 * H + 2699, 12 * H]], 24 * H), {9: [3, 5401]})
        self.assertEqual(O.day_hours([[10, 10 * H, 11 * H]], [[9 * H, 10 * H + 60], [10 * H + 60, 11 * H]], 24 * H)[10][0], 1, "who leaves in the same second leaves first")
    def test_a_day_when_the_clocks_change(self):
        self.assertEqual([len(common.hours_of("Europe/Paris", d)) for d in (20541, 20751, 20800)], [23, 25, 24])      # 29 March, 25 October and 13 December 2026


class Cloud(unittest.TestCase):
    setUp0, person = TA.AttendanceTests.setUp, TA.AttendanceTests.person
    def setUp(self):
        self.setUp0(); self.o = self.p.occupancy; self.db = self.o.db; self.a1, _ = self.person("A6F87399"); self.a2, _ = self.person("B7741205", name="Musa K.", contact="musa@example.org")
        self.tz = self.a._place(self.place)["tz"]; self.d0 = common.local(self.tz, TA.T0)[0]; self.n = 0
    def at(self, back, hour): return common.midnight(self.tz, self.d0 - back, hour * 60)
    def stay(self, who, back, a, b):
        self.n += 1; self.db.execute("insert into at_records values(?,?,?,?,?,?,?,'idcn',null,null,'[]',null,'[]')", (f"r{self.n}", self.m, who, self.place, self.dev, self.at(back, a), None if b is None else self.at(back, b)))
    def weeks(self, k=3):
        for i in range(1, k + 1): self.stay(self.a1, 7 * i, 9, 12); self.stay(self.a2, 7 * i, 10, 11)
    def report(self, hour=13): return self.o.report(self.m, self.boss, self.place, self.at(0, hour))

    def test_a_usual_week_from_real_check_ins(self):
        self.weeks(2); self.o.tick(self.at(0, 1)); w = common.weekday(self.d0); self.assertIsNone(self.report()["week"][w][10], "two such days are too few")
        self.stay(self.a1, 21, 9, 12); self.db.execute("insert into at_visitors values('v1',?,?,'h','official',null,null,null,0,'left',?,?)", (self.m, self.place, self.at(21, 9), self.at(21, 11))); self.o.tick(self.at(0, 1)); r = self.report()
        self.assertEqual((r["week"][w][9], r["week"][w][10], r["week"][w][11], r["week"][w][12]), (1, 2, 1, 0)); self.assertEqual((r["days"], r["top"][0], r["usual"], r["busiest"]), (3, 2, 2, [w, 10, 2]))
    def test_totals_stay_when_a_person_is_deleted_and_name_nobody(self):
        self.weeks(); self.o.tick(self.at(0, 1)); before = self.report()["week"]; self.a._delete(self.m, self.a1, "manager", self.at(0, 2)); self.assertEqual(self.db.execute("select count(*) from at_records where member=?", (self.a1,)).fetchone()[0], 0)
        self.o.tick(self.at(-1, 1)); self.assertEqual(self.report()["week"], before); self.assertNotIn(self.a1, json.dumps(self.db.execute("select * from oc_days").fetchall()))
    def test_a_door_that_reports_late_is_counted(self):
        self.o.tick(self.at(0, 1)); self.stay(self.a1, 3, 9, 12); self.o.tick(self.at(-1, 1)); self.assertEqual(self.report()["days"], 1)
    def test_the_limit_is_the_business_s_own_and_only_managers_look(self):
        self.stay(self.a1, 0, 8, None); self.stay(self.a2, 0, 8, None); self.assertEqual((self.report()["now"], self.report()["level"]), (2, None))
        self.o.set_room(self.m, self.boss, self.place, 1); r = self.report(); self.assertEqual((r["room"], r["level"]), (1, "over"))
        for bad in (0, -1, 2.5, True, 100001): self.assertRaises(ValueError, self.o.set_room, self.m, self.boss, self.place, bad)
        self.assertRaises(PermissionError, self.o.report, self.m, self.a1, self.place); self.assertRaises(PermissionError, self.o.set_room, self.m, self.a1, self.place, 5)
        self.o.set_room(self.m, self.boss, self.place, None); self.assertIsNone(self.report()["level"])


if __name__ == "__main__": unittest.main()
