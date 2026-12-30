"""Everyone inside, events, door devices and the report (EVERY OPTION, piece 4): people/attend_inside.py on core/attend_inside.py. Figures worked by hand."""
import json, unittest

from contract.tools.validate_contract import uuid7 as uuid4
from tests.test_attendance import DAY, T0, AttendanceTests as Base

H = 3600


class Inside(unittest.TestCase):
    person, door, sync = Base.person, Base.door, Base.sync

    def setUp(self):
        Base.setUp(self); self.p1, self.pin = self.person("A6F87399"); self.p2, _ = self.person("B1112223", name="Eric"); self.x = self.a.day; self.today = self.a._local("UTC", T0)[0]
    def put_in(self, who, at=T0, out=None):
        r = uuid4(); self.p.c.store.db.execute("insert into at_records(record_id, merchant, member, place, in_at, out_at, means, flags, minutes) values(?,?,?,?,?,?,'pin','[]',?)", (r, self.m, who, self.place, at, out, None if out is None else int((out - at) // 60))); self.p.c.store.db.commit(); return r
    def all(self): return json.dumps([[list(r) for r in self.p.c.store.db.execute(f"select * from {t}").fetchall()] for t in ("events", "at_drill", "at_history")])

    def test_a_drill_keeps_the_time_and_the_numbers_and_never_who(self):
        """Two of the staff and a visitor with two people: five heads. The last is safe after four minutes."""
        self.put_in(self.p1); self.put_in(self.p2);
        v = uuid4(); self.box._emit("VisitorSignedIn", {"visitor_id": v, "place_id": self.place, "host_id": self.p1, "id_document": "official"}); self.sync(now=T0); self.p.c.store.db.execute("insert or replace into vp_arrivals values(?,?,0,2,null)", (v, "none"))
        self.x.set_points(self.m, self.boss, self.place, ["Gate", "Yard"], now=T0); r = self.x.start(self.m, self.p1, self.place, drill=True, now=T0); self.assertEqual((r["n"], r["unknown"], r["drill"]), (5, 5, True))
        with self.assertRaises(ValueError): self.x.mark(self.m, self.p1, self.place, self.p2, "safe", "Roof")
        with self.assertRaises(ValueError): self.x.mark(self.m, self.p1, self.place, "nobody", "safe")
        self.x.mark(self.m, self.p1, self.place, v, "safe", "Gate", now=T0 + 60); self.x.mark(self.m, self.p2, self.place, self.p1, "missing", now=T0 + 70); r = self.x.start(self.m, self.p2, self.place, now=T0 + 80); self.assertEqual((r["safe"], r["missing"], r["unknown"], r["points"]), (3, 1, 1, {"Gate": 3}))
        self.assertEqual(self.x.places(self.m, self.boss, now=T0)[0]["roll"], "drill"); self.x.mark(self.m, self.p1, self.place, self.p2, "safe", "Yard", now=T0 + 200); self.x.mark(self.m, self.p1, self.place, self.p1, "safe", "Yard", now=T0 + 240)
        self.assertEqual(self.x.end(self.m, self.p1, self.place, now=T0 + 900), {"seconds": 240, "n": 5, "safe": 5, "missing": 0, "all": True}); self.assertEqual(self.x.drills(self.m, self.boss, self.place)[0]["seconds"], 240); self.assertIsNone(self.x.roll(self.m, self.p1, self.place)); self.assertEqual(self.p.c.store.db.execute("select count(*) from at_roll_mark").fetchone(), (0,))
        self.assertNotIn(self.p2, json.dumps([d for d in self.p.c.store.db.execute("select doc from at_drill")])); self.x.start(self.m, self.p1, self.place, now=T0); self.x.end(self.m, self.p1, self.place, now=T0 + 5); self.assertEqual(len(self.x.drills(self.m, self.boss, self.place)), 1)       # a real alarm is not a drill
        with self.assertRaises(PermissionError): self.x.start(self.m, "stranger", self.place)

    def test_an_event_with_sessions_people_from_a_list_and_a_certificate_after_enough(self):
        """Three sessions, 60 percent needed: two of three is 66, enough; one is 33, not enough. Nothing before the last session is over."""
        self.p.billing.set_plan(self.m, "lynkattend", "pro"); d = self.today; e = self.x.add_event(self.m, self.boss, self.place, "First aid", d, d + 1, 60, now=T0); s = [self.x.add_session(self.m, self.boss, e, n, y, a, b) for n, y, a, b in (("One", d, 480, 600), ("Two", d, 660, 720), ("Three", d + 1, 480, 600))]
        with self.assertRaisesRegex(ValueError, "day"): self.x.add_session(self.m, self.boss, e, "Four", d + 2, 480, 600)
        self.assertEqual(self.x.add_people(self.m, self.boss, e, "Ama Mensah;1\nKofi Boateng;2\nAMA MENSAH"), 2); self.assertEqual(self.x.add_people(self.m, self.boss, e, "mensah ama\nTom"), 1); a, k, _ = [i for i, _ in self.x.people(self.m, self.p1, e)]
        for y in s[:2]: self.x.here(self.m, self.p1, e, y, a, now=T0)
        self.x.here(self.m, self.p1, e, s[0], k); self.x.here(self.m, self.p1, e, s[1], k); self.x.here(self.m, self.p1, e, s[1], k, False)
        with self.assertRaises(ValueError): self.x.here(self.m, self.p1, e, "other", a)
        with self.assertRaisesRegex(ValueError, "not earned"): self.x.certificate(self.m, self.boss, e, a, now=T0)
        after = T0 - T0 % DAY + DAY + 10 * H; st = self.x.stands(self.m, self.boss, e, now=after); self.assertEqual((st[a], st[k]["yes"]), ({"here": 2, "of": 3, "yes": True}, False)); c = self.x.certificate(self.m, self.boss, e, a, now=after); self.assertEqual((c["name"], c["event"], c["here"]), ("Ama Mensah", "First aid", 2))
        self.assertEqual(self.x.check(c["code"].lower()), {"event": "First aid", "from": d, "to": d + 1}); self.assertIsNone(self.x.check("AAAAAAAAAA")); self.assertNotIn(c["code"], json.dumps([list(r) for r in self.p.c.store.db.execute("select * from at_event_person")])); self.assertNotIn("Mensah", self.all())
        with self.assertRaises(PermissionError): self.x.add_people(self.m, self.p1, e, "Zoe")
        self.x.drop_event(self.m, self.boss, e); self.assertNotIn("Kofi", json.dumps(self.p.c.store.db.execute("select value from pii_vault").fetchall())); self.assertIsNone(self.x.check(c["code"]))

    def test_the_plan_limits_events_that_are_not_over(self):
        m, b = uuid4(), uuid4(); self.a.add_manager(m, b, "b@example.org", now=T0); p = self.a.add_place(m, b, now=T0); d = self.today; self.x.add_event(m, b, p, "Old", d - 9, d - 1, now=T0); self.x.add_event(m, b, p, "Now", d, d, now=T0)
        with self.assertRaisesRegex(PermissionError, "event_limit"): self.x.add_event(m, b, p, "Next", d + 1, d + 1, now=T0)

    def test_a_device_has_a_name_is_shown_when_quiet_and_is_unlocked_when_found(self):
        self.x.name_device(self.m, self.boss, self.dev, "Front door", now=T0); f = lambda at: [(x["name"], x["state"]) for x in self.x.devices(self.m, self.boss, now=at)]; self.assertEqual(f(T0), [("Front door", "never")]); self.x.heard(self.dev, now=T0)
        self.assertEqual((f(T0 + 900), f(T0 + 901)), ([("Front door", "heard")], [("Front door", "quiet")])); self.a.lock_device(self.m, self.dev, self.boss); self.assertEqual(f(T0)[0][1], "locked"); self.x.heard(self.dev, now=T0 + DAY); self.assertEqual(self.x.devices(self.m, self.boss, now=T0)[0]["last"], T0)
        self.assertRaises(PermissionError, self.x.unlock, self.m, self.p1, self.dev); self.x.unlock(self.m, self.boss, self.dev); self.assertEqual(f(T0 + 901)[0][1], "quiet"); self.x.set_line(self.m, self.boss, self.place, " We close at 17:00 "); self.assertEqual(self.a.door_pack(self.dev)["line"], {"text": "We close at 17:00", "urgent": False})
        self.assertRaises(ValueError, self.x.set_line, self.m, self.boss, self.place, "x" * 161); self.x.set_line(self.m, self.boss, self.place, ""); self.assertIsNone(self.a.door_pack(self.dev)["line"])

    def test_the_report_counts_and_never_ranks(self):
        """Grace 8:00 to 16:00 today is 480 minutes; Eric 60 minutes today and still inside tomorrow."""
        self.put_in(self.p1, T0, T0 + 8 * H); self.put_in(self.p2, T0, T0 + H); self.put_in(self.p2, T0 + DAY); d = self.today; r = lambda how: self.x.report(self.m, self.boss, how, d, d + 1); self.assertEqual(r("person"), sorted([[self.p1, 480, 1, 1], [self.p2, 60, 2, 1]]))
        self.assertEqual(r("day"), [[str(d), 540, 2, 2], [str(d + 1), 0, 1, 1]]); self.assertEqual(r("place"), [[self.place, 540, 3, 2]]); self.assertRaises(PermissionError, self.x.report, self.m, self.p1, "day", d, d); self.assertRaises(ValueError, self.x.report, self.m, self.boss, "rank", d, d)


if __name__ == "__main__": unittest.main()
