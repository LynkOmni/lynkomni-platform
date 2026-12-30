"""Everyone inside, events, door devices and the report by person, day or place (LynkAttend, EVERY OPTION, piece 4), on catalog/attend-rules.v1.json
"inside". The page's twin is ts/src/attendinside.ts (contract/vectors/attend-rules.v1.json). Days are whole day numbers, minutes count from midnight."""
import re

from core.attend_rules import R as _R
from core.visitors import plain_name

R = _R["inside"]


def _whole(v, lo, hi): return type(v) is int and lo <= v <= hi
def _text(v, most): return isinstance(v, str) and 1 <= len(v.strip()) <= most


def roll(people, marks):
    """How the roll stands: heads counted with the people a visitor brought. A visitor's people are where the visitor is."""
    out = {"n": 0, "safe": 0, "missing": 0, "unknown": 0, "points": {}}
    for p in people:
        k, n = marks.get(p["id"], "unknown"), 1 + p["with"]; out["n"] += n; out[k] += n
        if k == "safe": out["points"][p["point"]] = out["points"].get(p["point"], 0) + n
    return out


def drill(began, all_safe, ended, stands):
    """What is kept of a practice drill: seconds until everybody was safe, or until it was ended, and the numbers; never who."""
    done = stands["n"] > 0 and stands["safe"] == stands["n"] and all_safe is not None
    return {"seconds": max(0, (all_safe if done else ended) - began), "n": stands["n"], "safe": stands["safe"], "missing": stands["missing"], "all": done}


def names(text):
    """People from a pasted list or a file: the first column of each line, each name once. [names, problems]."""
    out, seen, bad = [], set(), []
    for l in re.split(r"\r\n|\r|\n", text):
        m = re.match(r'\s*"((?:[^"]|"")*)"', l); n = (m[1].replace('""', '"') if m else re.split(r"[\t;,]", l)[0]).strip(); k = plain_name(n)
        if not k or k in seen: continue
        if len(n) > R["attendee_name"]: bad.append("name"); continue
        seen.add(k); out.append(n)
    if not out and not bad: bad.append("empty")
    if len(out) > R["attendees"]: bad.append("many")
    return [out, sorted(set(bad))]


def event_wrong(e):
    out = [] if _text(e["name"], R["event_name"]) else ["name"]
    return out + ([] if type(e["from"]) is int and type(e["to"]) is int and 0 <= e["to"] - e["from"] < R["event_days"] else ["days"])


def session_wrong(x, e):
    out = [] if _text(x["name"], R["session_name"]) else ["name"]
    if not _whole(x["day"], e["from"], e["to"]): out.append("day")
    return out + ([] if _whole(x["start"], 0, 1439) and _whole(x["end"], 1, 1440) and x["start"] < x["end"] else ["times"])


def earned(sessions, here, need, day, minute):
    """A certificate: every session is over, and the person was at enough of them. Sessions that are not of this event count for nothing."""
    n = sum(s["id"] in here for s in sessions); over = all((s["day"], s["end"]) <= (day, minute) for s in sessions)
    return {"here": n, "of": len(sessions), "yes": bool(sessions) and over and n * 100 >= need * len(sessions)}


def heard(last, now, locked):
    """locked, never, quiet (not heard from for a while) or heard. Seconds."""
    return "locked" if locked else "never" if last is None else "quiet" if now - last > R["quiet_minutes"] * 60 else "heard"


def report(recs, by, first, last, place=""):
    """[key, minutes, check-ins, people] for each person, day or place, in the order of the key. A stay without a check-out counts as a check-in only."""
    out = {}
    for r in recs:
        if first <= r["day"] <= last and place in ("", r["place"]):
            x = out.setdefault(str(r[by]), [0, 0, set()]); x[0] += r["minutes"] or 0; x[1] += 1; x[2].add(r["person"])
    return [[k, x[0], x[1], len(x[2])] for k, x in sorted(out.items())]


def line_ok(text): return len(text.strip()) <= R["line"]
