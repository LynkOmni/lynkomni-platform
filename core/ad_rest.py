"""The last small rules of LynkAds (ADS piece 13; catalog/ad-rest.v1.json): the book of rights to files, which shops rest an ad so its effect can be measured, and the
comparison of the two groups. ts/src/adrest.ts must agree on contract/vectors/ad-rest.v1.json. Whole numbers only."""
import hashlib, json, os

R = json.load(open(os.path.join(os.path.dirname(__file__), "..", "catalog", "ad-rest.v1.json"), encoding="utf-8"))


def right(until, today):
    """How a file's right stands: "over" (it may not show), "soon" (it ends within the days of the register) or "ok". until: its last day, None when it never ends."""
    if until is None: return "ok"
    return "over" if today > until else "soon" if until - today < R["rights"]["soon"] else "ok"


def book(rows, today):
    """The book of rights: what needs a person first, then the soonest end, then the name. rows: [{name, kind, until, ...}]."""
    rank = {"over": 0, "soon": 1, "ok": 2}
    return sorted(({**r, "state": right(r["until"], today)} for r in rows), key=lambda r: (rank[r["state"]], r["until"] if r["until"] is not None else 10 ** 9, r["name"]))


def rests(ad, shop, pct):
    """Does this shop go without the ad? The same answer every time, and nobody chooses it."""
    return int(hashlib.sha256(f"{ad}:{shop}".encode()).hexdigest()[:8], 16) % 100 < pct


def compared(shops, resting):
    """{shop: orders}, and the shops that went without -> {"with": [shops, orders], "without": [shops, orders]}, or None while either group is too small."""
    a = {k: n for k, n in shops.items() if k not in resting}; b = {k: n for k, n in shops.items() if k in resting}
    if min(len(a), len(b)) < R["without"]["least"]: return None
    return {"with": [len(a), sum(a.values())], "without": [len(b), sum(b.values())]}
