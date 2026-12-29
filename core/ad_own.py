"""What a business brings and sets itself (LynkAds, EVERY OPTION piece 3): the products of an ad by a rule, products and sales from a file, a figure of its
own, and the details for its invoices. Rules: catalog/ad-own.v1.json. The page's twin is ts/src/adown.ts (contract/vectors/ad-own.v1.json)."""
import json
import os
import re

from core.ad_where import _digits, fold
from core.enterprise import parse_amount, parse_date

R = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ad-own.v1.json"), encoding="utf-8"))
F, G, B = R["file"], R["figure"], R["bill"]


# ---- products by a rule
def pick(goods, rule, most):
    """goods: [{id, name, cents (None: not known), left (None: not counted)}] in the shop's order; rule: {word, least, most} in cents, None for no end.
    (the products the ad takes, how many fit in all)."""
    words = fold(rule["word"]).split(); fit = []
    for g in goods:
        name = fold(g["name"]); c = g["cents"]
        if g["left"] is not None and g["left"] <= 0 or any(w not in name for w in words): continue
        if (rule["least"] is not None or rule["most"] is not None) and (c is None or c < (rule["least"] or 0) or (rule["most"] is not None and c > rule["most"])): continue
        fit.append(g["id"])
    return fit[:most], len(fit)


def rule_wrong(rule):
    a, b = rule["least"], rule["most"]; out = [k for k, v in (("least", a), ("most", b)) if v is not None and (type(v) is not int or v < 0)]
    if not out and a is not None and b is not None and a > b: out.append("order")
    if not rule["word"].strip() and a is None and b is None: out.append("empty")
    return out + (["long"] if len(rule["word"]) > R["pick"]["letters"] else [])


# ---- a file
def columns(kind, first):
    """Which column is what, by the names in the first line; None when that line has no such names, so the usual order holds and the line is a row."""
    names = F["names"][kind]; said = [fold(x) for x in first]; out = {k: next((i for i, s in enumerate(said) if s in v), -1) for k, v in names.items()}
    return out if sum(i >= 0 for i in out.values()) >= 2 else None


def table(kind, rows):
    """(the rows as {column: text}, the number of the first one, columns of a person that were dropped, columns that are missing)"""
    rows = [r for r in rows]; at = columns(kind, rows[0]) if rows else None; names = list(F["names"][kind])
    person = sum(any(p in fold(x) for p in F["person"]) for x in rows[0]) if at else 0; body = rows[1:] if at else rows
    at = at or {k: i for i, k in enumerate(names)}; cell = lambda r, i: str(r[i]).strip() if 0 <= i < len(r) else ""  # noqa: E731
    return [{k: cell(r, i) for k, i in at.items()} for r in body], 2 if len(body) < len(rows) else 1, person, [k for k in F["need"][kind] if at[k] < 0]


def stock(text):
    """What is left: a whole number, 0 for out of stock, None when it is not said or only that there is some. False: it cannot be read."""
    s = " ".join(text.lower().split())
    return None if not s or s in F["in"] else 0 if s in F["out"] else int(_digits(s)) if re.fullmatch(r"\d{1,9}", _digits(s)) else False


def goods(rows, decimals=2):
    """Products from a file: ([{id, name, cents, left}], [[line, why]]). why: many, column, name, price, stock, twice."""
    if len(rows) > F["rows"]: return [], [[0, "many"]]
    body, n0, _, miss = table("goods", rows); good, bad, seen = [], [], set()
    if miss: return [], [[0, "column"]]
    for n, r in enumerate(body, n0):
        c, left = parse_amount(_digits(r["price"]), decimals), stock(r["left"])
        why = "" if any(r.values()) else "skip"
        why = why or ("name" if not r["id"] or not r["name"] else "price" if c is None or c < 0 else "stock" if left is False else "twice" if r["id"] in seen else "")
        if why: bad += [] if why == "skip" else [[n, why]]; continue
        seen.add(r["id"]); good.append({"id": r["id"], "name": r["name"], "cents": c, "left": left})
    return good, bad


def sales(rows, codes, had, today, decimals=2, day_first=True):
    """Sales from a file: ([{id, day, value (None: not said), code}], [[line, why]]). codes: {what may stand there: the ad's own code}; had: orders that
    count already. why: many, column, number, day, old, amount, code, had, twice."""
    if len(rows) > F["rows"]: return [], [[0, "many"]]
    body, n0, _, miss = table("sales", rows); good, bad, seen = [], [], set(); by = {k.casefold().strip(): v for k, v in codes.items()}
    if miss: return [], [[0, "column"]]
    for n, r in enumerate(body, n0):
        if not any(r.values()): continue
        s = _digits(r["day"]); iso = parse_date(s) or parse_date(s, "day_first" if day_first else "month_first"); d = days(iso) if iso else None
        v = parse_amount(_digits(r["value"]), decimals) if r["value"] else None; code = by.get(r["code"].casefold())
        why = ("number" if not r["id"] else "day" if d is None else "old" if d > today or today - d >= R["sales"]["back"] else "amount" if r["value"] and (v is None or v < 0)
               else "code" if not code else "had" if r["id"] in had else "twice" if r["id"] in seen else "")
        if why: bad.append([n, why]); continue
        seen.add(r["id"]); good.append({"id": r["id"], "day": d, "value": v, "code": code})
    return good, bad


def days(iso):
    from datetime import date
    return date.fromisoformat(iso).toordinal() - 719_163


# ---- a figure of its own
def made(a, how, b, x):
    """x: {spent, results, seen, clicks}, None where a platform does not say. Money in cents; per: cents for one, or hundredths for one (for one dollar
    when b is money); share: hundredths of a per cent; less: a without b. None: it cannot be said."""
    p, q = x[a], x[b]
    if p is None or q is None: return None
    if how == "less": return p - q
    if not q: return None
    k = 10_000 if how == "share" or b == "spent" else 1 if a == "spent" else 100
    return (2 * p * k + q) // (2 * q)


def unit(a, how, b): return "share" if how == "share" else "money" if a == "spent" else "hundredth" if how == "per" else "count"


def made_wrong(f, others=()):
    """f: {name, a, how, b}; others: the names there are."""
    if f["a"] not in G["from"] or f["b"] not in G["from"] or f["how"] not in G["how"]: return "part"
    if not f["name"].strip() or len(f["name"].strip()) > G["letters"]: return "name"
    if f["name"].strip().casefold() in [o.casefold() for o in others]: return "twice"
    if f["a"] == f["b"]: return "same"
    if f["how"] != "per" and (f["a"] == "spent") != (f["b"] == "spent"): return "mixed"                    # money and a count are never taken from each other
    return "many" if len(others) >= G["most"] else ""


# ---- the invoice
def bill_wrong(b, countries):
    """b: {name, address, country, tax}. The fields that are not right; a tax number may be left empty."""
    out = [k for k in ("name", "address") if not 1 <= len(b[k].strip()) <= B[k]]
    if b["country"] not in countries: out.append("country")
    t = b["tax"].strip()
    return out + (["tax"] if t and (len(t) > B["tax"] or not re.search(r"\d", _digits(t))) else [])
