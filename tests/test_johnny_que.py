"""Johnny's 20 LynkQueue tasks (QUE-01 to QUE-20; catalog/requirements.v1.json), on the real cloud service (people/queue.py) and the
real queue keeper (people/keeper.py), LynkQueue on its own. Sample places and people only; every expected figure is worked by hand
beside it. The leader compared is in catalog/leaders.v1.json (lynkqueue)."""
import json, os, random, unittest
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from contract.tools.validate_contract import uuid4, validate_event
from core import queue_tickets as R
from dv.box import LocalRejection, LynkDVBox
from people.keeper import QueueKeeper
from people.queue import DAY
from services.platform import Platform


def at(zone, y, mo, d, h=0, mi=0): return datetime(y, mo, d, h, mi, tzinfo=ZoneInfo(zone)).timestamp()


class Site:
    def __init__(s, tier="max", t0=0.0):
        s.p = Platform(); s.q = s.p.queue; s.m, s.boss, s.staff, s.t0 = uuid4(), uuid4(), uuid4(), t0
        s.p.billing.set_plan(s.m, "lynkqueue", tier); s.q.add_manager(s.m, s.boss); s.sent = {}
    def place(s, tz="UTC", counters=1, hours=(480, 1020, 30), avg=4, **kw):
        """One section, GEN, with its counters."""
        pl = s.q.add_place(s.m, s.boss, setup="just_me", tz=tz, now=s.t0, **kw); s.q.set_hours(s.m, pl, "GEN", s.boss, *hours, now=s.t0)
        s.q.db.execute("update qu_sections set avg_minutes=? where place=?", (avg, pl))
        for _ in range(counters - 1): s.q.add_counter(s.m, pl, ["GEN"], s.boss, now=s.t0)
        return pl
    def counters(s, pl): return [c["counter_id"] for c in s.q._counters(pl)]
    def keeper(s, pl, t=None, kind="reception"):
        dev = uuid4(); box = LynkDVBox(s.m, pl, dev, s.staff, "manager", now=datetime.fromtimestamp(t or s.t0, tz=timezone.utc)); return QueueKeeper(box, s.q.add_device(s.m, pl, dev, kind, s.boss, now=t or s.t0))
    def clock(s, k, t): k.box.clock = datetime.fromtimestamp(t, tz=timezone.utc)
    def sync(s, k, now=None):
        i = s.sent.get(k.box.d, 0); n = now if now is not None else k.box.clock.timestamp(); out = [s.q.ingest(s.m, e, now=n) for e in k.box.log[i:]]; s.sent[k.box.d] = len(k.box.log); return out
    def phone(s, k, pl, number, now, lang="en", section="GEN"):
        j = s.q.join(s.m, pl, section, "link", number, lang=lang, now=now)
        if j["state"] != "sent": return j
        t = k.issue(section, via="smartphone", phone_mark=j["phone_mark"]); s.q.joined(j["join_id"], t["ticket_id"]); return t
    def state(s, t): return s.q.ticket(t["ticket_id"])["state"]
    def told(s, kind): return [l for l in s.p.notifier.lines.values() if l["kind"] == kind]
    def closing(s, now): return [r["closed"] for r in s.p.flow.tick("hourly", [s.m], now=now) if "closed" in r]
    def events(s, *types): return s.p.c.store.of(s.m, *types) if types else s.p.c.store.since(s.m)


