"""LynkBooking's flights (section 8; blueprint 64.12): what a traveller chooses and changes beside the fare. The reference for ts/src/flightlive.ts, flightcare.ts and flightday.ts, on core/travel.py and
catalog/travel.v1.json: who may fly on an offer, seats and extras, cover, names, another date, credit, one booking that becomes two, check-in and big groups. An order is the record that
services/travel.py keeps. Every price is the airline's own: a pick from a page names a thing and never what it costs. Whole minor units only."""
import re
import unicodedata
from datetime import date

from core import travel as K

T = K.TRAVEL
DONE = ("done", "back")


def can(offer, people, bags, now, partner_pay):
    """Why this party cannot buy this offer, or None. people: [{"ref", "born", "brings"?, "meets"?}]."""
    if offer["ends"] <= now: return "over"
    if not offer["card"] and not partner_pay: return "no_money_route"
    if not people or len(people) > T["party_max"] or len({p["ref"] for p in people}) != len(people): return "people"
    if not K.whole(bags): return "bags"
    kinds = K.ages(offer, [p["born"] for p in people])
    for i, s in enumerate(offer["slices"]):
        n = lambda k: sum(1 for a in kinds if a[i] == k)
        if n("infant") > n("adult"): return "infants" if n("adult") else "alone_infant"
        if n("child") and not n("adult"):
            if offer["alone_age"] is None: return "alone_no"
            day = K.day_at(s["legs"][0]["dep"], s["legs"][0]["from"]["zone"])
            if any(K.years(p["born"], day) < offer["alone_age"] for p in people): return "alone_young"
            if any(not p.get("brings") or not p.get("meets") for p in people): return "alone_adults"
    return None


# ---- seats, extras and cover
def seat(m, label):
    """The price of one seat, or None when the airline does not sell it now."""
    x = re.fullmatch(r"([1-9]\d?)([A-K])", label or "")
    r = next((r for r in m["rows"] if r["from"] <= int(x[1]) <= r["to"]), None) if m and x else None
    return None if r is None or ord(x[2]) - 65 >= m["across"] or label in m["taken"] else r["price"]


def adds(offer, kinds, picks, seats):
    """What was asked for at the airline's own prices, or a short reason. A baby has no seat of its own. seats(offer, slice, leg): the airline's seats now, or None."""
    out, used, once = [], set(), set()
    for p in picks:
        kind, who, i, j, label = p["kind"], p["who"], p["slice"], p["leg"], p.get("label"); per = kind in T["adds"]["person_leg"]
        if not all(K.whole(x) for x in (who, i, j)) or who >= len(kinds) or i >= len(offer["slices"]) or (j >= len(offer["slices"][i]["legs"]) if per else j != 0): return "adds"
        if (kind, who, i, j) in once: return "twice"
        once.add((kind, who, i, j)); baby = kinds[who][i] == "infant"; x = {"kind": kind, "who": who, "slice": i, "leg": j, **({"label": label} if label is not None else {})}
        if kind == "seat":
            if baby: return "lap"
            n = seat(seats(offer, i, j), label)
            if n is None or (i, j, label) in used: return "seat_taken"
            used.add((i, j, label)); out.append({**x, "amount": n}); continue
        more = next((y for y in offer.get("adds") or () if y["kind"] == kind), None)
        if more is None or (kind == "meal" and label not in T["adds"]["meals"]) or (baby and kind != "bag"): return "adds"
        out.append({**x, "amount": more["price"]})
    return out


def covers(offer, n, yes): return [{"kind": c["kind"], "amount": c["price"] * n, "insurer": c["insurer"]} for c in offer.get("covers") or () if c["kind"] in yes]


# ---- names and papers
def letters(a, b):
    """How many letters differ between two names, accents and spaces left out."""
    f = lambda x: [c for c in unicodedata.normalize("NFD", x).lower() if not unicodedata.category(c).startswith("M") and not c.isspace() and c not in "'’-"]
    p, q = f(a), f(b); row = list(range(len(q) + 1))
    for i, c in enumerate(p):
        nxt = [i + 1]
        for j, d in enumerate(q): nxt.append(min(row[j + 1] + 1, nxt[j] + 1, row[j] + (c != d)))
        row = nxt
    return row[-1]


def may_fix(was, now):
    """A spelling mistake may be put right; another person is never put on a ticket."""
    n = letters(was, now); return len(now.strip()) > 1 and 0 < n <= T["names"]["most_letters"] and n * 2 < len(was)


def abroad(offer): return any(x["from"]["country"] != x["to"]["country"] for _, _, x in K.flights(offer))


