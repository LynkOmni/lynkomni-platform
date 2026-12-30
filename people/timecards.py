"""Timecards of LynkAttend, the cloud side (EVERY OPTION, piece 1), on core/attend_rules.py: a person's records from a day to a day on the
place's own clock, the place's rounding and meal rule, changes with a reason that keep the old line, and the two answers "this is right" from
the person and a manager. It reads and writes the records of people/attendance.py. No event carries a time, a name or a total."""
import json, uuid

from core import attend_rules as A
from people.common import EPOCH_DAY  # noqa: F401  (the same day numbers)

IN_EVENT = ("missed_check_out", "device_clock_wrong")       # what the contract's AttendanceCorrected can say; every other reason is "other" there and written out in the record


class Timecards:
    def __init__(s, attendance):
        s.a, s.db = attendance, attendance.db
        s.db.executescript("""
        create table if not exists at_card_rules(place text primary key, rule text);
        create table if not exists at_whole_days(member text, day int, by text, why text, primary key(member, day));
        create table if not exists at_gone(record_id text primary key, by text, why text);
        create table if not exists at_answers(member text, from_day int, to_day int, as_manager int, by text, at real, mark text, counted int, primary key(member, from_day, to_day, as_manager));""")

    def _of(s, merchant, member):
        m = s.a._m(member)
        if m["merchant"] != merchant: raise PermissionError("another business")
        return m
    def _manager(s, merchant, member, by, why=None, now=None):
        s.a.plan.need(merchant, by, member, now)
        if member == by: raise PermissionError("own_record")
        if why is not None and why not in A.R["why"]: raise ValueError("reason_missing")

    # ---- the place's rule
    def set_rule(s, merchant, place, by, rule, now=None):
        s.a._need_manager(merchant, by)
        if s.a._place(place)["merchant"] != merchant: raise PermissionError("another business")
        bad = A.rule_wrong(rule)
        if bad: raise ValueError(bad[0])
        s.db.execute("insert or replace into at_card_rules values(?,?)", (place, json.dumps(rule))); s.a._log(merchant, by, "card_rule_set", None, now); s.db.commit()
    def rule(s, place):
        r = s.db.execute("select rule from at_card_rules where place=?", (place,)).fetchone(); return json.loads(r[0]) if r else {}

    # ---- the card
    def _rows(s, member, first, last):
        """The person's records that began from the first to the last day, as core/attend_rules.py reads them."""
        tz = s.a._tz(member); out = []
        for rid, a, b, gone in s.db.execute("select r.record_id, r.in_at, r.out_at, g.record_id from at_records r left join at_gone g on g.record_id=r.record_id where r.member=? and r.in_at>=? and r.in_at<?",
                                            (member, s.a._midnight(tz, first), s.a._midnight(tz, last + 1))).fetchall():
            day, minute = s.a._local(tz, a); out.append({"id": rid, "day": day, "in": minute, "out": None if b is None else minute + int((b - a) // 60), "gone": gone is not None})
        return out
    def card(s, merchant, member, first, last, by, now=None):
        """The card for a manager, or for the person themself."""
        m = s._of(merchant, member)
        if by != member: s.a.plan.need(merchant, by, member, now)
        if not 0 <= last - first < A.R["card_days"]: raise ValueError("days")
        rows, rule = s._rows(member, first, last), s.rule(m["place"])
        whole = [d for (d,) in s.db.execute("select day from at_whole_days where member=? and day between ? and ?", (member, first, last))]
        c, mark = A.card(rows, rule, whole), A.mark(rows, rule, whole)
        said = {bool(k): {"by": b, "at": at, "mark": mk, "counted": n} for k, b, at, mk, n in s.db.execute("select as_manager, by, at, mark, counted from at_answers where member=? and from_day=? and to_day=?", (member, first, last))}
        state = A.state(mark, said.get(False), said.get(True)); before = [x["counted"] for x in said.values() if x["mark"] != mark]
        return {**c, "records": rows, "whole_days": sorted(whole), "mark": mark, "state": state, "person": said.get(False), "manager": said.get(True), "difference": c["counted"] - before[0] if before else None}

    # ---- this is right
    def answer(s, merchant, member, first, last, by, as_manager, now=None):
        if as_manager: s.a.plan.need(merchant, by, member, now)
        c = s.card(merchant, member, first, last, by, now); today = s.a._local(s.a._tz(member), s.a._at(now))[0]
        no = A.answer_no(by, member, as_manager, c["open"], last, today)
        if no: raise ValueError(no)
        s.db.execute("insert or replace into at_answers values(?,?,?,?,?,?,?,?)", (member, first, last, int(as_manager), by, s.a._at(now), c["mark"], c["counted"]))
        s.a._log(merchant, by, "card_right", member, now); s.db.commit()
    def answer_many(s, merchant, members, first, last, by, now=None):
        """A manager's yes for several people at once: whoever has something open stays out, with the reason."""
        s.a.plan.boss(merchant, by, now); out = {}
        for m in members:
            try: s.answer(merchant, m, first, last, by, True, now); out[m] = None
            except (ValueError, PermissionError) as e: out[m] = str(e)
        return out
    def take_back(s, merchant, member, first, last, by, as_manager, why, now=None):
        if as_manager: s._manager(merchant, member, by, why, now=now)
        elif by != member: raise PermissionError("not_yours")
        if s.db.execute("delete from at_answers where member=? and from_day=? and to_day=? and as_manager=?", (member, first, last, int(as_manager))).rowcount: s.a._log(merchant, by, f"card_taken_back_{why}", member, now)
        s.db.commit()

    # ---- changes: always a reason, never the own record, the old line stays
    def whole_day(s, merchant, member, day, by, why, on=True, now=None):
        """The meal of one day is given back (or taken off again)."""
        s._manager(merchant, member, by, why, now=now)
        if on: s.db.execute("insert or replace into at_whole_days values(?,?,?,?)", (member, day, by, why))
        else: s.db.execute("delete from at_whole_days where member=? and day=?", (member, day))
        s.a._log(merchant, by, "card_meal", member, now); s.db.commit()
    def _check(s, member, a, b, why, now, but=None):
        others = [[int(x // 60), None if y is None else int(y // 60)] for rid, x, y in s.db.execute("select record_id, in_at, out_at from at_records where member=? and record_id not in (select record_id from at_gone)", (member,)) if rid != but]
        no = A.fix_no(int(a // 60), None if b is None else int(b // 60), others, int(s.a._at(now) // 60), why)
        if no: raise ValueError(no)
    def change(s, merchant, record_id, by, why, in_at, out_at, now=None):
        r = s.db.execute("select member, in_at, out_at, minutes, history from at_records where record_id=? and merchant=?", (record_id, merchant)).fetchone()
        if not r: raise KeyError("no such record")
        s._manager(merchant, r[0], by, why, now=now); s._check(r[0], in_at, out_at, why, now, but=record_id)
        old = json.loads(r[4]) + [{"in_at": r[1], "out_at": r[2], "minutes": r[3], "changed_by": by, "reason": why, "at": s.a._at(now)}]
        s.db.execute("update at_records set in_at=?, out_at=?, minutes=?, history=? where record_id=?", (in_at, out_at, None if out_at is None else int((out_at - in_at) // 60), json.dumps(old), record_id))
        s.db.execute("delete from at_gone where record_id=?", (record_id,)); s._told(merchant, record_id, by, why, r[0], now)
    def add(s, merchant, member, by, why, in_at, out_at, now=None):
        """A check-in and check-out the door never saw: marked as made by hand."""
        s._manager(merchant, member, by, why, now=now); s._check(member, in_at, out_at, why, now); rid = str(uuid.uuid4())
        s.db.execute("insert into at_records values(?,?,?,?,null,?,?,'hand',null,null,?,?,?)", (rid, merchant, member, s.a._m(member)["place"], in_at, out_at, json.dumps(["by_hand"]), None if out_at is None else int((out_at - in_at) // 60),
                                                                                              json.dumps([{"in_at": None, "out_at": None, "minutes": None, "changed_by": by, "reason": why, "at": s.a._at(now)}])))
        s._told(merchant, rid, by, why, member, now); return rid
    def cross_out(s, merchant, record_id, by, why, now=None):
        r = s.db.execute("select member, in_at, out_at, minutes, history from at_records where record_id=? and merchant=?", (record_id, merchant)).fetchone()
        if not r: raise KeyError("no such record")
        s._manager(merchant, r[0], by, why, now=now); old = json.loads(r[4]) + [{"in_at": r[1], "out_at": r[2], "minutes": r[3], "changed_by": by, "reason": why, "at": s.a._at(now)}]
        s.db.execute("update at_records set out_at=coalesce(out_at, in_at), minutes=0, history=? where record_id=?", (json.dumps(old), record_id)); s.db.execute("insert or replace into at_gone values(?,?,?)", (record_id, by, why))
        s._told(merchant, record_id, by, why, r[0], now)
    def _told(s, merchant, record_id, by, why, member, now):
        s.a.cloud.event(merchant, "AttendanceCorrected", {"record_id": record_id, "by": by, "reason": why if why in IN_EVENT else "other"}, now); s.a._log(merchant, by, f"corrected_{why}", member, now); s.db.commit()
    def forget(s, member):
        """A person's details are deleted: their answers and given-back meals go too."""
        for t in ("at_answers", "at_whole_days"): s.db.execute(f"delete from {t} where member=?", (member,))
        s.db.execute("delete from at_gone where record_id not in (select record_id from at_records)")
