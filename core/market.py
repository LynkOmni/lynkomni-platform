"""LynkMarket for buyers (MARKETPLACE UPDATE, blueprint 104 and 104.7; section 7 row 104.6). The rules live only in
catalog/market.v1.json: the categories, finding, comparing, how an order is received and what that costs. The TypeScript port is
ts/src/market.ts and contract/vectors/market.v1.json proves both agree (`python3 tools/market_vectors.py`).

A listing: {id (LOLST-), shop, name, text, category, price (whole minor units), currency, live, in_stock, listed (seconds)} and, where
the seller gave them, {ways, unit: {qty_milli, per}, condition, stars_sum, reviews, metres}. Nothing else about a listing is read: a
seller who pays is never ordered higher here."""
import json
import os
import re
import unicodedata
from datetime import date

from core.outlinks import classify

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "market.v1.json"), encoding="utf-8") as f:
    MARKET = json.load(f)
DAY = 86400
FIND = MARKET["find"]


def half_up(top, bottom):
    """Whole-number division rounded half up (amounts are never negative)."""
    return (2 * top + bottom) // (2 * bottom)


def whole(n):
    return isinstance(n, int) and not isinstance(n, bool) and n >= 0


# ---- categories ----------------------------------------------------------------------------------------------------------------
def open_categories(group=None):
    """The categories a shop may list in now, in the register's order; one with its own rules (core/market_rules.py) is shown only from a shop that may sell it."""
    return [c for c, r in MARKET["categories"].items() if group in (None, r["group"])]


def ways_of(listing):
    """How this item can be received: what the seller offers, never more than its category's kind allows."""
    c = MARKET["categories"].get(listing["category"])
    if not c or c.get("rules") and not listing.get("open"):        # alcohol and pharmacy items: only while the law and the licence stand
        return []
    allowed = MARKET["kinds"][c["kind"]]
    return [w for w in allowed if w in (listing.get("ways") or allowed)]


def shown(listing):
    """Only a live listing in an open category, with a whole price and at least one way to receive it, is ever shown."""
    return bool(listing.get("live") and whole(listing.get("price")) and ways_of(listing))


# ---- finding -------------------------------------------------------------------------------------------------------------------
def words(text):
    """The words of a text, for matching: small letters, no accents, split at anything that is not a letter, a mark or a digit."""
    out, word = [], ""
    for ch in unicodedata.normalize("NFKD", text or "").lower():
        if "\u0300" <= ch <= "\u036f":
            continue
        if unicodedata.category(ch)[0] in "LMN":
            word += ch
        elif word:
            out.append(word); word = ""
    return out + ([word] if word else [])


def joined(word):
    """True for scripts written without spaces (Thai, Lao, Khmer, Burmese, Chinese, Japanese): a match may start inside a run."""
    return any("\u0e00" <= c <= "\u0eff" or "\u1000" <= c <= "\u109f" or "\u1780" <= c <= "\u17ff" or "\u3040" <= c <= "\u30ff" or "\u3400" <= c <= "\u9fff" for c in word)


def query_words(query):
    return words((query or "")[:FIND["longest_query"]])[:FIND["most_words"]]


def score(listing, asked, label=""):
    """How well a listing matches every word asked, or 0 when one is missing. `label` is its category in the reader's language."""
    name, other, total = words(listing["name"]), words(listing.get("text", "")) + words(label) + words(listing["shop"]), 0
    for q in asked:
        if q in name:
            total += FIND["score"]["name_whole"]
        elif any(w.startswith(q) or (joined(q) and q in w) for w in name):
            total += FIND["score"]["name_start"]
        elif any(w.startswith(q) or (joined(q) and q in w) for w in other):
            total += FIND["score"]["other_start"]
        else:
            return 0
    return total


def stars_tenths(listing):
    """The rating in tenths of a star, or None below the least number of reviews (a rating is never made up)."""
    n = listing.get("reviews") or 0
    return half_up(10 * listing["stars_sum"], n) if n >= FIND["rating_from_reviews"] else None


