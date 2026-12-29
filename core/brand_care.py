"""Brand protection on LynkMarket. The rules live only in catalog/brand-care.v1.json; ts/src/brandcare.ts is the port and
contract/vectors/brand-care.v1.json proves both agree (`python3 tools/brand_care_vectors.py`). The cloud side is services/brand_care.py.

Nothing here says an item is fake: the check only finds a name, and people decide."""
import json
import os

from core.market import joined, words
from core.usernames import skeleton

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "brand-care.v1.json"), encoding="utf-8") as f:
    CARE = json.load(f)
DAY, HOUR = 86400, 3600


def brand_problem(x, today):
    """The first thing a brand's record still needs, or None. today and until are days since 1970."""
    if not words(x.get("name")): return "name"
    if x.get("kind") not in CARE["kinds"]: return "kind"
    if x["kind"] != "copyright" and not (str(x.get("number") or "").strip() and str(x.get("office") or "").strip()): return "number"
    if not x.get("countries"): return "countries"
    if x["kind"] != "copyright" and not (isinstance(x.get("until"), int) and x["until"] >= today): return "until"
    return None if x.get("document") else "document"


def _one_apart(a, b):
    """True when one letter was changed, added or left out, or two neighbours swapped."""
    if a == b or abs(len(a) - len(b)) > 1: return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]: i += 1
    if len(a) == len(b): return a[i + 1:] == b[i + 1:] or (a[i:i + 2] == b[i:i + 2][::-1] and a[i + 2:] == b[i + 2:])
    return a[i + 1:] == b[i:] if len(a) > len(b) else a[i:] == b[i + 1:]


def finds(text, brand):
    """named: the brand's own name stands there. look_alike: it is written with other letters or signs that look the same. near: one letter
    apart, which may well be an ordinary word. None: nothing of it."""
    want, have = words(brand), words(text)
    if not want or not have: return None
    one, n, c = "".join(want), len(want), CARE["check"]
    if joined(one): return "named" if one in "".join(have) else None
    runs = ["".join(have[i:i + k]) for k in range(1, n + 1) for i in range(len(have) - k + 1)]
    if one in runs: return "named"
    if len(one) < c["shortest"]: return None
    if any(len(r) >= c["shortest"] and skeleton(r) == skeleton(one) for r in runs): return "look_alike"
    return "near" if len(one) >= c["near_from"] and any(_one_apart(r, one) for r in runs) else None


def next_for(found):
    return CARE["check"]["on"].get(found)


def waits(origin, reason=None, test_bought=False):
    """Does the item wait out of sight while people look?"""
    return (origin == "check" and reason == "look_alike") or (origin == "report" and reason == "fake" and bool(test_bought))


def may(step, to):
    return to in CARE["steps"].get(step, ())


def decided(votes):
    """votes: yes or no, one for each person. True or False once enough agree, otherwise None."""
    for v in (True, False):
        if sum(1 for x in votes if x is v) >= CARE["people"]: return v
    return None


def may_decide(step, asked_at, now):
    """People decide once the shop answered or its time is over."""
    return step in ("answered", "again") or (step == "asked" and now >= asked_at + CARE["answer_hours"] * HOUR)


def late(step, since, asked_at, now):
    """LynkOmni's own promise: decided within this many hours after the answer, or after the time to answer."""
    start = since if step in ("answered", "again") else asked_at + CARE["answer_hours"] * HOUR
    return step in ("asked", "answered", "again") and now > start + CARE["decide_hours"] * HOUR


def shop_state(removed, brand_removed, now):
    """removed: when items of this shop were removed; brand_removed: the same for one brand. person: a person looks at the shop (nothing closes by itself)."""
    s = CARE["shop"]; new = lambda xs: sum(1 for t in xs if t > now - s["days"] * DAY)
    return {"stopped": new(brand_removed) >= s["brand_stop"], "person": new(removed) >= s["person_looks"]}


def holder_paused_until(refused, now):
    """A holder whose reports were often refused waits before the next one; None when it may report."""
    h = CARE["holder"]; xs = sorted(t for t in refused if t > now - h["days"] * DAY)
    if len(xs) < h["refused"]: return None
    until = xs[-1] + h["pause_days"] * DAY
    return until if until > now else None
