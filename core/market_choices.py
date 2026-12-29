"""Sizes, colours and other choices of one item (catalog/market.v1.json choices). Each choice is a listing of its own that carries
`group` (the same for all of them), `title` (the item's name without the choice) and `pick` ({kind: value}). The TypeScript port is
ts/src/marketchoice.ts and contract/vectors/market.v1.json (choices) proves both agree (`python3 tools/market_vectors.py`)."""
import re

from core.market import MARKET, half_up, shown, whole

C = MARKET["choices"]
_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def _low(v): return " ".join(str(v or "").split()).lower()


def problem(kinds, picks):
    """Why a table of choices cannot be saved: {why, row}, or None. picks: [{kind: value}], one for each row."""
    if not 1 <= len(kinds) <= C["most_kinds"] or len(set(kinds)) != len(kinds) or any(k not in C["kinds"] for k in kinds): return {"why": "kinds", "row": None}
    if not 1 <= len(picks) <= C["most_rows"]: return {"why": "rows", "row": None}
    seen = set()
    for i, p in enumerate(picks):
        v = [_low(p.get(k)) for k in kinds]
        if any(not x or len(x) > C["value_longest"] for x in v): return {"why": "value", "row": i}
        if tuple(v) in seen: return {"why": "twice", "row": i}
        seen.add(tuple(v))
    return None


def in_order(values):
    """Sizes from small to large, numbers from low to high; anything else as the shop wrote it."""
    low = [_low(v) for v in values]
    if all(v in C["sizes"] for v in low): return [v for _, v in sorted(zip(low, values), key=lambda x: C["sizes"].index(x[0]))]
    if all(_NUMBER.match(v) for v in low):
        def key(i):
            a, _, b = _NUMBER.match(low[i]).group().replace(",", ".").partition(".")
            return int(a), int((b + "000000")[:6]), i
        return [values[i] for i in sorted(range(len(values)), key=key)]
    return list(values)


def rows(group, here):
    """What a buyer may choose from `here`: for each kind its values in order, each with the listing it opens and its state: here, ok,
    other (opens with another of the other choices, because this pair is not made) or out (of stock)."""
    live, out = [x for x in group if shown(x)], []
    for kind in here["pick"]:
        values = []
        for x in live:
            if _low(x["pick"].get(kind)) not in [_low(v) for v in values]: values.append(x["pick"][kind])
        row = []
        for v in in_order(values):
            same = lambda x: sum(_low(x["pick"].get(k)) == _low(here["pick"][k]) for k in here["pick"] if k != kind)
            best = sorted((x for x in live if _low(x["pick"].get(kind)) == _low(v)), key=lambda x: (-same(x), not x["in_stock"], x["price"], x["id"]))[0]
            state = "here" if best["id"] == here["id"] else "out" if not best["in_stock"] else "ok" if same(best) == len(here["pick"]) - 1 else "other"
            row.append({"value": v, "listing": best["id"], "state": state})
        out.append({"kind": kind, "values": row})
    return out


def card(group):
    """What a card says of an item with choices: {n, low, high} over what can be bought now, or over all when nothing can."""
    live = [x for x in group if shown(x)]; can = [x for x in live if x["in_stock"]] or live
    return {"n": len(live), "low": min(x["price"] for x in can), "high": max(x["price"] for x in can)}


def chart_problem(chart, sizes):
    """Why a size chart cannot be saved, or None. chart: {measures: [..], rows: {size: [mm, ..]}}."""
    m = chart.get("measures") or []
    if not 1 <= len(m) <= C["most_measures"] or len(set(m)) != len(m) or any(x not in C["measures"] for x in m): return "measures"
    low = {_low(s) for s in sizes}
    for size, mm in (chart.get("rows") or {}).items():
        if _low(size) not in low: return "size"
        if len(mm) != len(m) or any(not whole(n) or not 0 < n <= C["measure_most_mm"] for n in mm): return "number"
    return None if chart.get("rows") else "number"


def measured(mm, unit):
    """A measure in tenths of a centimetre or of an inch."""
    return mm if unit == "cm" else half_up(mm * 100, 254)


def fit(counts):
    """How an item fits, from what people who received it said: small, right or large; None while too few said it or they disagree."""
    n = sum(counts.get(f, 0) for f in C["fits"])
    if n < C["least_fit"]: return None
    if counts.get("right", 0) * 100 >= C["fit_right_pct"] * n: return "right"
    a, b = counts.get("small", 0), counts.get("large", 0)
    return "small" if a > b else "large" if b > a else None


def exchange_problem(old, paid, new, qty_milli, free):
    """Why one choice cannot be exchanged for another, or None. `paid`: the price of the old one on the order; `free`: how many of the
    new one are left, None where the shop does not count."""
    if not old.get("group") or new.get("group") != old["group"] or new["id"] == old["id"] or not shown(new): return "other_item"
    if new["price"] > paid: return "dearer"
    if not new["in_stock"] or (free is not None and free < qty_milli): return "out_of_stock"
    return None
