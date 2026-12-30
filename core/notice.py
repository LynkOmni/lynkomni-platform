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


def matter(kind, record=None):
    """The one line a message belongs to outside LynkOmni: the record's, else the kind's. The same matter replaces its own line."""
    return f"r:{record}" if record else f"k:{kind}"


def outside(kind, record=None, where="closed", chosen="neutral", shared=False, sharing_screen=False, private=False, again=False, sound_plays=False):
    """What the device is asked to show for one message. again: the line is there already and only moves on, so it does not ring
    twice unless somebody is in danger. sound_plays: LynkOmni is open and plays the person's own sound itself."""
    p = present(kind, where, chosen, shared, sharing_screen, private)
    return {"tag": matter(kind, record), "words": p["words"], "silent": p["sound"] is None or sound_plays or (again and p["family"] != "danger"),
            "ring_again": again and p["family"] == "danger", "stay": p["family"] in REG["outside"]["stay_for"], "actions": p["actions"]}


def badge(lines):
    """The count on LynkOmni's icon: matters nobody has seen that somebody must or may act on. lines: [(kind, record, seen)]"""
    o = REG["outside"]
    return min(o["badge_most"], len({matter(k, r) for k, r, seen in lines if not seen and family(k) in o["badge_for"] and level(k) != "passive"}))


def live(tracker, step, steps, now, updated, over_at=None):
    """A live line, or None when it is not (or no longer) shown. step: the place of the current step, from 0; steps: how many the
    person may see; over_at: when the last step came."""
    v = REG["outside"]["live"]
    if tracker not in v["kinds"] or steps < 2 or not 0 <= step < steps or (over_at is not None and now >= over_at + v["over_min"] * 60):
        return None
    return {"at": step + 1, "of": steps, "pct": 100 if over_at is not None else step * 100 // (steps - 1), "stale": over_at is None and now > updated + v["stale_min"] * 60, "over": over_at is not None}


def install_way(browser, can_prompt=False, standalone=False):
    """How this browser installs LynkOmni (catalog/notice.v1.json install ways)."""
    if standalone:
        return "none"
    if can_prompt:
        return "button"
    return next((w for w, bs in REG["install"]["way_for"].items() if browser in bs), "menu")


def install_offer(browser, weak=None, can_prompt=False, standalone=False, visits=1, ordered=False, reading=False, shared=False, role="person", opened=False, screen=None, busy=None, asked_this_visit=0, said=(), now=0):
    """The install card, or None. weak: why the device is weak (core/lite.py), None when it is strong or cannot say."""
    i, way = REG["install"], install_way(browser, can_prompt, standalone)
    if way == "none":
        return None
    if not opened and (shared or reading or role not in i["offer_on_roles"] or not (visits >= i["after_visits"] or (ordered and i["or_after_order"]))):
        return None
    if may_show("install", screen, busy, opened, asked_this_visit, said, now) != "show":
        return None
    app = "lite" if weak else "full"
    return {"way": way, "app": app, "other": "full" if app == "lite" else "lite", "why": weak}


def switch_offer(installed, weak_days):
    """Which other LynkOmni to offer later, or None. weak_days: for the last days, oldest first, whether the device was weak."""
    last = list(weak_days)[-REG["install"]["switch"]["days"]:]
    if len(last) < REG["install"]["switch"]["days"]:
        return None
    return "lite" if installed == "full" and all(last) else "full" if installed == "lite" and not any(last) else None


def health(supported, permission, needs_install=False, sound="ok", last_arrived=None, now=0):
    """Notification health of one device: [(check, state)]. permission: granted, denied, ask or None (the browser cannot say)."""
    h = REG["health"]
    arrived = "unsure" if last_arrived is None or now - last_arrived > h["quiet_after_days"] * DAY else "ok"
    out = {"can": "ok" if supported or needs_install else "fix", "installed": "fix" if needs_install else "ok",
           "allowed": {"granted": "ok", None: "unsure"}.get(permission, "fix"), "sound": sound, "arrives": arrived}
    return [(k, out[k]) for k in h["order"]]


def first_fix(checks):
    return next((k for k, s in checks if s == "fix"), None)


def wanted(kind, how_much="everything"):
    """Whether a message of this kind may ring for someone who chose how much may reach them. It always waits in the bell."""
    p = REG["person"]
    if family(kind) in p["important_families"] or how_much == "everything":
        return family(kind) in ("danger", "security") or how_much != "danger"
    return how_much == "important" and KINDS[kind]["priority"] in p["important_priorities"]


def in_quiet(times, weekday, minute):
    """The quiet time on now, or None. times: [{why, days: [0 to 6, Monday first], from, to}] in minutes of the day; one that ends
    before it starts goes on into the next morning."""
    for i, q in enumerate(times):
        a, b, d = q["from"], q["to"], q["days"]
        if (a < b and weekday in d and a <= minute < b) or (a > b and ((weekday in d and minute >= a) or ((weekday - 1) % 7 in d and minute < b))):
            return i
    return None


def rings(kind, how_much="everything", times=(), weekday=0, minute=0, on_shift=None, on_call=False):
    """ring, or why it only waits in the bell: chosen, quiet or off_shift. on_shift: None when the person has no shifts."""
    if family(kind) in ("danger", "security"):
        return "ring"
    if not wanted(kind, how_much):
        return "chosen"
    if in_quiet(times, weekday, minute) is not None:
        return "quiet"
    if on_shift is False and not on_call and family(kind) in REG["person"]["off_shift_holds"]:
        return "off_shift"
    return "ring"


def fold(facts):
    """One line for one cause (points 111 and 112). facts: [{id, kind, place, device?, at}] oldest first. Returns lines
    [{ids, why}]: why is one (itself), cause (many devices of one place at once) or storm (many alike at once)."""
    c, st = REG["team"]["cause"], REG["team"]["storm"]
    out, used = [], set()
    for f in facts:
        if f["id"] in used:
            continue
        near = [x for x in facts if x["id"] not in used and x["place"] == f["place"] and 0 <= x["at"] - f["at"] <= c["within_s"]]
        if f.get("device") and len({x["device"] for x in near if x.get("device")}) >= c["least"]:
            ids, why = [x["id"] for x in near if x.get("device")], "cause"
        else:
            alike = [x for x in near if x["kind"] == f["kind"] and x["at"] - f["at"] <= st["within_s"]]
            ids, why = ([x["id"] for x in alike], "storm") if len(alike) >= st["least"] and family(f["kind"]) != "danger" else ([f["id"]], "one")
        used.update(ids)
        out.append({"ids": ids, "why": why})
    return out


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
    out += [f"install: {b} has two ways" for b in {b for bs in REG["install"]["way_for"].values() for b in bs} if sum(b in bs for bs in REG["install"]["way_for"].values()) > 1]
    out += [f"outside: {f} is not in the order" for k in ("badge_for", "stay_for") for f in REG["outside"][k] if f not in ORDER]
    for p in REG["popups"]:
        if p["family"] not in ORDER or p["shape"] not in REG["shapes"] or not p.get("who") or not p.get("often"):
            out.append(f"pop-up {p['id']}: family, shape, who and how often are needed")
        if p["shape"] == "full_screen" and p["family"] not in REG["full_screen_for"]:
            out.append(f"pop-up {p['id']}: the whole screen is only for SOS and calls")
    return out
