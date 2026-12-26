"""One order with several sellers, begun from a layout (LL piece 5: E1, E2, E3, E13 Book It All, E14; owner locked 26 December 2026; section 8; blueprint 64.12.12): the reference
of ts/src/layoutorder.ts (contract/vectors/layout-order.v1.json, `python3 tools/layout_order_vectors.py` after a change). Every part keeps its own price, rule and state; one
part that fails is given back alone; nothing is charged at a total that the host did not see; only the partner's answer books a part that is paid online."""
from core.books import round_div

STATES = ("chosen", "asked", "agreed", "refused", "waiting", "booked", "done", "failed", "cancelled")
ENDED = ("refused", "failed", "cancelled")


class Bad(ValueError):
    """What does not fit; the message is a short reason."""


def _whole(n): return isinstance(n, int) and not isinstance(n, bool) and 0 <= n < 2 ** 53


def part(i, earning, seller, amount, pay="online", free_until=0, keep_bp=0, of="", instead="", now=0):
    """now: what is taken online first when the country's way or Pay In Parts takes less than all (0: all of it). keep_bp: what the seller keeps when the host cancels after free_until (a day). of: the hire that a delivery belongs to. instead: the part that this one replaces."""
    if not i or not seller or pay not in ("online", "cash") or not _whole(amount) or not _whole(keep_bp) or keep_bp > 10000 or not _whole(now) or now > amount: raise Bad("number")
    return {"id": i, "earning": earning, "seller": seller, "amount": amount, "pay": pay, "free_until": free_until, "keep_bp": keep_bp, "of": of, "instead": instead, "state": "chosen", "owed": 0, "back": 0, "now": now, "taken": 0}


def order(ref, cur, parts):
    if not ref or not parts or len({p["id"] for p in parts}) != len(parts) or any(p["of"] and p["of"] not in {q["id"] for q in parts} for p in parts): raise Bad("number")
    return {"ref": ref, "cur": cur, "parts": [dict(p) for p in parts], "due": 0, "answers": {}}


def _get(o, i):
    p = next((x for x in o["parts"] if x["id"] == i), None)
    if p is None: raise Bad("none")
    return p


def _to(o, i, was, now):
    p = _get(o, i)
    if p["state"] not in was: raise Bad("state")
    p["state"] = now; return p


def _copy(o): return {**o, "parts": [dict(p) for p in o["parts"]], "answers": dict(o["answers"])}


def total(o):
    """The full price of all that is still in the order, before anything is paid."""
    return sum(p["amount"] for p in o["parts"] if p["state"] not in ENDED)


def ask(o):
    """The host presses send: only now does a seller hear of it."""
    o = _copy(o); l = [p for p in o["parts"] if p["state"] == "chosen"]
    if not l: raise Bad("state")
    for p in l: p["state"] = "asked"
    return o


def reply(o, i, yes):
    o = _copy(o); p = _to(o, i, ("asked",), "agreed" if yes else "refused")
    if not yes:
        for q in o["parts"]:
            if q["of"] == p["id"] and q["state"] in ("asked", "agreed", "chosen"): q["state"] = "refused"
    return o


def leave(o, i):
    """Taken out before paying, with what belongs to it."""
    o = _copy(o); _to(o, i, ("chosen", "asked", "agreed", "refused"), "refused"); o["parts"] = [p for p in o["parts"] if p["id"] != i and p["of"] != i]
    return o


def ready(o): return bool([p for p in o["parts"] if p["state"] == "agreed"]) and not [p for p in o["parts"] if p["state"] in ("chosen", "asked", "waiting")]


def pay(o, seen):
    """seen: the total that stood on the screen. What is paid in person is booked by the seller's yes; the rest waits for the partner's one answer."""
    o = _copy(o)
    if not ready(o): raise Bad("state")
    l = [p for p in o["parts"] if p["state"] == "agreed"]
    if seen != sum(p["amount"] for p in l): raise Bad("changed")
    for p in l: p["state"] = "waiting" if p["pay"] == "online" else "booked"
    o["due"] = sum(first(p) for p in l if p["pay"] == "online"); return o


def first(p): return p["now"] or p["amount"]


def paid(o, answer, amount):
    """The partner's answer. The same one again changes nothing. A part that ended while the answer was on its way is owed back at once."""
    if answer in o["answers"]: return o
    o = _copy(o)
    if not o["due"] or amount != o["due"]: raise Bad("amount")
    o["answers"][answer] = amount; o["due"] = 0
    for p in o["parts"]:
        if p["state"] == "waiting": p["state"] = "booked"; p["taken"] = first(p)
        elif p["state"] == "failed" and p.get("late"): p["taken"] = p["owed"] = first(p); p.pop("late")
    return o


