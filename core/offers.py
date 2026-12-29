"""What a shop's offers take off a basket, one engine for every place that sells: the till, LynkMarket and the pay pages. This is the
reference of ts/src/tillprice.ts (kinds: catalog/till.v1.json offers); contract/vectors/market.v1.json (offers) proves both agree.
Whole minor units, whole thousandths, whole basis points; the mix that saves the customer most always wins."""
import json, os
from itertools import permutations

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "till.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)["offers"]


def half(a, b, bottom):
    return (2 * a * b + bottom) // (2 * bottom)


def share(amount, weights):
    """An amount shared by weights: every part whole, together exactly the amount; the largest remainders take what is left."""
    all_ = sum(weights)
    if not all_: return [0 if i else amount for i in range(len(weights))]
    out = [amount * w // all_ for w in weights]; left = amount - sum(out)
    for i in sorted(range(len(weights)), key=lambda i: (-(amount * weights[i] % all_), i))[:left]: out[i] += 1
    return out


def is_open(o, ask):
    """Whether an offer counts now for this customer. ask: {at, day 1 to 7, minute of the day, customers, codes, used}."""
    return (o["from"] <= ask["at"] < o["to"] and (not o.get("days") or ask["day"] in o["days"]) and (o.get("from_min") is None or o["from_min"] <= ask["minute"] < o["to_min"])
            and (not o.get("customers") or o["customers"] == ask.get("customers")) and (not o.get("code") or o["code"] in ask.get("codes", ())) and (o.get("most") is None or ask.get("used", {}).get(o["id"], 0) < o["most"]))


def _in(o, l):
    return not l.get("no_offers") and not l.get("hand_bp") and ((o.get("skus") is None and o.get("groups") is None) or l["sku"] in (o.get("skus") or ()) or l["group"] in (o.get("groups") or ()))


def _one(o, L, free, off, hits, times=None):
    """One offer on what is still free; returns how often a group was made. Weighed goods take part only in a part off."""
    done = 0

    def gain(i, n): off[i] += n; hits[o["id"]] = hits.get(o["id"], 0) + n
    if o["kind"] in ("percent", "amount"):
        for i, l in enumerate(L):
            if not _in(o, l) or not free[i]: continue
            whole = half(free[i], l["unit"], 1000); cut = half(whole, o["bp"], 10000) if o["kind"] == "percent" else min(whole, half(free[i], o["off"], 1000))
            if cut > 0: gain(i, cut); free[i] = 0
        return 0
    if o["kind"] == "together":
        def dearest(mate, taken):
            at = -1
            for i, l in enumerate(L):
                ok = not l.get("no_offers") and not l.get("hand_bp") and l["sku"] in o["with"] if mate else _in(o, l)
                if ok and free[i] - (1000 if i == taken else 0) >= 1000 and (at < 0 or l["unit"] > L[at]["unit"]): at = i
            return at
        while times is None or done < times:
            a = dearest(False, -1); b = -1 if a < 0 else dearest(True, a)
            if b < 0: break
            x, y = L[a]["unit"], L[b]["unit"]; cut = x + y - o["price"]
            if cut <= 0: break
            q = share(cut, [x, y])[0]; gain(a, q); gain(b, cut - q); free[a] -= 1000; free[b] -= 1000; done += 1
        return done
    units = sorted(((-l["unit"], i) for i, l in enumerate(L) if _in(o, l) for _ in range(free[i] // 1000)))
    n = o["n"]
    for k in range(0, len(units) - n + 1, n):                         # dearest first: things of a like price stand together and the customer saves most
        if times is not None and done >= times: break
        g = units[k:k + n]; cut = sum(-p for p, _ in g) - o["price"] if o["kind"] == "n_for" else sum(-p for p, _ in g[o["pay"]:])
        if cut <= 0: continue
        for c, (_, i) in zip(share(cut, [-p for p, _ in g]), g): gain(i, c); free[i] -= 1000
        done += 1
    return done


def apply(lines, offers, ask):
    """{off by line, total off, what each offer took off}. lines: [{sku, qty (thousandths), unit, group, no_offers?}]."""
    open_ = [o for o in offers if is_open(o, ask)]; items = [o for o in open_ if o["kind"] != "spend"]
    best = {"off": [0] * len(lines), "hits": {}, "sum": 0, "order": [], "caps": {}, "did": {}}

    def run(order, caps=None):
        nonlocal best
        caps = caps or {}; free, off, hits, did = [l["qty"] for l in lines], [0] * len(lines), {}, {}
        for o in order: did[o["id"]] = _one(o, lines, free, off, hits, caps.get(o["id"]))
        if sum(off) <= best["sum"]: return False
        best = {"off": off, "hits": hits, "sum": sum(off), "order": order, "caps": caps, "did": did}; return True
    alone = []
    for o in items:
        off = [0] * len(lines); _one(o, lines, [l["qty"] for l in lines], off, {})
        if sum(off): alone.append((-sum(off), o["id"], o))
    alone = [x[2] for x in sorted(alone, key=lambda x: x[:2])]        # only what touches this basket, the best saving first
    if len(alone) <= RULES["tries_most"]:
        for order in permutations(alone): run(list(order))
    else:
        run(alone)
        for o in alone: run([o, *[x for x in alone if x is not o]])
    more = True
    while more:                                                       # a group offer may be better used fewer times
        more = False
        for o in best["order"]:
            n = best["did"].get(o["id"], 0)
            if n > 0 and run(best["order"], {**best["caps"], o["id"]: n - 1}): more = True; break
    after = [half(l["qty"], l["unit"], 1000) - best["off"][i] for i, l in enumerate(lines)]; base = [0 if l.get("no_offers") else a for l, a in zip(lines, after)]; may, top = sum(base), None
    for o in open_:                                                   # spend and save: the one that saves most, over everything that may have an offer
        if o["kind"] == "spend" and may >= o["least"]:
            cut = min(may, half(may, o["bp"], 10000) if o.get("bp") is not None else o["off"])
            if top is None or cut > top[1]: top = (o["id"], cut)
    extra = share(top[1], base) if top else [0] * len(lines); hits = dict(best["hits"])
    if top: hits[top[0]] = top[1]
    return {"off": [a + b for a, b in zip(best["off"], extra)], "sum": best["sum"] + (top[1] if top else 0), "offers": hits}
