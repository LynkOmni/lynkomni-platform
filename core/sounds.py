"""Which sound plays, and what an edit may do (NOTICE part 4, owner 2026-12-25; catalog/sounds.v1.json choose and edit). The
reference for ts/src/sounds.ts; contract/vectors/sounds.v1.json (tools/sounds_vectors.py) proves the two agree. The sound itself is
worked out only on the device (ts/src/soundedit.ts); nothing here ever holds one."""
import json, os
from core import notice as NO

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "sounds.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
CHOOSE, EDIT = REG["choose"], REG["edit"]
SOURCES = tuple(CHOOSE["sources"])


def device_sound(group):
    return CHOOSE["device_sound"].get(group, CHOOSE["device_sound"]["other"])


def heard(choice, group):
    """Whether a choice is enough for a group that is never silent: long enough, loud enough and not switched off."""
    if group not in CHOOSE["never_silent"]:
        return True
    if choice["source"] in CHOOSE["without_sound"]:
        return False
    least = CHOOSE["never_silent_least"]
    if choice.get("volume", CHOOSE["volume"]["start"]) < least["volume"]:
        return False
    if choice["source"] in ("file", "recording"):
        return choice.get("length_ms", 0) >= least["length_ms"] and choice.get("loudness_db", -99) >= least["loudness_db"]
    return True


def choice_problem(choice, group):
    """None when this choice may be kept for this group, else why not: unknown_source, no_file, never_silent, too_quiet, too_short,
    until_answered."""
    s = choice.get("source")
    if s not in SOURCES:
        return "unknown_source"
    if s in ("file", "recording") and not choice.get("id"):
        return "no_file"
    if choice.get("repeat") == "until_answered" and group not in CHOOSE["repeat_until_for"]:
        return "until_answered"
    if not heard(choice, group):
        if s in CHOOSE["without_sound"]:
            return "never_silent"
        if s in ("file", "recording") and choice.get("length_ms", 0) < CHOOSE["never_silent_least"]["length_ms"]:
            return "too_short"
        return "too_quiet"
    return None


def pick(prefs, group, kind=None, service=None, person=None, have=None):
    """The sound for one message. prefs: {person: {id: choice}, kind: {...}, service: {...}, group: {...}, all: choice}; have: the
    sounds still on this device (None: not checked). Returns {source, id, from, volume, repeat, pause_ms, fallback}."""
    asked = {"person": person, "kind": kind, "service": service, "group": group}
    fell = None
    for level in CHOOSE["order"]:
        c = prefs.get("all") if level == "all" else prefs.get(level, {}).get(asked[level]) if asked[level] else None
        if not c:
            continue
        if level == "all" and group not in CHOOSE["repeat_until_for"] and c.get("repeat") == "until_answered":
            c = {**c, "repeat": "once"}                  # one choice for everything: only SOS and calls go on until answered
        why = choice_problem(c, group)
        if why is None and c["source"] in ("file", "recording") and have is not None and c["id"] not in have:
            why = "gone"
        if why:
            fell = fell or why
            continue
        return {"source": c["source"], "id": c.get("id") or (device_sound(group) if c["source"] == "device" else None), "from": level,
                "volume": c.get("volume", CHOOSE["volume"]["start"]),
                "repeat": c.get("repeat", "once"),
                "pause_ms": c.get("pause_ms", CHOOSE["pause_ms"]["start"]), "fallback": fell}
    return {"source": "device", "id": device_sound(group), "from": "device", "volume": CHOOSE["volume"]["start"],
            "repeat": "until_answered" if group == "danger" else "once", "pause_ms": CHOOSE["pause_ms"]["start"], "fallback": fell}


def for_message(prefs, kind, service=None, person=None, have=None, quiet=False, in_use=True):
    """The sound of one message now, or None: a quiet level, quiet hours (danger and security still sound), or another of the
    person's devices is the one in use."""
    p = NO.present(kind)
    if p["sound"] is None or not in_use:
        return None
    if quiet and p["sound"] not in CHOOSE["never_silent"]:
        return None
    return pick(prefs, p["sound"], kind, service, person, have)


def recipe_problems(r, length_ms):
    """What is wrong with an edit of a sound of this length; empty when it may be used. Whole numbers only."""
    out = []
    start, end = r.get("start_ms", 0), r.get("end_ms", length_ms)
    if not (isinstance(start, int) and isinstance(end, int)) or not 0 <= start < end <= length_ms:
        return ["crop"]
    left = end - start
    at = start
    for a, b in r.get("cuts", []):
        if not (at <= a < b <= end):
            out.append("cuts")
            break
        left -= b - a
        at = b
    for k, (lo, hi) in EDIT["limits"].items():
        v = r.get(k)
        if v is not None and (not isinstance(v, int) or isinstance(v, bool) or not lo <= v <= hi):
            out.append(k)
    speed = r.get("speed_pct", 100)
    if "speed_pct" not in out:
        left = left * 100 // speed
    if left < EDIT["least_ms"]:
        out.append("too_short")
    if left > EDIT["most_ms"]:
        out.append("too_long")
    if r.get("fade_in_ms", 0) + r.get("fade_out_ms", 0) > max(left, 0) and not {"fade_in_ms", "fade_out_ms"} & set(out):
        out.append("fades")
    return out


def night_volume(volume, group, hour):
    """Softer at night, only when the person asked for it: half as loud from 21:00 to 07:00, never for danger or security."""
    n = CHOOSE["night"]
    if group in n["never_for"] or not (hour >= n["from_hour"] or hour < n["to_hour"]):
        return volume
    return volume * n["volume_pct"] // 100


def with_set(prefs, name):
    """A ready set for every group at once; what the person made or picked themselves stays."""
    own = lambda c: c and c["source"] in ("file", "recording")
    s, g = CHOOSE["sets"][name], {k: v for k, v in (prefs.get("group") or {}).items() if own(v)}
    return {**prefs, "all": prefs["all"] if own(prefs.get("all")) else s["all"], "group": {**{k: v for k, v in s.items() if k != "all"}, **g}}