def product_code(text):
    """A product's own number (the one under its barcode: GTIN, 8, 12, 13 or 14 digits) as 14 digits, or None when it is not one."""
    n = "".join(c for c in unicodedata.normalize("NFKC", str(text or "")) if c not in " -")
    if len(n) not in MARKET["picture"]["code_digits"] or not n.isdecimal():
        return None
    n = "".join(str(unicodedata.decimal(c)) for c in n)
    return n.zfill(14) if sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(reversed(n))) % 10 == 0 and int(n) else None


def find(listings, query="", filters=None, sort="best", labels=None):
    """{ids, other_currency}: the listings that match every word and every filter, in order. A price filter is in one currency; what
    is priced in another is left out and counted, never converted by guess. Filters: group, category, way, currency, price_from,
    price_to, in_stock, condition, stars_from (tenths), metres_to."""
    f, asked, kept, other, code = filters or {}, query_words(query), [], 0, product_code(query)          # a product's number finds only that product
    if (query or "").strip() and not asked:
        return {"ids": [], "other_currency": 0}
    for x in listings:
        if not shown(x):
            continue
        s = int(product_code(x.get("code")) == code) if code else score(x, asked, (labels or {}).get(x["category"], "")) if asked else 0
        stars, metres = stars_tenths(x), x.get("metres")
        if (asked and not s) or (f.get("group") and MARKET["categories"][x["category"]]["group"] != f["group"]) \
                or (f.get("category") and x["category"] != f["category"]) or (f.get("way") and f["way"] not in ways_of(x)) \
                or (f.get("in_stock") and not x.get("in_stock")) or (f.get("condition") and x.get("condition") != f["condition"]) \
                or (f.get("stars_from") is not None and (stars is None or stars < f["stars_from"])) \
                or (f.get("metres_to") is not None and (metres is None or metres > f["metres_to"])):
            continue
        if f.get("price_from") is not None or f.get("price_to") is not None:
            if x["currency"] != f.get("currency"):
                other += 1
                continue
            if x["price"] < (f.get("price_from") or 0) or (f.get("price_to") is not None and x["price"] > f["price_to"]):
                continue
        kept.append((x, s, stars, metres))
    money = lambda x: (x["currency"] != f.get("currency"), x["currency"])          # the person's own currency first, the others apart
    keys = {"best": lambda k: (-k[1], -k[0]["listed"], k[0]["id"]),
            "newest": lambda k: (-k[0]["listed"], k[0]["id"]),
            "price_low": lambda k: (*money(k[0]), k[0]["price"], k[0]["id"]),
            "price_high": lambda k: (*money(k[0]), -k[0]["price"], k[0]["id"]),
            "nearest": lambda k: (k[3] is None, k[3] or 0, k[0]["id"]),
            "rating": lambda k: (k[2] is None, -(k[2] or 0), -(k[0].get("reviews") or 0), k[0]["id"])}
    kept.sort(key=keys[sort if sort in keys else "best"])
    ids, had = [], set()                                       # an item with choices stands once, as its best match (core/market_choices.py)
    for x, *_ in kept:
        if x.get("group"):
            if x["group"] in had: continue
            had.add(x["group"])
        ids.append(x["id"])
    return {"ids": ids, "other_currency": other}


def counts(listings):
    """How many items each open category has now (only categories with something in them are offered as a choice)."""
    out = {}
    for c in open_categories():
        n = len({x.get("group") or x["id"] for x in listings if x["category"] == c and shown(x)})
        if n:
            out[c] = n
    return out


def public_page(n):
    """A category or local page joins search engines only from this many live listings."""
    return n >= MARKET["public_page_from"]


