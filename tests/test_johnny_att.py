"""Johnny's 20 LynkAttend tasks (ATT-01 to ATT-20; catalog/requirements.v1.json), on the real cloud service (people/attendance.py)
and the real door device (people/door.py), LynkAttend on its own. Sample people and companies only; every expected figure is worked by
hand beside it. The leader compared is in catalog/leaders.v1.json (lynkattend)."""
import json, os, re, unittest
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from contract.tools.validate_contract import uuid4, validate_event
from core import attendance as R
from dv.box import LocalRejection, LynkDVBox
from people.attendance import DAY, EPOCH_DAY
from people.door import Door
from services.platform import Platform


def at(zone, y, mo, d, h=0, mi=0):
    """A moment on a place's own clock, in seconds."""
    return datetime(y, mo, d, h, mi, tzinfo=ZoneInfo(zone)).timestamp()
def daynum(y, mo, d): return date(y, mo, d).toordinal() - EPOCH_DAY


class Site:
    """A business with one manager; places, doors and people are added as a real manager does."""
    def __init__(s, tier="max", t0=0.0):
        s.p = Platform(); s.a = s.p.attendance; s.m, s.boss, s.t0 = uuid4(), uuid4(), t0
        s.p.billing.set_plan(s.m, "lynkattend", tier); s.a.add_manager(s.m, s.boss, "boss@example.org", now=t0); s.sent, s.n = {}, 0
    def place(s, **kw): return s.a.add_place(s.m, s.boss, now=s.t0, **kw)
    def door(s, place, readers=("face", "finger"), role="manager"):
        dev = uuid4(); s.a.add_door_device(s.m, place, dev, s.boss, now=s.t0)
        d = Door(LynkDVBox(s.m, place, dev, uuid4(), role, now=datetime.fromtimestamp(s.t0, tz=timezone.utc)), readers=readers); return d
    def load(s, *doors):
        for d in doors: d.load(s.a.door_pack(d.box.d))
    def person(s, place, set_name="face_idcn", id_number=None, name=None):
        s.n += 1
        m = s.a.register(s.m, place, s.boss, id_number or f"W{100000 + s.n}", "work", set_name, f"p{s.n}@example.org", name or f"Person {s.n}", now=s.t0)
        s.a.agree(m, "email_link", now=s.t0); s.a.confirm(s.m, m, s.boss, now=s.t0); s.a.create_pin(s.m, m, s.boss, now=s.t0)
        return m, s.a.show_pin(s.m, m, s.boss, now=s.t0)
    def clock(s, door, t): door.box.clock = datetime.fromtimestamp(t, tz=timezone.utc)
    def tap(s, door, who, way, t, outcomes=("ok",), **kw): s.clock(door, t); return door.check(who[1], way, list(outcomes), **kw)
    def sync(s, door, now):
        i = s.sent.get(door.box.d, 0); out = [s.a.ingest(s.m, e, now=now)["state"] for e in door.box.log[i:]]; s.sent[door.box.d] = len(door.box.log); return out
    def flags(s, rec): return json.loads(s.p.c.store.db.execute("select flags from at_records where record_id=?", (rec,)).fetchone()[0])
    def live(s, now): return {x["member_id"]: x["state"] for x in s.a.live(s.m, now=now)["people"]}
    def signs(s, member): return {r[0] for r in s.p.c.store.db.execute("select sign from at_signs where member=?", (member,))}
    def told(s, person, kind): return sum(1 for l in s.p.notifier.lines.values() if l["person"] == person and l["kind"] == kind)


