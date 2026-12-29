"""Looking around by topic, help to choose and lists made together on LynkMarket (catalog/market.v1.json around). The same rules as
ts/src/marketaround.ts; contract/vectors/market.v1.json (around) proves both agree."""
from core import market as M

R = M.MARKET["around"]
TOPICS = {t["id"]: t for t in R["topics"]}


def _on_sale(listings): return [x for x in listings if M.shown(x) and x["in_stock"]]


def _one_each(items):
    """An item in several sizes counts once, at its lowest price."""
    best = {}
    for x in items:
        k = x.get("group") or x["id"]
        if k not in best or (x["price"], x["id"]) < (best[k]["price"], best[k]["id"]): best[k] = x
    return list(best.values())


def topic(listings, id_):
    """The items of a topic: a turn for each category, in each the best rated first, then the newest."""
    rows = {c: sorted((x for x in _one_each(_on_sale(listings)) if x["category"] == c), key=lambda x: (-(M.stars_tenths(x) or 0), -x["listed"], x["id"])) for c in TOPICS[id_]["categories"]}
    out, turn = [], 0
    while any(len(r) > turn for r in rows.values()):
        out += [r[turn]["id"] for r in rows.values() if len(r) > turn]; turn += 1
    return out[:R["topic_most"]] if len(out) >= R["topic_least"] else []


def bands(items):
    """Three price ranges with as many items in each as can be: [{from, to}] with to None for the last; [] with too few items or one price."""
    p = sorted(x["price"] for x in _one_each(items)); n = len(p)
    if n < R["guide_least"] or p[0] == p[-1]: return []
    cuts = sorted({p[(n - 1) // 3], p[2 * (n - 1) // 3]} - {p[-1]}); low, out = p[0], []
    for c in cuts: out.append({"from": low, "to": c}); low = c + 1
    return out + [{"from": low, "to": None}] if out else []


def guide(listings, category, currency, band=None, way=None):
    """{bands, ways, n, picks: [{id, why}]}: the lowest price, the best price for its size and the best rated of what fits, one item for each reason."""
    here = [x for x in _on_sale(listings) if x["category"] == category and x["currency"] == currency]; b = bands(here)
    if not b: return None
    ways = [w for w in M.MARKET["ways"] if any(w in M.ways_of(x) for x in here)]; r = b[band] if band is not None and 0 <= band < len(b) else None
    fit = _one_each([x for x in here if (r is None or r["from"] <= x["price"] and (r["to"] is None or x["price"] <= r["to"])) and (way is None or way in M.ways_of(x))])
    picks = {}
    def take(rows, key, why):
        if rows: picks.setdefault(min(rows, key=lambda x: (key(x), x["price"], x["id"]))["id"], []).append(why)
    if len(fit) > 1: take(fit, lambda x: x["price"], "price")
    units = [(x, M.unit_price(x)) for x in fit]; pers = [u["per"] for _, u in units if u]
    if pers:
        per = max(sorted(set(pers)), key=pers.count); rows = {x["id"]: u["amount"] for x, u in units if u and u["per"] == per}
        if len(rows) > 1: take([x for x in fit if x["id"] in rows], lambda x: rows[x["id"]], "unit")
    rated = [x for x in fit if M.stars_tenths(x) is not None]
    if len(rated) > 1: take(rated, lambda x: -M.stars_tenths(x), "stars")
    if len(fit) == 1: picks[fit[0]["id"]] = []
    return {"bands": b, "ways": ways, "n": len(fit), "picks": [{"id": i, "why": w} for i, w in picks.items()]}


def add_problem(lst, person, listing_ok, listing):
    """Why this person may not add to a list they have the link of, or None: closed, unknown, twice, full."""
    if not lst["adds"]: return "closed"
    if not listing_ok: return "unknown"
    if listing in lst["items"]: return "twice"
    mine = sum(x["by"] == person for x in lst["more"].values())
    return "full" if len(lst["items"]) >= M.MARKET["lists"]["most_items"] or mine >= R["added_most"] else None
