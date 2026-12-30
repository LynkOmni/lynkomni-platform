"""LynkSaver for a business's own customers (SAVER everywhere, parts 4, 7, 8, 10, 10b and 11): the Python side of ts/src/savertool.ts, on the
one sum of core/saver.py. A seller's rule lowers its own price when a buyer takes several things; never below the seller's lowest price or
its cost with LynkOmni's share included, never on goods the law or the never-list shuts out, never two rules together. The share is worked
out here for the seller, never added to the buyer's price. Whole minor units only. contract/vectors/saver-tool.v1.json proves that both
sides give the same figures."""
from datetime import date

from core import saver, saver_areas

TOOL, CUT, U = saver.REGISTER["tool"], saver.REGISTER["cut"], saver.U
NEVER = frozenset(saver_areas.NEVER_GOODS)
FIELDS = ("id", "name", "area", "by", "steps", "least", "guard", "margin", "only", "not", "from", "to", "branches", "ceil_day", "ceil_month")


def start(area, id_, name):
    """A rule with the area's example steps; the seller changes it."""
    return {"id": id_, "name": name, "area": area, "by": "item", "steps": [list(x) for x in saver_areas.areas()[area]["steps"]], "least": saver.LEAST, "guard": True, "margin": 0,
            "only": [], "not": [], "from": "", "to": "", "branches": [], "ceil_day": 0, "ceil_month": 0}


def _days(a, b): return (date.fromisoformat(b) - date.fromisoformat(a)).days


def is_open(area, country, practice=False):
    """May this area be used here for real customers? The lawyer's list decides; practice may try it anywhere."""
    a = saver_areas.areas().get(area)
    return bool(a and a["state"] == "tool") and (practice or area in saver_areas.REGISTER["law_checked"].get(country, ()))


def problems(rule, tier, others):
    """Why a rule cannot be kept; empty when it is fine. `others` is how many other rules the seller has."""
    out, T = saver.problems(rule["steps"], rule["least"]), TOOL["tiers"][tier]
    if saver_areas.areas().get(rule["area"], {}).get("state") != "tool": out.append("no_such_area")
    if not str(rule["name"]).strip(): out.append("no_name")
    if len(rule["steps"]) > TOOL["most_steps"]: out.append("too_many_steps")
    if T["rules"] is not None and others >= T["rules"]: out.append("plan_rules")
    if rule["branches"] and not T["branches"]: out.append("plan_branches")
    if rule["from"] and rule["to"] and rule["to"] < rule["from"]: out.append("dates_turned")
    if any(isinstance(rule[k], bool) or not isinstance(rule[k], int) or rule[k] < 0 for k in ("ceil_day", "ceil_month", "margin")) or rule["margin"] >= U: out.append("not_whole")
    elif rule["ceil_day"] and rule["ceil_month"] and rule["ceil_month"] < rule["ceil_day"]: out.append("ceilings_turned")
    return out


def full_rate(area, tier): return CUT["rates_bps"][saver_areas.areas()[area]["group"]][tier]


def rate(area, tier, first, day):
    """The share's rate on a day: nothing for the first 30 days of a seller."""
    return 0 if not first or _days(first, day) < CUT["free_days"] else full_rate(area, tier)


