"""What is kept about a person and the privacy checkup: the rules alone (catalog/my-data.v1.json; LynkID, build section 7).

The cloud service is identity/my_data.py and the device side ts/src/mydata.ts (python3 tools/my_data_vectors.py after a change)."""
import json, os, re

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


# ---- choices that follow the person, and the file they take away
FOLLOW = {c["id"]: c for c in REG["follow"]["choices"]}
with open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8") as _f:
    LANGUAGES = tuple(sorted(json.load(_f)["languages"]))


def choice_problem(key, value):
    """Why this value cannot follow the person, or None: its kind, its size, and never a card number or code."""
    from core import chat
    c = FOLLOW.get(key)
    if c is None: return "choice"
    if c["is"] == "language": return None if value in LANGUAGES else "value"
    if c["is"] == "one_of": return None if isinstance(value, str) and value in c["of"] else "value"
    if not isinstance(value, dict): return "value"
    text = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    if len(text.encode()) > REG["follow"]["most_bytes"]: return "size"
    return "secret" if chat.mask(text)["found"] else None


def newer(old, at, device):
    """Whether a change made at this time on this device takes the place of the one kept: the later one, and on a tie the same one everywhere."""
    return old is None or (at, device) > (old["at"], old["device"])


def address_problem(label, text, held):
    from core import chat
    a = REG["follow"]["addresses"]
    if label not in a["labels"]: return "label"
    if not str(text).strip(): return "empty"
    if len(str(text)) > a["most_letters"]: return "long"
    if held >= a["most"]: return "full"
    return "secret" if chat.mask(str(text))["found"] else None


def pin_ok(p): return isinstance(p, (list, tuple)) and len(p) == 2 and all(isinstance(x, int) and not isinstance(x, bool) for x in p) and abs(p[0]) <= 90_000_000 and abs(p[1]) <= 180_000_000


def address_details(more):
    """The details as they are kept: single spaces, each wish once in the register's order, nothing unknown."""
    a, more = REG["follow"]["addresses"]["details"], more or {}
    return {**{k: " ".join(str(more.get(k) or "").split()) for k in a["longest"]}, "pin": list(more["pin"]) if more.get("pin") else None, "wishes": [w for w in a["wishes"] if w in (more.get("wishes") or [])],
            "door": " ".join(str(more.get("door") or "").split()), "open": _open(more.get("open")), "country": str(more.get("country") or "").strip().upper()}


def _open(o):
    """{days: [1 Monday .. 7 Sunday], from, to} in minutes of the day, or None: at any time."""
    return {"days": sorted(set(o.get("days") or [])), "from": o.get("from"), "to": o.get("to")} if o else None


def open_ok(o):
    whole = lambda n: isinstance(n, int) and not isinstance(n, bool)
    return o is None or (bool(o["days"]) and all(whole(d) and 1 <= d <= 7 for d in o["days"]) and whole(o["from"]) and whole(o["to"]) and 0 <= o["from"] < o["to"] <= 1440)


def open_at(o, weekday, start, end):
    """Whether somebody is at the address for the whole of this time (weekday 1 Monday to 7 Sunday, minutes of the day)."""
    return not o or (weekday in o["days"] and o["from"] <= start and end <= o["to"])


def address_problems(label, text, more, held):
    """Everything to fix at once, [] when the address may be kept: a street or a pin; a pin alone needs something a stranger can find."""
    from core import chat
    a, d, out = REG["follow"]["addresses"], address_details(more), []
    one = address_problem(label, str(text).strip() or "-", held)
    if one: out.append(one)
    if d["pin"] is not None and not pin_ok(d["pin"]): out.append("pin")
    if not str(text).strip() and d["pin"] is None: out.append("where")
    elif not str(text).strip() and not (d["look_for"] or d["note"]): out.append("look_for")
    out += [f"long_{k}" for k, n in a["details"]["longest"].items() if len(d[k]) > n]
    asked = (more or {}).get("wishes") or []
    if any(x in asked and y in asked for x, y in a["details"]["not_together"]): out.append("wishes")
    if d["door"] and (len(d["door"]) > a["details"]["door_longest"] or not re.fullmatch(r"[A-Za-z0-9*# ]+", d["door"])): out.append("door")
    if not open_ok(d["open"]): out.append("open")
    if d["country"] and not re.fullmatch(r"[A-Z]{2}", d["country"]): out.append("country")
    if "secret" not in out and any(chat.mask(d[k])["found"] for k in a["details"]["longest"]): out.append("secret")
    return out


def address_seen(who, step):
    """What an order's address shows: the buyer all of it, whoever brings it everything but its label and only while carrying it, the shop nothing."""
    d = REG["follow"]["addresses"]["details"]; parts = ("text", *d["longest"], "pin", "wishes", "door", "open", "country")
    return (*parts, "label") if who == "buyer" else parts if who == "deliverer" and step == d["carried_at"] else ()


def parts_problem(parts):
    return "parts" if not parts or set(parts) - set(REG["download"]["parts"]) or len(set(parts)) != len(parts) else None
