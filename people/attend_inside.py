"""Everyone inside, events, door devices and the report by person, day or place (EVERY OPTION, piece 4), the cloud side, on core/attend_inside.py.
A roll is kept only while it is open; of a practice drill stay the day, the time and the numbers, never who. Names of an event's people live only in
the vault and go with the event. No event of the log carries any of it."""
import json, secrets, uuid

from core import attend_inside as I
from core.secrethash import lookup_digest
from people import common


class Inside:
    def __init__(s, attendance):
        s.a, s.db, s.vault = attendance, attendance.db, attendance.vault
        s.db.executescript("""
        create table if not exists at_points(merchant text, place text, name text, primary key(merchant, place, name));
        create table if not exists at_roll(place text primary key, merchant text, drill int, began real, all_safe real, by text);
        create table if not exists at_roll_mark(place text, id text, mark text, point text, by text, at real, primary key(place, id));
        create table if not exists at_drill(id integer primary key, merchant text, place text, at real, doc text);
        create table if not exists at_event(id text primary key, merchant text, place text, doc text, by text);
        create table if not exists at_event_person(id text primary key, event text, name_ref text, code text);
        create table if not exists at_event_here(event text, session text, person text, by text, at real, primary key(session, person));
        create table if not exists at_device_more(device text primary key, merchant text, name text, last real);
        create table if not exists at_line(merchant text, place text, body text, urgent int, by text, at real, primary key(merchant, place));""")

    def _staff(s, m, who):
        if not s.a._is_manager(m, who) and not s.db.execute("select 1 from at_members where member_id=? and merchant=? and deleted is null", (who, m)).fetchone(): raise PermissionError("only the business's own staff")
    def _boss(s, m, who): s.a._need_manager(m, who)
    def _here(s, m, place):
        if s.a._place(place)["merchant"] != m: raise KeyError("there is no such place")
    def _now(s, m, place, now):
        d, minute = s.a._local(common.zone_of(*(s.a._place(place)[k] for k in ("country", "tz"))), s.a._at(now)); return d, minute

    # ---- the roll at the meeting point
    def set_points(s, m, by, place, names, now=None):
        s._boss(m, by); s._here(m, place); names = [n.strip() for n in names]
        if len(names) > I.R["points"] or len({n.lower() for n in names}) != len(names) or any(not 1 <= len(n) <= I.R["point_name"] for n in names): raise ValueError("points")
        s.db.execute("delete from at_points where merchant=? and place=?", (m, place)); s.db.executemany("insert into at_points values(?,?,?)", [(m, place, n) for n in names]); s.a._log(m, by, "meeting_points", now=now); s.db.commit()
    def points(s, m, place): return [r[0] for r in s.db.execute("select name from at_points where merchant=? and place=? order by rowid", (m, place))]
    def _people(s, m, place):
        x = s.a.inside(m, place); mk = {i: (k, p) for i, k, p in s.db.execute("select id, mark, point from at_roll_mark where place=?", (place,))}
        return [{"id": i, "with": w, "point": mk.get(i, ("", ""))[1], "staff": st} for i, w, st in [(y["member_id"], 0, True) for y in x["staff"]] + [(y["visitor_id"], y["people"], False) for y in x["visitors"]]], {i: k for i, (k, _) in mk.items()}
    def start(s, m, by, place, drill=False, now=None):
        """Opened once for a place; every device sees the same marks. Any of the staff opens it: a fire does not wait for a manager."""
        s._staff(m, by); s._here(m, place)
        if not s.db.execute("select 1 from at_roll where place=?", (place,)).fetchone():
            s.db.execute("delete from at_roll_mark where place=?", (place,)); s.db.execute("insert into at_roll values(?,?,?,?,null,?)", (place, m, int(bool(drill)), s.a._at(now), by)); s.a._log(m, by, "drill_started" if drill else "fire_list_opened", now=now); s.db.commit()
        return s.roll(m, by, place)
    def roll(s, m, by, place):
        s._staff(m, by); r = s.db.execute("select drill, began, all_safe from at_roll where place=? and merchant=?", (place, m)).fetchone()
        if not r: return None
        ps, mk = s._people(m, place); return {"drill": bool(r[0]), "began": r[1], "people": [{**p, "mark": mk.get(p["id"], "unknown")} for p in ps], **I.roll(ps, mk)}
    def mark(s, m, by, place, who, mark, point="", now=None):
        s._staff(m, by); r = s.roll(m, by, place)
        if not r or who not in {p["id"] for p in r["people"]}: raise ValueError("not on this list")
        if mark is not None and mark not in I.R["marks"] or point and point not in s.points(m, place): raise ValueError("mark")
        if mark is None: s.db.execute("delete from at_roll_mark where place=? and id=?", (place, who))
        else: s.db.execute("insert or replace into at_roll_mark values(?,?,?,?,?,?)", (place, who, mark, point, by, s.a._at(now)))
        r = s.roll(m, by, place); s.db.execute("update at_roll set all_safe=? where place=?", (s.a._at(now) if r["n"] and r["safe"] == r["n"] else None, place)); s.db.commit(); return r
    def end(s, m, by, place, now=None):
        s._staff(m, by); r = s.roll(m, by, place)
        if not r: return None
        done = I.drill(int(r["began"]), None if (x := s.db.execute("select all_safe from at_roll where place=?", (place,)).fetchone()[0]) is None else int(x), int(s.a._at(now)), r)
        if r["drill"]:
            s.db.execute("insert into at_drill(merchant, place, at, doc) values(?,?,?,?)", (m, place, r["began"], json.dumps(done))); s.db.execute("delete from at_drill where merchant=? and place=? and id not in (select id from at_drill where merchant=? and place=? order by id desc limit ?)", (m, place, m, place, I.R["drills_kept"]))
        s.db.execute("delete from at_roll where place=?", (place,)); s.db.execute("delete from at_roll_mark where place=?", (place,)); s.a._log(m, by, "drill_ended" if r["drill"] else "fire_list_closed", now=now); s.db.commit(); return done
    def drills(s, m, by, place): s._staff(m, by); return [{"at": a, **json.loads(d)} for a, d in s.db.execute("select at, doc from at_drill where merchant=? and place=? order by id desc", (m, place))]

    # ---- the line on the door screens
    def set_line(s, m, by, place, text, urgent=False, now=None):
        s._boss(m, by); s._here(m, place)
        if not I.line_ok(text): raise ValueError("line")
        s.db.execute("insert or replace into at_line values(?,?,?,?,?,?)", (m, place, text.strip(), int(bool(urgent)), by, s.a._at(now))); s.a._log(m, by, "door_line", now=now); s.db.commit()
    def line(s, place): r = s.db.execute("select body, urgent from at_line where place=?", (place,)).fetchone(); return {"text": r[0], "urgent": bool(r[1])} if r and r[0] else None

    # ---- door devices
    def heard(s, device, now=None):
        """The device says it is there each time it is in touch: only when, never who used it."""
        r = s.db.execute("select merchant from at_devices where device_id=? and locked=0", (device,)).fetchone()
        if r: s.db.execute("insert into at_device_more values(?,?,'',?) on conflict(device) do update set last=excluded.last", (device, r[0], s.a._at(now))); s.db.commit()
    def name_device(s, m, by, device, name, now=None):
        s._boss(m, by); name = name.strip()
        if len(name) > I.R["device_name"] or not s.db.execute("select 1 from at_devices where device_id=? and merchant=?", (device, m)).fetchone(): raise ValueError("device")
        s.db.execute("insert into at_device_more values(?,?,?,null) on conflict(device) do update set name=excluded.name", (device, m, name)); s.a._log(m, by, "door_device_named", now=now); s.db.commit()
    def unlock(s, m, by, device, now=None):
        """Found again: a manager lets it work again, within the plan's number of devices."""
        s._boss(m, by); most = s.a._ent(m)["door_devices"]
        if most is not None and s.db.execute("select count(*) from at_devices where merchant=? and locked=0", (m,)).fetchone()[0] >= most: raise PermissionError("door_device_limit_for_tier")
        if not s.db.execute("update at_devices set locked=0 where device_id=? and merchant=? and locked=1", (device, m)).rowcount: raise ValueError("device")
        s.a._log(m, by, "door_device_unlocked", now=now); s.db.commit()
    def devices(s, m, by, now=None):
        s._boss(m, by); t = s.a._at(now)
        return [{"id": d, "place": p, "name": n or "", "last": l, "state": I.heard(l, t, bool(k))} for d, p, k, n, l in s.db.execute("select d.device_id, d.place, d.locked, x.name, x.last from at_devices d left join at_device_more x on x.device=d.device_id where d.merchant=? order by d.rowid", (m,))]

    # ---- all places at one look, and the report
    def places(s, m, by, now=None):
        s._boss(m, by); out = []
        for (p,) in s.db.execute("select place_id from at_places where merchant=? order by rowid", (m,)).fetchall():
            x, b = s.a.inside(m, p), [d["state"] for d in s.devices(m, by, now) if d["place"] == p]; r = s.db.execute("select drill from at_roll where place=?", (p,)).fetchone()
            out.append({"place": p, "staff": len(x["staff"]), "visitors": sum(1 + v["people"] for v in x["visitors"]), "quiet": sum(k in ("quiet", "never") for k in b), "devices": sum(k != "locked" for k in b), "roll": None if r is None else "drill" if r[0] else "fire"})
        return out
    def report(s, m, by, how, first, last, place=""):
        s._boss(m, by)
        if how not in I.R["report_by"] or not 0 <= last - first < I.R["report_days"]: raise ValueError("report")
        tz = {p: common.zone_of(c, z) for p, c, z in s.db.execute("select place_id, country, tz from at_places where merchant=?", (m,))}
        rows = [{"person": who, "place": p, "day": s.a._local(tz[p], at)[0], "minutes": mins} for who, p, at, mins in s.db.execute("select member, place, in_at, minutes from at_records where merchant=? and record_id not in (select record_id from at_gone)", (m,)).fetchall()]
        return I.report(rows, how, first, last, place)

    # ---- events: days, sessions, people, who was there, certificates
    def _event(s, m, e):
        r = s.db.execute("select doc, place from at_event where id=? and merchant=?", (e, m)).fetchone()
        if not r: raise KeyError("there is no such event")
        return {**json.loads(r[0]), "id": e, "place": r[1]}
    def _put(s, e): s.db.execute("update at_event set doc=? where id=?", (json.dumps({k: v for k, v in e.items() if k not in ("id", "place")}), e["id"])); s.db.commit()
    def add_event(s, m, by, place, name, first, last, need=80, now=None):
        s._boss(m, by); s._here(m, place); e = {"name": name.strip(), "from": first, "to": last}; why = I.event_wrong(e)
        if not (type(need) is int and I.R["need_percent"][0] <= need <= I.R["need_percent"][1]): why.append("need")
        most = s.a._ent(m).get("events_at_once"); today = s._now(m, place, now)[0]
        if type(most) is int and sum(json.loads(d)["to"] >= today for (d,) in s.db.execute("select doc from at_event where merchant=?", (m,))) >= most: raise PermissionError("event_limit_for_tier")
        if why: raise ValueError(",".join(why))
        i = uuid.uuid4().hex; s.db.execute("insert into at_event values(?,?,?,?,?)", (i, m, place, json.dumps({**e, "need": need, "sessions": []}), by)); s.a._log(m, by, "event_added", now=now); s.db.commit(); return i
    def add_session(s, m, by, e, name, day, start, end):
        s._boss(m, by); v = s._event(m, e); x = {"name": name.strip(), "day": day, "start": start, "end": end}; why = I.session_wrong(x, v)
        if len(v["sessions"]) >= I.R["sessions"]: why.append("many")
        if why: raise ValueError(",".join(why))
        i = uuid.uuid4().hex; v["sessions"].append({"id": i, **x}); s._put(v); return i
    def add_people(s, m, by, e, text):
        """From a pasted list or a file: each name once, also against those who are there already."""
        s._boss(m, by); s._event(m, e); names, bad = I.names(text); have = [n for _, n in s.people(m, by, e)]; new = [n for n in names if I.plain_name(n) not in {I.plain_name(h) for h in have}]
        if len(have) + len(new) > I.R["attendees"] and "many" not in bad: bad.append("many")
        if bad: raise ValueError(",".join(bad))
        for n in new: i = uuid.uuid4().hex; s.db.execute("insert into at_event_person values(?,?,?,null)", (i, e, s.vault.put(e, f"person_{i}", n)))
        s.db.commit(); return len(new)
    def people(s, m, by, e): s._staff(m, by); s._event(m, e); return [(i, s.vault.get(r) or "") for i, r in s.db.execute("select id, name_ref from at_event_person where event=? order by rowid", (e,))]
    def here(s, m, by, e, session, person, yes=True, now=None):
        """Somebody of the staff marked it; the list never fills itself in."""
        s._staff(m, by); v = s._event(m, e)
        if session not in {x["id"] for x in v["sessions"]} or not s.db.execute("select 1 from at_event_person where id=? and event=?", (person, e)).fetchone(): raise ValueError("not in this event")
        if yes: s.db.execute("insert or ignore into at_event_here values(?,?,?,?,?)", (e, session, person, by, s.a._at(now)))
        else: s.db.execute("delete from at_event_here where session=? and person=?", (session, person))
        s.db.commit()
    def stands(s, m, by, e, now=None):
        s._staff(m, by); v = s._event(m, e); d, mi = s._now(m, v["place"], now); return {p: I.earned(v["sessions"], [r[0] for r in s.db.execute("select session from at_event_here where event=? and person=?", (e, p))], v["need"], d, mi) for p, _ in s.people(m, by, e)}
    def certificate(s, m, by, e, person, now=None):
        s._boss(m, by); v = s._event(m, e); x = s.stands(m, by, e, now).get(person)
        if s.a._ent(m).get("certificates") is False: raise PermissionError("certificates_not_in_tier")
        if not x or not x["yes"]: raise ValueError("not earned")
        code = "".join(secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(10)); s.db.execute("update at_event_person set code=? where id=?", (lookup_digest(code), person)); s.a._log(m, by, "certificate", now=now); s.db.commit()
        return {"code": code, "name": dict(s.people(m, by, e))[person], "event": v["name"], "from": v["from"], "to": v["to"], **x}
    def check(s, code):
        """Anybody with the code: which event, by which days, and that it is real; never the name, which stands on the paper."""
        r = s.db.execute("select e.doc from at_event_person p join at_event e on e.id=p.event where p.code=?", (lookup_digest(code.strip().upper()),)).fetchone(); d = json.loads(r[0]) if r else None; return {"event": d["name"], "from": d["from"], "to": d["to"]} if d else None
    def drop_event(s, m, by, e, now=None):
        s._boss(m, by); s._event(m, e); s.vault.delete_subject(e)
        for q in ("delete from at_event_person where event=?", "delete from at_event_here where event=?", "delete from at_event where id=?"): s.db.execute(q, (e,))
        s.a._log(m, by, "event_removed", now=now); s.db.commit()