def pass_no(x): return re.sub(r"[\s-]", "", x).upper()          # spaces and hyphens are only how a person writes it


def _day(x):
    try: return date.fromisoformat(x)
    except ValueError: return None


def pass_why(p, offer):
    """Why a passport as typed cannot be right for these flights, or None. Nothing is looked up: the passport itself is checked at the airport."""
    last = offer["slices"][-1]["legs"][-1]
    if not re.fullmatch(r"[A-Z0-9]{5,20}", pass_no(p["no"])): return "no"
    if not re.fullmatch(r"[A-Z]{2}", p["from"]): return "from"
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", p["until"]) or not _day(p["until"]): return "until"
    return "old" if p["until"] < K.day_at(last["arr"], last["to"]["zone"]) else None


# ---- the airline's own changes
def replaced(c): return c.get("answer") == "confirmed" and c.get("option") not in (None, "keep", "money_back")


def kept(order):
    """The changes up to the last one the traveller said yes to."""
    l = [c for c in order["changes"] if not replaced(c)]; n = max((i + 1 for i, c in enumerate(l) if c.get("option") == "keep"), default=0); return l[:n]


def times(order, i, j):
    c = next((c for c in reversed(order["changes"]) if (c["slice"], c["leg"]) == (i, j) and not replaced(c)), None); x = order["offer"]["slices"][i]["legs"][j]
    return (x["dep"], x["arr"]) if c is None else (c["new"]["dep"], c["new"]["arr"]) if c["new"] else (None, None)


def fits(order, c, o):
    """The legs of a way with another flight in it, when the whole trip still holds together: time enough after the flight before and before the one after. Else None."""
    i, S, gap = c["slice"], order["offer"]["slices"], T["care"]["gap_min"] * 60; legs = [{**x, "number": o["number"], "dep": o["dep"], "arr": o["arr"]} if j == c["leg"] else x for j, x in enumerate(S[i]["legs"])]
    if any(a["arr"] > b["dep"] for a, b in zip(legs, legs[1:])): return None
    before = times(order, i - 1, len(S[i - 1]["legs"]) - 1)[1] if i else None; after = times(order, i + 1, 0)[0] if i + 1 < len(S) else None
    return None if (before is not None and legs[0]["dep"] < before + gap) or (after is not None and legs[-1]["arr"] + gap > after) else legs


# ---- something more, or another date, on a ticket
def free_to_ask(order): return order["state"] == "ticketed" and (not order.get("later") or order["later"]["state"] in DONE)
def thing(x): return x["kind"], x["who"], x["slice"], x["leg"]


def more(order, picks, seats):
    """Other seats and extras: each at the airline's price now, less what was already paid for the same thing. A change that waits for the yes, or a reason."""
    if not free_to_ask(order): return "not_now"
    if not picks or any(p["slice"] in order["flown"] for p in picks): return "adds"
    x = adds(order["offer"], order["ages"], picks, seats)
    if isinstance(x, str): return x
    had = {thing(y): y["amount"] for y in reversed(order["adds"])}
    return {"kind": "adds", "adds": x, "offer": None, "ask": sum(max(0, p["amount"] - had.get(thing(p), 0)) for p in x), "fare": 0, "fee": 0, "state": "asks", "ref": ""}


def move(order, now, route=False):
    """The same trip on other days, or to another city when `route`: the difference when the fare is dearer, and the airline's change fee for each person."""
    terms, old = order["offer"]["terms"], order["offer"]
    if not free_to_ask(order) or order["flown"]: return "not_now"
    if terms["change"] == "no": return "no_change"
    ends = lambda o: [(s["legs"][0]["from"]["code"], s["legs"][-1]["to"]["code"]) for s in o["slices"]]
    if now["currency"] != old["currency"] or (not route and ends(now) != ends(old)) or len(now["slices"]) != len(old["slices"]) or now.get("brand") != old.get("brand") or now.get("cabin") != old.get("cabin"): return "other_trip"
    fare = max(0, K.price(now, order["ages"], order["bags"], 0)["fare"] - K.price(old, order["ages"], order["bags"], 0)["fare"]); fee = terms["change_fee"] * len(order["people"]) if terms["change"] == "fee" and not order["right"] else 0
    return {"kind": "date", "adds": [], "offer": now, "ask": fare + fee, "fare": fare, "fee": fee, "state": "asks", "ref": ""}


