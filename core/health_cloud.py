"""The rules of LynkMedix's cloud (MED, blueprint section 121; catalog/health-cloud.v1.json with catalog/health.v1.json).

Pure rules, no storage: is an entry whole, may this person have written it, may it leave the place, may this letter move on.
The care engine on the devices (ts/src/medcare.ts and its parts) decides nothing here again: the cloud checks who wrote and what
kind it is, keeps it, and hands it on. The devices and the cloud agree through contract/vectors/health-cloud.v1.json."""
import json
import os
import re
import unicodedata
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load(n):
    with open(os.path.join(ROOT, "catalog", n), encoding="utf-8") as f:
        return json.load(f)


REG, CARE = _load("health-cloud.v1.json"), _load("health.v1.json")
ENTRY, KINDS, LETTERS = REG["entry"], REG["kinds"], REG["letters"]
ENTRY_ID = re.compile(r"[a-z0-9-]{1,40}:[1-9][0-9]{0,9}")


def text(x):
    """One way of writing an entry, so the same entry always looks the same."""
    return json.dumps(x, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def whole(x):
    """No broken numbers anywhere: amounts, times and counts are whole."""
    if isinstance(x, dict):
        return all(isinstance(k, str) and whole(v) for k, v in x.items())
    if isinstance(x, list):
        return all(whole(v) for v in x)
    return x is None or isinstance(x, (str, bool)) or (isinstance(x, int) and abs(x) < 2 ** 53)


def shape(op):
    """None when the entry is whole; otherwise why it is set aside."""
    if not isinstance(op, dict) or set(op) != set(ENTRY["fields"]) or not isinstance(op["d"], dict):
        return "shape"
    if not all(isinstance(op[k], str) for k in ("id", "by", "p", "kind")) or not ENTRY_ID.fullmatch(op["id"]) or not op["by"]:
        return "shape"
    if isinstance(op["at"], bool) or not isinstance(op["at"], int) or op["at"] < 0 or not whole(op["d"]):
        return "not_whole"
    if len(text(op).encode()) > ENTRY["most_bytes"]:
        return "too_big"
    return None if op["kind"] in KINDS else "kind"


def may_write(op, device_kind, role):
    """`role` is the writer's role in this place at the entry's own time, or None. Late entries follow the day they were made.
    A kiosk writes arrivals, and facts only about people it registered itself."""
    k = KINDS[op["kind"]]
    if device_kind == "kiosk":
        own = str(op.get("p", "")).startswith(str(op.get("id", ":")).rsplit(":", 1)[0] + "-")
        return role == "kiosk" and (op["kind"] in REG["kiosk_writes"] or (own and op["kind"] in REG["kiosk_own_people"]))
    if device_kind != "staff":
        return False
    by = k.get("by", "staff")
    if op["by"] == "machine":
        return "machine" in (by, k.get("or"))
    if by == "any_staff":
        return role is not None
    if by != "staff" or role is None:
        return False
    return role in k.get("roles", []) or any(role in CARE["can"][a] for a in k["act"] + k.get("also", []))


def locked(op):
    return op["kind"] in ("note", "problem") and op["d"].get("topic") in CARE["locked_topics"]


def for_other_place(op, topics=()):
    """What another place may read while the person lets it. Extra-locked notes only where the person said yes to that topic too."""
    if KINDS[op["kind"]]["part"] in REG["other_place"]["never"] or op["kind"] in REG["other_place"]["kinds_never"]:
        return False
    return not locked(op) or op["d"]["topic"] in topics


def follows(op, whose):
    """Whose the entry is that this one names (ts/src/medcare.ts medFollows): a result goes with its test, a pack with its prescription."""
    return next((whose[v] for v in op["d"].values() if isinstance(v, str) and v in whose), None)


def order(op):
    """The one order every device and the cloud agree on: the time, then the entry's own id (ts/src/medcare.ts medOrder)."""
    dev, n = op["id"].rsplit(":", 1)
    return (op["at"], dev, int(n))


def plain_name(name):
    """One name written in two ways reads the same: small letters, no marks, and the parts in any order."""
    x = "".join(c for c in unicodedata.normalize("NFD", str(name)) if not unicodedata.combining(c)).casefold()
    return " ".join(sorted("".join(c if c.isalnum() else " " for c in x).split()))


def finds(name, asked):
    """A place is found by the beginning of every word that was typed, in any order, with or without marks."""
    have = plain_name(name).split()
    return all(any(w.startswith(q) for w in have) for q in plain_name(asked).split())


def may_be_same(a, b):
    """`a` and `b` are (name, born). The same name, and the same birth day, or the same year where one of them knew only the year.
    It is never more than a question to a person."""
    x, y = str(a[1] or ""), str(b[1] or "")
    return bool(plain_name(a[0])) and plain_name(a[0]) == plain_name(b[0]) and len(x) >= 4 and len(y) >= 4 and (x == y or (4 in (len(x), len(y)) and x[:4] == y[:4]))


def for_person(op, waiting):
    """What a person sees of their own record. A dangerous result that nobody has talked about yet shows that a person will call,
    never the value: `waiting` holds the orders where that is still so."""
    k = KINDS[op["kind"]]
    if k["part"] in REG["person"]["never"] or op["kind"] in REG["person"]["kinds_never"] or op["kind"] == "look":
        return None
    if op["d"].get("order") in waiting and op["kind"] in ("result", "lab_value", "lab_fixed"):
        return dict(op, d={"order": op["d"]["order"], "a_person_will_call": True})
    return op


def not_told(ops):
    """Orders with a dangerous result that nobody has finished: done with a note, by a person."""
    bad, done = set(), set()
    for o in ops:
        if o["kind"] == "result" and o["d"].get("critical") is True:
            bad.add(o["d"]["order"]); done.discard(o["d"]["order"])
        if o["kind"] == "answered" and o["d"].get("what") == "done":
            done.add(o["d"].get("order"))
    return bad - done


def _private(x):
    if isinstance(x, dict):
        return any(k in REG["never_in_a_letter"] or _private(v) for k, v in x.items())
    return isinstance(x, list) and any(_private(v) for v in x)


def letter_problem(kind, body):
    L = LETTERS.get(kind)
    if not L:
        return "kind"
    if not isinstance(body, dict) or not whole(body):
        return "not_whole"
    if _private(body):
        return "private"
    if set(body) != set(L["fields"]):
        return "fields"
    if "cents" in body and (isinstance(body["cents"], bool) or not isinstance(body["cents"], int) or body["cents"] < 1):
        return "amount"
    if "lines" in body and not lines_ok(body["lines"]):
        return "lines"
    return None if isinstance(body["id"], str) and body["id"].strip() else "fields"


def lines_ok(lines):
    return isinstance(lines, list) and bool(lines) and all(isinstance(x, dict) and set(x) == {"item", "qty"} and isinstance(x["item"], str) and isinstance(x["qty"], int)
                                                          and not isinstance(x["qty"], bool) and x["qty"] > 0 for x in lines) and len({x["item"] for x in lines}) == len(lines)


def answer_problem(kind, state, to, side, a, body, history):
    """May the letter move from `state` to `to`? `side` is from, to or partner; `history` is [(state, by)] so far."""
    L = LETTERS[kind]
    if to not in L["moves"].get(state, []):
        return "state"
    if L["who"].get(to) != side:
        return "not_theirs"
    if not isinstance(a, dict) or not whole(a) or set(a) - set(L["answer_fields"]):
        return "fields"
    if _private(a):
        return "private"
    if to in L["needs_why"] and not str(a.get("why") or "").strip():
        return "reason"
    if to in L["needs_person"] and not str(a.get("by") or "").strip():
        return "person"
    rule = L.get("other_person_after", {}).get(state)
    if rule and a.get("by") in [b for s, b in history if s == rule]:
        return "another_person"
    if "pays" in a and (isinstance(a["pays"], bool) or not isinstance(a["pays"], int) or not 0 < a["pays"] <= body.get("cents", 0)):
        return "amount"
    if kind == "claim" and to in ("approved", "part_approved") and "pays" not in a:
        return "amount"
    if kind == "supply" and to == "accepted":
        asked = {x["item"]: x["qty"] for x in body["lines"]}
        if not lines_ok(a.get("lines")) or any(x["qty"] > asked.get(x["item"], 0) for x in a["lines"]):
            return "lines"
        if asked != {x["item"]: x["qty"] for x in a["lines"]} and not str(a.get("why") or "").strip():
            return "reason"
    return None


DESKS = {"insurer": CARE["cover_desk"]["roles"], "supplier": CARE["supply_desk"]["roles"]}


def letter_right(kind, state, to):
    """The right that starts a letter (state None) or takes it to its next step."""
    r = REG["letter_rights"][kind]
    return r["start"] if state is None else r.get(f"after_{state}") or r.get(to)


def has_right(side, role, right):
    """side: place, insurer or supplier. A place's owner reads and starts nothing by that alone; care rights belong to who does the work."""
    return right is not None and (role in CARE["can"].get(right, []) if side == "place" else right in DESKS[side].get(role, []))


def may_read(side, role, kind):
    r = REG["letter_rights"][kind]
    return any(has_right(side, role, x) for x in r["read_place" if side == "place" else "read_org"])


# ---- is this member covered today
EPOCH = date(1970, 1, 1)


def cover_year(first, day):
    """The first day of the cover year in which this day lies: the member's own first day, and each anniversary of it."""
    a, d = EPOCH + timedelta(first), EPOCH + timedelta(day)

    def start(y):
        try:
            return date(y, a.month, a.day)
        except ValueError:                                     # 29 February in another year
            return date(y, 3, 1)
    x = start(d.year)
    return ((x if x <= d else start(d.year - 1)) - EPOCH).days


def _count(x):
    return type(x) is int and 0 <= x < 2 ** 53


def _word(x, most=60):
    return isinstance(x, str) and 0 < len(x) <= most and x == x.strip()


def plan_ok(x):
    return (isinstance(x, dict) and set(x) == set(REG["cover"]["plan_fields"]) and _word(x["id"])
            and isinstance(x["pays_bp"], dict) and all(_word(k) and _count(v) and v <= 10_000 for k, v in x["pays_bp"].items())
            and isinstance(x["needs_yes"], list) and all(_word(k) for k in x["needs_yes"])
            and isinstance(x["wait_days"], dict) and all(_word(k) and _count(v) for k, v in x["wait_days"].items())
            and (x["limit_cents"] is None or _count(x["limit_cents"])))


def member_ok(x):
    return (isinstance(x, dict) and set(x) == set(REG["cover"]["member_fields"]) and _word(x["member"]) and _word(x["plan"])
            and all(_count(x[k]) and x[k] < 1_000_000 for k in ("from", "paid_to", "grace")) and (x["ended"] is None or (_count(x["ended"]) and x["ended"] < 1_000_000)) and (x["employer"] is None or _word(x["employer"])))


def claim_of(bill, line=0):
    """The number of the claim that belongs to one bill (ts/src/medlink.ts medClaimId): so a person's claims are found by their own bills,
    never by a member number that somebody may have typed wrongly."""
    return f"K-{bill.replace(':', '-', 1).upper()}" + (f"-{line + 1}" if line else "")


def bill_left(ops, bill):
    """What the person still owes on one bill (ts/src/medbill.ts medBills); None when there is no such bill or it was made invalid."""
    left, part = None, {}
    for o in ops:
        if o["id"] == bill and o["kind"] == "bill":
            left = o["d"]["cents"]
    for o in ops:
        if left is None or o["d"].get("bill") != bill:
            continue
        if o["kind"] == "bill_off":
            return None
        if o["kind"] in ("cash", "paid"):
            left -= o["d"]["cents"]
        elif o["kind"] == "back":
            left += o["d"]["cents"]
        elif o["kind"] == "covered":
            part[str(o["d"].get("line", ""))] = o["d"]["cents"]
    return None if left is None else left - sum(part.values())


def cover_state(m, plan, code, day):
    """The same answer as LiveCover.state (ts/src/medlink.ts)."""
    if m is None:
        return "unknown"
    if day < m["from"] or (m["ended"] is not None and day >= m["ended"]):
        return "ended"
    if code in plan["wait_days"] and day < m["from"] + plan["wait_days"][code]:
        return "waiting"
    return "covered" if day <= m["paid_to"] else "grace" if day <= m["paid_to"] + m["grace"] else "ended"


def cover_answer(insurer, m, plan, code, day, used):
    """What a place is told: covered or not, what the plan pays, whether a yes is needed first and what is left of this year's limit."""
    s = cover_state(m, plan, code, day)
    on = s in ("covered", "grace")
    limit = plan["limit_cents"] if m else None
    return {"state": s, "pays_bp": plan["pays_bp"].get(code, 0) if on else 0, "needs_yes": on and code in plan["needs_yes"],
            "left_cents": None if limit is None else max(0, limit - used), "day": day, "insurer": insurer}


def problems(reg=REG, care=CARE):
    """What is wrong in the register itself (tests/test_health_cloud.py)."""
    out = []
    for n, k in reg["kinds"].items():
        for a in k.get("act", []) + k.get("also", []):
            if a not in care["can"]:
                out.append(f"{n}: unknown right {a}")
        if "act" not in k and k.get("by") not in ("machine", "any_staff", "person", "cloud"):
            out.append(f"{n}: nobody may write it")
    for n, L in reg["letters"].items():
        for s, to in L["moves"].items():
            for t in to:
                if t not in L["moves"] or t not in L["who"]:
                    out.append(f"{n}: {s} to {t} is not complete")
        if L["start"] not in L["moves"] or set(L["fields"]) & set(reg["never_in_a_letter"]):
            out.append(f"{n}: start or fields")
        r = reg["letter_rights"].get(n, {})
        for t, who in L["who"].items():                        # every step a person takes has its right, and somebody holds it
            side = L[who] if who in ("from", "to") else None
            if side and not (any(r.get(t) in v for v in DESKS[side].values()) if side in DESKS else r.get(t) in care["can"]):
                out.append(f"{n}: nobody may take the step {t}")
    return out