def cut_of(p, bps, ceiling, before=None):
    """LynkOmni's share of a sale: on what was really paid for the counted things without the dearest one, rounded down, never above the
    ceiling; nothing without a saving or without a known ceiling; after a return it stays or goes down."""
    if not bps or ceiling is None or p["by_saver"] <= 0: return 0
    c = min(p["beyond_dearest"] * bps // U, ceiling)
    return c if before is None else min(c, before)


def _up(a, b): return -(-a // b)


def _things(rule, lines, bps):
    """The things a rule counts: the same item, or the same group, is one thing."""
    items, of, at, deal = [], [], {}, []
    for l in lines:
        own = not l.get("partner") and l.get("goods") not in NEVER
        key = l.get("group") or l["id"] if rule["by"] == "group" else l["id"]
        counts = own and l["price"] > 0 and (not rule["only"] or key in rule["only"]) and key not in rule["not"]
        floor = max(l.get("min") or 0, _up(l["cost"] * U, U - rule["margin"]) if rule["guard"] and l.get("cost") is not None else 0)
        low = min(l["price"], _up(floor * U, U - bps)); k = ("1", key) if counts else ("0", len(items))
        if k not in at:
            at[k] = len(items); of.append(at[k]); items.append({"id": key, "price": l["price"], "counts": counts, "min": low}); deal.append(l["price"] * l.get("deal", 0))
        else:
            i = at[k]; of.append(i); items[i]["price"] += l["price"]; items[i]["min"] += low; deal[i] += l["price"] * l.get("deal", 0)
    for i, x in enumerate(items):
        if deal[i]: x["deal"] = _up(deal[i], x["price"])
    return items, of


def price_with(rule, lines, tier, coin=1):
    """A basket under one rule, whatever its dates: the sum, and what each line comes to. The full rate counts, so the lowest price holds after the free days too."""
    items, of = _things(rule, lines, full_rate(rule["area"], tier)); p = saver.price(items, rule["steps"], rule["least"], (), coin); out = [0] * len(lines)
    for i, x in enumerate(items):
        run = done = 0
        for j in (j for j in range(len(lines)) if of[j] == i):
            run += lines[j]["price"]; now = p["lines"][i] * run // x["price"] if x["price"] else 0; out[j] = now - done; done = now
    return p, out


def turn(trial, day):
    """Whose day it is while two discounts are compared: "a", "b", or "" when nothing is compared (ts/src/savertool.ts stTurn)."""
    if not trial or day < trial["from"]: return ""
    n = (date.fromisoformat(day) - date.fromisoformat(trial["from"])).days
    return "" if n >= trial["days"] else "b" if n % 2 else "a"


def quote(rules, lines, *, day, tier, country, branch="", practice=False, first="", ceiling=None, coin=1, given=lambda rule, day: (0, 0)):
    """The basket's price under the best rule that may be used, never two together, and why the others were not used. rules carry `on`.
    `given` tells what a rule gave away that day and that month."""
    own = saver.price([{"id": l["id"], "price": l["price"], "deal": l.get("deal", 0), "counts": False} for l in lines], [], coin=coin); why, best, nxt = [], None, None
    for r in rules:
        def no(reason): why.append({"rule": r["id"], "reason": reason})
        if not r.get("on"): no("not_on"); continue
        if not is_open(r["area"], country, practice): no("law"); continue
        if r["from"] and day < r["from"] or r["to"] and day > r["to"]: no("dates"); continue
        if r["branches"] and branch not in r["branches"]: no("branch"); continue
        p, out = price_with(r, lines, tier, coin)
        if p["next"] and (nxt is None or p["next"]["more"] < nxt["more"]): nxt = p["next"]
        if p["count"] < r["steps"][0][0]: no("first_step"); continue
        if p["pay"] >= own["pay"]: no("bigger_deal" if any(l.get("deal") for l in lines) else "lowest_price"); continue
        d, m = given(r["id"], day); more = p["normal"] - p["pay"]
        if r["ceil_day"] and d + more > r["ceil_day"]: no("ceiling_day"); continue
        if r["ceil_month"] and m + more > r["ceil_month"]: no("ceiling_month"); continue
        if best is None or p["pay"] < best[1]["pay"]: best = (r, p, out)
    p = best[1] if best else own; bps = rate(best[0]["area"], tier, first, day) if best else 0
    return {"rule": best[0]["id"] if best else None, "pay": p["pay"], "normal": p["normal"], "saved": p["normal"] - p["pay"], "percent": (p["normal"] - p["pay"]) * 100 // p["normal"] if p["normal"] else 0,
            "count": p["count"] if best else 0, "rate": bps, "cut": cut_of(p, bps, ceiling) if best else 0, "lines": best[2] if best else own["lines"], "why": why, "next": p["next"] if best else nxt}