# ---- comparing -----------------------------------------------------------------------------------------------------------------
def unit_price(listing):
    """{amount, per}: the price of one kilogram, litre, metre or piece, or None when the seller gave no size."""
    u = listing.get("unit")
    if not u or u.get("per") not in MARKET["compare"]["units"] or not whole(u.get("qty_milli")) or not u["qty_milli"]:
        return None
    return {"amount": half_up(listing["price"] * 1000, u["qty_milli"]), "per": u["per"]}


def compare(items):
    """None unless two to four different listings are given, otherwise a row for each with what is best among those that can be
    compared: a price only with the same currency, a unit price only with the same currency and unit, a rating only with enough reviews."""
    if not MARKET["compare"]["least"] <= len(items) <= MARKET["compare"]["most"] or len({x["id"] for x in items}) != len(items) or not all(map(shown, items)):
        return None
    units, stars = [unit_price(x) for x in items], [stars_tenths(x) for x in items]
    one_money = len({x["currency"] for x in items}) == 1
    one_unit = one_money and all(units) and len({u["per"] for u in units}) == 1
    rated = [s for s in stars if s is not None]
    return [{"id": x["id"], "price": x["price"], "currency": x["currency"], "unit": units[i], "stars": stars[i], "ways": ways_of(x),
             "best_price": one_money and x["price"] == min(y["price"] for y in items),
             "best_unit": bool(one_unit and units[i]["amount"] == min(u["amount"] for u in units)),
             "best_stars": len(rated) > 1 and stars[i] == max(rated)} for i, x in enumerate(items)]


# ---- receiving an order --------------------------------------------------------------------------------------------------------
def basket_ways(items):
    """{ways, split}: the ways every item of one shop's basket shares. When none is shared, `split` is True: the basket is received
    in more than one part and each part shows its own ways."""
    each = [ways_of(x) for x in items]
    order = list(MARKET["ways"])
    shared = [w for w in order if each and all(w in e for e in each)]
    return {"ways": shared, "split": bool(each) and not shared}


