"""A shop's offers and codes on LynkMarket, prices for larger numbers and the price before (catalog/market.v1.json offers). What comes
off is the one offer engine's answer (core/offers.py). The same rules as ts/src/marketoffers.ts; contract/vectors/market.v1.json."""
import re

from core import market as M
from core import offers as E

R = M.MARKET["offers"]
DAY = 86400
_CODE = re.compile(r"^[A-Z0-9]{%d,%d}$" % (R["code"]["least"], R["code"]["longest"]))


def code_of(text):
    """A code as it is kept: capitals, nothing between the letters."""
    return re.sub(r"[\s-]", "", str(text or "")).upper()


def problem(o, items):
    """Why this offer cannot be kept, or None: kind, days, percent, amount, group, price, code, items, no_saving. items: the shop's listings."""
    n, w = o.get("n"), M.whole
    if o.get("kind") not in E.RULES["kinds"]: return "kind"
    if not (w(o.get("from")) and w(o.get("to")) and 0 < o["to"] - o["from"] <= R["longest_days"] * DAY): return "days"
    if o.get("code") and not _CODE.match(o["code"]): return "code"
    if o.get("most") is not None and (not w(o["most"]) or not o["most"]): return "most"
    bp_ok = w(o.get("bp")) and R["percent_least_bp"] <= o["bp"] <= R["percent_most_bp"] if o.get("bp") is not None else False
    if o["kind"] == "spend":
        if not w(o.get("least")) or not o["least"]: return "amount"
        return None if bp_ok or (o.get("bp") is None and w(o.get("off")) and 0 < o["off"] < o["least"]) else "percent" if o.get("bp") is not None else "amount"
    mine = [x for x in items if takes_part(x) and in_offer(o, x)]
    if not mine: return "items"
    low = min(x["price"] for x in mine)
    if o["kind"] == "percent": return None if bp_ok else "percent"
    if o["kind"] == "amount": return None if w(o.get("off")) and 0 < o["off"] < low else "amount"
    if o["kind"] == "together":
        mate = [x["price"] for x in items if takes_part(x) and x["id"] in (o.get("with") or ())]
        if not mate: return "items"
        return "price" if not w(o.get("price")) or not o["price"] else None if o["price"] < low + min(mate) else "no_saving"
    if not w(n) or not 2 <= n <= R["group_most"]: return "group"
    if o["kind"] == "n_pay": return None if w(o.get("pay")) and 1 <= o["pay"] < n else "group"
    return "price" if not w(o.get("price")) or not o["price"] else None if o["price"] < n * low else "no_saving"


def takes_part(x):
    """Alcohol and pharmacy items have rules of their own and are never in an offer."""
    return not M.MARKET["categories"].get(x["category"], {}).get("rules")


def in_offer(o, x):
    return (o.get("skus") is None and o.get("groups") is None) or x["id"] in (o.get("skus") or ()) or x["category"] in (o.get("groups") or ())


def step_price(price, steps, qty_milli):
    """The price of one when this many are bought: the furthest step reached."""
    for s in steps or ():
        if qty_milli >= s["from"] * 1000: price = s["price"]
    return price


def steps_problem(price, steps):
    """number, price or None: at most five steps, each for more pieces and a lower price than the one before."""
    n, p = 1, price
    if len(steps) > R["steps_most"]: return "number"
    for s in steps:
        if not M.whole(s.get("from")) or s["from"] <= n: return "number"
        if not M.whole(s.get("price")) or not 0 < s["price"] < p: return "price"
        n, p = s["from"], s["price"]
    return None


def lines_for(lines):
    """The engine's lines from [(listing, qty_milli)]."""
    return [{"sku": x["id"], "group": x["category"], "unit": x["price"], "qty": q, "no_offers": not takes_part(x)} for x, q in lines]


def _ask(now, codes=(), used=None): return {"at": now, "day": 1, "minute": 0, "codes": codes, "used": used or {}}


def off(lines, offers, now, codes=(), used=None):
    """What comes off each line of [(listing, qty_milli)] now, in the best mix: {off: [...], sum, offers: {id: amount}}. An offer the buyer may
    use once and has used is left out by the caller (services/market.py)."""
    return E.apply(lines_for(lines), offers, _ask(now, codes, used))


def code_answer(offers, code, lines, now, used=None, before=()):
    """Why a typed code takes nothing off, or None when it counts. before: ids of offers this buyer used already."""
    o = next((x for x in offers if x.get("code") == code_of(code)), None)
    if not o: return "unknown"
    if now < o["from"]: return "not_yet"
    if now >= o["to"]: return "over"
    if o.get("most") is not None and (used or {}).get(o["id"], 0) >= o["most"]: return "used_up"
    if o.get("once") and o["id"] in before: return "used_before"
    if o["kind"] == "spend": return None if E.apply(lines_for(lines), [o], _ask(now, (o["code"],)))["sum"] else "spend_more"
    return None if E.apply(lines_for(lines), [o], _ask(now, (o["code"],)))["sum"] else "not_these"


def one_price(x, offers, now, price=None):
    """The price of one piece now with the best offer that needs no code and no second piece: {price, offer}."""
    price = x["price"] if price is None else price; best = {"price": price, "offer": None}
    if not takes_part(x): return best
    for o in offers:
        if o["kind"] not in ("percent", "amount") or o.get("code") or not o["from"] <= now < o["to"] or not in_offer(o, x): continue
        p = price - (E.half(price, o["bp"], 10000) if o["kind"] == "percent" else min(price, o["off"]))
        if p < best["price"]: best = {"price": p, "offer": o["id"]}
    return best


def before(x, offers, since):
    """The lowest price anybody could pay for one piece in the 30 days before `since`, offers of that time included. x["prices"]: [[day it
    ended, price], ...], oldest first."""
    start, past = max(since - R["before_days"] * DAY, x["listed"]), x.get("prices") or []
    if start >= since: return None                                    # it was not on sale before: there is no price before

    def at(t): return next((p for ended, p in past if t < ended), x["price"])
    times = {start, *(e for e, _ in past if start < e < since), *(t for o in offers for t in (o["from"], o["to"]) if start < t < since)}
    return min(one_price(x, offers, t, at(t))["price"] for t in times)


def shown(x, offers, now):
    """What stands beside an item: {price, before, off_bp}. `before` only when buyers really paid more in the 30 days before the offer."""
    one = one_price(x, offers, now)
    if not one["offer"]: return {"price": one["price"], "before": None, "off_bp": 0}
    was = before(x, offers, next(o["from"] for o in offers if o["id"] == one["offer"]))
    if was is None or was <= one["price"]: return {"price": one["price"], "before": None, "off_bp": 0}
    return {"price": one["price"], "before": was, "off_bp": (was - one["price"]) * 10000 // was}


def estimate(o, orders):
    """What the offer would have taken off on past orders [[(listing, qty_milli), ...], ...]: {orders, touched, sales, off}. An estimate, never
    a promise; the code and the days are left aside."""
    plain = {k: v for k, v in o.items() if k not in ("code", "most", "once")}; plain.update({"from": 0, "to": 1}); out = {"orders": len(orders), "touched": 0, "sales": 0, "off": 0}
    for lines in orders:
        less = E.apply(lines_for(lines), [plain], _ask(0))["sum"]; out["sales"] += sum(M.half_up(x["price"] * q, 1000) for x, q in lines); out["touched"] += bool(less); out["off"] += less
    return out
