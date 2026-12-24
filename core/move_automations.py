"""When the location services act by themselves (NEW UPDATE 1, blueprint 49 D; LOCATION UPDATE 91.3; section 7B): pure rules read
from catalog/move-automations.v1.json. services/move_automations.py runs them on LynkFlow. Whole numbers only."""
import json
import os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "move-automations.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)


def window_told(early, late, now, told):
    """Whether a new arrival window is worth a word. `told` holds the earlier ones, oldest first: {"at", "early", "late"}."""
    w = RULES["window"]
    if early > late or late < now or len(told) >= w["max_per_shipment"]:
        return False
    if not told:
        return True
    last = told[-1]
    return now - last["at"] >= w["min_gap_s"] and max(abs(early - last["early"]), abs(late - last["late"])) >= w["min_change_s"]


def middle(values):
    v = sorted(values)
    n = len(v)
    return None if not n else v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) // 2


def still_too_long(rest_s, earlier, floor_s):
    """The usual rest when this one is longer than it should be, or None. Without enough earlier rests only the floor counts."""
    s = RULES["still"]
    usual = middle(earlier) if len(earlier) >= s["min_seen"] else None
    limit = max(floor_s, s["times_usual"] * usual) if usual is not None else floor_s
    return {"rest_s": rest_s, "usual_s": usual} if rest_s > limit else None


def at_risk(promised, late, now):
    """'late' once the promise has passed, 'at_risk' when the window ends after it or it is close with no window, else None."""
    if now > promised:
        return "late"
    if late is not None:
        return "at_risk" if late > promised else None
    return "at_risk" if promised - now <= RULES["promise"]["warn_before_s"] else None


def reminder(ends, now, steps, told):
    """The reminder due before something ends, each once and only the closest one, or None."""
    left = ends - now
    if left <= 0:
        return None
    due = [x for x in steps if left <= x]
    return min(due) if due and not any(t <= min(due) for t in told) else None


def near_limit(have, limit, part_bp):
    """'over', 'near' or None: how much of a limit is used."""
    return None if limit <= 0 else "over" if have >= limit else "near" if have * 10_000 >= limit * part_bp else None


def tag_follows(seen):
    """Worked out on the person's own phone. `seen` is [(time, metres from the place before)], oldest first: places and minutes
    when the tag travels with them, or None. The places themselves never come in here."""
    t = RULES["tag"]
    if not seen:
        return None
    places = 1 + sum(1 for _, m in seen[1:] if m >= t["min_apart_m"])
    span = seen[-1][0] - seen[0][0]
    return {"places": places, "minutes": span // 60} if places >= t["min_places"] and span >= t["min_s"] else None


ORDER = {"fewest_items": lambda r: r["items"], "nearest": lambda r: r["away_m"] if r["away_m"] is not None else 1 << 60, "longest_waiting": lambda r: r["free_since"]}


def next_rider(riders, needs=(), load=0, order=None):
    """The next free person by the owner's rule, or None. Each: {"id", "free", "items", "room", "skills", "away_m", "free_since"}."""
    order = order or RULES["assign"]["order"]
    can = [r for r in riders if r["free"] and r["room"] >= load and set(needs) <= set(r["skills"])]
    return min(can, key=lambda r: (*[ORDER[o](r) for o in order], r["id"]))["id"] if can else None
