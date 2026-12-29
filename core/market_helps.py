"""The smaller helps of LynkMarket (catalog/market.v1.json helps): words suggested while typing and what goes well together. The same
rules as ts/src/markethelps.ts; contract/vectors/market.v1.json (helps) proves both agree."""
from core import market as M
from core import market_offers as MO

H = M.MARKET["helps"]


def suggest(listings, typed, labels=None):
    """What a person may mean while typing: [{kind: category | item, id, text}, ...]. Only from what is on sale and in stock now."""
    asked = M.query_words(typed); n = sum(len(w) for w in asked)
    if not asked or (n < H["suggest_from_letters"] and not any(M.joined(w) for w in asked)): return []
    labels, on = labels or {}, [x for x in listings if M.shown(x) and x.get("in_stock")]
    fits = lambda text: M.score({"name": text, "shop": ""}, asked)
    cats = sorted(((-fits(labels[c]), c) for c in {x["category"] for x in on} if c in labels and fits(labels[c])))[:H["suggest_categories"]]
    out, had = [{"kind": "category", "id": c, "text": labels[c]} for _, c in cats], set()
    for _, _, i, text in sorted((-fits(t), -x["listed"], x["id"], t) for x in on for t in [x.get("title") or x["name"]] if fits(t)):
        key = " ".join(M.words(text))                                    # two shops with the same item: said once
        if key in had: continue
        had.add(key); out.append({"kind": "item", "id": i, "text": text})
        if len(out) == H["suggest_most"]: break
    return out


def goes_problem(listings, item, ids):
    """Why a shop may not say these go with an item, or None: unknown, same, most, not_these. `listings` are the shop's own."""
    own = {x["id"]: x for x in listings}; x = own.get(item)
    if not x or any(i not in own for i in ids): return "unknown"
    if len(ids) > H["goes_most"]: return "most"
    if len(set(ids)) != len(ids) or any(i == item or (x.get("group") and own[i].get("group") == x["group"]) for i in ids): return "same"
    return None if all(MO.takes_part(own[i]) for i in [item, *ids]) else "not_these"


def goes(listings, item):
    """What goes with an item and can be bought now, in the shop's order."""
    own = {x["id"]: x for x in listings}; x = own.get(item)
    return [i for i in (x or {}).get("goes", []) if i in own and own[i]["shop"] == x["shop"] and M.shown(own[i]) and own[i].get("in_stock")]
