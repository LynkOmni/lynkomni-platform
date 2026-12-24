"""LIVE ALERTS (owner, 24 December 2026): the rules for every alert about real life, for every service.

What a level means, who is called now, what "on the way", "pass" and "done" do, which alert comes first, one card for each
person or place, what a public screen may show, and which kinds are often left unanswered. The register is
catalog/alerts.v1.json; ts/src/alerts.ts is the port and contract/vectors/alerts.v1.json proves both give the same answers.
Nothing here is clinical: a service hands in its own waits, never longer than the agreed ones."""
from __future__ import annotations
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "alerts.v1.json"), encoding="utf-8") as _f:
    REGISTER = json.load(_f)
LEVELS, WORDS = REGISTER["levels"], REGISTER["words"]
KINDS = {k["id"]: k for k in REGISTER["kinds"]}
STEPS = ("raised", "seen", "going", "help", "pass", "accept", "note", "safe", "done")


def level(word):
    """The level of a word; an unknown word is refused, never guessed."""
    return WORDS[word]


def calling(level_id, own=None):
    """The waits of a level. A place's own times count only where they are shorter."""
    base = dict(REGISTER["calling"][level_id])
    for k in ("step", "quiet"):
        v = (own or {}).get(k)
        if isinstance(v, int) and v > 0:
            base[k] = min(base[k], v)
    return base


def state(rule, steps, line, now, everyone=False):
    """Where an alert stands, only from what was written down. Looking (seen) changes nothing but who has looked."""
    out = {"state": "open", "opened": None, "waited": 0, "calls": 0, "call": [], "who": None, "to": None, "helpers": [], "seen": [], "again": False, "help": False, "done": None}
    since = held = None
    safe = False
    for s in steps:
        w, by, t = s["what"], s["by"], s["t"]
        if w == "raised":
            out["opened"] = t if out["opened"] is None else out["opened"]
            if out["who"] is None:
                since = t
        elif w == "seen":
            if by not in out["seen"]:
                out["seen"].append(by)
        elif w == "going":
            if out["who"] is None or (by != out["who"] and t - held >= 2 * rule["quiet"]):      # nobody has it, or whoever had it went silent
                out["who"], out["to"], out["help"], held = by, None, False, t
            elif by != out["who"] and by not in out["helpers"]:
                out["helpers"].append(by)
                out["help"] = False
            elif by == out["who"]:
                held = t
        elif w == "help" and by == out["who"]:
            out["help"], held = True, t
        elif w == "pass" and by == out["who"] and s.get("to") and s["to"] != by:
            out["to"] = s["to"]
        elif w == "accept" and by == out["to"]:
            out["who"], out["to"], held = by, None, t
        elif w == "note" and by == out["who"]:
            held = t
        elif w == "safe":
            safe = True
        elif w == "done" and str(s.get("text") or "").strip():
            out["done"] = {"by": by, "t": t, "text": s["text"].strip()}
            break
    out["safe"] = safe
    if out["opened"] is None:
        return out
    if out["done"]:
        out["state"], out["waited"] = "done", out["done"]["t"] - out["opened"]
        return out
    out["waited"] = max(0, now - out["opened"])
    if out["who"] is not None and now - held < 2 * rule["quiet"]:
        out["state"], out["again"] = "going", now - held >= rule["quiet"]
        call = [out["who"]] if out["again"] else []
        if out["to"] is not None:
            call.append(out["to"])
        if out["help"]:
            call += [p for p in line if p != out["who"] and p not in out["helpers"]]
        out["call"] = list(dict.fromkeys(call))
        return out
    if out["who"] is not None:                       # taken, then silent twice as long as agreed: it is open again for everybody
        since, out["who"], out["to"], out["again"] = held + 2 * rule["quiet"], None, None, True
    out["calls"] = max(0, now - since) // rule["step"] + 1
    if line:
        i = (out["calls"] - 1) // rule["each"]
        out["call"] = list(line) if everyone else [line[i % len(line) if rule["round"] else min(i, len(line) - 1)]]
    return out


def may(what, st, by, text="", to="", manages=False, sos=False):
    """Whether a person may write a step now: "" when yes, otherwise why not."""
    if st["state"] == "done":
        return "closed"
    if what in ("seen", "safe", "going"):
        return ""
    if what in ("help", "note"):
        return "" if by == st["who"] or (what == "note" and manages) else "not_yours"
    if what == "pass":
        return "not_yours" if by != st["who"] else "no_person" if not to or to == by else ""
    if what == "accept":
        return "" if by == st["to"] else "not_yours"
    if what == "done":
        if by != st["who"] and not manages:
            return "not_yours"
        if not text.strip():
            return "note_missing"
        return "person_not_safe" if sos and not st["safe"] and not manages else ""
    return "unknown"


def order(alerts):
    """The most urgent first, then the longest waiting."""
    return sorted(alerts, key=lambda a: (LEVELS[level(a["word"])]["rank"], 0 if a["word"] == "sos" else 1, a["opened"], a["id"]))


def cards(alerts):
    """One card for each person, vehicle or place, holding all its alerts; the most urgent one speaks for the card."""
    by = {}
    for a in order(alerts):
        by.setdefault(a["about"], []).append(a["id"])
    return [{"about": k, "alerts": v} for k, v in by.items()]


def public(word, place):
    """What a locked phone, a wall or a public screen may show: the level's word and the place, nothing else."""
    return {"word": "urgent" if level(word) == "urgent" else word if level(word) == "due" else "note", "place": place}


def sound(word, night=False, silent=False):
    """Which priority sounds. A silent alert never sounds where it was sent; at night only the urgent ones do."""
    if silent:
        return None
    lv = level(word)
    return "critical" if lv == "urgent" else "normal" if lv == "due" and not night else None


def often(past):
    """Kinds often not answered at the first call, the worst first, so a manager can correct them."""
    n, late = {}, {}
    for p in past:
        n[p["kind"]] = n.get(p["kind"], 0) + 1
        late[p["kind"]] = late.get(p["kind"], 0) + (1 if p["calls"] > 1 else 0)
    r = REGISTER["often"]
    out = [{"kind": k, "came": n[k], "late": late[k]} for k in n if n[k] >= r["at_least"] and late[k] * 100 >= n[k] * r["share_percent"]]
    return sorted(out, key=lambda x: (-x["late"], x["kind"]))


def problems(reg=REGISTER):
    out, seen = [], set()
    for k in reg["kinds"]:
        if k["id"] in seen:
            out.append(f"{k['id']}: twice")
        seen.add(k["id"])
        if k["word"] not in reg["words"]:
            out.append(f"{k['id']}: unknown word {k['word']}")
        if any(x in k["what"].lower().split() for x in ("error", "warning")):
            out.append(f"{k['id']}: an alert never says error or warning")
    for w, lv in reg["words"].items():
        if lv not in reg["levels"]:
            out.append(f"{w}: unknown level")
    return out
