"""A shop's own offers, codes and prices for larger numbers on LynkMarket in the cloud (LynkMarket options, piece 2), on
core/market_offers.py and the one offer engine core/offers.py.

- Only the owner or a manager makes or ends an offer, and sees first what it would have cost on the last 30 days' orders.
- An offer that began never changes: it is ended and a new one is made, so the price before stays true.
- A code that takes nothing off says why; a code is shown to nobody but the shop.
- Which offer an order had is kept with that order only; an event says how much came off, never who bought."""
import time

from core import market as M
from core import market_offers as O
from contract.tools.validate_contract import uuid7

ENDED = ("payment_failed", "refused", "cancelled", "lapsed", "failed")


def _now(n): return time.time() if n is None else n


class MarketOffers:
    def __init__(s, platform): s.p, s.all = platform, {}              # merchant -> [offer, ...], the newest last

    @property
    def k(s): return s.p.market

    def _items(s, m): return [x for x in s.k.listings.values() if x["merchant"] == m and M.shown(x)]

    def _role(s, role):
        if role not in ("owner", "manager"): raise ValueError("an owner or a manager makes offers")

    # ---- the shop
    def make(s, m, offer, role="owner", now=None):
        """Keeps an offer that starts now or later; returns its id. offer: {kind, from, to, skus?, groups?, ... code?, most?, once?}."""
        s._role(role); s.k._biz(m); t = _now(now); o = {k: v for k, v in offer.items() if v is not None and k != "id"}
        if o.get("code"): o["code"] = O.code_of(o["code"])
        no = O.problem(o, s._items(m))
        if no: raise ValueError(no)
        if o["to"] <= t: raise ValueError("days")
        o["from"] = max(o["from"], int(t)); mine = s.all.setdefault(m, [])
        if sum(x["to"] > t for x in mine) >= O.R["most_open"]: raise ValueError("full")
        if o.get("code") and any(x.get("code") == o["code"] and x["to"] > t for x in mine): raise ValueError("code_taken")
        o["id"] = uuid7(); mine.append(o); s.k._signal(m, "ShopOfferChanged", {"offer_id": o["id"], "change": "made", "kind": o["kind"], "with_code": bool(o.get("code")), "role": role}, t)
        return o["id"]

    def end(s, m, oid, role="owner", now=None):
        s._role(role); t = _now(now); o = next((x for x in s.all.get(m, []) if x["id"] == oid), None)
        if not o or o["to"] <= t: raise ValueError("not_now")
        if o["from"] >= t: s.all[m].remove(o)                         # it never began, so nobody ever saw its price
        else: o["to"] = int(t)
        s.k._signal(m, "ShopOfferChanged", {"offer_id": oid, "change": "ended", "kind": o["kind"], "with_code": bool(o.get("code")), "role": role}, t)

    def would_cost(s, m, offer, now=None):
        """An estimate on the orders of the last 30 days: {orders, touched, sales, off}."""
        t = _now(now); rows = []
        for o in s.k.orders.values():
            if o["merchant"] == m and o["placed_at"] and t - o["placed_at"] < O.R["estimate_days"] * O.DAY and o["step"] not in ENDED:
                rows.append([({"id": l["listing"], "category": l["category"], "price": l["price"]}, l["qty_milli"]) for l in o["lines"]])
        return O.estimate({**offer, "id": "x"}, rows)

    def set_steps(s, m, listing, steps, role="owner"):
        """Prices for larger numbers of one item, shown to everybody."""
        s._role(role); x = s.k.listings.get(listing)
        if not x or x["merchant"] != m: raise ValueError("unknown listing")
        no = O.steps_problem(x["price"], steps)
        if no: raise ValueError(no)
        x["steps"] = [dict(i) for i in steps]

    def desk(s, m, now=None):
        """The shop's offers with what each has done so far: orders and money off, never who."""
        t, out = _now(now), []
        for o in reversed(s.all.get(m, [])):
            ran = [x for x in s.k.orders.values() if o["id"] in x.get("offers", {}) and x["step"] not in ENDED]
            out.append({**o, "state": "later" if t < o["from"] else "on" if t < o["to"] else "over", "orders": len(ran), "off": sum(x["offers"][o["id"]] for x in ran)})
        return out

    # ---- the buyer
    def public(s, m, now=None):
        """What everybody may see: the offers without a code that count now."""
        t = _now(now); return [{k: v for k, v in o.items() if k not in ("most", "code")} for o in s.all.get(m, []) if not o.get("code") and o["from"] <= t < o["to"]]

    def page(s, now=None):
        """The offers page: every item whose price is truly lower than in the 30 days before, the largest part off first; no shop pays for its place."""
        t, out = _now(now), []
        for x in s.k.listings.values():
            if not M.shown(x) or not x.get("in_stock"): continue
            v = O.shown(x, s.all.get(x["merchant"], []), t)
            if v["before"]: out.append({"listing": x["id"], **v})
        return sorted(out, key=lambda v: (-v["off_bp"], v["listing"]))

    def shown(s, listing, now=None):
        x = s.k.listings[listing]; return O.shown(x, s.all.get(x["merchant"], []), _now(now))

    def _used(s, m): 
        out = {}
        for x in s.k.orders.values():
            if x["merchant"] == m and x["step"] not in ENDED:
                for i in x.get("offers", {}): out[i] = out.get(i, 0) + 1
        return out

    def price(s, m, raw, t, buyer=None, code=None, off_bps=0):
        """The lines of a quote: [(item at its price, quantity, what came off)], which offers did it and why a typed code did nothing. A regular
        order takes its discount or the offers, whichever is lower for the buyer, never both."""
        mine, used = s.all.get(m, []), s._used(m); had = [i for x in s.k.orders.values() if x["buyer"] == buyer and x["step"] not in ENDED for i in x.get("offers", {})] if buyer else []
        base = [({**x, "price": O.step_price(x["price"], x.get("steps"), q)}, q) for x, q in raw]; can = [o for o in mine if not (o.get("once") and o["id"] in had)]
        kind = O.code_of(code) if code else ""; why = O.code_answer(mine, kind, base, t, used, had) if kind else None
        r = O.off(base, can, t, (kind,) if kind else (), used)
        if off_bps:
            plain = [({**x, "price": M.regular_price(x["price"], off_bps)}, q) for x, q in raw]; worth = lambda ls: sum(M.half_up(x["price"] * q, 1000) for x, q in ls)
            if worth(plain) <= worth(base) - r["sum"]: return [(x, q, 0) for x, q in plain], {}, why
        return [(x, q, n) for (x, q), n in zip(base, r["off"])], r["offers"], why
