"""The plan of LynkAttend, the cloud side (EVERY OPTION, piece 2), on core/attend_plan.py: shifts, weekly patterns, changed days, closed days, leave,
people needed for each hour, groups, which manager looks after which groups, and handing over from a day to a day. LynkHR keeps the kinds of leave,
balances, open shifts and swaps. No event carries any of it; a leave says only that somebody is away."""
import json

from core import attend_plan as P

KEYS = ("shifts", "patterns", "needs", "closed", "most", "groups")


class Plan:
    def __init__(s, attendance):
        s.a, s.db = attendance, attendance.db
        s.db.executescript("""
        create table if not exists at_plan(merchant text, key text, value text, primary key(merchant, key));
        create table if not exists at_plan_person(member text primary key, pattern text, from_day int, changed text, grp text);
        create table if not exists at_leave_part(member text, day int, part text, primary key(member, day, part));
        create table if not exists at_looks_after(merchant text, manager text, groups text, primary key(merchant, manager));
        create table if not exists at_hand(merchant text, who text, takes text, from_day int, to_day int);""")

    # ---- small helpers
    def get(s, merchant, key):
        r = s.db.execute("select value from at_plan where merchant=? and key=?", (merchant, key)).fetchone()
        return json.loads(r[0]) if r else {"shifts": {}, "patterns": {}, "needs": [], "closed": [], "most": None, "groups": []}[key]
    def _set(s, merchant, key, value, by, now, what):
        s.db.execute("insert or replace into at_plan values(?,?,?)", (merchant, key, json.dumps(value))); s.a._log(merchant, by, what, None, now); s.db.commit()
    def _person(s, member):
        r = s.db.execute("select pattern, from_day, changed, grp from at_plan_person where member=?", (member,)).fetchone()
        return {"pattern": r[0], "from": r[1] or 0, "changed": {int(k): v for k, v in json.loads(r[2] or "{}").items()}, "group": r[3]} if r else {"pattern": None, "from": 0, "changed": {}, "group": None}
    def _keep(s, member, p): s.db.execute("insert or replace into at_plan_person values(?,?,?,?,?)", (member, p["pattern"], p["from"], json.dumps(p["changed"]), p["group"])); s.db.commit()
    def today(s, member, now=None): return s.a._local(s.a._tz(member), s.a._at(now))[0]

    # ---- groups, managers and handing over
    def hands(s, merchant): return [dict(zip(("who", "takes", "from", "to"), r)) for r in s.db.execute("select who, takes, from_day, to_day from at_hand where merchant=?", (merchant,))]
    def managers(s, merchant):
        """{manager: None for everybody, or the groups}: every manager looks after everybody until the owner says otherwise."""
        own = {m: json.loads(g) for m, g in s.db.execute("select manager, groups from at_looks_after where merchant=?", (merchant,))}
        return {m: own.get(m) for m in s.a._managers(merchant)}
    def takes_over(s, merchant, who, now=None):
        """Whether somebody holds a manager's work today, handed over by a manager."""
        today = int(s.a._at(now) // 86400)
        return any(h["takes"] == who and h["from"] - 1 <= today <= h["to"] + 1 and any(h["from"] <= s.a._local(tz, s.a._at(now))[0] <= h["to"] for (tz,) in s.db.execute("select distinct tz from at_places where merchant=?", (merchant,))) for h in s.hands(merchant))
    def may(s, merchant, who, member, now=None): return P.looks_after(s.managers(merchant), s.hands(merchant), who, s._person(member)["group"], s.today(member, now))
    def boss(s, merchant, who, now=None):
        """A manager, or somebody who holds a manager's work today. Handing over covers the plan, leave and timecards, never PINs, devices or managers."""
        if not s.a._is_manager(merchant, who) and not s.takes_over(merchant, who, now): raise PermissionError("only_the_manager")
    def need(s, merchant, who, member, now=None):
        s.boss(merchant, who, now)
        if s.a._m(member)["merchant"] != merchant: raise PermissionError("another business")
        if not s.may(merchant, who, member, now): raise PermissionError("another group")
    def _whole(s, merchant, by, now=None):
        """What touches everybody is for a manager who looks after everybody."""
        s.a._need_manager(merchant, by)
        if s.managers(merchant).get(by, []) is not None: raise PermissionError("another group")
    def set_groups(s, merchant, names, by, now=None):
        s._whole(merchant, by, now); names = [n.strip() for n in names]
        if len(names) > P.R["groups"] or len(set(names)) != len(names) or not all(P._name(n) for n in names): raise ValueError("name")
        for m, g in s.db.execute("select member, grp from at_plan_person where grp is not null").fetchall():
            if g not in names and s.a._m(m)["merchant"] == merchant: s._keep(m, {**s._person(m), "group": None})
        for m, g in s.managers(merchant).items():
            if g is not None: s.db.execute("update at_looks_after set groups=? where merchant=? and manager=?", (json.dumps([x for x in g if x in names]), merchant, m))
        s._set(merchant, "groups", names, by, now, "groups_set")
    def put(s, merchant, member, group, by, now=None):
        s._whole(merchant, by, now)
        if s.a._m(member)["merchant"] != merchant: raise PermissionError("another business")
        if group is not None and group not in s.get(merchant, "groups"): raise ValueError("group")
        s._keep(member, {**s._person(member), "group": group}); s.a._log(merchant, by, "group_changed", member, now); s.db.commit()
    def look_after(s, merchant, manager, groups, by, now=None):
        s._whole(merchant, by, now); now_ = s.managers(merchant)
        if manager not in now_: raise ValueError("manager")
        if groups is not None and (not groups or any(g not in s.get(merchant, "groups") for g in groups)): raise ValueError("group")
        if groups is not None and not any(g is None for m, g in now_.items() if m != manager): raise ValueError("last")      # somebody always looks after everybody
        s.db.execute("delete from at_looks_after where merchant=? and manager=?", (merchant, manager))
        if groups is not None: s.db.execute("insert into at_looks_after values(?,?,?)", (merchant, manager, json.dumps(sorted(set(groups)))))
        s.a._log(merchant, by, "manager_groups", None, now); s.db.commit()
    def hand_over(s, merchant, who, takes, first, last, by, now=None):
        """A manager hands over the own work; a manager for everybody may do it for another manager."""
        s.a._need_manager(merchant, by); m = s.managers(merchant)
        if by != who and m.get(by, []) is not None: raise PermissionError("another group")
        tz = s.db.execute("select tz from at_places where merchant=? limit 1", (merchant,)).fetchone()
        if who not in m or P.hand_wrong({"who": who, "takes": takes, "from": first, "to": last}, s.a._local(tz[0], s.a._at(now))[0]): raise ValueError("hand")
        s.db.execute("insert into at_hand values(?,?,?,?,?)", (merchant, who, takes, first, last)); s.a._log(merchant, by, "handed_over", None, now); s.db.commit()
    def hand_back(s, merchant, who, takes, by, now=None):
        s.a._need_manager(merchant, by)
        if by != who and s.managers(merchant).get(by, []) is not None: raise PermissionError("another group")
        s.db.execute("delete from at_hand where merchant=? and who=? and takes=?", (merchant, who, takes)); s.a._log(merchant, by, "handed_back", None, now); s.db.commit()

    # ---- shifts, patterns, needs and closed days
    def set_shift(s, merchant, sid, shift, by, now=None):
        s._whole(merchant, by, now); bad = P.shift_wrong(shift)
        if bad: raise ValueError(bad[0])
        s._set(merchant, "shifts", {**s.get(merchant, "shifts"), sid: {"name": shift["name"].strip(), "start": shift["start"], "end": shift["end"]}}, by, now, "shift_set")
    def _members(s, merchant): return [m for (m,) in s.db.execute("select member_id from at_members where merchant=? and deleted is null", (merchant,))]
    def drop_shift(s, merchant, sid, by, now=None):
        s._whole(merchant, by, now)
        if any(sid in p["days"] for p in s.get(merchant, "patterns").values()) or any(sid in s._person(m)["changed"].values() for m in s._members(merchant)): raise ValueError("used")
        s._set(merchant, "shifts", {k: v for k, v in s.get(merchant, "shifts").items() if k != sid}, by, now, "shift_dropped")
    def set_pattern(s, merchant, pid, pattern, by, now=None):
        s._whole(merchant, by, now); bad = P.pattern_wrong(pattern, s.get(merchant, "shifts"))
        if bad: raise ValueError(bad[0])
        s._set(merchant, "patterns", {**s.get(merchant, "patterns"), pid: {"name": pattern["name"].strip(), "days": pattern["days"]}}, by, now, "pattern_set")
    def drop_pattern(s, merchant, pid, by, now=None):
        s._whole(merchant, by, now)
        if any(s._person(m)["pattern"] == pid for m in s._members(merchant)): raise ValueError("used")
        s._set(merchant, "patterns", {k: v for k, v in s.get(merchant, "patterns").items() if k != pid}, by, now, "pattern_dropped")
    def set_needs(s, merchant, needs, by, now=None):
        s._whole(merchant, by, now)
        if any(P.need_wrong(n) for n in needs): raise ValueError("need")
        s._set(merchant, "needs", needs, by, now, "needs_set")
    def set_closed(s, merchant, days, by, now=None):
        s._whole(merchant, by, now)
        if any(type(d) is not int for d in days): raise ValueError("days")
        s._set(merchant, "closed", sorted(set(days)), by, now, "closed_days_set")
    def set_most(s, merchant, most, by, now=None):
        s._whole(merchant, by, now)
        if most is not None and not P._whole(most, *P.R["most"]): raise ValueError("most")
        s._set(merchant, "most", most, by, now, "most_away_set")

    # ---- a person's plan
    def use(s, merchant, members, pattern, day, by, now=None):
        """A pattern for one or several people, from the week of a day. Days changed by hand from then on are cleared."""
        if pattern is not None and pattern not in s.get(merchant, "patterns"): raise ValueError("pattern")
        if type(day) is not int or not members: raise ValueError("days")
        for m in members: s.need(merchant, by, m, now)
        for m in members: p = s._person(m); s._keep(m, {**p, "pattern": pattern, "from": P.monday(day), "changed": {d: x for d, x in p["changed"].items() if d < P.monday(day)}}); s.a._log(merchant, by, "pattern_used", m, now)
        s.db.commit()
    def change_day(s, merchant, member, day, shift, by, now=None):
        """shift: an id, None for a day off, or "pattern" to take the change away."""
        s.need(merchant, by, member, now); p = s._person(member)
        if shift not in (None, "pattern") and shift not in s.get(merchant, "shifts"): raise ValueError("shift")
        changed = {d: x for d, x in p["changed"].items() if d != day}
        if shift != "pattern": changed[day] = shift
        s._keep(member, {**p, "changed": changed}); s.a._log(merchant, by, "day_changed", member, now); s.db.commit()
    def leaves(s, merchant, member=None):
        q, a = (" and m.member_id=?", (merchant, member)) if member else ("", (merchant,))
        return [{"person": m, "from": f, "to": t, "part": "whole"} for m, f, t in s.db.execute(f"select l.member, l.from_day, l.to_day from at_leave l join at_members m on m.member_id=l.member where m.merchant=?{q}", a)] + \
               [{"person": m, "from": d, "to": d, "part": x} for m, d, x in s.db.execute(f"select l.member, l.day, l.part from at_leave_part l join at_members m on m.member_id=l.member where m.merchant=?{q}", a)]
    def days(s, merchant, member, first, last, by, now=None):
        """The plan of a person, for the person or a manager who looks after them: [[day, what, shift], …], and the days with too little rest before."""
        if by != member: s.need(merchant, by, member, now)
        elif s.a._m(member)["merchant"] != merchant: raise PermissionError("another business")
        if not 0 <= last - first < 63: raise ValueError("days")
        p, pats, lv, cl = s._person(member), s.get(merchant, "patterns"), s.leaves(merchant, member), s.get(merchant, "closed")
        row = [[d, *P.on_day(p, pats, d, lv, cl)] for d in range(first - 1, last + 1)]
        return {"days": row[1:], "short_rest": [d for d in P.rest_short([[d, x] for d, _, x in row], s.get(merchant, "shifts")) if d >= first]}
    def end_of(s, member, day):
        """When the person's planned shift of that day ends, in minutes from its midnight; None without a plan."""
        p = s._person(member); merchant = s.a._m(member)["merchant"]; what, x = P.on_day(p, s.get(merchant, "patterns"), day, s.leaves(merchant, member), s.get(merchant, "closed"))
        return s.get(merchant, "shifts")[x]["end"] if x else None
    def cover(s, merchant, day, by, now=None):
        """People planned and needed for each hour of a day, of the people this manager looks after."""
        s.boss(merchant, by, now); shifts, pats, cl, spans = s.get(merchant, "shifts"), s.get(merchant, "patterns"), s.get(merchant, "closed"), []
        for m in s._members(merchant):
            if not s.may(merchant, by, m, now): continue
            for back in (1, 0):
                x = P.on_day(s._person(m), pats, day - back, s.leaves(merchant, m), cl)[1]
                if x: spans.append([shifts[x]["start"] - back * 1440, shifts[x]["end"] - back * 1440])
        return P.cover(spans, s.get(merchant, "needs"))

    # ---- leave
    def add_leave(s, merchant, member, first, last, part, by, sure=False, now=None):
        """Returns the days that would have more people away than the owner's number; then nothing is saved until the manager is sure."""
        s.need(merchant, by, member, now); l = {"person": member, "from": first, "to": last, "part": part}; no = P.leave_wrong(l, s.leaves(merchant, member))
        if member == by: raise PermissionError("own_record")
        if no: raise ValueError(no)
        many = P.over(s.leaves(merchant) + [l], s.get(merchant, "most"), first, last)
        if many and not sure: return many
        if part == "whole": s.db.execute("insert into at_leave values(?,?,?)", (member, first, last)); s.a._log(merchant, by, "leave_approved", member, now); s.db.commit()
        else: s.db.execute("insert into at_leave_part values(?,?,?)", (member, first, part)); s.a._log(merchant, by, "leave_approved", member, now); s.db.commit()
        return []
    def drop_leave(s, merchant, member, first, part, by, now=None):
        s.need(merchant, by, member, now)
        if member == by: raise PermissionError("own_record")
        if part == "whole": s.db.execute("delete from at_leave where member=? and from_day=?", (member, first))
        else: s.db.execute("delete from at_leave_part where member=? and day=? and part=?", (member, first, part))
        s.a._log(merchant, by, "leave_taken_back", member, now); s.db.commit()
    def forget(s, member):
        for t in ("at_plan_person", "at_leave_part"): s.db.execute(f"delete from {t} where member=?", (member,))
