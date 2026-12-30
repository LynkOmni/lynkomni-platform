"""LynkBooking's flights (section 8, blueprint 64.12): the arithmetic, on catalog/travel.v1.json. The reference for ts/src/flightlive.ts
(contract/vectors/travel.v1.json, written by tools/travel_vectors.py). Money is whole minor units of the supplier's currency; times are
UTC seconds, and a person's kind on a flight follows the local day it leaves. Nothing here keeps a date of birth or a name."""
import json
import math
import os
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "travel.v1.json"), encoding="utf-8") as _f:
    TRAVEL = json.load(_f)
FREE = {"all": 2, "fee": 1, "taxes": 0}


def whole(x): return isinstance(x, int) and not isinstance(x, bool) and x >= 0


def day_at(t, zone): return datetime.fromtimestamp(t, timezone.utc).astimezone(ZoneInfo(zone)).strftime("%Y-%m-%d")


def years(born, day):
    (y, m, d), (a, b, c) = (map(int, x.split("-")) for x in (born, day))
    return a - y - (1 if (b, c) < (m, d) else 0)


def age(born, day):
    n = years(born, day)
    return "infant" if n < TRAVEL["ages"]["infant_under"] else "child" if n < TRAVEL["ages"]["child_under"] else "adult"


def ages(offer, borns):
    """Each traveller's kind on each direction: [[slice 0, slice 1], ...]."""
    return [[age(b, day_at(s["legs"][0]["dep"], s["legs"][0]["from"]["zone"])) for s in offer["slices"]] for b in borns]


def off(offer, kinds):
    """What the airline's code takes off: never more than its own part of the fares, and nothing off the taxes."""
    x = offer.get("off"); return min(x["amount"], sum(s["fare"][a[i]]["base"] for a in kinds for i, s in enumerate(offer["slices"]))) if x else 0


def price(offer, kinds, bags, fee, adds=(), covers=()):
    """The whole price: every person, every tax, the bags asked for beyond those in the price, seats and extras, the cover, and LynkOmni's own fee."""
    lines = [{"what": "person", "who": w, "slice": i, "age": a[i], "amount": s["fare"][a[i]]["base"] + s["fare"][a[i]]["tax"]} for w, a in enumerate(kinds) for i, s in enumerate(offer["slices"])]
    more = max(0, bags - offer["bags"] * sum(1 for a in kinds if a[0] != "infant")) * offer["bag_price"] * len(offer["slices"])
    if more: lines.append({"what": "bags", "who": -1, "slice": -1, "age": None, "amount": more})
    lines += [{"what": "add", "who": x["who"], "slice": x["slice"], "age": None, "amount": x["amount"], "kind": x["kind"]} for x in adds if x["amount"]]
    fare, cover, less = sum(x["amount"] for x in lines), sum(x["amount"] for x in covers), off(offer, kinds)
    lines += [{"what": "cover", "who": -1, "slice": -1, "age": None, "amount": x["amount"], "kind": x["kind"]} for x in covers]
    if less: fare -= less; lines.append({"what": "off", "who": -1, "slice": -1, "age": None, "amount": -less})
    if fee: lines.append({"what": "fee", "who": -1, "slice": -1, "age": None, "amount": fee})
    return {"lines": lines, "fare": fare, "fee": fee, **({"cover": cover} if cover else {}), "total": fare + fee + cover, "currency": offer["currency"]}


def unused(order):
    """The fare less a code, the taxes and the bags of the directions not flown yet."""
    o, left = order["offer"], [i for i in range(len(order["offer"]["slices"])) if i not in order["flown"]]
    fare = sum(o["slices"][i]["fare"][a[i]]["base"] for a in order["ages"] for i in left)
    tax = sum(o["slices"][i]["fare"][a[i]]["tax"] for a in order["ages"] for i in left)
    bags = next((x["amount"] for x in order["price"]["lines"] if x["what"] == "bags"), 0) // len(o["slices"]) * len(left)
    less, n = off(o, order["ages"]), len(o["slices"])
    return max(0, fare - (less - less * len(order["flown"]) // n)), tax, bags


def cancelling(order, now):
    """What comes back when the traveller cancels now, line by line, and how it is split over what was paid. LynkOmni's own fee comes
    back only when the airline broke the trip or the free hours are not over."""
    T = order["offer"]["terms"]
    free = order["right"] or (not order["flown"] and now < order["made"] + T["free_s"])
    fare, tax, bags = unused(order)
    keep = not free and T["cancel"] == "taxes"
    cut = 0 if free or T["cancel"] != "fee" else min(fare + bags, T["cancel_fee"] * len(order["ages"]))
    adds = sum(x["amount"] for x in order.get("adds") or () if x["slice"] not in order["flown"]) if free else 0
    cover = sum(x["amount"] for x in order.get("covers") or ()) if not order["flown"] and now < order["made"] + TRAVEL["covers"]["free_s"] else 0
    lines = [x for x in ({"what": "fare", "amount": 0 if keep else fare}, {"what": "tax", "amount": tax}, {"what": "bags", "amount": 0 if keep else bags}, {"what": "adds", "amount": adds}, {"what": "cover", "amount": cover},
                         {"what": "fee", "amount": order["price"]["fee"] if free else 0}, {"what": "airline_fee", "amount": -cut}) if x["amount"]]
    back, had = sum(x["amount"] for x in lines), {h: sum(p["amount"] for p in order["paid"] if p["how"] == h) for h in ("card", "credit")}
    first = "credit" if T["back_order"] == "credit_first" else "card"
    a = min(back, had[first])
    return {"lines": lines, "back": back, "kept": sum(had.values()) - back, "card": a if first == "card" else back - a, "credit": a if first == "credit" else back - a, "free": free}


def flights(offer): return [(i, j, x) for i, s in enumerate(offer["slices"]) for j, x in enumerate(s["legs"])]


def cheaper(order, offer_now, now, fee):
    """The same flights cost less today: what changing would really save after everything the first booking keeps, or None. Only the very same
    flights, with at least the same bags and the same right to cancel."""
    same = lambda o: [(x["airline"], x["number"], x["dep"]) for _, _, x in flights(o)]
    old = order["offer"]
    if order["flown"] or offer_now["currency"] != old["currency"] or same(offer_now) != same(old) or offer_now["bags"] < old["bags"] or FREE[offer_now["terms"]["cancel"]] < FREE[old["terms"]["cancel"]]: return None
    p, c = price(offer_now, order["ages"], order["bags"], fee), cancelling(order, now)
    save = c["back"] - p["total"]
    return {"pay": p["total"], "back": c["back"], "saves": save} if save > 0 else None


def shares(total, n):
    """Whole parts that add up exactly; the first ones carry what is over."""
    each, odd = divmod(total, n)
    return [each + (1 if i < odd else 0) for i in range(n)]


def give_seats(groups, options):
    """Who may still choose which flight: groups are [(id, size)] in the order they asked, options [{id, seats}]. A group that travels together
    is never split, and nobody is offered a seat that is not there. Returns {id: option id or None}."""
    left, out = {o["id"]: o["seats"] for o in options}, {}
    for gid, size in groups:
        got = next((o["id"] for o in options if left[o["id"]] >= size), None)
        if got: left[got] -= size
        out[gid] = got
    return out


def fall_bp(before, now):
    """By how much an amount changed, in hundredths of a percent, half away from zero."""
    return 0 if not before else int(math.copysign(math.floor(abs(now - before) * 10000 / before + 0.5), now - before))
