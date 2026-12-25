"""How full a place is, now and over time (LynkAttend, build section 13; rules core/occupancy.py and catalog/occupancy.v1.json). The cloud side: every
night the hours of the last days are counted from check-ins and visitors and kept as totals only, on the place's own clock. A total names nobody and
stays when a person's details are deleted. Only managers read it; the most people allowed is the business's own number and never stops the door."""
import json, time

from core import occupancy as O
from people import common

DAY = 86400


class Occupancy:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.db.executescript("""create table if not exists oc_days(place text, day int, hours text, primary key(place, day));
        create table if not exists oc_places(place text primary key, room int, fixed_until int);""")

    def _stays(s, place, a, b):
        """Every stay at the place that touches these moments, staff and visitors, without who it was."""
        back = a - O.R["open_hours"] * 3600
        q = " where place=? and in_at<? and (out_at>? or (out_at is null and in_at>?))"
        return [[int(i), None if o is None else int(o)] for t in ("at_records", "at_visitors") for i, o in s.db.execute(f"select in_at, out_at from {t}{q}" + (" and state in ('inside','left')" if t == "at_visitors" else ""), (place, b, a, back))]

    def _count(s, place, tz, day, now):
        slots = common.hours_of(tz, day); return O.day_hours(slots, s._stays(place, slots[0][1], slots[-1][2]), int(now))

    def _need(s, m, by, place):
        s.p.attendance._need_manager(m, by); pl = s.p.attendance._place(place)
        if pl["merchant"] != m: raise PermissionError("this place belongs to another business")
        return pl

    def settle(s, place, now=None):
        """Counts the days that are over again, back to settle_days: a door without internet may report days later. Fixed days stay as they are."""
        n = time.time() if now is None else now; tz = s.p.attendance._place(place)["tz"]; today = common.local(tz, n)[0]
        r = s.db.execute("select fixed_until from oc_places where place=?", (place,)).fetchone(); first = max(today - O.R["settle_days"], (r[0] or 0) + 1 if r else 0)
        for d in range(first, today):
            h = s._count(place, tz, d, n)
            if any(v[0] for v in h.values()): s.db.execute("insert or replace into oc_days values(?,?,?)", (place, d, json.dumps(h)))
            else: s.db.execute("delete from oc_days where place=? and day=?", (place, d))
        s.db.commit()

    def before_deletion(s, place, now=None):
        """A person's check-ins are about to go: the totals are counted once more and then stay as they are."""
        n = time.time() if now is None else now; s.settle(place, n); y = common.local(s.p.attendance._place(place)["tz"], n)[0] - 1
        s.db.execute("insert into oc_places values(?,null,?) on conflict(place) do update set fixed_until=max(coalesce(fixed_until,0), excluded.fixed_until)", (place, y)); s.db.commit()

    def set_room(s, m, by, place, most, now=None):
        s._need(m, by, place)
        if not O.room_ok(most): raise ValueError(f"a whole number from 1 to {O.R['room_max']}, or nothing")
        s.db.execute("insert into oc_places values(?,?,null) on conflict(place) do update set room=excluded.room", (place, most)); s.p.attendance._log(m, by, "most_people_set", now=now); s.db.commit()

    def report(s, m, by, place, now=None):
        """Now, today hour by hour, and the last weeks, as far back as the plan keeps."""
        pl = s._need(m, by, place); n = time.time() if now is None else now; tz = pl["tz"]; today = common.local(tz, n)[0]
        keep = s.p.attendance._ent(m)["history_months"]; back = min(O.R["weeks"] * 7, keep * 31 if keep else O.R["weeks"] * 7)
        r = s.db.execute("select room from oc_places where place=?", (place,)).fetchone(); room = r[0] if r else None; ins = s.p.attendance.inside(m, place); live = len(ins["staff"]) + len(ins["visitors"])
        days = [(d, common.weekday(d), {int(k): v[0] for k, v in json.loads(h).items()}) for d, h in s.db.execute("select day, hours from oc_days where place=? and day>=? and day<? order by day", (place, today - back, today))]
        return {"now": live, "room": room, "level": O.level(live, room), "today": {k: v[0] for k, v in s._count(place, tz, today, n).items()}, **O.summary(days, room)}

    def tick(s, now=None):
        for (pl,) in s.db.execute("select place_id from at_places").fetchall(): s.settle(pl, now)


def register(flow, p):
    def clock(kind, subjects, now):
        if kind == "daily": p.occupancy.tick(now)
        return []
    flow.on_tick.append(clock)
