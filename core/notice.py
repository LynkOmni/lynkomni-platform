"""NOTICE (owner 2026-12-25): the one controller of everything that pops up, rings or asks. The reference for ts/src/notice.ts;
contract/vectors/notice.v1.json (tools/notice_vectors.py) proves the two agree. Rules only in catalog/notice.v1.json; what is sent
at all, to whom and in which words stays with services/messages.py and catalog/messages.v1.json.

Nothing here knows a name, a word of a message or a place: it answers how something may be shown, never what it says."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "notice.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
with open(os.path.join(ROOT, "catalog", "messages.v1.json"), encoding="utf-8") as _f:
    KINDS = {k["id"]: k for k in json.load(_f)["kinds"]}
ORDER = REG["order"]
POPUPS = {p["id"]: p for p in REG["popups"]}
DAY = 86400


def family(kind):
    """Where a message stands in the one order: a real-life alert is danger, whatever its area."""
    k = KINDS[kind]
    if kind in REG["family_of"]:
        return REG["family_of"][kind]
    if k.get("alert") or k["basis"] == "safety" and k["priority"] == "critical":
        return "danger"
    f = REG["areas"][k["area"]]["family"]
    if f == "danger":                                   # a safety message that is not an alert ("your place is being shared")
        return "security"
    if f == "security" and k["priority"] in ("normal", "low"):
        return "waited"                                 # housekeeping about the account interrupts nobody
    return f


def level(kind):
    """The phone makers' level, by what the message is, never higher to get attention."""
    k = KINDS[kind]
    if k.get("alert") == "sos":
        return "critical"
    if k["priority"] == "critical" or k.get("alert") or family(kind) == "security":
        return "time_sensitive"
    if k["priority"] == "low" or k["group"] in ("daily", "summary"):
        return "passive"
    return REG["short"].get(kind, {}).get("level", "active")


def sound_group(kind):
    k = KINDS[kind]
    return "danger" if family(kind) == "danger" else REG["areas"][k["area"]]["sound"] if REG["areas"][k["area"]]["sound"] != "danger" else "security"


def useful_until(kind, at, until=None):
    """The last second a message is worth ringing for, or None (until answered). until: the record's own end, such as the hour of
    a booking or the close of a vote; the earlier of the two counts."""
    if family(kind) == "danger":
        return None
    m = REG["short"].get(kind, {}).get("min", REG["useful_min"][KINDS[kind]["priority"]])
    ends = [x for x in (None if m is None else at + m * 60, until) if x is not None]
    return min(ends) if ends else None


def still_useful(kind, at, now, until=None):
    end = useful_until(kind, at, until)
    return end is None or now <= end


def action_way(kind, action):
    """here, unlock or open (catalog/notice.v1.json actions)."""
    a = REG["actions"]
    own = a["by_kind"].get(kind, {}).get(action)
    return own or ("here" if action in a["here"] else "unlock" if action in a["unlock"] else "open")


def locked(kind, chosen="neutral", shared=False, sharing_screen=False, private=False):
    """What a locked screen shows: none, level (only the level and the service), neutral (the service and a neutral sentence) or full.
    private: the record itself is private (a clinic's booking, a child's ticket), whatever the message's area says."""
    if family(kind) == "danger" and KINDS[kind].get("alert"):
        return "level"
    if shared or chosen == "none":
        return "none"
    if chosen == "full" and not sharing_screen and not private and not REG["areas"][KINDS[kind]["area"]]["sensitive"]:
        return "full"
    return "neutral"


def present(kind, where="closed", chosen="neutral", shared=False, sharing_screen=False, private=False):
    """How a message shows. where: open (LynkOmni is on the screen), closed (in use, LynkOmni is not open) or locked."""
    lv, fam = level(kind), family(kind)
    lock = locked(kind, chosen, shared, sharing_screen, private)
    if where == "open":
        shape = "badge" if lv == "passive" else "banner" if KINDS[kind]["priority"] in ("critical", "high") else "badge"
    elif where == "locked" and lock == "none":
        shape = "badge"
    elif lv == "critical":
        shape = "full_screen"
    else:
        shape = "top_bar"
    acts = []
    for a in KINDS[kind].get("actions", [])[:REG["actions"]["max"]]:
        w = action_way(kind, a)
        if where == "locked" and w != "here":
            w = "unlock"
        acts.append({"id": a, "way": w})
    return {"family": fam, "level": lv, "shape": shape, "sound": None if lv == "passive" else sound_group(kind),
            "words": lock if where == "locked" else ("level" if sharing_screen and fam == "danger" else "neutral" if sharing_screen else "full"),
            "actions": acts}


