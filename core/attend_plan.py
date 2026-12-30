"""The plan of LynkAttend (EVERY OPTION, piece 2), on catalog/attend-rules.v1.json "plan": shifts, patterns, changed days, closed days, leave, people
for each hour, groups and hand-overs. The page's twin is ts/src/attendplan.ts (contract/vectors/attend-rules.v1.json). Days are whole day numbers,
minutes count from midnight; a shift may end after 1440.
A plan of a person is {"pattern", "from", "changed": {day: shift or None}}; a leave is {"person", "from", "to", "part"}."""
from core.attend_rules import R as _R

R = _R["plan"]


def _whole(v, lo, hi): return type(v) is int and lo <= v <= hi
def _name(v): return isinstance(v, str) and 1 <= len(v.strip()) <= R["name"]
def monday(day): return day - (day + 3) % 7


def shift_wrong(s):
    out = [] if _name(s.get("name")) else ["name"]
    a, b = s.get("start"), s.get("end")
    return out + ([] if _whole(a, 0, 1439) and type(b) is int and 0 < b - a <= R["shift_minutes"] else ["times"])


def pattern_wrong(p, shifts):
    """shifts: the ids there are. A pattern is whole weeks from Monday, with at least one shift."""
    out, d = [] if _name(p.get("name")) else ["name"], p.get("days")
    ok = isinstance(d, list) and len(d) % 7 == 0 and _whole(len(d) // 7, *R["weeks"]) and all(x is None or x in shifts for x in d) and any(x is not None for x in d)
    return out + ([] if ok else ["days"])


def on_day(plan, patterns, day, leaves=(), closed=()):
    """What a person's day is: [what, shift]: leave, half (away for a part of it), changed, closed, shift, off or none."""
    part = next((x["part"] for x in leaves if x["from"] <= day <= x["to"]), None)
    if part == "whole": return ["leave", None]
    changed = (plan or {}).get("changed") or {}
    if day in changed: what, s = "changed" if changed[day] is not None else "off", changed[day]
    elif day in closed: what, s = "closed", None
    else:
        p = patterns.get((plan or {}).get("pattern"))
        if p is None or day < monday(plan["from"]): what, s = "none", None
        else: s = p["days"][(day - monday(plan["from"])) % len(p["days"])]; what = "off" if s is None else "shift"
    return ["half", s] if part and s is not None else [what, s]


def rest_short(row, shifts):
    """row: [[day, shift or None], …] in order. The days whose shift begins too soon after the one before."""
    out, last = [], None
    for day, s in row:
        if s is None: continue
        a, b = day * 1440 + shifts[s]["start"], day * 1440 + shifts[s]["end"]
        if last is not None and a - last < R["rest_minutes"]: out.append(day)
        last = b
    return out


def need_wrong(n): return [] if _whole(n.get("from"), 0, 1439) and _whole(n.get("to"), 1, 1440) and n["from"] < n["to"] and _whole(n.get("people"), *R["need"]) else ["need"]


def cover(spans, needs):
    """The hours of a day that are planned or needed: [hour, people there for the whole hour, people needed]. spans: [from, to] on that day's own line."""
    out = []
    for h in range(24):
        a, b = h * 60, h * 60 + 60
        have, want = sum(1 for x, y in spans if x <= a and y >= b), max([n["people"] for n in needs if n["from"] < b and n["to"] > a], default=0)
        if have or want: out.append([h, have, want])
    return out


def leave_wrong(l, others):
    """others: the same person's other leaves."""
    a, b, part = l.get("from"), l.get("to"), l.get("part")
    if type(a) is not int or type(b) is not int or b < a or b - a >= R["leave_days"]: return "days"
    if part not in R["parts"] or (part != "whole" and a != b): return "part"
    for x in others:
        if a <= x["to"] and x["from"] <= b and (part == "whole" or x["part"] == "whole" or part == x["part"]): return "twice"
    return None


def away(leaves, day): return sorted({x["person"] for x in leaves if x["from"] <= day <= x["to"]})
def over(leaves, most, first, last):
    """The days on which more people are away than the owner's number: [day, people]."""
    return [] if most is None else [[d, n] for d in range(first, last + 1) for n in (len(away(leaves, d)),) if n > most]


def hand_wrong(h, today):
    a, b = h.get("from"), h.get("to")
    return not (h.get("who") and h.get("takes") and h["who"] != h["takes"] and type(a) is int and type(b) is int and a <= b and b >= today and b - a < R["hand_days"])


def looks_after(managers, hands, who, group, day):
    """Whether somebody looks after a person of this group (None: no group) on a day. managers: {who: None for everybody, or [groups]}."""
    def own(m): return m in managers and (managers[m] is None or group in managers[m])
    return own(who) or any(h["takes"] == who and h["from"] <= day <= h["to"] and own(h["who"]) for h in hands)
