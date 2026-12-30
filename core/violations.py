"""WARNING (owner, locked 2026-12-30): the list of violations and the ladder of steps (catalog/violations.v1.json), on top of LynkSafety.

This module is the reference for the rules; ts/src/violations.ts is the port and contract/vectors/violations.v1.json
(tools/violations_vectors.py) proves they agree. It only proposes a step: a person decides. Times are whole minutes since 1970 (UTC).

A mark is one step somebody was given: {id, violation, service, step, days, at, state, group}. state: on, fixed (put right in time),
learned (taken away by the lesson), overturned (a right appeal). group ties things together that come from one mistake ("" for none).
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "violations.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
DAY = 1440
STEPS = list(REG["steps"])
STATES = ("on", "fixed", "learned", "overturned")


def rank(step):
    return STEPS.index(step)


def severity(violation):
    return REG["severities"][REG["violations"][violation]["severity"]]


def applies(violation, service):
    d = REG["violations"].get(violation)
    return d is not None and service in REG["services"] and (d["on"] == "all" or service in d["on"])


def for_service(service):
    """What can go wrong in a service, in the register's order."""
    return [k for k in REG["violations"] if applies(k, service)]


def keeps_until(mark):
    return mark["at"] + REG["steps"][mark["step"]]["keep_days"] * DAY


def counts(mark, at):
    """Does this step still raise the next one? Never a reminder, one put right in time, taken away or overturned."""
    return REG["steps"][mark["step"]]["counts"] and mark["state"] == "on" and mark["at"] <= at < keeps_until(mark)


def _lengths(marks, service, at):
    """How many limits somebody had in a service that still count."""
    return sum(1 for m in marks if m["step"] == "limit" and m["service"] == service and counts(m, at))


def _kind_start(violation, at, joined, marks):
    k = REG["kind_start"]
    if any(m["violation"] == violation and m["step"] == "reminder" and m["at"] > at - REG["steps"]["reminder"]["keep_days"] * DAY for m in marks):
        return False
    if at - joined < k["new_days"] * DAY:
        return True
    return at - joined >= k["clean_days"] * DAY and not any(REG["steps"][m["step"]]["counts"] and m["state"] in ("on", "fixed", "learned") and m["at"] > at - k["clean_days"] * DAY for m in marks)


def propose(violation, service, at, joined, marks, published=None, group="", because=""):
    """The step LynkOmni proposes. step None: nothing is held against anyone (why says it). Returns {step, days, fix_by, why}."""
    if not applies(violation, service):
        return {"step": None, "days": 0, "fix_by": None, "why": "not_here"}
    if because in REG["never_counts"]:
        return {"step": None, "days": 0, "fix_by": None, "why": because}
    s = severity(violation)
    name = REG["violations"][violation]["severity"]
    fix_by = at + s["fix_days"] * DAY if s["fix_days"] and REG["violations"][violation]["fix"] != "none" else None
    if group and any(m["group"] == group and m["violation"] == violation and m["service"] == service and m["state"] != "overturned" for m in marks):
        return {"step": None, "days": 0, "fix_by": fix_by, "why": "same_mistake"}
    if published is not None and not s["old_counts"] and at - published > REG["old_days"] * DAY:
        return {"step": None, "days": 0, "fix_by": fix_by, "why": "old"}
    live = [m for m in marks if counts(m, at)]
    here = [m for m in live if m["service"] == service or severity(m["violation"]) is REG["severities"]["severe"]]
    same = [m for m in here if m["violation"] == violation and m["service"] == service]
    others = [m for m in here if m not in same] if s["others_count"] else []
    severe_before = [m for m in others if REG["violations"][m["violation"]]["severity"] == "severe"]
    start, why = rank(s["start"]), "first"
    late = [m for m in marks if m["violation"] == violation and m["service"] == service and m["step"] == "reminder" and m["state"] == "on"
            and m["at"] + s["fix_days"] * DAY < at < keeps_until(m)]
    got = start
    if late and start == rank("reminder"):
        got, why = rank("warning"), "not_put_right"
    before = same or (others if len(others) >= REG["others_rise"] or severe_before else [])
    if before:
        top = max(rank(m["step"]) for m in before)
        lengths = REG["steps"]["limit"]["days"]
        up = top if top == rank("limit") and _lengths(marks, service, at) < len(lengths) else top + 1
        if up > got or (up == got and top >= start):
            got, why = up, "again" if same else "others"
    if got == rank("warning") and why == "first" and s["lenient"] and _kind_start(violation, at, joined, marks):
        got, why = rank("reminder"), "kind_start"
    got = min(got, rank(s["highest"]), len(STEPS) - 1)
    step = STEPS[got]
    days = 0
    if step == "limit":
        lengths = REG["steps"]["limit"]["days"]
        days = lengths[min(_lengths(marks, service, at), len(lengths) - 1)]
    elif step == "suspended":
        days = REG["steps"]["suspended"]["days"][0]
    return {"step": step, "days": days, "fix_by": fix_by, "why": why if name != "severe" or why != "first" else "severe"}