class JohnnyAttend(unittest.TestCase):
    def setUp(self): os.environ.pop("LYNK_MODE", None)

    def test_att_01_a_hospital_night_shift_is_inside_all_night_and_never_marked_while_working(self):
        z = "Africa/Nairobi"; s = Site(t0=at(z, 2027, 3, 1, 12)); ward = s.place(country="KE", shift_end_min=6 * 60); d = s.door(ward)
        nurses = [s.person(ward) for _ in range(30)]; s.load(d)
        recs = [s.tap(d, n, "in", at(z, 2027, 3, 1, 21, 45) + i * 20)["record_id"] for i, n in enumerate(nurses)]      # 30 people in 10 minutes
        s.sync(d, at(z, 2027, 3, 1, 22))
        # after midnight it is a new day and everyone is still inside: the live view and the fire list say the same 30
        now = at(z, 2027, 3, 2, 1); self.assertEqual(list(s.live(now).values()).count("inside"), 30); self.assertEqual(s.a.live(s.m, now=now)["inside"], len(s.a.inside(s.m)["staff"]))
        # the shift ends at 06:00 the next day, so "No check-out" comes at 08:00, not at midnight
        for h in (0, 3, 7): self.assertEqual(s.a.mark_no_check_out(s.m, now=at(z, 2027, 3, 2, h, 59)), [])
        for n in nurses[:28]: s.tap(d, n, "out", at(z, 2027, 3, 2, 6, 15))
        s.sync(d, at(z, 2027, 3, 2, 6, 30))
        self.assertEqual(set(s.a.mark_no_check_out(s.m, now=at(z, 2027, 3, 2, 8))), set(recs[28:]))
        # 21:45:00 to 06:15 = 8 h 30 min = 510 minutes; they belong to 1 March, the day the shift began
        self.assertEqual([s.a.hours(s.m, nurses[0][0], daynum(2027, 3, x), daynum(2027, 3, x)) for x in (1, 2)], [510, 0])

    def test_att_02_five_sites_on_four_continents_each_follow_their_own_clock(self):
        t0 = at("UTC", 2027, 3, 1); s = Site(t0=t0)
        zones = ["Africa/Nairobi", "America/Sao_Paulo", "Asia/Tokyo", "Asia/Kathmandu", "America/New_York"]; recs = []
        for z in zones:
            pl = s.place(tz=z, shift_end_min=17 * 60); d = s.door(pl); w = s.person(pl); s.load(d)
            recs.append(s.tap(d, w, "in", at(z, 2027, 3, 3, 9))["record_id"]); s.sync(d, at(z, 2027, 3, 3, 9))
        # each is due at 19:00 on its own clock. In UTC: Tokyo (+9) 10:00, Kathmandu (+5:45) 13:15, Nairobi (+3) 16:00, Sao Paulo (-3) 22:00,
        # New York (-5) 00:00 the next day
        due = [(10, 0, 2), (13, 15, 3), (16, 0, 0), (22, 0, 1), (24, 0, 4)]
        for h, mi, i in due:
            t = at("UTC", 2027, 3, 3) + h * 3600 + mi * 60
            self.assertEqual(s.a.mark_no_check_out(s.m, now=t - 60), []); self.assertEqual(s.a.mark_no_check_out(s.m, now=t), [recs[i]], zones[i])
        with self.assertRaises(Exception): s.place(tz="Mars/Base")

    def test_att_03_the_nights_the_clocks_change_pay_the_hours_really_worked(self):
        z = "Europe/Berlin"; s = Site(t0=at(z, 2026, 10, 1)); pl = s.place(country="DE", shift_end_min=6 * 60); d = s.door(pl); w = s.person(pl); s.load(d)
        got = []
        for y, mo, dd in ((2026, 10, 24), (2026, 11, 7), (2027, 3, 27)):
            s.tap(d, w, "in", at(z, y, mo, dd, 22)); got.append(s.tap(d, w, "out", at(z, y, mo, dd + 1, 6))["minutes"])
        # 25 October 2026 has 25 hours: 22:00 to 06:00 is 9 h. A plain night is 8 h. 28 March 2027 has 23 hours: 7 h.
        self.assertEqual(got, [540, 480, 420]); s.sync(d, at(z, 2027, 3, 28, 7))
        self.assertEqual(s.a.hours(s.m, w[0], daynum(2026, 10, 1), daynum(2027, 3, 31)), 1440)

    def test_att_04_a_mine_twelve_days_without_internet_loses_and_doubles_nothing(self):
        z = "Africa/Lubumbashi"; s = Site(t0=at(z, 2027, 5, 1)); pl = s.place(country="CD", shift_end_min=18 * 60); d = s.door(pl, readers=("face",)); crew = [s.person(pl) for _ in range(40)]; s.load(d)
        for day in range(3, 15):
            for i, w in enumerate(crew): s.tap(d, w, "in", at(z, 2027, 5, day, 5, 30) + i * 15)
            for i, w in enumerate(crew): s.tap(d, w, "out", at(z, 2027, 5, day, 17, 30) + i * 15)
        self.assertEqual(s.a.live(s.m, now=at(z, 2027, 5, 14, 18))["inside"], 0, "nothing has arrived yet")
        self.assertTrue(d.box.session_expired(), "nobody has signed in on it for two weeks"); self.assertEqual(len(d.fire_list(s.boss)["staff"]), 0)
        now = at(z, 2027, 5, 15, 9); self.assertEqual(s.sync(d, now), ["accepted"] * 961)                              # 40 people x 12 days x 2, and the fire list
        self.assertEqual({s.a.ingest(s.m, e, now=now)["state"] for e in d.box.log}, {"duplicate"}, "the same batch sent again changes nothing")
        # 05:30 to 17:30 = 720 minutes a day; x 12 days = 8,640 a person; x 40 = 345,600
        hours = [s.a.hours(s.m, w[0], daynum(2027, 5, 3), daynum(2027, 5, 14)) for w in crew]; self.assertEqual((set(hours), sum(hours)), ({8640}, 345600))
        for e in d.box.log[:50]: self.assertEqual(validate_event(e), [])

    def test_att_05_one_person_inside_twice_through_two_doors_without_a_link_is_found(self):
        z = "Africa/Douala"; s = Site(t0=at(z, 2027, 2, 1)); pl = s.place(country="CM", shift_end_min=17 * 60); a, b = s.door(pl), s.door(pl)
        honest, cheat, late = s.person(pl), s.person(pl), s.person(pl); s.load(a, b)
        s.tap(a, honest, "in", at(z, 2027, 2, 2, 8)); s.tap(a, cheat, "in", at(z, 2027, 2, 2, 8, 1)); s.tap(b, cheat, "in", at(z, 2027, 2, 2, 8, 4))
        s.tap(a, cheat, "out", at(z, 2027, 2, 2, 12)); s.tap(b, cheat, "out", at(z, 2027, 2, 2, 17))
        s.tap(a, late, "in", at(z, 2027, 2, 2, 8, 30)); s.tap(a, late, "out", at(z, 2027, 2, 2, 12)); s.tap(b, late, "in", at(z, 2027, 2, 2, 13)); s.tap(b, late, "out", at(z, 2027, 2, 2, 17))
        now = at(z, 2027, 2, 2, 18); s.sync(b, now); s.sync(a, now)                                                     # the second door's day arrives first
        self.assertIn("inside_twice", s.signs(cheat[0])); self.assertEqual(s.signs(honest[0]) | s.signs(late[0]), set(), "two halves of one day are not twice")
        self.assertGreaterEqual(s.told(s.boss, "attend_flag_for_manager"), 1)

    def test_att_06_a_forgotten_check_out_is_put_right_and_the_door_lets_the_person_in_next_morning(self):
        z = "Africa/Kigali"; s = Site(t0=at(z, 2027, 4, 1)); pl = s.place(country="RW", shift_end_min=17 * 60); d = s.door(pl); w = s.person(pl); s.load(d)
        rec = s.tap(d, w, "in", at(z, 2027, 4, 5, 8))["record_id"]; s.sync(d, at(z, 2027, 4, 5, 8))
        self.assertEqual(s.a.mark_no_check_out(s.m, now=at(z, 2027, 4, 5, 19)), [rec])
        s.a.correct(s.m, rec, s.boss, "missed_check_out", out_at=at(z, 2027, 4, 5, 17), now=at(z, 2027, 4, 5, 19, 30))
        s.load(d); r = s.tap(d, w, "in", at(z, 2027, 4, 6, 8)); self.assertEqual(r["result"], "in"); s.tap(d, w, "out", at(z, 2027, 4, 6, 16, 30)); s.sync(d, at(z, 2027, 4, 6, 17))
        self.assertEqual(s.a.hours(s.m, w[0], daynum(2027, 4, 5), daynum(2027, 4, 6)), 540 + 510)                       # 08:00-17:00 and 08:00-16:30
        old = json.loads(s.p.c.store.db.execute("select history from at_records where record_id=?", (rec,)).fetchone()[0]); self.assertEqual((len(old), old[0]["out_at"], old[0]["reason"]), (1, None, "missed_check_out"))
        # a check-in the cloud has not heard of yet is never lost by loading fresh values
        s.tap(d, w, "in", at(z, 2027, 4, 7, 8)); s.load(d); self.assertIn(w[0], d.inside)

    def test_att_07_a_ghost_worker_cannot_be_put_on_the_list(self):
        s = Site(t0=1_800_000_000.0); a, b, u = s.place(country="KE"), s.place(country="KE"), s.place(country="UG")
        first, _ = s.person(a, id_number="A6F-873 99", name="Grace N.")
        for place, typed in ((a, "A6F-873 99"), (a, "a6f87399"), (b, "A6F87399")):
            with self.assertRaisesRegex(ValueError, "id_document_already_registered"): s.a.register(s.m, place, s.boss, typed, "work", "idcn", "other@example.org", "Another Name")
        reg = lambda place: s.a.register(s.m, place, s.boss, "30441127", "official", "idcn", "x@example.org", "X", now=s.t0)
        reg(a); reg(u)                                                                                                  # the same digits on two countries' ID cards are two people
        with self.assertRaisesRegex(ValueError, "already"): reg(b)
        other = Site(t0=s.t0); other.person(other.place(country="KE"), id_number="A6F87399")                            # another employer: not our business
        s.a.close_request(s.m, s.a.request(first, "delete_my_details", now=s.t0), s.boss, True, now=s.t0); s.person(a, id_number="A6F87399")       # back after leaving
        self.assertNotIn("A6F87399", "\n".join(s.p.c.store.db.iterdump()).upper().replace("-", "").replace(" ", "").split("VAULT")[0])

    def test_att_08_a_buddy_punching_pair_shows_on_the_third_day_and_nobody_is_accused(self):
        z = "Asia/Dhaka"; s = Site(t0=at(z, 2027, 1, 1)); pl = s.place(country="BD", shift_end_min=18 * 60); d = s.door(pl); team = [s.person(pl) for _ in range(12)]; s.load(d)
        for day in range(4, 7):
            order = [team[k * (1, 5, 7)[day - 4] % 12] for k in range(12)]                        # the queue differs every day
            x, y = team[3], team[7]; order = [w for w in order if w not in (x, y)]
            for i, w in enumerate(order): s.tap(d, w, "in", at(z, 2027, 1, day, 8) + i * 90)                             # 90 seconds apart: never a pair
            s.tap(d, x, "in", at(z, 2027, 1, day, 9)); s.tap(d, y, "in", at(z, 2027, 1, day, 9) + 15)                    # these two always together
            for w in team: s.tap(d, w, "out", at(z, 2027, 1, day, 18))
            s.sync(d, at(z, 2027, 1, day, 18, 5)); found = s.a.warning_signs(s.m, now=at(z, 2027, 1, day, 18, 10))
            self.assertEqual(found, [] if day < 6 else [(y[0], "same_pair")], day)
        self.assertEqual({e["payload"]["flag"] for e in s.p.c.store.of(s.m, "CheckInFlagged")}, {"warning_sign"}); self.assertEqual(s.a.warning_signs(s.m, now=at(z, 2027, 1, 6, 19)), [], "said once")

    def test_att_09_five_hundred_people_change_shift_at_four_doors_and_the_bill_is_exact(self):
        z = "Asia/Ho_Chi_Minh"; s = Site("plus", t0=at(z, 2027, 6, 1)); pl = s.place(country="VN", shift_end_min=14 * 60); doors = [s.door(pl) for _ in range(4)]; people = [s.person(pl) for _ in range(500)]; s.load(*doors)
        self.assertEqual(len({p for _, p in people}), 500); self.assertFalse(any(R.is_easy_pin(p) for _, p in people))
        for i, w in enumerate(people[:480]): s.tap(doors[i % 4], w, "in", at(z, 2027, 6, 2, 5, 45) + i // 4 * 7)             # one person every 7 seconds at each door: 120 x 7 s = 14 minutes
        for d in doors: self.assertEqual(s.sync(d, at(z, 2027, 6, 2, 6)), ["accepted"] * 120)
        self.assertEqual(s.a.live(s.m, now=at(z, 2027, 6, 2, 6))["inside"], 480)
        # Plus holds 50 people; 480 checked in, so 430 extra x $1.50 = $645.00; the 20 who never came are free
        self.assertEqual(s.a.billable(s.m, at(z, 2027, 6, 1), at(z, 2027, 7, 1)), {"people": 480, "included": 50, "extra_people": 430, "extra_cents": 64500})

    def test_att_10_a_fire_with_no_internet_lists_exactly_who_is_inside_each_building(self):
        z = "Europe/Paris"; s = Site(t0=at(z, 2027, 9, 1)); one, two = s.place(country="FR"), s.place(country="FR"); a, b = s.door(one), s.door(two)
        ones, twos = [s.person(one) for _ in range(25)], [s.person(two) for _ in range(15)]; s.load(a, b); t = at(z, 2027, 9, 2, 9)
        for w in ones: s.tap(a, w, "in", t)
        for w in twos: s.tap(b, w, "in", t)
        for w in ones[:7]: s.tap(a, w, "out", t + 3600)
        v = [a.visitor_in(ones[10][0], "official")["visitor_id"] for _ in range(3)]; waiting = a.visitor_in(ones[10][0], "none"); a.visitor_out(v[0])
        # building one: 25 - 7 = 18 staff, 3 - 1 = 2 visitors (the one waiting at the gate is not inside); building two: 15 and none
        fa, fb = a.fire_list(s.boss), b.fire_list(s.boss); self.assertEqual((len(fa["staff"]), sorted(fa["visitors"]), len(fb["staff"]), fb["visitors"]), (18, sorted(v[1:]), 15, []))
        self.assertEqual(waiting["state"], "waiting_for_manager"); s.sync(a, t + 7200); s.sync(b, t + 7200)
        for pl, f in ((one, fa), (two, fb)):
            c = s.a.inside(s.m, pl); self.assertEqual((sorted(x["member_id"] for x in c["staff"]), sorted(x["visitor_id"] for x in c["visitors"])), (f["staff"], sorted(f["visitors"])), "the cloud says the same")

    def test_att_11_a_broken_camera_stops_nobody_and_the_repair_is_asked_for(self):
        z = "America/Lima"; s = Site(t0=at(z, 2027, 7, 1)); pl = s.place(country="PE"); d = s.door(pl); checker = s.person(pl); staff = [s.person(pl, "face_finger_idcn") for _ in range(8)] + [s.person(pl) for _ in range(4)]
        s.a.set_checkers(s.m, pl, [checker[0]], s.boss); s.load(d); idcn = lambda w: s.a.my_details(w[0])["idcn"]
        s.tap(d, checker, "in", at(z, 2027, 7, 5, 7, 30))
        for day in (5, 6, 7):
            for i, w in enumerate(staff):
                r = s.tap(d, w, "in", at(z, 2027, 7, day, 8, i * 4), ["ok"] if i < 8 else [idcn(w)], broken=["face"], **({} if i < 8 else {"checker": checker[0]}))
                self.assertEqual((r["result"], r["means"], r["backup_from"]), ("in", "finger" if i < 8 else "idcn", "face_not_working"))
            for i, w in enumerate(staff): s.tap(d, w, "out", at(z, 2027, 7, day, 17), ["ok"])                              # the camera works again by the evening
            s.sync(d, at(z, 2027, 7, day, 18)); s.a.warning_signs(s.m, now=at(z, 2027, 7, day, 18))
            self.assertEqual(sum("often_on_backup" in s.signs(w[0]) for w in staff), 12 if day == 7 else 0)
        self.assertEqual(s.p.c.store.db.execute("select count(*) from at_records where checker is not null").fetchone()[0], 4 * 3)

    def test_att_12_people_who_work_at_two_branches_use_one_pin_and_a_third_branch_never_knows_it(self):
        z = "Africa/Lagos"; s = Site(t0=at(z, 2027, 8, 1)); a = s.place(country="NG"); b = s.place(country="NG", join_group_of=a); c = s.place(country="NG"); da, db, dc = s.door(a), s.door(b), s.door(c)
        w = [s.person(a) for _ in range(20)]; x = s.person(c); s.load(da, db, dc)
        s.tap(da, w[0], "in", at(z, 2027, 8, 2, 8)); s.sync(da, at(z, 2027, 8, 2, 8)); s.tap(da, w[0], "out", at(z, 2027, 8, 2, 12)); s.sync(da, at(z, 2027, 8, 2, 12)); s.load(db)
        s.tap(db, w[0], "in", at(z, 2027, 8, 2, 13)); s.tap(db, w[0], "out", at(z, 2027, 8, 2, 18)); s.sync(db, at(z, 2027, 8, 2, 18))
        self.assertEqual(s.a.hours(s.m, w[0][0], daynum(2027, 8, 2), daynum(2027, 8, 2)), 240 + 300); self.assertEqual(s.signs(w[0][0]), set())
        with self.assertRaisesRegex(LocalRejection, "pin_not_recognised"): s.tap(dc, w[0], "in", at(z, 2027, 8, 2, 19))
        self.assertEqual((s.a.pin_group(a)["used"], s.a.pin_group(b)["used"], s.a.pin_group(c)["used"]), (20, 20, 1)); self.assertEqual(len(s.a.door_pack(dc.box.d)["people"]), 1)

    def test_att_13_a_stolen_door_device_is_worth_nothing_and_the_day_goes_on(self):
        z = "Africa/Johannesburg"; s = Site(t0=at(z, 2027, 10, 1)); pl = s.place(country="ZA"); old = s.door(pl); w = [s.person(pl) for _ in range(10)]; s.load(old)
        for p in w: s.tap(old, p, "in", at(z, 2027, 10, 4, 7))
        s.sync(old, at(z, 2027, 10, 4, 7, 5)); s.a.lock_device(s.m, old.box.d, s.boss, now=at(z, 2027, 10, 4, 10))
        s.tap(old, w[0], "out", at(z, 2027, 10, 4, 10, 30)); self.assertEqual(s.sync(old, at(z, 2027, 10, 4, 11)), ["refused"])
        with self.assertRaisesRegex(PermissionError, "device_not_registered"): s.a.door_pack(old.box.d)
        held = json.dumps(old.pack); whole = lambda x: re.search(rf"(?<![0-9A-Za-z]){re.escape(x)}(?![0-9A-Za-z])", held)     # a whole value: four digits can stand inside a random code by chance
        self.assertFalse(any(whole(p) or s.a.my_details(m)["idcn"] in held for m, p in w), "the thief finds no PIN and no IDCN")
        new = s.door(pl); s.load(new); self.assertEqual(len(new.inside), 10)                                              # everyone inside is known to the new door
        for p in w: self.assertEqual(s.tap(new, p, "out", at(z, 2027, 10, 4, 16))["minutes"], 540)
        s.sync(new, at(z, 2027, 10, 4, 16)); self.assertEqual(sum(s.a.hours(s.m, m, daynum(2027, 10, 4), daynum(2027, 10, 4)) for m, _ in w), 5400)

    def test_att_14_a_door_clock_three_hours_fast_marks_only_its_own_wrong_day(self):
        z = "America/Bogota"; s = Site(t0=at(z, 2027, 2, 1)); pl = s.place(country="CO"); a, b = s.door(pl), s.door(pl); p, q = [s.person(pl) for _ in range(6)], s.person(pl); s.load(a, b)
        for w in p: s.tap(a, w, "in", at(z, 2027, 2, 2, 8)); s.tap(a, w, "out", at(z, 2027, 2, 2, 17))
        good = at(z, 2027, 2, 2, 18); s.sync(a, good); self.assertEqual(s.a.clock_check(s.m, a.box.d, good + 90, now=good), [], "a minute and a half is fine")
        recs = [s.tap(a, w, "in", at(z, 2027, 2, 3, 11))["record_id"] for w in p]; s.tap(b, q, "in", at(z, 2027, 2, 3, 8))     # really 08:00
        now = at(z, 2027, 2, 3, 9); s.sync(a, now); s.sync(b, now); self.assertEqual(sorted(s.a.clock_check(s.m, a.box.d, now + 3 * 3600, now=now)), sorted(recs))
        for r in recs: s.a.correct(s.m, r, s.boss, "device_clock_wrong", in_at=at(z, 2027, 2, 3, 8), out_at=at(z, 2027, 2, 3, 17), now=now + 9 * 3600)
        self.assertEqual({s.a.hours(s.m, w[0], daynum(2027, 2, 2), daynum(2027, 2, 3)) for w in p}, {1080})                 # 9 h + 9 h
        self.assertEqual(s.flags(s.a.my_details(q[0])["records"][0]["record_id"]), [])

    def test_att_15_a_door_that_was_offline_never_brings_back_a_person_who_asked_to_be_deleted(self):
        z = "Europe/Madrid"; s = Site(t0=at(z, 2027, 3, 1)); pl = s.place(country="ES"); d = s.door(pl); w, stay = s.person(pl, "face_finger_idcn"), s.person(pl); s.load(d)
        for x in (w, stay): s.tap(d, x, "in", at(z, 2027, 3, 2, 8)); s.tap(d, x, "out", at(z, 2027, 3, 2, 16))
        d.box.role = "owner"; d.box.reauth(); d.enrol(w[0], "face", True)
        s.a.close_request(s.m, s.a.request(w[0], "delete_my_details", now=at(z, 2027, 3, 2, 17)), s.boss, True, now=at(z, 2027, 3, 2, 18))
        self.assertEqual(s.sync(d, at(z, 2027, 3, 4)), ["accepted"] * 5)
        self.assertEqual([r[0] for r in s.p.c.store.db.execute("select distinct member from at_records")], [stay[0]]); self.assertEqual(s.told(w[0], "attend_was_this_you"), 0)
        s.load(d)
        with self.assertRaisesRegex(LocalRejection, "pin_not_recognised"): s.tap(d, w, "in", at(z, 2027, 3, 4, 8))

    def test_att_16_forty_requests_are_reminded_on_the_day_and_deleted_on_day_thirty_only_if_nobody_acted(self):
        s = Site(t0=1_800_000_000.0); pl = s.place(); people = [s.person(pl)[0] for _ in range(40)]; rid = [s.a.request(m, "delete_my_details" if i % 4 else "dispute", now=s.t0 + i * DAY) for i, m in enumerate(people)]
        reminded, deleted = [], []
        for day in range(0, 71):
            if day == 20:
                for r in rid[:10]: s.a.close_request(s.m, r, s.boss, False, now=s.t0 + day * DAY)                          # ten are answered on day 20
            out = s.a.requests_tick(now=s.t0 + day * DAY); reminded += [(rid.index(r), d, day) for r, d in out["reminded"]]; deleted += [(rid.index(r), day) for r in out["deleted"]]
        # request i is raised on day i: reminders on i+7, i+14, i+25; deletion on i+30. The first ten were closed on day 20 before that day's run:
        # i+7 <= 19 for all ten (at most 16); i+14 <= 19 for i 0 to 5 = 6; none reach i+25. The other 30 get all three: 90. In all 106.
        self.assertEqual(len(reminded), 10 + 6 + 90); self.assertTrue(all(day == i + d for i, d, day in reminded)); self.assertEqual(deleted, [(i, i + 30) for i in range(10, 40)])
        self.assertEqual(sum(1 for m in people if s.a.role_of(m)), 10)

    def test_att_17_nobody_changes_their_own_time_and_every_plan_keeps_its_limits(self):
        for tier, managers, branches in (("free", 1, 1), ("plus", 3, 3), ("pro", 10, None)):
            s = Site(tier, t0=1_800_000_000.0)
            for i in range(managers - 1): s.a.add_manager(s.m, uuid4(), f"m{i}@example.org")
            with self.assertRaisesRegex(PermissionError, "manager_limit"): s.a.add_manager(s.m, uuid4(), "more@example.org")
            for _ in range(branches or 12): s.place()
            if branches:
                with self.assertRaisesRegex(PermissionError, "branch_limit"): s.place()
        z = "Asia/Manila"; s = Site(t0=at(z, 2027, 3, 1)); pl = s.place(country="PH"); d = s.door(pl); lead = s.person(pl); w = s.person(pl); s.a.add_manager(s.m, lead[0], "lead@example.org"); s.load(d)
        with self.assertRaisesRegex(LocalRejection, "own_record"): d.by_hand(lead[0], lead[0], "device_broken")
        rec = s.tap(d, lead, "in", at(z, 2027, 3, 2, 8))["record_id"]; r2 = s.tap(d, w, "in", at(z, 2027, 3, 2, 8))["record_id"]; s.sync(d, at(z, 2027, 3, 2, 9)); out = at(z, 2027, 3, 2, 17)
        with self.assertRaisesRegex(PermissionError, "own_record"): s.a.correct(s.m, rec, lead[0], "missed_check_out", out_at=out)
        with self.assertRaisesRegex(PermissionError, "only_the_manager"): s.a.correct(s.m, r2, w[0], "missed_check_out", out_at=out)
        s.a.correct(s.m, rec, s.boss, "missed_check_out", out_at=out); s.a.correct(s.m, r2, lead[0], "missed_check_out", out_at=out)
        with self.assertRaisesRegex(ValueError, "after its check-in"): s.a.correct(s.m, r2, s.boss, "other", out_at=at(z, 2027, 3, 2, 7))
        self.assertEqual(s.a.hours(s.m, lead[0], daynum(2027, 3, 2), daynum(2027, 3, 2)), 540)

    def test_att_18_a_school_gate_knows_every_visitor_and_forgets_them_after_thirty_days(self):
        z = "Pacific/Auckland"; t = at(z, 2027, 5, 3, 8); s = Site(t0=t); pl = s.place(country="NZ"); d = s.door(pl); host = s.person(pl); s.load(d); s.clock(d, t)
        v = [d.visitor_in(host[0], "official", with_guardian=i < 5)["visitor_id"] for i in range(60)]; none = [d.visitor_in(host[0], "none")["visitor_id"] for _ in range(4)]
        d.visitor_decision(none[0], "allow", s.boss); d.visitor_decision(none[1], "refuse", s.boss); s.sync(d, t)
        s.a.decide_visitor(s.m, none[2], "allow", s.boss, now=t); s.a.decide_visitor(s.m, none[2], "refuse", s.boss, now=t)                # decided once
        self.assertEqual(len(s.a.inside(s.m)["visitors"]), 60 + 1 + 1)
        for x in (none[1], none[3]):
            with self.assertRaisesRegex(LocalRejection, "manager_not_allowed_yet"): d.visitor_out(x)
        for i, x in enumerate(v): s.a.visitor_details(s.m, x, f"Visitor {i}", f"P{7000 + i}")
        for x in v[:50]: d.visitor_out(x)
        s.sync(d, t + 3600); self.assertEqual(len(s.a.inside(s.m)["visitors"]), 12)
        self.assertEqual(s.a.purge_visitors(now=t + 30 * DAY), 0); self.assertEqual(s.a.purge_visitors(now=t + 30 * DAY + 1, incidents=[v[4]]), 59)      # one is kept: an incident
        self.assertEqual(s.p.c.store.db.execute("select count(*) from at_visitors where name_ref is not null").fetchone()[0], 1)
        self.assertEqual(s.p.c.store.db.execute("select sum(guardian) from at_visitors").fetchone()[0], 5)

    def test_att_19_a_month_of_mixed_shifts_for_sixty_people_adds_up_to_the_minute_on_the_local_calendar(self):
        z = "Pacific/Auckland"; s = Site(t0=at(z, 2027, 1, 25)); pl = s.place(country="NZ", shift_end_min=6 * 60); d = s.door(pl); team = [s.person(pl) for _ in range(60)]; s.load(d); ev = []
        for day in range(1, 29):
            for i, w in enumerate(team):
                k = (i + day) % 4                                                                                     # early, late, night, off
                if k < 3:
                    start = at(z, 2027, 2, day, (6, 14, 22)[k]) + i; ev += [(start, "in", w), (start + (480 + i) * 60, "out", w)]
        ev += [(at(z, 2027, 1, 31, 22), "in", (x := s.person(pl))), (at(z, 2027, 2, 1, 6), "out", x)]; s.load(d)                      # began in January
        for t, way, w in sorted(ev, key=lambda e: e[0]): s.tap(d, w, way, t)
        s.sync(d, at(z, 2027, 3, 2)); feb = lambda m: s.a.hours(s.m, m, daynum(2027, 2, 1), daynum(2027, 2, 28))
        # 28 days are 7 rounds of 4: each person works 21 shifts of 480 + i minutes. All 60: 21 x (60 x 480 + 0+1+...+59) = 21 x (28,800 + 1,770) = 641,970
        self.assertEqual([feb(team[i][0]) for i in (0, 7, 59)], [10080, 10227, 11319]); self.assertEqual(sum(feb(m) for m, _ in team), 641970)
        self.assertEqual((feb(x[0]), s.a.hours(s.m, x[0], daynum(2027, 1, 31), daynum(2027, 1, 31))), (0, 480)); self.assertEqual({y for m, _ in team for y in s.signs(m)} & {"inside_twice"}, set())

    def test_att_20_an_auditor_finds_every_manager_act_and_not_one_secret(self):
        z = "Europe/London"; t = at(z, 2027, 11, 1, 8); s = Site(t0=t); pl = s.place(country="GB", shift_end_min=17 * 60); d = s.door(pl)
        people = [s.person(pl, "idcn", id_number=f"QQ{730000 + i * 137}", name=f"Secret Name {i}") for i in range(20)]; s.a.set_checkers(s.m, pl, [people[0][0], people[1][0]], s.boss, now=t); s.load(d)
        idcn = [s.a.my_details(m)["idcn"] for m, _ in people]
        for i, w in enumerate(people): s.tap(d, w, "in", t + i * 60, [idcn[i]], checker=people[0 if i else 1][0])
        s.sync(d, t + 3600)
        for m, _ in people[:5]: s.a.send_pin(s.m, m, "email", s.boss, now=t)
        s.a.block_pin(s.m, people[9][0], s.boss, now=t); s.a.recreate_pin(s.m, people[9][0], s.boss, now=t); s.a.set_leave(s.m, people[8][0], 1, 2, s.boss, now=t); s.a.request(people[7][0], "dispute", now=t)
        events = s.p.c.store.since(s.m); blob = json.dumps([e["payload"] for e in events]) + json.dumps([[l["facts"], l["record"]] for l in s.p.notifier.lines.values()]) + json.dumps(d.pack)
        for i, (m, pin) in enumerate(people):
            for secret in (pin, idcn[i], f"QQ{730000 + i * 137}", f"Secret Name {i}", f"p{i + 1}@example.org"): self.assertNotIn(f'"{secret}"', blob)
            self.assertNotIn(f"Secret Name {i}", blob)
        what = [h["what"] for h in s.a.history(s.m, 1000)]
        # one manager, one place, one checker list, one door; 20 each of registered, confirmed, PIN created and PIN shown; 5 sent; blocked, made again, leave
        self.assertEqual(len(what), 4 + 80 + 5 + 3); self.assertEqual({k: what.count(k) for k in ("registered", "pin_shown", "pin_sent_email", "pin_blocked", "pin_re_created")}, {"registered": 20, "pin_shown": 20, "pin_sent_email": 5, "pin_blocked": 1, "pin_re_created": 1})
        self.assertEqual(s.p.c.store.of(s.m, "CheckedIn")[0]["payload"]["flags"], ["checker_not_checked_in"], "the first one in had nobody inside to vouch")


if __name__ == "__main__": unittest.main()