def took(o, i, answer, amount):
    """A later part of the same price, on its own day."""
    if answer in o["answers"]: return o
    o = _copy(o); p = _get(o, i)
    if p["state"] not in ("booked", "done") or p["pay"] != "online" or not amount or p["taken"] + amount > p["amount"]: raise Bad("amount")
    p["taken"] += amount; o["answers"][answer] = amount; return o


def unpaid(o):
    """The partner said no: nothing is booked, and the host may try again."""
    o = _copy(o); o["due"] = 0
    for p in o["parts"]:
        if p["state"] == "waiting" or (p["state"] == "booked" and p["pay"] == "cash" and not o["answers"]): p["state"] = "agreed"
        p.pop("late", None)
    return o


def _end(o, p, state, keep):
    was = p["state"]; p["state"] = state
    if was == "waiting": p["late"] = True
    elif p["pay"] == "online": p["owed"] = max(0, p["taken"] - keep)
    for q in o["parts"]:                                                             # a delivery has nothing to bring any more
        if q["of"] == p["id"] and q["state"] in ("booked", "waiting"): _end(o, q, state, 0)


def fail(o, i):
    """The seller cannot do it. The host gets all of this part back; the other parts stay as they are."""
    o = _copy(o); p = _get(o, i)
    if p["state"] not in ("booked", "waiting"): raise Bad("state")
    _end(o, p, "failed", 0); return o


def kept(p, day): return 0 if day <= p["free_until"] else round_div(p["amount"] * p["keep_bp"], 10000)


def cancel(o, i, day):
    """The host's own change of mind, by the rule that was shown before paying."""
    o = _copy(o); p = _get(o, i)
    if p["state"] != "booked": raise Bad("state")
    _end(o, p, "cancelled", kept(p, day)); return o


def done(o, i): o = _copy(o); _to(o, i, ("booked",), "done"); return o


def give(o, i, amount):
    """The work was done, but not as promised: the seller, or LynkOmni's decision, gives a part of the price back."""
    o = _copy(o); p = _get(o, i)
    if p["state"] != "done" or p["pay"] != "online" or not _whole(amount) or not 0 < amount <= p["taken"] - p["owed"]: raise Bad("amount")
    p["owed"] += amount; return o


def given_back(o, i, answer, amount):
    if answer in o["answers"]: return o
    o = _copy(o); p = _get(o, i)
    if not _whole(amount) or not 0 < amount <= p["owed"] - p["back"]: raise Bad("amount")
    p["back"] += amount; o["answers"][answer] = -amount; return o


def replace(o, i, new):
    """Another seller in the place of one who failed or refused. It is chosen like any other part: a dearer one is never taken without the host's yes."""
    o = _copy(o); p = _get(o, i)
    if p["state"] not in ("failed", "refused") or any(q["instead"] == i and q["state"] not in ENDED for q in o["parts"]) or any(q["id"] == new["id"] for q in o["parts"]): raise Bad("state")
    o["parts"].append({**new, "instead": i, "state": "chosen", "owed": 0, "back": 0, "taken": 0}); return o


def more(o, i):
    """How much more the replacement costs than the part before it (less than nothing when it is cheaper)."""
    p = _get(o, i); return p["amount"] - _get(o, p["instead"])["amount"] if p["instead"] else 0


def owed(o): return sum(p["owed"] - p["back"] for p in o["parts"])
def spent(o): return sum(o["answers"].values())


# ---- finding
def hall_fits(hall, need):
    """need: people, w and h in centimetres. A hall may be turned. Returns how much of the hall stays unused, in basis points, or None when it does not fit."""
    if need["people"] > hall["most"]: return None
    if not any(need["w"] <= a and need["h"] <= b for a, b in ((hall["w"], hall["h"]), (hall["h"], hall["w"]))): return None
    return 10000 - round_div(need["people"] * 10000, max(1, hall["most"]))


def best(l):
    """The order of a list: what fits best, then nearest, cheapest and best rated. Nobody pays to stand higher here."""
    return [x["id"] for x in sorted(l, key=lambda x: (x["unfit"] // 1000, x["metres"] // 5000, x["price"], -x["stars"], x["id"]))]