class JohnnyQueue(unittest.TestCase):
    def setUp(self): os.environ.pop("LYNK_MODE", None)
    def ok(self, out): self.assertEqual({x["state"] for x in out}, {"accepted"})

    def test_que_01_an_emergency_room_never_closes_and_nobody_is_dropped_at_midnight(self):
        z = "Africa/Johannesburg"; t = at(z, 2027, 3, 5, 23, 40); s = Site(t0=t); pl = s.place(z, 1, (0, 1440, 0)); k = s.keeper(pl); c = s.counters(pl)[0]
        early = [k.issue("GEN") for _ in range(6)]; s.clock(k, t + 30 * 60); late = [k.issue("GEN") for _ in range(4)]            # 00:10 the next day
        self.ok(s.sync(k)); self.assertEqual([x["place"] for x in late], [7, 8, 9, 10])
        self.assertEqual(s.closing(t + 40 * 60), []); self.assertFalse(k.may_not_be_served("GEN"))
        k.counter_state(c, "open"); order = []
        for _ in range(9): order.append(k.call_next(c)["ticket_id"]); s.clock(k, k.box.clock.timestamp() + 300); k.served(c)
        self.ok(s.sync(k)); self.assertEqual(order, [x["ticket_id"] for x in early + late[:3]])
        # one person went home without a word: a whole day later that ticket alone is closed, and the counter stays open
        now = t + 30 * 60 + DAY + 60; self.assertEqual(s.closing(now), [1]); self.assertEqual(s.state(late[3]), "not_served_today")
        self.assertEqual(s.q.live(s.m, pl, now=now)["counters"][0]["state"], "open"); s.clock(k, now); self.assertEqual(k.issue("GEN")["place"], 1)

    def test_que_02_a_night_clinic_from_eight_in_the_evening_to_six_in_the_morning(self):
        z = "Asia/Karachi"; s = Site(t0=at(z, 2027, 4, 1, 12)); pl = s.place(z, 1, (1200, 360, 30)); k = s.keeper(pl); got = {}
        for d, h, mi in ((1, 19, 59), (1, 20, 0), (2, 0, 0), (2, 5, 29), (2, 5, 30), (2, 6, 0), (2, 20, 0)):
            s.clock(k, at(z, 2027, 4, d, h, mi))
            try: got[(d, h, mi)] = k.issue("GEN")["place"]
            except LocalRejection as e: got[(d, h, mi)] = str(e)
            s.sync(k); s.closing(k.box.clock.timestamp())
        # three people through the night; no new ticket from 05:30; closed at 06:00; at 20:00 a new night starts at place 1
        self.assertEqual(list(got.values()), ["section_closed", 1, 2, 3, "after_last_ticket_time", "section_closed", 1]); self.assertEqual(len(s.events("TicketNotServedToday")), 3)

    def test_que_03_five_cities_open_at_eight_on_their_own_clocks(self):
        zones = {"Pacific/Auckland": -13, "Asia/Kolkata": -5.5, "Africa/Nairobi": -3, "America/Bogota": 5, "America/Los_Angeles": 8}; s = Site(t0=at("UTC", 2027, 1, 10))
        for z, off in zones.items():
            pl = s.place(z); k = s.keeper(pl); opens = at("UTC", 2027, 1, 12) + (8 + off) * 3600                              # 08:00 there, in UTC
            s.clock(k, opens - 60); self.assertEqual(s.q.join(s.m, pl, "GEN", "link", "+1555", now=opens - 60), {"state": "refused", "reason": "section_closed", "opens_min": 480})
            with self.assertRaisesRegex(LocalRejection, "section_closed"): k.issue("GEN")
            s.clock(k, opens); self.assertEqual(k.issue("GEN")["number"], "GEN-222222"); s.sync(k); self.assertNotIn(pl, s.q.closing_due(s.m, now=opens + 9 * 3600 - 60)); self.assertIn(pl, s.q.closing_due(s.m, now=opens + 9 * 3600))
        # one ticket waits in each city; the hourly closing takes each at its own 17:00: 04:00, 11:30, 14:00, 22:00 and 01:00 the next day (UTC)
        seen = [(h, n[0]) for h in range(0, 48) for n in [s.closing(at("UTC", 2027, 1, 12) + h * 3600)] if n]; self.assertEqual(seen, [(4, 1), (12, 1), (14, 1), (22, 1), (25, 1)])

    def test_que_04_a_government_hall_serves_nine_hundred_and_sixty_people_in_the_fair_order(self):
        z = "Africa/Lagos"; t = at(z, 2027, 5, 3, 8); s = Site(t0=t); pl = s.place(z, 12); k = s.keeper(pl); cs = s.counters(pl); tk = []
        for i in range(960): tk.append(k.issue("GEN", priority=i % 5 == 4, by=s.staff))                                       # every fifth is a priority: 192 of 960
        for c in cs: k.counter_state(c, "open")
        order = []
        for i in range(960):
            c = cs[i % 12]
            if i >= 12: k.served(c)
            order.append(k.call_next(c)["ticket_id"])
        pr = {x["ticket_id"] for i, x in enumerate(tk) if i % 5 == 4}; marks = "".join("P" if x in pr else "n" for x in order)
        # 1 priority after every 3 others: "nnnP" uses 3 of 768 each time, so all 192 priorities are in the first 768 calls; then 192 others
        self.assertEqual(marks, "nnnP" * 192 + "n" * 192); ids = [x["ticket_id"] for x in tk]
        for group in (pr, set(ids) - pr): self.assertEqual([x for x in order if x in group], [x for x in ids if x in group], "first come, first served inside each group")
        self.assertEqual(len({x["number"] for x in tk}), 960); self.assertFalse(any(R.rude(x["number"]) for x in tk)); self.ok(s.sync(k)); self.assertEqual(s.q.report(s.m, pl, t, t + DAY)["rows"][0]["served"], 948)      # 12 are still at the counters

    def test_que_05_a_tablet_with_a_flat_battery_loses_nothing_when_it_comes_back(self):
        z = "Africa/Accra"; t = at(z, 2027, 6, 1, 9); s = Site(t0=t); pl = s.place(z, 2); a = s.keeper(pl); b = s.keeper(pl, kind="counter"); c1, c2 = s.counters(pl)
        tk = [a.issue("GEN") for _ in range(20)]; a.counter_state(c1, "open"); a.call_next(c1); s.clock(a, t + 240); a.served(c1); a.call_next(c1)      # nothing of this has reached the cloud
        s.clock(b, t + 300); b.take_over_from(a); b.counter_state(c2, "open"); more = [b.issue("GEN") for _ in range(5)]; s.clock(b, t + 420); b.served(c1)
        for _ in range(10): b.call_next(c2); s.clock(b, b.box.clock.timestamp() + 60); b.served(c2)
        self.ok(s.sync(b)); self.assertEqual(s.q.report(s.m, pl, t - 1, t + DAY)["rows"][0]["tickets"], 5)                     # only the new tablet's
        self.ok(s.sync(a, now=t + 5 * 3600))                                                                                   # charged and back in the afternoon
        r = s.q.report(s.m, pl, t - 1, t + DAY)["rows"][0]; self.assertEqual((r["tickets"], r["served"]), (25, 12)); self.assertEqual([s.state(x) for x in tk], ["served"] * 12 + ["waiting"] * 8)
        self.assertEqual([s.q.ticket(x["ticket_id"])["place"] for x in tk[12:]], list(range(1, 9))); self.assertEqual(s.q.db.execute("select count(*) from qu_early").fetchone()[0], 0)
        # a ticket made up on the old tablet after it was replaced is still refused
        s.clock(a, t + 6 * 3600); a.issue("GEN"); self.assertEqual(s.sync(a)[0]["reason"], "code_not_set_aside_for_this_device")

    def test_que_06_a_stadium_gives_1990_tickets_and_1190_of_them_without_internet(self):
        z = "Europe/Madrid"; t = at(z, 2027, 9, 4, 8); s = Site(t0=t); pl = s.place(z, 1, (0, 1440, 0)); k = s.keeper(pl); numbers = [k.issue("GEN")["number"] for _ in range(800)]
        self.ok(s.sync(k)); k.setup(s.q.pack(k.box.d, now=t))                                                                  # at three quarters used, the next thousand was ready
        numbers += [k.issue("GEN")["number"] for _ in range(1190)]; self.assertEqual(len(set(numbers)), 1990)
        self.assertEqual({R.index(n.split("-")[1]) for n in numbers} <= set(range(2000)), True); out = s.sync(k, now=t + DAY / 2); self.ok(out); self.assertEqual(len(out), 1190)
        b = s.keeper(pl, t); self.assertGreaterEqual(R.index(b.pack["blocks"]["GEN"]["first"]), 2000, "another tablet's numbers never meet these")

    def test_que_07_the_place_on_the_phone_is_the_place_in_the_hall_through_a_wild_morning(self):
        z = "America/Sao_Paulo"; t = at(z, 2027, 2, 8, 9); s = Site(t0=t); pl = s.place(z, 3); k = s.keeper(pl); cs = s.counters(pl); rnd = random.Random(7); all_ = []; acts = {"late": 0, "back": 0}
        for c in cs: k.counter_state(c, "open")
        for step in range(400):
            s.clock(k, t + step * 20); x = rnd.random(); waiting = [i for i in all_ if k.tickets[i]["state"] == "waiting"]
            if x < .5 or not waiting: all_.append(k.issue("GEN", priority=rnd.random() < .2, by=s.staff)["ticket_id"])
            elif x < .6:
                w = [i for i in waiting if not k.tickets[i]["late_used"]]
                if w: k.running_late(rnd.choice(w)); acts["late"] += 1
            elif x < .65: k.leave(rnd.choice(waiting))
            elif x < .7:
                m = [i for i in all_ if k.tickets[i]["state"] == "missed" and k._abs() - k.tickets[i]["missed_min"] <= 15]
                if m: k.put_back(rnd.choice(m), s.staff); acts["back"] += 1
            else:
                c = rnd.choice(cs)
                if k.counters[c]["serving"]:
                    if rnd.random() < .3: k.call_again(c); k.call_again(c); k.missed(c)
                    else: k.served(c)
                k.call_next(c) if k.order("GEN") else None
            s.sync(k); order = k.order("GEN"); self.assertEqual(s.q._order(pl, "GEN"), order, step)
            for i in rnd.sample(order, min(3, len(order))): self.assertEqual(s.q.ticket(i)["place"], k.place(i))
        self.assertGreater(acts["late"], 20); self.assertGreater(acts["back"], 5); self.assertGreater(len(all_), 180)

    def test_que_08_your_turn_is_told_at_once_in_the_persons_language_and_never_hours_late(self):
        z = "Europe/Brussels"; t = at(z, 2027, 3, 1, 9); s = Site(t0=t); pl = s.place(z); k = s.keeper(pl); c = s.counters(pl)[0]; k.counter_state(c, "open")
        for i, lang in enumerate(("fr", "nl", "de", "ar")): s.phone(k, pl, f"+3247000{i}", t, lang)
        for i in range(4):
            s.clock(k, t + (i + 1) * 600); k.call_next(c)
            if i == 1: self.ok(s.sync(k))                                                                                      # the link then drops until noon
            k.served(c)
        self.ok(s.sync(k, now=t + 3 * 3600)); self.assertEqual([l["lang"] for l in s.told("queue_your_turn")], ["fr", "nl"], "called 10 minutes ago and just now; the other two were hours old")
        self.assertEqual(s.q.report(s.m, pl, t, t + DAY)["rows"][0]["served"], 4)

    def test_que_09_last_nights_requests_never_take_this_mornings_first_numbers(self):
        z = "Africa/Cairo"; t = at(z, 2027, 7, 6, 16); s = Site(t0=t); pl = s.place(z); k = s.keeper(pl); ask = lambda n, now: s.q.join(s.m, pl, "GEN", "link", f"+2010{n}", now=now)
        self.assertEqual([ask(n, t)["state"] for n in range(5)], ["sent"] * 5); self.assertEqual(ask(2, t + 60)["reason"], "one_waiting_ticket_per_phone")                          # the tablet is off: nobody answers
        self.assertEqual(ask(9, at(z, 2027, 7, 6, 16, 31))["reason"], "after_last_ticket_time"); self.assertEqual(ask(9, at(z, 2027, 7, 6, 23))["reason"], "section_closed")
        s.q.close_day(s.m, pl, now=at(z, 2027, 7, 6, 17)); now = at(z, 2027, 7, 7, 8); self.assertEqual(s.q.pending(pl), []); self.assertEqual(ask(2, now)["state"], "sent", "a new day, a new request")
        self.assertEqual(len(s.q.pending(pl)), 1); s.clock(k, now); self.assertEqual(k.issue("GEN")["number"], "GEN-222222")
        # the same when nobody closed the day: the next opening clears it by itself
        ask(3, now + 60); s.closing(at(z, 2027, 7, 8, 8, 30)); self.assertEqual(s.q.pending(pl), [])

    def test_que_10_a_section_that_comes_back_never_gives_an_old_number_again(self):
        t = at("UTC", 2027, 3, 1, 9); s = Site(t0=t); pl = s.place(); k = s.keeper(pl); seen = set()
        for r in range(4):
            s.q.add_section(s.m, pl, "LAB", s.boss, now=t); k.setup(s.q.pack(k.box.d, now=t)); got = [k.issue("LAB") for _ in range(25)]; self.ok(s.sync(k)); numbers = {x["number"] for x in got}; self.assertFalse(numbers & seen, r); seen |= numbers
            with self.assertRaisesRegex(ValueError, "people_still_waiting"): s.q.remove_section(s.m, pl, "LAB", s.boss)
            for x in got: k.leave(x["ticket_id"])
            s.sync(k); s.q.remove_section(s.m, pl, "LAB", s.boss, now=t); k.next_code.pop("LAB")
        self.assertEqual(len(seen), 100); self.assertEqual(s.q.db.execute("select count(distinct code) from qu_tickets where first_section='LAB'").fetchone()[0], 100)

    def test_que_11_the_waiting_time_learns_from_real_visits_and_not_from_a_forgotten_counter(self):
        t = at("UTC", 2027, 3, 1, 8); s = Site(t0=t); pl = s.place(avg=4, hours=(0, 1440, 0)); k = s.keeper(pl); c = s.counters(pl)[0]; k.counter_state(c, "open"); want = 400; now = t
        for i in range(30):
            k.issue("GEN"); k.call_next(c); now += 12 * 60; s.clock(k, now); k.served(c); want = (want * 9 + 1200 + 5) // 10                                                          # 12 minutes each
        self.ok(s.sync(k)); usual = s.q._sections(pl)[0]["average_minutes"]
        # each visit moves the usual time a tenth of the way from 4 to 12: after 30 it is 12 - 8 x 0.9^30 (0.0424) = 11.66, shown as 12
        self.assertEqual((usual, k.avg["GEN"], R.usual_minutes(want)), (12, 12, 12)); k.issue("GEN"); k.call_next(c); s.clock(k, now + 16 * 3600); k.served(c); self.ok(s.sync(k)); self.assertEqual((s.q._sections(pl)[0]["average_minutes"], k.avg["GEN"]), (12, 12))
        self.assertEqual(k.issue("GEN")["wait_minutes"], 12); s.q.add_counter(s.m, pl, ["GEN"], s.boss); k.setup(s.q.pack(k.box.d)); k.counter_state(s.counters(pl)[1], "open"); self.assertEqual(k.issue("GEN")["wait_minutes"], 12)       # place 2 x 12 / 2 counters

    def test_que_12_one_visit_through_four_sections_is_one_ticket_and_one_bill(self):
        t = at("UTC", 2027, 3, 1, 9); s = Site(t0=t); pl = s.place(counters=1); chain = ["GEN", "LAB", "XRY", "PAY"]
        for x in chain[1:]: s.q.add_section(s.m, pl, x, s.boss, now=t); s.q.add_counter(s.m, pl, [x], s.boss, now=t)
        k = s.keeper(pl); cs = s.counters(pl); tk = [k.issue("GEN") for _ in range(12)]; [k.issue("PAY") for _ in range(3)]
        for c in cs: k.counter_state(c, "open")
        for i, x in enumerate(chain[:-1]):
            for _ in tk: s.clock(k, k.box.clock.timestamp() + 60); k.call_next(cs[i]); k.send_to(cs[i], chain[i + 1])
        first = k.call_next(cs[3]); self.assertEqual(first["number"], tk[0]["number"], "it came before the three who came straight to pay"); k.served(cs[3]); self.ok(s.sync(k))
        b = s.q.billable(s.m, t - 1, t + DAY); self.assertEqual((b["tickets"], b["places"]), (15, 1)); r = {x["section"]: x["tickets"] for x in s.q.report(s.m, pl, t - 1, t + DAY)["rows"]}; self.assertEqual(r, {"GEN": 12, "PAY": 3})
        self.assertEqual(s.q.db.execute("select sum(sent_to) from qu_tickets").fetchone()[0], 36); self.assertEqual(s.q.ticket(tk[1]["ticket_id"])["place"], k.place(tk[1]["ticket_id"]))

    def test_que_13_a_person_who_missed_the_call_waits_for_three_and_not_for_the_whole_hall(self):
        z = "Asia/Tokyo"; t = at(z, 2027, 3, 1, 23, 50); s = Site(t0=t); pl = s.place(z, 1, (0, 1440, 0)); k = s.keeper(pl); c = s.counters(pl)[0]; k.counter_state(c, "open"); me = k.issue("GEN"); rest = [k.issue("GEN") for _ in range(3)]
        prio = [k.issue("GEN", priority=True, by=s.staff) for _ in range(2)]; tail = [k.issue("GEN") for _ in range(10)]; k.call_next(c); k.call_again(c); k.call_again(c); k.missed(c)
        s.clock(k, t + 14 * 60); k.put_back(me["ticket_id"], s.staff); pos = k.place(me["ticket_id"])                            # missed at 23:50, back at 00:04
        # calling me was the 1st of "3 others", so two more come and then a priority: r1 r2 P1, and I am next, before r3 and the ten behind
        self.assertEqual(pos, 4); self.assertEqual(k.order("GEN")[:5], [x["ticket_id"] for x in (rest[0], rest[1], prio[0], me, rest[2])])
        self.ok(s.sync(k)); self.assertEqual(s.q._order(pl, "GEN"), k.order("GEN")); k.call_next(c); k.call_again(c); k.call_again(c); k.missed(c); s.clock(k, t + 30 * 60)
        with self.assertRaisesRegex(LocalRejection, "too_late_to_put_back"): k.put_back(rest[0]["ticket_id"], s.staff)

    def test_que_14_the_free_plan_turns_nobody_away_on_the_day_and_starts_again_on_the_first(self):
        z = "Pacific/Auckland"; s = Site("free", t0=at(z, 2027, 4, 1, 8)); pl = s.place(z); k = s.keeper(pl); give = lambda n: [k.issue("GEN") for _ in range(n)]
        def day(d, mo=4): t = at(z, 2027, mo, d, 9); s.clock(k, t); k.setup(s.q.pack(k.box.d, now=t)); return t
        day(1); give(300); s.sync(k); day(20); give(250); s.sync(k); self.assertFalse(s.q.pack(k.box.d, now=at(z, 2027, 4, 20, 12))["free_limit_reached"], "550 given, 500 included: today goes on")
        t = day(21)
        with self.assertRaisesRegex(LocalRejection, "free_limit_reached"): k.issue("GEN")
        self.assertEqual(s.q.join(s.m, pl, "GEN", "link", "+6421", now=t)["reason"], "free_limit_reached"); day(1, 5); self.assertEqual(give(1)[0]["place"], 1)                       # 09:00 on 1 May there is still 30 April in UTC

    def test_que_15_a_chain_of_seven_branches_is_billed_to_the_cent(self):
        t = at("UTC", 2027, 3, 1); s = Site("plus", t0=t); pls = [s.place() for _ in range(8)]
        def many(pl, n): s.q.db.executemany("insert into qu_tickets values(?,?,?,'GEN','GEN',?,'kiosk',0,'served',?,null,null,null,0,null,null,null,'en',0,0)", [(uuid4(), s.m, pl, R.code(i), t + 60) for i in range(n)])
        for pl, n in zip(pls, (5250, 3900, 3000, 2999, 10, 1, 1)): many(pl, n)                                                 # the eighth gave no ticket
        b = s.q.billable(s.m, t, t + 31 * DAY)
        # 7 places used, 5 included: 2 x $10. Over 3,000: 2,250 + 900 = 3,150 tickets, so 4 started thousands x $2
        self.assertEqual((b["places"], b["extra_places"], b["extra_place_cents"], b["extra_tickets"], b["extra_ticket_cents"]), (7, 2, 2000, 3150, 800)); self.assertEqual(b["tickets"], 15161)

    def test_que_16_a_stolen_tablet_gives_nothing_calls_nobody_and_tells_nothing(self):
        t = at("UTC", 2027, 3, 1, 9); s = Site(t0=t); pl = s.place(counters=2); a, b = s.keeper(pl), s.keeper(pl, kind="counter"); tk = [s.phone(a, pl, f"+23767000{i}", t) for i in range(8)]; self.ok(s.sync(a))
        held = json.dumps([a.pack, {i: {k: v for k, v in x.items() if k != "phone"} for i, x in a.tickets.items()}]); self.assertNotIn("+23767", held + json.dumps(a.box.log)); b.take_over_from(a); self.ok(s.sync(b)); s.q.lock_device(s.m, a.box.d, s.boss, now=t + 60)
        c1 = s.counters(pl)[0]; a.counter_state(c1, "open"); a.call_next(c1); a.issue("GEN"); self.assertEqual({x["reason"] for x in s.sync(a)}, {"device_not_added"}); self.assertEqual({s.state(x) for x in tk}, {"waiting"}); self.assertEqual(s.told("queue_your_turn"), [])
        with self.assertRaisesRegex(PermissionError, "device_locked"): s.q.pack(a.box.d)
        b.counter_state(c1, "open"); self.assertEqual(b.call_next(c1)["ticket_id"], tk[0]["ticket_id"]); self.ok(s.sync(b)); self.assertEqual(len(s.told("queue_your_turn")), 1)

    def test_que_17_a_friend_let_in_through_the_priority_button_is_seen_and_nobody_is_accused(self):
        t = at("UTC", 2027, 3, 1, 9); s = Site(t0=t); pl = s.place(); k = s.keeper(pl); team = [uuid4() for _ in range(5)]
        for who, n in zip(team, (4, 3, 5, 4, 13)):
            for _ in range(n): k.mark_priority(k.issue("GEN")["ticket_id"], who)
        # the others average 4: 3 x 4 = 12, and 13 is more. For the one with 5 the others average 6: far from three times
        self.ok(s.sync(k)); self.assertEqual(s.q.please_check(s.m, now=t), [{"staff": team[4], "sign": "priority", "times": 13, "check": "please_check"}]); self.assertEqual(s.q.please_check(s.m, now=t + 31 * DAY), [])
        self.assertFalse([n for n in dir(k) if n in ("call", "call_ticket", "move", "jump", "move_up")], "no button calls a chosen person"); self.assertEqual(sum(h["what"] == "priority" and h["by"] == team[4] for h in s.q.history(s.m)), 13)

    def test_que_18_two_hundred_phone_numbers_are_used_for_one_visit_and_forgotten_after_thirty_days(self):
        t = at("UTC", 2027, 3, 1, 9); s = Site(t0=t); pl = s.place(); k = s.keeper(pl); s.q.set_public_page(s.m, pl, True, s.boss)
        for i in range(200): s.phone(k, pl, f"+447700900{i:03}", t + i)
        self.ok(s.sync(k)); page = json.dumps([s.q.public_page(pl), s.q.live(s.m, pl, now=t), s.q.history(s.m, limit=9999), s.q.report(s.m, pl, t - 1, t + DAY)]); self.assertNotIn("+447700", page + json.dumps(s.events()) + json.dumps(k.box.log))
        self.assertEqual(s.q.forget_contacts(now=t + 30 * DAY - 1), 0); self.assertEqual(s.q.forget_contacts(now=t + 30 * DAY + 99), 100); self.assertEqual(s.q.forget_contacts(now=t + 31 * DAY), 100)
        self.assertEqual(s.q.db.execute("select count(*) from qu_joins where contact_ref is not null or mark is not null").fetchone()[0] + s.q.db.execute("select count(*) from qu_tickets where contact_ref is not null").fetchone()[0], 0)

    def test_que_19_the_months_report_is_right_to_the_minute_in_the_hours_people_know(self):
        z = "Asia/Kolkata"; s = Site(t0=at(z, 2027, 6, 1)); pl = s.place(z, 2, hours=(480, 1200, 0)); k = s.keeper(pl); c = s.counters(pl); [k.counter_state(x, "open") for x in c]; per = {9: 6, 11: 10, 18: 4}
        for d in range(1, 21):
            for h, n in per.items():
                t = at(z, 2027, 6, d, h); s.clock(k, t); tk = [k.issue("GEN") for _ in range(n)]
                for j in range(n): s.clock(k, t + (j + 1) * 120); k.call_next(c[0]); s.clock(k, t + (j + 1) * 120 + 60); k.served(c[0])
            self.ok(s.sync(k))
        r = s.q.report(s.m, pl, at(z, 2027, 6, 1), at(z, 2027, 7, 1), by="hour")
        # waits are 2, 4 ... 2n minutes, so the usual is n + 1: 7, 11 and 5; 20 days x 6, 10 and 4 people. In UTC these hours would read 3, 5 and 12
        self.assertEqual([(x["hour"], x["tickets"], x["served"], x["average_wait_minutes"]) for x in r["rows"]], [(9, 120, 120, 7), (11, 200, 200, 11), (18, 80, 80, 5)]); self.assertEqual(r["busiest_hour"], 11)
        # Tuesday 1 June: the month's 20 days hold Tuesdays 1, 8 and 15. At least half of the busiest hour (30): 11 and 9
        self.assertEqual([(x["hour"], x["tickets"]) for x in s.q.forecast(s.m, pl, 1)], [(11, 30), (9, 18)])

    def test_que_20_a_field_clinic_works_twelve_days_without_a_link(self):
        z = "Africa/Juba"; s = Site(t0=at(z, 2027, 8, 1, 7)); pl = s.place(z); k = s.keeper(pl); c = s.counters(pl)[0]; total = 0
        for d in range(2, 14):
            s.clock(k, at(z, 2027, 8, d, 8)); k.counter_state(c, "open"); tk = [k.issue("GEN") for _ in range(60)]; self.assertEqual((tk[0]["place"], tk[-1]["place"]), (1, 60), "yesterday's people are not in today's line"); total += 60
            for j in range(55): s.clock(k, at(z, 2027, 8, d, 8) + (j + 1) * 300); k.call_next(c); k.served(c)                 # five go home unseen; the tablet is simply switched off
            k.counter_state(c, "closed")
        self.assertTrue(k.box.session_expired()); now = at(z, 2027, 8, 14, 9); out = s.sync(k, now=now); self.ok(out); self.assertEqual({s.q.ingest(s.m, e, now=now)["state"] for e in k.box.log}, {"duplicate"})
        for e in k.box.log[:40]: self.assertEqual(validate_event(e), [])
        s.closing(now); r = s.q.report(s.m, pl, at(z, 2027, 8, 1), now)["rows"][0]
        self.assertEqual((r["tickets"], r["served"], r["not_served_today"]), (720, 660, 60)); self.assertEqual(s.told("queue_your_turn"), [])


if __name__ == "__main__": unittest.main()
