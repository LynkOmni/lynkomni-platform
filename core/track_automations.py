"""The rules of the three tracking automations of build section 7 (TRACKING UPDATE, blueprint 72.4), read from
catalog/track-automations.v1.json: when the person waiting is told of a delay, which next thing a reached step starts (always a
draft a person confirms), and what closing the loop records when an item ends. Pure functions; services/track_automations.py
runs them on LynkFlow."""
import json
import os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "track-automations.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)


def delay_reason(eta, now, ended, told):
    """Why the person waiting is told now, or None. `eta` is the estimated time (seconds) or None; `told` is the earlier notices
    for this item, each {"at", "eta", "reason"}, oldest first."""
    d = RULES["delay"]
    if ended or eta is None: return None
    if len(told) >= d["max_per_item"]: return None
    if told and now - told[-1]["at"] < d["min_gap_minutes"] * 60: return None
    last = told[-1]["eta"] if told else None
    if last is not None and eta > last: return "later_time"         # the estimate moved later than the one they were told
    if now > eta and not any(t["eta"] == eta and t.get("reason") == "past_promise" for t in told): return "past_promise"
    return None


def next_thing(kind, step, has_delivery=False, has_order=False):
    """The next thing a reached step starts (as a draft), or None."""
    for s in RULES["next"]["starts"]:
        if s["kind"] != kind or s["step"] != step: continue
        when = s.get("when")
        if when == "has_delivery" and not has_delivery: continue
        if when == "no_delivery" and has_delivery: continue
        if when == "has_order" and not has_order: continue
        return s["next"]
    return None


def loop_figures(reached, promise, ended_at):
    """An ended item's figures. `reached` is [(step id, seconds)] in the order reached; `promise` is {step id: minutes}."""
    if not reached: return {"minutes": 0, "steps": 0, "on_time": True}
    on_time = True
    for (step, at), nxt in zip(reached, [t for _, t in reached[1:]] + [ended_at]):
        target = promise.get(step)
        if target is not None and nxt is not None and at is not None and int(nxt - at) // 60 > target: on_time = False
    first = reached[0][1]
    return {"minutes": max(0, int(ended_at - first) // 60) if first is not None else 0, "steps": len(reached), "on_time": on_time}


def asks_review(kind, state, customer):
    """A review is asked only for the kinds listed, only after a good ending, and only where a customer follows the item."""
    return bool(customer) and kind in RULES["loop"]["ask_review"] and state in RULES["loop"]["ask_after_states"]


def evidence_text(kind, record_ref, reached, ending, figures):
    """What happened, as plain text for LynkFiles: steps and their times only; never a name, a contact, an address or a position."""
    import time
    stamp = lambda t: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t)) if t is not None else "-"
    lines = [f"tracking evidence: {kind} {record_ref}", f"ending: {ending}"]
    lines += [f"{step}\t{stamp(at)}" for step, at in reached]
    lines.append(f"minutes: {figures['minutes']}\tsteps: {figures['steps']}\ton_time: {'yes' if figures['on_time'] else 'no'}")
    return "\n".join(lines) + "\n"
