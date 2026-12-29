"""NOTICE for every function (owner 2026-12-25, points 89, 97 to 100): the list is made from the registers, never typed, and every
function answers the nine questions of catalog/notice.v1.json. A new link, automation, LynkAssist skill or tracker is answered for the
moment it is registered: private, quiet and without buttons, unless a message of catalog/messages.v1.json says more."""
import json, os

from core import notice as N

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _reg(name):
    with open(os.path.join(ROOT, "catalog", name), encoding="utf-8") as f:
        return json.load(f)


LINKS = {x["id"]: x for x in _reg("connections.v1.json")["links"]}
AUTOMATIONS = {x["id"]: x for x in _reg("automations.v1.json")["automations"]}
SKILLS = {x["id"]: x for x in _reg("assist.v1.json")["actions"]}
TRACKERS = _reg("tracking.v1.json")["kinds"]
TRACKERS = {x["id"]: x for x in TRACKERS} if isinstance(TRACKERS, list) else TRACKERS
BY_EVENT = {}
for _k in N.KINDS.values():
    BY_EVENT.setdefault(_k["trigger"], []).append(_k["id"])
NOBODY = "nobody: the service that receives it shows it in its own list, and nobody has to act"


def _quiet(who, why, actions="nothing: opening it is enough"):
    """The way everything new starts: private, without a sound and without a button on a locked screen."""
    return {"who_needs_it": why, "who": who, "shape": "badge", "level_and_sound": "passive/no sound", "locked_screen": "neutral", "actions": actions,
            "offline": "kept on the device and shown when it is opened", "access": "none", "taken_back": "when it is read or no longer true"}


def link(i):
    """tells, tells_quietly or tells_nobody, with the messages or the reason (point 89)."""
    x = LINKS[i]
    kinds = [k for e in [*x.get("events", []), *x.get("planned_events", [])] for k in BY_EVENT.get(e, [])]
    loud = [k for k in kinds if N.level(k) != "passive"]
    return {"says": "tells" if loud else "tells_quietly" if kinds else "tells_nobody", "messages": loud or kinds, "why": None if kinds else NOBODY}


def automation(i):
    """How an automation is heard: it informs, waits for a yes, or works in silence with its line in the history."""
    a = AUTOMATIONS[i]
    if a["level"] == "draft":
        return _quiet("the person who may approve it", "it waits for a yes", ["approve:unlock", "deny:unlock"])
    if a["customer_message"]:
        return _quiet("the customer who agreed to it", "its own message kind says how")
    if a["level"] == "inform":
        return _quiet("whoever switched it on or owns the work", "somebody may want to know")
    return {**_quiet("nobody", "nobody has to act: it is in the automation history with its off switch"), "shape": "none", "offline": "nothing to show", "taken_back": "never shown"}


def skill(i):
    """LynkAssist answers where it was asked and never interrupts; what it prepares waits for Confirm."""
    s = SKILLS[i]
    return _quiet("the person who asked", "the answer stays in the conversation", "nothing: opening it is enough" if s["class"] == "A" else ["confirm:open", "deny:open"])


def tracker(i):
    """A tracker is a live line where the register says so, else its steps wait in Track home."""
    live = i in N.REG["outside"]["live"]["kinds"]
    q = _quiet("the people who may see it", "something they wait for moves on")
    return {**q, "shape": "top_bar", "level_and_sound": "active/orders, once for each step", "taken_back": f"{N.REG['outside']['live']['over_min']} minutes after its last step"} if live else q


def every():
    """(what, id, its nine answers) for every function LynkOmni has today."""
    for i in N.KINDS:
        yield "message", i, N.answers(i)
    for i in AUTOMATIONS:
        yield "automation", i, automation(i)
    for i in SKILLS:
        yield "skill", i, skill(i)
    for i in TRACKERS:
        yield "tracker", i, tracker(i)
    for p in N.POPUPS.values():
        yield "pop-up", p["id"], {**_quiet(p["who"], p["often"]), "shape": p["shape"], "offline": "drawn on the device", "taken_back": "closed by its button, Back or Esc"}


def problems():
    out = [f"{w} {i}: {q} has no answer" for w, i, a in every() for q in N.REG["questions"] if not a.get(q)]
    out += [f"link {i}: says nothing" for i in LINKS if link(i)["says"] == "tells_nobody" and not link(i)["why"]]
    out += [f"live line {k} is not a tracker" for k in N.REG["outside"]["live"]["kinds"] if k not in TRACKERS]
    out += [f"guest line {k} is not a tracker" for k in N.REG["guest"]["for"] if k not in TRACKERS]
    return out


def counts():
    says = {}
    for i in LINKS:
        s = link(i)["says"]
        says[s] = says.get(s, 0) + 1
    fn = {}
    for w, _, _ in every():
        fn[w] = fn.get(w, 0) + 1
    return {"links": says, "functions": fn}
