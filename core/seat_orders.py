"""Food and drinks brought to somebody's own place (LynkLayout, 47; owner 25 December 2026; section 8; blueprint 64.12.12; catalog/layouts.v1.json seat_orders). ts/src/seatorder.ts
is the port, held to this by contract/vectors/seat-orders.v1.json (`python3 tools/seat_orders_vectors.py` after a change).

- Only who has a place there orders, and it goes to that place. Somebody who is moved keeps the order: it follows the ticket.
- What is paid online is made only after the payment partner confirmed it; what is paid in cash is made at once and paid when it is handed over.
- Nothing is sold that is not there; what cannot be brought is given back in full, and so is what still waits when the event ends.
- Money is whole minor units. Staff see the place and the things, never who sits there."""
import json
import os

SO = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "layouts.v1.json"), encoding="utf-8"))["seat_orders"]


class Bad(ValueError): pass


def _whole(n, a=0): return isinstance(n, int) and not isinstance(n, bool) and a <= n < 2 ** 53


def order(i, ticket, place, want, menu, pay, now, end):
    """want: {item: how many}; menu: {item: {"price", "left"}}. The order and the menu after it."""
    if pay not in SO["pay"] or not place or not ticket: raise Bad("none")
    if now >= end - SO["stop_before_end_min"] * 60: raise Bad("late")
    if not want or any(not _whole(n, 1) for n in want.values()) or sum(want.values()) > SO["most_items"]: raise Bad("number")
    if any(k not in menu or not _whole(menu[k]["price"]) or menu[k]["left"] < n for k, n in want.items()): raise Bad("few")
    total = sum(menu[k]["price"] * n for k, n in want.items())
    return {"id": i, "ticket": ticket, "place": place, "items": [[k, want[k], menu[k]["price"]] for k in sorted(want)], "total": total, "pay": pay, "state": "waiting" if pay == "online" and total else "paid", "at": now, "owed": 0}, {k: {**x, "left": x["left"] - want.get(k, 0)} for k, x in menu.items()}


def paid(o, amount):
    """The partner's own answer. Too late for an order that ended: all of it is owed back."""
    if o["state"] not in ("waiting", "ended") or o["pay"] != "online": return o
    if amount != o["total"]: raise Bad("number")
    return {**o, "state": "paid"} if o["state"] == "waiting" else {**o, "owed": amount}


def step(o, to, menu):
    """making, given or back, by the people who bring it. What goes back is there for the next one and is owed to who paid it online."""
    if (o["state"], to) not in (("paid", "making"), ("paid", "given"), ("making", "given"), ("paid", "back"), ("making", "back")): raise Bad("state")
    if to != "back": return {**o, "state": to}, menu
    return {**o, "state": "back", "owed": o["total"] if o["pay"] == "online" else 0}, _again(o, menu)


def _again(o, menu): n = {k: c for k, c, _ in o["items"]}; return {k: {**x, "left": x["left"] + n.get(k, 0)} for k, x in menu.items()}


def moved(l, ticket, place): return [{**o, "place": place} if o["ticket"] == ticket and o["state"] in ("waiting", "paid", "making") else o for o in l]


def close(l, menu):
    """The event is over: what nobody paid ends, and what was paid and never brought is owed back."""
    out = []
    for o in l:
        if o["state"] == "waiting": menu = _again(o, menu); o = {**o, "state": "ended"}
        elif o["state"] in ("paid", "making"): o, menu = step(o, "back", menu)
        out.append(o)
    return out, menu


def to_bring(l):
    """For the people who bring it: the oldest first, and only the place and the things."""
    return [{"id": o["id"], "place": o["place"], "items": [[k, n] for k, n, _ in o["items"]], "state": o["state"], "cash": o["total"] if o["pay"] == "cash" else 0, "at": o["at"]} for o in sorted((x for x in l if x["state"] in ("paid", "making")), key=lambda x: (x["at"], x["id"]))]