def own_fee(rule, goods, metres=None, area=None):
    """{fee} for the seller's own delivery (its riders or its courier), or {why}: too_far, no_place, not_there. Whole minor units; a
    distance is charged by each started kilometre."""
    if rule.get("rule") not in MARKET["delivery"]["rules"]:
        return {"why": "not_offered"}
    if rule["rule"] == "distance":
        if metres is None:
            return {"why": "no_place"}
        if metres > rule["most_metres"]:
            return {"why": "too_far"}
        fee = rule["base"] + rule["per_km"] * -(-metres // 1000)
    elif rule["rule"] == "area":
        if area is None:
            return {"why": "no_place"}
        if area not in rule["areas"]:
            return {"why": "not_there"}
        fee = rule["areas"][area]
    else:
        fee = 0 if rule["rule"] == "free" else rule["fee"]
    return {"fee": 0 if rule.get("free_from") is not None and goods >= rule["free_from"] else fee}


def delivery_choices(shop, goods, metres=None, area=None, offers=(), share_bps=0):
    """What the buyer may choose between, cheapest first: the shop's own delivery and, where the seller shows them, the signed-up
    options with their time and rating. Each says the whole fee, what the seller pays of it, what the buyer pays, and LynkOmni's
    share (part of the fee, never added to it, only on a delivery LynkOmni matched). `closed` says why the shop's own is not offered."""
    out, closed = [], None
    if shop.get("own"):
        r = own_fee(shop["own"], goods, metres, area)
        if "fee" in r:
            out.append({"id": "own", "by": shop["own"]["by"], "fee": r["fee"], "seller_pays": 0, "buyer_pays": r["fee"], "share": 0, "minutes": shop["own"].get("minutes"), "stars": None})
        else:
            closed = r["why"]
    for o in offers if shop.get("show_offers") else ():
        if not o.get("verified") or not whole(o.get("fee")):
            continue                                        # nobody receives an order before the full check (104.8)
        pays = min(o["fee"], shop.get("pays_up_to") or 0)
        out.append({"id": o["id"], "by": "matched", "fee": o["fee"], "seller_pays": pays, "buyer_pays": o["fee"] - pays, "share": half_up(o["fee"] * share_bps, 10000),
                    "minutes": o.get("minutes"), "stars": o.get("stars")})
    out.sort(key=lambda c: (c["buyer_pays"], c["minutes"] is None, c["minutes"] or 0, c["id"]))
    return {"choices": out, "closed": closed}


def totals(lines, way, choice=None):
    """{goods, delivery, total, cash}: the full amount before paying, or None when a line or the way is not whole and clear. A
    delivery needs its choice; nothing else ever carries a fee."""
    w = MARKET["ways"].get(way)
    if not w or not lines or bool(choice) != w["fee"] or any(not whole(x["price"]) or not whole(x["qty_milli"]) or not x["qty_milli"] for x in lines):
        return None
    goods = sum(line_value(x) for x in lines)
    fee = choice["buyer_pays"] if choice else 0
    return {"goods": goods, "delivery": fee, "total": goods + fee, "cash": w["cash"]}


# ---- alerts and buying again ---------------------------------------------------------------------------------------------------
def alert_due(alert, listing, now):
    """Whether a message the person asked for goes out now: only while it lasts, only for a listing still shown, once for each lower
    price, and once when an item is back. alert: {kind, asked, price, told}."""
    if now >= alert["asked"] + MARKET["alerts"]["days"] * DAY or not shown(listing) or listing["currency"] != alert["currency"]:
        return False
    if alert["kind"] == "price_drop":
        return bool(listing.get("in_stock")) and listing["price"] < (alert["price"] if alert.get("told") is None else min(alert["told"], alert["price"]))
    return alert["kind"] == "back_in_stock" and bool(listing.get("in_stock")) and alert.get("told") is None


def buy_again(line, listing):
    """{state, price}: today's price beside the price paid then: same, lower, higher, other_currency, out_of_stock or gone."""
    if listing is None or not shown(listing):
        return {"state": "gone", "price": None}
    if not listing.get("in_stock"):
        return {"state": "out_of_stock", "price": listing["price"]}
    if listing["currency"] != line["currency"]:
        return {"state": "other_currency", "price": listing["price"]}
    d = listing["price"] - line["price"]
    return {"state": "same" if d == 0 else "lower" if d < 0 else "higher", "price": listing["price"]}


# ---- orders --------------------------------------------------------------------------------------------------------------------
ORDERS = MARKET["orders"]
ANSWER_S = ORDERS["answer_minutes"] * 60
READY_IN = ORDERS["ready_in"]


def order_late(step, ready_by, now):
    """An accepted order the shop is still preparing after the time it gave itself. An order without a time is never called late."""
    return step == "accepted" and ready_by is not None and now >= ready_by


def may_move(step, to, who):
    """None when this side may move an order from `step` to `to` now, otherwise why not: ended, not_yours or not_now."""
    s = ORDERS["steps"][step]
    if not s["to"]:
        return "ended"
    if to not in ORDERS["by"].get(who, []):
        return "not_yours"
    if to not in s["to"] or (who == "buyer" and step not in ORDERS["buyer_may_cancel"]):
        return "not_now"
    return None


def owed_back(paid, step):
    """What a buyer is owed: all that was paid, delivery included, as soon as the order ends without being received; else 0."""
    ended = not ORDERS["steps"][step]["to"] and step != "received"
    return paid if ended else 0


def shown_state(step):
    """The one of the five states a person sees for this step."""
    return ORDERS["steps"][step]["state"]


# ---- problems, returns and reviews ---------------------------------------------------------------------------------------------
PROBLEMS, RETURNS, REVIEWS = MARKET["problems"], MARKET["returns"], MARKET["reviews"]
_CONTACT = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+|https?://|www\.|(?:\d[\s().-]*){7,}")


def line_value(line):
    return half_up(line["price"] * line["qty_milli"], 1000) - line.get("off", 0)          # what an offer took off this line was never paid


def problem_kinds(step, since, now):
    """What a buyer may report about an order now. `since` is when it was received, or placed while it is still to come: a day after
    ordering, that it did not arrive; for 30 days after it was received, the rest."""
    if step == "received" and now >= since + PROBLEMS["days"] * DAY: return []
    return [k for k, v in PROBLEMS["kinds"].items() if step in v["steps"] and now >= since + v.get("after_hours", 0) * 3600]


def most_back(lines, delivery, back_already, picked, given=None):
    """The most that may be given back for these lines: what they cost, with the delivery when every line is meant, less what was
    given back before. `picked` is a set of listing ids; `given` is what already went back for each item, so no item is paid back twice."""
    all_ = {l["listing"] for l in lines} <= set(picked)
    goods = sum(max(0, line_value(l) - (given or {}).get(l["listing"], 0)) for l in lines if all_ or l["listing"] in picked)
    total = sum(line_value(l) for l in lines) + delivery
    return max(0, min(goods + (delivery if all_ else 0), total - back_already))


def spread_back(lines, picked, amount, given=None):
    """What has gone back for each item once `amount` more is given for `picked`: each item in the order's own order up to what it cost;
    anything beyond is the delivery's and is no item's."""
    out = dict(given or {})
    for l in lines:
        n = min(amount, max(0, line_value(l) - out.get(l["listing"], 0))) if l["listing"] in picked else 0
        if n: out[l["listing"]] = out.get(l["listing"], 0) + n; amount -= n
    return out


def overdue(asked_at, now):
    """Whether the shop's time to answer has passed."""
    return now >= asked_at + PROBLEMS["answer_hours"] * 3600


def return_rule_ok(rule):
    return bool(rule) and whole(rule.get("days")) and 0 < rule["days"] <= RETURNS["most_days"] and rule.get("who_pays") in RETURNS["who_pays"]


def may_return(rule, category, received_at, now):
    """None when this item can go back now, otherwise why not: no_returns, not_this_kind or too_late. The rule is the one on the day it was bought."""
    if MARKET["categories"][category]["kind"] not in RETURNS["kinds"] or MARKET["categories"][category].get("rules") == "pharmacy": return "not_this_kind"
    if not return_rule_ok(rule): return "no_returns"
    return "too_late" if now >= received_at + rule["days"] * DAY else None


def review_problem(stars, text):
    """None when the review can be shown, otherwise: stars, too_long or contact_details (digits of every script count)."""
    if not whole(stars) or not 1 <= stars <= REVIEWS["stars"]: return "stars"
    if len(text) > REVIEWS["longest_text"]: return "too_long"
    return "contact_details" if _CONTACT.search(text) else None


def may_review(step, received_at, now):
    return step == "received" and now < received_at + REVIEWS["days"] * DAY


# ---- regular orders ------------------------------------------------------------------------------------------------------------
REGULAR = MARKET["regular"]
_EPOCH = date(1970, 1, 1).toordinal()


def regular_day(first, every, n):
    """The day (counted from 1 January 1970) of the n-th order, 0 being the first. A month keeps its day of the month, or the month's
    last day when it is shorter, and returns to the first day of choice afterwards."""
    if every != "month": return first + n * (7 if every == "week" else 14)
    d = date.fromordinal(first + _EPOCH); m = d.month - 1 + n; y, m = d.year + m // 12, m % 12 + 1
    last = (date(y + m // 12, m % 12 + 1, 1).toordinal() - 1)
    return min(date(y, m, 1).toordinal() + d.day - 1, last) - _EPOCH


def regular_price(price, off_bps):
    """The price of one item in a regular order: the shop's own discount, rounded once, half up."""
    return price - half_up(price * off_bps, 10000)


def may_repeat(listings):
    """Only things that are used up or worn out repeat; a service, a file or a ticket is ordered again by hand."""
    return bool(listings) and all(MARKET["categories"][x["category"]]["kind"] in REGULAR["kinds"] and not MARKET["categories"][x["category"]].get("rules") for x in listings)


def regular_most(total, pct):
    """The most a buyer agrees to pay each time: today's amount and a share more."""
    return total + half_up(total * pct, 100)


# ---- the shop's own side: what it may do next, and its figures ---------------------------------------------------------------
FIGURES = MARKET["seller_figures"]
HAND, DONE = "hand_over", "done_online"                     # not steps: the buyer's code, or a service or file given online


def shop_next(step, way):
    """What the shop may do with an order now, the good way first. Handing over needs the buyer's own code."""
    good = {"placed": "accepted", "accepted": "ready", "ready": {"delivery": "on_the_way", "online": DONE}.get(way, HAND), "on_the_way": HAND}.get(step)
    bad = {"placed": "refused", "accepted": "failed", "ready": "failed", "on_the_way": "failed"}.get(step)
    return [good, bad] if good else []


def fewer(n):
    """True when a count is too small to be shown as it is."""
    return 0 < n < FIGURES["smallest"]


def per_hundred(part, whole_):
    """How many orders for each hundred visits, in tenths, half up; None when the visits are too few or the orders are more."""
    return half_up(1000 * part, whole_) if whole_ >= FIGURES["smallest"] and part <= whole_ else None


def change(now, before):
    """The change against the period before, in whole hundredths, half away from nothing; None when that period is too small."""
    if before < FIGURES["smallest"]:
        return None
    d = now - before
    return (1 if d >= 0 else -1) * half_up(100 * abs(d), before)


# ---- help for a seller with each item --------------------------------------------------------------------------------------------
LINKS = MARKET["links"]


def link_address(text):
    """An address as it is kept: without spaces round it, and with https:// when nothing stood before the site's name."""
    x = str(text or "").strip(); return x if not x or "://" in x or x.startswith("//") or re.match(r"[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d)", x) else "https://" + x


def link_problem(held, name, address):
    """Why a shop's own link cannot join its links page (catalog/market.v1.json links): full, name, address, or None. `held` are the names there."""
    if len(held) >= LINKS["most"]: return "full"
    name = str(name or "").strip()
    if not 1 <= len(name) <= LINKS["name_longest"] or name.casefold() in {h.casefold() for h in held}: return "name"
    x = link_address(address); c = classify(x)
    ok = x[:8].lower() == "https://" and len(x) <= LINKS["address_longest"] and not re.search(r"\s", x) and c["ok"] and not c["look_alike"] and (c["host"] in LINKS["inside"] if c["inside"] else "." in c["host"])
    return None if ok else "address"


COACH = MARKET["coach"]


def coach(x):
    """What could help one item sell, the most useful first. `x` holds the listing's own facts, its counted pictures, the visits (None
    when too few to show), the orders and how many buyers reported each problem. It advises; it changes nothing."""
    cat, text, seen, out = MARKET["categories"][x["category"]], len((x.get("text") or "").strip()), x.get("seen"), {}
    if not x["in_stock"]:
        out["out_of_stock"] = {}
    what, n = max(sorted((x.get("problems") or {}).items()), key=lambda p: p[1], default=("", 0))
    if n >= COACH["problem_from"]:
        out["problem"] = {"what": what, "n": n}
    if x["pictures"] < COACH["pictures_good"]:
        out["few_pictures" if x["pictures"] else "no_picture"] = {}
    if text < COACH["text_good"]:
        out["short_text" if text else "no_text"] = {}
    bought = per_hundred(x["orders"], seen) if seen is not None and seen >= COACH["seen_from"] else None
    if bought is not None and bought < COACH["bought_low_tenths"]:
        out["not_bought"] = {}
    if cat["kind"] in ("food", "goods") and x["ways"] == ["pickup"]:
        out["pickup_only"] = {}
    if cat["kind"] == "food" and not x.get("unit"):
        out["no_unit"] = {}
    return [{"kind": k, **out[k]} for k in COACH["kinds"] if k in out][:COACH["most"]]


def standing(orders):
    """[{kind, n, of}] for one shop's orders of the days shown, n and of None while they are too few. orders: [{step, late, problem}]."""
    taken = [o for o in orders if o["step"] in ("ready", "on_the_way", "received", "failed")]; got = [o for o in orders if o["step"] == "received"]
    rows = (("late", taken, lambda o: o["late"]), ("refused", orders, lambda o: o["step"] in ("refused", "lapsed")), ("problem", got, lambda o: o["problem"]))
    return [{"kind": k, "n": sum(bool(f(o)) for o in of), "of": len(of)} if len(of) >= FIGURES["smallest"] else {"kind": k, "n": None, "of": None} for k, of, f in rows]


def coach_words(looked, names):
    """Words that buyers look for and that no name in the shop says, in the order given."""
    have = [words(n) for n in names]
    said = lambda w: any(all(any(h.startswith(p) for h in n) for p in words(w)) for n in have)
    return [w for w in looked if words(w) and not said(w)][:COACH["words_most"]]


# ---- LynkAssist helps a person shop --------------------------------------------------------------------------------------------
HELPER = MARKET["helper"]
_NUMBER = re.compile(r"(\d+(?:[.,\u066b\u066c\u00a0\u202f ]\d{3}(?!\d))*)(?:[.,\u066b](\d{1,2})(?!\d))?[ \u00a0]*")
_SIZES = {"".join(words(x)) for x in HELPER["sizes"]}


def _after_number(run):
    """(is a size, what is left): "kg" after a number is a size; in a script without spaces a size may start a longer run."""
    if run in _SIZES:
        return True, ""
    size = next((run[:n] for n in range(len(run) - 1, 0, -1) if run[:n] in _SIZES), "") if joined(run) else ""
    return bool(size), run[len(size):]


_digits = lambda s: "".join(str(unicodedata.decimal(c)) for c in s if c.isdecimal())


_hangul = lambda word: any("\u1100" <= c <= "\u11ff" for c in word)


def _like(asked, word):
    """The listing's own word when a typed word means it: the same start, or the same word with a short ending; None otherwise."""
    if asked == word or (joined(asked) and (word in asked or asked in word)):
        return word if len(word) > 1 or asked == word or "\u3400" <= word <= "\u9fff" else None
    if len(asked) >= HELPER["word_from"] and word.startswith(asked):
        return asked
    ending = HELPER["ending"] * (3 if _hangul(word) else 1)                  # a Korean syllable is up to three letters here
    return word if len(word) >= HELPER["word_from"] and asked.startswith(word) and len(asked) - len(word) <= ending else None


def _naming(name):
    """The words that name a thing: a short word between others (for, and, de, la) names nothing; numbers and sizes neither."""
    w = words(name)
    size = lambda x: x[:1].isdecimal() and x.lstrip("".join(c for c in x if c.isdecimal())) in _SIZES            # 500ml, 1kg
    w = [x for i, x in enumerate(w) if not x.isdecimal() and not size(x) and not (i and w[i - 1].isdecimal() and x in _SIZES)]
    return [x for i, x in enumerate(w) if i in (0, len(w) - 1) or len(x) > HELPER["word_from"] or joined(x) or _hangul(x)]


def help_read(text, listings, labels, way_labels, decimals):
    """{terms, price_to, way}: what a person asks for in their own words. A number is the most to pay unless a size follows it; a word
    counts only when a shop uses it in a name or a category; the name of one way of receiving is that way."""
    text, price, rest = unicodedata.normalize("NFKC", (text or "")[:FIND["longest_query"]]), None, []
    last = 0
    for m in _NUMBER.finditer(text):
        rest.append(text[last:m.start()]); last = m.end()
        while last < len(text) and (unicodedata.category(text[last])[0] in "LM" or text[last] in "\u05f4\u200c"):
            last += 1
        whole_, part = _digits(m.group(1)), _digits(m.group(2) or "")
        size, left = _after_number("".join(words(text[m.end():last])))
        rest.append(f" {left} ")
        if size or len(part) > decimals or len(whole_) > 12:
            continue
        n = int(whole_) * 10 ** decimals + int((part + "0" * (decimals - len(part))) or 0)
        price = max(price or 0, n) or None
    asked = words("".join(rest) + text[last:])
    way = next((w for w in MARKET["ways"] if len(words(way_labels.get(w, ""))) == 1 and words(way_labels[w])[0] in asked), None)
    if way:
        asked = [a for a in asked if a != words(way_labels[way])[0]]
    known, terms = sorted({w for x in listings if shown(x) for w in _naming(x["name"]) + _naming(labels.get(x["category"], ""))}), []
    for a in asked:
        hits = [h for h in (_like(a, w) for w in known) if h]
        for best in ([sorted(hits, key=lambda h: (-len(h), h))[0]] if hits else []):
            if best not in terms:
                terms.append(best)
    return {"terms": terms[:FIND["most_words"]], "price_to": price, "way": way}


def help_suggest(listings, read, currency, labels):
    """{mode, ids}: all (items that fit everything), each (one for each thing named), over (the closest above the price) or none.
    Only what can be bought now, in the finding order."""
    if not read["terms"]:
        return {"mode": "none", "ids": []}
    f = {"in_stock": True, **({"way": read["way"]} if read["way"] else {})}
    under = {**f, "currency": currency, **({"price_to": read["price_to"]} if read["price_to"] else {})}
    ids = find(listings, " ".join(read["terms"]), under, "best", labels)["ids"]
    if ids:
        return {"mode": "all", "ids": ids[:HELPER["suggest"]]}
    same = [x for x in listings if x["currency"] == currency]
    near = find(same, " ".join(read["terms"]), f, "price_low", labels)["ids"][:1] if read["price_to"] else []
    if near:                                                    # one thing that is all of it, only dearer, says more than parts of it
        return {"mode": "over", "ids": near}
    each = []
    for w in read["terms"] if len(read["terms"]) > 1 else []:
        each += [i for i in find(listings, w, under, "best", labels)["ids"][:1] if i not in each]
    return {"mode": "each" if each else "none", "ids": each}


def help_say(question, text):
    """The sentences of the shop's own text that hold a word of the question, in their order; none when the shop does not say."""
    asked = [w for w in words(question) if len(w) >= HELPER["word_from"] or joined(w)]
    said = [p.strip() for p in re.split(r"(?<=[.!?\u3002\uff01\uff1f\u061f\u0964\u1362])\s*|\n+", text or "") if p and p.strip()]
    return [p for p in said if any(_like(a, w) for a in asked for w in words(p))][:HELPER["say"]]


def help_value(listing, listings):
    """{cheaper, of}: for its size, how many of the similar items cost more; None when nothing can truly be compared."""
    u = unit_price(listing)
    if not u:
        return None
    near = [unit_price(x) for x in listings if x["id"] != listing["id"] and shown(x) and x["category"] == listing["category"] and x["currency"] == listing["currency"]]
    near = [n for n in near if n and n["per"] == u["per"]]
    return {"cheaper": sum(u["amount"] < n["amount"] for n in near), "of": len(near)} if near else None


def help_report(text, lines, kinds, kind_labels):
    """{kind, items}: the problem and the items a person's own words name. A kind only when one fits best; nothing is guessed."""
    said = [w for w in words(text) if len(w) >= HELPER["word_from"] or joined(w)]
    fits = lambda named: sum(any(_like(a, w) for a in said) for w in set(named))
    counts = {k: fits(w for w in words(kind_labels.get(k, "")) if len(w) > HELPER["word_from"] or joined(w)) for k in kinds}
    top = max(counts.values(), default=0)
    best = [k for k in kinds if counts[k] == top] if top else []
    return {"kind": best[0] if len(best) == 1 else None, "items": [x["listing"] for x in lines if fits(_naming(x["name"]))]}
