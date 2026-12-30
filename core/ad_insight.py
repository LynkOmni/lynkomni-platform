"""Understanding the results of adverts (LynkAds; build section 12): what is left after every cost, why one period differs from the one before,
and the way from seen to ordered. Python reference; ts/src/adinsight.ts must agree on contract/vectors/ad-insight.v1.json. Whole US cents;
nothing is guessed: an order without costs is counted and said, never taken as profit."""
from fractions import Fraction as Fr

from core.ad_results import FEW

COSTS = ("goods", "delivery", "fees", "tax")


def left(orders, spent):
    """orders: [{by: key of the advert, state, value, goods, delivery, fees, tax}], a cost that nobody knows yet is None. spent: {key: cents}.
    {key: [orders, sales, costs, left, unknown]}: left is sales less costs less what the advert itself cost; an order with an unknown cost adds
    its sale and the costs that are known, and counts in unknown. A returned order brings nothing, but its delivery and fees were still paid."""
    out = {k: [0, 0, 0, -c, 0] for k, c in spent.items()}
    for o in orders:
        r = out.get(o["by"])
        if r is None: continue
        kept = o["state"] == "confirmed"; names = COSTS if kept else ("delivery", "fees")
        costs = sum(o.get(n) or 0 for n in names); sale = (o.get("value") or 0) if kept else 0
        r[0] += kept; r[1] += sale; r[2] += costs; r[3] += sale - costs
        r[4] += any(o.get(n) is None for n in (("value", *names) if kept else names))
    return out


def best(rows):
    """The adverts by what is left, the most first; the one with the most sales is not always the first."""
    return sorted(rows, key=lambda k: (-rows[k][3], k))


def _round(x): return (2 * x.numerator + x.denominator) // (2 * x.denominator)


def why(was, now):
    """was and now: {platform: [spent, results]}. What changed the results: {"change", "money", "price", "top"}. money: more or less was spent, at
    the old price of a result; price: a result became cheaper or dearer. The two add up to the change. top: the platform that moved most, or "".
    A platform without a price before (nothing spent or nothing came) counts as money, because there is no older price to compare with."""
    money = Fr(0); change = 0; by = {}
    for p in sorted({*was, *now}):
        (s0, n0), (s1, n1) = was.get(p, [0, 0]), now.get(p, [0, 0]); d = n1 - n0; change += d; by[p] = d
        money += Fr((s1 - s0) * n0, s0) if s0 > 0 and n0 > 0 else d
    m = _round(money); top = max(sorted(by), key=lambda p: abs(by[p]), default="")
    return {"change": change, "money": m, "price": change - m, "top": top if top and by[top] else ""}


def says(w, results_before):
    """The sentences to show, the bigger reason first: [["money"|"price", signed results]]; [] when nearly nothing changed (under a twentieth)."""
    if abs(w["change"]) * 20 < max(1, results_before) and abs(w["money"]) * 20 < max(1, results_before): return []
    return sorted([[k, w[k]] for k in ("money", "price") if w[k]], key=lambda x: (-abs(x[1]), x[0]))


def path(rows):
    """rows: {platform: {"seen", "clicks"}} (None where the platform does not say) and orders. (seen, clicks, silent): the sums of those that do say,
    and the platforms that say nothing."""
    seen = sum(r["seen"] for r in rows.values() if r.get("seen") is not None); clicks = sum(r["clicks"] for r in rows.values() if r.get("clicks") is not None)
    return seen, clicks, sorted(p for p, r in rows.items() if r.get("seen") is None or r.get("clicks") is None)


def customers(orders):
    """Orders from ads by new customers and by those who bought here before: [new, before, not known], or None while one of the two groups has 1
    to 4 people, because so few could be guessed. orders: [{by, state, first}], first: True, False or None where the shop's records do not say."""
    n = [0, 0, 0]
    for o in orders:
        if o["by"] and o["state"] == "confirmed": n[2 if o.get("first") is None else 0 if o["first"] else 1] += 1
    return None if any(0 < x < FEW for x in n[:2]) else n


def of_ten_thousand(part, whole):
    """A share in hundredths of a percent, to the nearest; None without a whole."""
    return None if whole <= 0 else (20_000 * part + whole) // (2 * whole)
