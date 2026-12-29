"""LynkAttend: checking in and out with one's own phone (catalog/phone-clock.v1.json, core/phone_clock.py; leader gap mobile_geofence).

The business switches it on for a place and sets the area; the person agrees on their own phone and can take the yes back at any time.
The positions of one press are worked into a word and thrown away: no table, event, log or answer here holds a person's position. The
record itself is an ordinary attendance record (people/attendance.py at_records) with the means own_phone, so the live list, the hours,
LynkHR and Was this you? work on it unchanged. The door, a checker and a manager always remain the other way."""
import json

from core import phone_clock as P
from contract.tools.validate_contract import uuid7

R = P.R
DAY = 86400


class PhoneClock:
    def __init__(s, platform):
        s.p, s.a, s.db, s.cloud = platform, platform.attendance, platform.c.store.db, platform.cloud
        s.db.executescript("""
        create table if not exists at_phone_places(place text primary key, merchant text, lat int, lon int, radius_m int, on_ int);
        create table if not exists at_phone_yes(member text primary key, at real);
        create table if not exists at_phone_used(day int, device text, member text, primary key(day, device, member));
        create table if not exists at_phone_seen(press text primary key, record text, dir text, at real);""")

    # ---- the business: the area and the switch
    def set_area(s, merchant, place, by, lat, lon, radius_m=R["radius_default_m"], now=None):
        """The middle of the place, set by an owner or a manager who stands there. It is the place's own position, never a person's."""
        s.a._need_manager(merchant, by)
        if s.a._place(place)["merchant"] != merchant: raise KeyError("no such place")
        if radius_m not in R["radius_m"]: raise ValueError("radius")
        if not all(isinstance(x, int) and not isinstance(x, bool) for x in (lat, lon)) or abs(lat) > 90_000_000 or abs(lon) > 180_000_000: raise ValueError("place")
        s.db.execute("insert or replace into at_phone_places values(?,?,?,?,?,coalesce((select on_ from at_phone_places where place=?),0))", (place, merchant, lat, lon, radius_m, place))
        s.a._log(merchant, by, "phone_area_set", now=now); s.db.commit()

    def switch(s, merchant, place, by, on, now=None):
        s.a._need_manager(merchant, by)
        if not s.db.execute("select 1 from at_phone_places where place=? and merchant=?", (place, merchant)).fetchone(): raise ValueError("area_first")
        s.db.execute("update at_phone_places set on_=? where place=?", (int(bool(on)), place)); s.a._log(merchant, by, "phone_on" if on else "phone_off", now=now); s.db.commit()

    # ---- the person
    def agree(s, member, yes, now=None):
        s.a._m(member)
        if yes: s.db.execute("insert or ignore into at_phone_yes values(?,?)", (member, s._now(now)))
        else: s.db.execute("delete from at_phone_yes where member=?", (member,))
        s.db.commit()

    def offered(s, member):
        """What My work shows: whether the place takes it, whether the person agreed, and the open check-in."""
        m = s.a._m(member); open_ = s.a._open(member)
        return {"on": s._area(m["place"]) is not None, "agreed": s._agreed(member), "in_since": open_[1] if open_ else None}

    def press(s, member, device, direction, fixes, press_id, now=None, pressed_at=None):
        """One press on Check in or Check out. pressed_at is the phone's own time when it was offline then; the positions are judged at that
        moment. Returns {"ok", "why", "record_id", "at"}; a repeat of the same press changes nothing."""
        n = s._now(now); at = n if pressed_at is None else pressed_at; m = s.a._m(member)
        if direction not in ("in", "out"): raise ValueError("in or out")
        seen = s.db.execute("select record, at from at_phone_seen where press=?", (press_id,)).fetchone()
        if seen: return {"ok": True, "why": None, "record_id": seen[0], "at": seen[1]}
        area, open_ = s._area(m["place"]), s.a._open(member)
        why = ("off" if area is None else "not_registered" if not m["confirmed"] or m["pin_state"] == "blocked" else "not_agreed" if not s._agreed(member)
               else "too_old" if at > n + R["clock_ahead_s"] or at < n - R["late_days"] * DAY else None)
        if why is None:
            word = P.says(area, fixes, at); why = None if word == "here" else word
        if why is None and direction == "in" and (open_ or s.a._was_in(member, at)): why = "already_in"
        if why is None and direction == "out" and (not open_ or open_[1] > at): why = "not_in"
        if why: return {"ok": False, "why": why, "record_id": None, "at": None}
        return {"ok": True, "why": None, "record_id": s._write(m, member, device, direction, open_, press_id, at, n), "at": at}

    # ---- inside
    def _write(s, m, member, device, direction, open_, press_id, at, n):
        merchant, place = m["merchant"], m["place"]; day = s.a._local(s.a._tz(member), at)[0]
        s.db.execute("insert or ignore into at_phone_used values(?,?,?)", (day, device, member))
        shared = s.db.execute("select count(*) from at_phone_used where day=? and device=?", (day, device)).fetchone()[0] > 1
        if direction == "in":
            record = uuid7(); flags = [R["flag"]] if shared else []
            s.db.execute("insert into at_records values(?,?,?,?,?,?,null,'own_phone',null,null,?,null,'[]')", (record, merchant, member, place, device, at, json.dumps(flags)))
            if s.a._on_leave(member, at): s.a._sign(merchant, member, "on_leave", record, n)
        else:
            record = open_[0]; flags = json.loads(s.db.execute("select flags from at_records where record_id=?", (record,)).fetchone()[0])
            if shared and R["flag"] not in flags: flags.append(R["flag"])
            s.db.execute("update at_records set out_at=?, minutes=?, flags=? where record_id=?", (at, int(at - open_[1]) // 60, json.dumps(flags), record))
        s.db.execute("insert into at_phone_seen values(?,?,?,?)", (press_id, record, direction, at))
        eid = s.cloud.write(merchant, "PhoneClocked", {"record_id": record, "member_id": member, "place_id": place, "direction": direction, "please_check": shared}, now=n)
        eid = eid if isinstance(eid, str) else f"{press_id}:clocked"
        if shared:
            for mg in s.a._managers(merchant): s.a._tell("attend_flag_for_manager", mg, eid, n, record=record, business=merchant, role="manager")
        s.a._was_this_you(merchant, member, f"{record}:{direction}", record, n); s.db.commit()
        return record

    def _area(s, place):
        r = s.db.execute("select lat, lon, radius_m from at_phone_places where place=? and on_=1", (place,)).fetchone()
        return dict(zip(("lat", "lon", "radius_m"), r)) if r else None

    def _agreed(s, member): return s.db.execute("select 1 from at_phone_yes where member=?", (member,)).fetchone() is not None

    def forget(s, member):
        """The person's details are deleted: their yes and which phone they used go too."""
        for t in ("at_phone_yes", "at_phone_used"): s.db.execute(f"delete from {t} where member=?", (member,))

    @staticmethod
    def _now(n):
        import time
        return time.time() if n is None else n