def changed(order):
    """The airline said yes to the change: what the order is from now on. The payment of it is already among `paid`."""
    l = order["later"]; o = dict(order)
    if l["kind"] == "adds": o["adds"] = [y for y in order["adds"] if thing(y) not in {thing(p) for p in l["adds"]}] + l["adds"]
    else: o |= {"offer": l["offer"], "adds": [{**x, "label": ""} if x["kind"] == "seat" else x for x in order["adds"]], "changes": [], "right": False}
    p, paid = K.price(o["offer"], o["ages"], o["bags"], order["price"]["fee"], o["adds"], o["covers"]), sum(x["amount"] for x in o["paid"])
    if paid != p["total"]: p["lines"].append({"what": "change", "who": -1, "slice": -1, "age": None, "amount": paid - p["total"]})
    return {**o, "price": {**p, "total": paid}, "later": {**l, "state": "done"}}


# ---- credit with an airline instead of money back
def airline(offer): l = {x["airline"] for _, _, x in K.flights(offer)}; return l.pop() if len(l) == 1 else None


def credit(order, now):
    """What could be kept with the airline: the unused trip less its change fee; None when it is not more than the money back."""
    a, terms = airline(order["offer"]), order["offer"]["terms"]
    if order["state"] != "ticketed" or a is None or order["flown"] or terms["change"] == "no" or not free_to_ask(order): return None
    c = K.cancelling(order, now); n = K.price(order["offer"], order["ages"], order["bags"], 0)["fare"] - (terms["change_fee"] * len(order["people"]) if terms["change"] == "fee" else 0)
    return None if c["free"] or n <= c["back"] else {"airline": a, "amount": n, "until": now + T["credit"]["days"] * 86400}


# ---- one booking becomes two
def may_split(order, who):
    """Why these travellers cannot leave the booking on their own, or None."""
    go = [i for i, p in enumerate(order["people"]) if p in who]; stay = [i for i in range(len(order["people"])) if i not in go]; kinds = order["ages"]
    if not free_to_ask(order) or len(order["paid"]) != 1 or order["covers"] or order["offer"].get("off") or order.get("lender") or order.get("helps"): return "not_now"
    if not go or not stay or len(go) != len(who): return "people"
    for l in (go, stay):
        for i in range(len(order["offer"]["slices"])):
            n = lambda k: sum(1 for x in l if kinds[x][i] == k)
            if n("infant") > n("adult"): return "infants"
            if n("child") and not n("adult"): return "alone_no"
    return None


def split(order, who):
    """(those who go, those who stay): the two prices and the two payments add up to the first ones, and LynkOmni's fee stays where it was."""
    go = [i for i, p in enumerate(order["people"]) if p in who]; stay = [i for i in range(len(order["people"])) if i not in go]
    own = lambda l: order["offer"]["bags"] * sum(1 for i in l if order["ages"][i][0] != "infant"); over = max(0, order["bags"] - own(go + stay))
    def part(l, bags, fee):
        x = [{**a, "who": l.index(a["who"])} for a in order["adds"] if a["who"] in l]; kinds = [order["ages"][i] for i in l]; people = [order["people"][i] for i in l]; p = K.price(order["offer"], kinds, bags, fee, x)
        return {**order, "adds": x, "ages": kinds, "people": people, "bags": bags, "price": p, "paid": [{**order["paid"][0], "amount": p["total"], "charged": p["total"]}], "tickets": [t for t in order["tickets"] if t["who"] in people]}
    a, b = part(go, own(go), 0), part(stay, own(stay) + over, order["price"]["fee"])
    return (a, b) if a["price"]["total"] + b["price"]["total"] == order["price"]["total"] else None


# ---- check-in and big groups
def check_in(order, now):
    """The next way that was not flown, and whether its check-in is open."""
    i = next((i for i in range(len(order["offer"]["slices"])) if i not in order["flown"]), None)
    dep = None if order["state"] != "ticketed" or i is None else times(order, i, 0)[0]
    if dep is None: return None
    a, z = dep - T["checkin"]["opens_s"], dep - T["checkin"]["closes_s"]; return {"slice": i, "opens": a, "closes": z, "state": "early" if now < a else "open" if now < z else "closed"}


def group_offer(offer, each):
    """The airline's one price for each person, laid over the ways so that it adds up exactly."""
    n = len(offer["slices"]); f = lambda i: {"base": each // n + (1 if i < each % n else 0), "tax": 0}
    return {**offer, "id": f"{offer['id']}#group", "bags": max(offer["bags"], 1), "slices": [{**s, "fare": {k: f(i) for k in ("adult", "child", "infant")}} for i, s in enumerate(offer["slices"])]}


def full_names(l): return [n for n in (" ".join(str(x).split()) for x in l) if len(n.split(" ")) > 1 and not re.search(r"\d", n)]