def may_choose(proposed, chosen, lead, reason):
    """The person who decides may always go lower. Higher only a lead with a reason, and never past the highest step (checked by the caller)."""
    if chosen is None or (proposed is not None and rank(chosen) <= rank(proposed)):
        return ""
    if not lead:
        return "lead"
    return "" if reason.strip() else "reason"


def highest(violation):
    return severity(violation)["highest"]


def in_force(mark, at, lifted=False):
    """Does the step stop something now?"""
    if not REG["steps"][mark["step"]]["blocks"] or mark["state"] == "overturned" or lifted or at < mark["at"]:
        return False
    return mark["days"] == 0 or at < mark["at"] + mark["days"] * DAY


def more_time(violation, asked, fix_by):
    """The new day to put it right by, or None when it may not be asked for."""
    s = severity(violation)
    if fix_by is None or asked >= REG["more_time"]["times"] or s["old_counts"]:
        return None
    return fix_by + s["fix_days"] * DAY


def lesson_ok(mark, at, learned):
    """learned: when this person last took a warning for the same violation away with a lesson, or None."""
    if mark["step"] not in REG["lesson"]["steps"] or not counts(mark, at):
        return False
    return learned is None or at - learned >= REG["lesson"]["every_days"] * DAY


def may_appeal(stage, start, at):
    """stage 1 counts from the decision, stage 2 from the refusal of the first."""
    a = REG["appeal"]
    return stage in (1, 2) and start <= at <= start + (a["first_days"] if stage == 1 else a["second_days"]) * DAY


def answer_by(step, asked):
    a = REG["appeal"]
    return asked + (a["hours_blocked"] if REG["steps"][step]["blocks"] else a["hours"]) * 60


def lifted(violation, step, asked, answered, at):
    """LynkOmni missed its own time: the step is lifted until the answer, except for severe danger."""
    a = REG["appeal"]
    if not a["lift_when_late"] or answered or asked is None or not REG["steps"][step]["blocks"]:
        return False
    return REG["violations"][violation]["severity"] not in a["never_lift"] and at > answer_by(step, asked)


def new_start_from(violation, closed_at, refused_at):
    """The first moment a new start may be asked for, or None when never."""
    n = REG["new_start"]
    if REG["violations"][violation]["severity"] in n["never"]:
        return None
    first = closed_at + n["after_days"] * DAY
    return first if refused_at is None else max(first, refused_at + n["again_days"] * DAY)


def standing(marks, at):
    """One word for Account standing: good, attention, limited or suspended."""
    on = [m for m in marks if m["state"] == "on"]
    now = [m for m in on if in_force(m, at)]
    if any(m["step"] in ("suspended", "closed") for m in now):
        return "suspended"
    if any(m["step"] == "limit" for m in now):
        return "limited"
    return "attention" if any(counts(m, at) for m in on) else "good"