def may_show(fam, screen=None, busy=None, asked=False, asked_this_visit=0, said=(), now=0):
    """One pop-up, alone: show, wait (comes back when the person is free) or never (only when the person opens it).
    fam: its place in the order; screen: the protected step on now, if any; busy: what the person is doing (catalog busy);
    asked: the person opened it themselves; said: the times they answered Not now to this one, oldest first."""
    if fam not in ORDER:
        raise ValueError(f"{fam} is not in the order of catalog/notice.v1.json")
    if screen in REG["protected"] and fam not in REG["let_through"]:
        return "wait"
    if asked:
        return "show"
    if busy and fam not in REG["busy"][busy]:
        return "wait"
    if fam in REG["asks"]:
        r = REG["asking"]
        if len(said) >= r["never_after"]:
            return "never"
        if said and now < said[-1] + r["not_now_days"][min(len(said), len(r["not_now_days"])) - 1] * DAY:
            return "wait"
        if asked_this_visit >= r["per_visit"]:
            return "wait"
    return "show"


def pick(waiting, screen=None, busy=None, asked_this_visit=0, now=0):
    """Which one of the waiting pop-ups shows now: one at a time, the order first, then the one that came first; None: nothing.
    waiting: [{id, family, at, asked?, said?}]"""
    can = [w for w in waiting if may_show(w["family"], screen, busy, w.get("asked", False), asked_this_visit, w.get("said", ()), now) == "show"]
    if not can:
        return None
    return min(can, key=lambda w: (ORDER.index(w["family"]), w["at"], w["id"]))["id"]


def answers(kind):
    """The nine questions, answered for one message (point 98). Every answer comes from a register; a missing one is an error."""
    k, p = KINDS[kind], present(kind)
    end = REG["short"].get(kind, {}).get("min", REG["useful_min"][k["priority"]])
    return {"who_needs_it": k["trigger"], "who": k["audience"], "shape": p["shape"], "level_and_sound": f"{p['level']}/{p['sound'] or 'no sound'}",
            "locked_screen": locked(kind, "full"), "actions": [f"{a['id']}:{a['way']}" for a in p["actions"]] or "nothing: opening it is enough",
            "offline": "kept on the device and folded to the newest for each record when the line is back",
            "access": "notifications, or the bell and email instead",
            "taken_back": "when somebody says what was done" if family(kind) == "danger" or end is None else f"when done, read elsewhere, corrected, or after {end} minutes"}


def problems():
    """What is wrong in the register: empty when every message kind and every pop-up is answered for."""
    out = []
    for k in KINDS.values():
        if k["area"] not in REG["areas"]:
            out.append(f"{k['id']}: area {k['area']} has no place in catalog/notice.v1.json areas")
    for a, x in REG["areas"].items():
        if x["family"] not in ORDER or x["sound"] not in REG["sound_groups"]:
            out.append(f"area {a}: unknown family or sound group")
    acts = {a for k in KINDS.values() for a in k.get("actions", [])}
    for w in ("here", "unlock"):
        out += [f"action {a} belongs to no message" for a in REG["actions"][w] if a not in acts]
    out += [f"{a} is in two ways" for a in set(REG["actions"]["here"]) & set(REG["actions"]["unlock"])]
    out += [f"family_of: {k} is not a message" for k in REG["family_of"] if k not in KINDS]
    out += [f"short: {k} is not a message" for k in REG["short"] if k not in KINDS]
    for p in REG["popups"]:
        if p["family"] not in ORDER or p["shape"] not in REG["shapes"] or not p.get("who") or not p.get("often"):
            out.append(f"pop-up {p['id']}: family, shape, who and how often are needed")
        if p["shape"] == "full_screen" and p["family"] not in REG["full_screen_for"]:
            out.append(f"pop-up {p['id']}: the whole screen is only for SOS and calls")
    return out
