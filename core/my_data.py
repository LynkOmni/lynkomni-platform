"""What is kept about a person and the privacy checkup: the rules alone (catalog/my-data.v1.json; LynkID, build section 7).

The cloud service is identity/my_data.py and the device side ts/src/mydata.ts (python3 tools/my_data_vectors.py after a change)."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "my-data.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
KINDS = {k["id"]: k for k in REG["kinds"]}
STEPS = [s["id"] for s in REG["checkup"]["steps"]]
DAY = 86400


def may_delete(kind, one=False):
    """Whether the person may delete this kind here: one line, or all of it."""
    how = KINDS[kind]["delete"]
    return how == "item" or (how == "all" and not one)


def keep_problem(kind, days):
    """Why this time cannot be chosen, or None. None as days means: only when I delete it."""
    k = KINDS.get(kind)
    if k is None: return "kind"
    if k["delete"] == "never" or not k["days"]: return "fixed"
    if days is None: return None if k["default_days"] is None else "days"
    return None if type(days) is int and days in k["days"] else "days"


def due(at, days, now):
    """True once something is older than the time the person chose."""
    return days is not None and now - at >= days * DAY


def step_state(seen_at, seen, value, now):
    """new: never looked at; changed: something was added since (what went away needs no second look); again: a year has passed; fine
    otherwise. seen and value are lists of marks, one for each thing the step shows."""
    if seen_at is None: return "new"
    if set(value) - set(seen or ()): return "changed"
    return "again" if now - seen_at >= REG["checkup"]["again_days"] * DAY else "fine"
