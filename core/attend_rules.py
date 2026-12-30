"""Timecards of LynkAttend (EVERY OPTION, piece 1), on catalog/attend-rules.v1.json. The page's twin is ts/src/attendrules.ts
(contract/vectors/attend-rules.v1.json, `python3 tools/attend_rules_vectors.py` after a change).
A record is {"id", "day", "in", "out", "gone"}: day a whole day number, in and out minutes from midnight of that day (out may pass 1440,
None while open), gone True when it was crossed out. A place's rule is {"step", "meal": {"after", "minutes"}}; {} is the exact time."""
import hashlib, json, os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "attend-rules.v1.json"), encoding="utf-8") as _f: R = json.load(_f)


def _whole(v, lo, hi): return type(v) is int and lo <= v <= hi


def rule_wrong(r):
    """What is wrong with a place's rule: its fields."""
    out = [k for k in r if k not in ("step", "meal")]
    if r.get("step") is not None and (type(r["step"]) is not int or r["step"] not in R["steps"]): out.append("step")
    m = r.get("meal")
    if m is not None and not (isinstance(m, dict) and set(m) == {"after", "minutes"} and _whole(m["after"], *R["meal_after"]) and _whole(m["minutes"], *R["meal_minutes"])): out.append("meal")
    return out


def rounded(minute, step): return (minute + step // 2) // step * step


def card(records, rule, whole_days=()):
    """The days of a card with their minutes, and its totals. whole_days: the days whose meal was given back."""
    days, step, meal, waiting = {}, rule.get("step") or 1, rule.get("meal"), 0
    for r in sorted((x for x in records if not x.get("gone")), key=lambda x: (x["day"], x["in"], x["id"])):
        d = days.setdefault(r["day"], {"day": r["day"], "exact": 0, "step": 0, "meal": 0, "open": 0})
        if r["out"] is None: d["open"] += 1; waiting += 1; continue
        d["exact"] += r["out"] - r["in"]; d["step"] += rounded(r["out"], step) - rounded(r["in"], step)
    for d in days.values():
        if meal and d["day"] not in whole_days and d["exact"] > meal["after"]: d["meal"] = min(meal["minutes"], d["exact"] - meal["after"])
    rows = [days[k] for k in sorted(days)]
    exact, step_sum = sum(d["exact"] - d["meal"] for d in rows), sum(max(0, d["step"] - d["meal"]) for d in rows)
    return {"days": rows, "exact": exact, "rounded": step_sum, "counted": max(exact, step_sum), "open": waiting}


def mark(records, rule, whole_days=()):
    """The fingerprint of what a card says: an answer counts only for the card as it was."""
    rows = sorted([r["id"], r["day"], r["in"], r["out"], bool(r.get("gone"))] for r in records)
    m = rule.get("meal")
    return hashlib.sha256(json.dumps([rows, rule.get("step") or 1, [m["after"], m["minutes"]] if m else None, sorted(whole_days)], separators=(",", ":")).encode()).hexdigest()


def state(now_mark, person=None, manager=None):
    """Where a card stands: each answer is {"mark"} or None. changed: somebody said yes to a card that has changed since."""
    p, m = (x is not None and x["mark"] == now_mark for x in (person, manager))
    if (person is not None and not p) or (manager is not None and not m): return "changed"
    return "both" if p and m else "person" if p else "manager" if m else "waiting"


def answer_no(by, person, as_manager, waiting, last_day, today):
    """Why this person may not say the card is right now, or None."""
    if as_manager and by == person: return "own"
    if not as_manager and by != person: return "not_yours"
    return "not_over" if last_day >= today else "open" if waiting else None


def fix_no(start, end, others, now, why):
    """Why a typed time cannot stand, or None. start, end, now and others ([from, to or None]) are minutes on one line."""
    if why not in R["why"]: return "why"
    if end is not None and end <= start: return "order"
    if start > now or (end is not None and end > now): return "ahead"
    if end is not None and end - start > R["longest_minutes"]: return "long"
    return "twice" if any(start < (b if b is not None else now + 1) and a < (end if end is not None else now + 1) for a, b in others) else None


def span(name, today):
    """The first and last day of a period, from today's day number (days since 1970; weeks begin on Monday)."""
    from datetime import date
    monday = today - (today + 3) % 7
    if name == "week": return [monday, monday + 6]
    if name == "last_week": return [monday - 7, monday - 1]
    if name == "two_weeks": return [monday - 14, monday - 1]
    base = date(1970, 1, 1).toordinal(); d = date.fromordinal(base + today); first = d.replace(day=1)
    if name == "month": return [first.toordinal() - base, (first.replace(day=28).toordinal() + 4 - date.fromordinal(first.replace(day=28).toordinal() + 4).day) - base]
    end = first.toordinal() - 1
    return [date.fromordinal(end).replace(day=1).toordinal() - base, end - base]
