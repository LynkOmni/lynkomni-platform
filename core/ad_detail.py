"""What a platform says about one ad beyond spent and results (LynkAds, ADS piece 7; improvements 179 to 182), and the target of an ad that bids for
profit (222). Rules: "report" and "money.profit" of catalog/ad-choices.v1.json. The page's twin is ts/src/addetail.ts (contract/vectors/ad-detail.v1.json).
Whole US cents; nothing is worked out in a platform's place."""
import re

from core import ad_choices as CH
from core.ad_areas import listed
from core.ad_insight import COSTS
from core.ad_lead import private
from core.ad_results import FEW, each

P, X = CH.REPORT["platforms"], CH.M["profit"]
AREAS = {a["id"] for a in listed()}
_AGE = re.compile(r"\d{2}(-\d{2}|\+)")


def known(kind, key):
    if kind == "country": return bool(re.fullmatch("[A-Z]{2}", key))
    if kind == "shown": area, _, spot = key.partition("/"); return area in AREAS and (not spot or spot in CH.REPORT["spots"])
    if kind in ("town", "search"): return bool(key.strip()) and len(key) <= CH.REPORT["letters"] and not (kind == "search" and private(key))      # nobody's number or address is shown because somebody typed it in a search
    return key in CH.REPORT["genders"] if kind == "gender" else key in CH.R["people"]["devices"] if kind == "device" else key in map(str, range(24)) if kind == "hour" else bool(_AGE.fullmatch(key))


def parts(kind, rows, spent, results):
    """rows: {key: [spent, results or None]} as the platform gives them, beside the whole [spent, results] of the same days. Returns {"rows": [[key,
    spent, results, cost of one, weak]], "rest": [spent, results]}: rest is what the platform did not put anywhere, and what it calls by a name
    nobody knows. results is None where the platform says nothing, and "few" for 1 to 4 people of an age or a gender. weak: a result costs more
    than twice what it costs on the whole, or enough for ten such results was spent and none came."""
    out, s, n, whole = [], 0, 0, each(spent, results)
    for k in sorted(rows, key=lambda x: (int(x) if kind == "hour" and x.isdigit() else 0, x)):
        if not known(kind, k): continue
        a, b = rows[k]; s += a; n += b or 0; few = kind in ("age", "gender") and b is not None and 0 < b < FEW; e = None if few or not b else each(a, b)
        out.append([k, a, "few" if few else b, e, bool(whole) and b is not None and not few and (e > 2 * whole if e is not None else a > 10 * whole)])
    hid = any(r[2] == "few" for r in out)
    return {"rows": out, "rest": [max(0, spent - s), None if hid or any(r[2] is None for r in out) else max(0, results - n)]}


def video(v):
    """v: how many started, reached a quarter, half, three quarters and the end. {"of": each in ten thousandths of those who started, "left": the part
    where most people left, 0 to 3, or None}; None when the platform does not say, or says more people reached a later part than an earlier one."""
    if not v or len(v) != 5 or v[0] <= 0 or any(b > a for a, b in zip(v, v[1:])): return None
    lost = [a - b for a, b in zip(v, v[1:])]
    return {"of": [(20_000 * x + v[0]) // (2 * v[0]) for x in v], "left": lost.index(max(lost)) if max(lost) else None}


def judged(platform, says, seen):
    """says: {fit, pull, page: 1 below the others, 2 like them, 3 above}. The parts, the worst first: [[part, level]]; "few" while the ad was not shown
    often enough to be judged; None where the platform judges nothing."""
    j = P.get(platform, {}).get("judge")
    if not j: return None
    if seen is not None and seen < j.get("least", 0): return "few"
    r = [[k, says[k]] for k in CH.REPORT["judged"] if says and says.get(k) in (1, 2, 3)]
    return sorted(r, key=lambda x: x[1]) if r else None


def days_ok(platform, click, view):
    e = P.get(platform)
    return bool(e) and type(click) is int and type(view) is int and (e["click"][0] <= click <= e["click"][1] and e["view"][0] <= view <= e["view"][1] if e.get("any") else click in e["click"] and view in e["view"])


def counted(past, a, b):
    """past: [[from day, click, view]] in order. The days a sale counts for, as they were from day a to day b, each once, the newest last."""
    out = []
    for n, (d, c, v) in enumerate(past):
        first, last = a if not n else d, past[n + 1][0] - 1 if n + 1 < len(past) else b               # the first ones counted from the beginning
        if first <= last and first <= b and last >= a and out[-1:] != [[c, v]]: out.append([c, v])
    return out


# ---- bid for profit
def margin(orders):
    """orders: the latest first, [{state, value, goods, delivery, fees, tax}]. [what is left of them all together, sales kept] over the latest ones whose
    costs are known, or None with too few. A returned order brought nothing, and its delivery and fees were still paid."""
    s = n = seen = 0
    for o in orders:
        kept = o["state"] == "confirmed"; names = COSTS if kept else ("delivery", "fees")
        if any(o.get(x) is None for x in (("value", *names) if kept else names)): continue
        s += (o["value"] if kept else 0) - sum(o[x] for x in names); n += kept; seen += 1
        if seen == X["orders"]: break
    return [s, n] if n >= X["least"] else None


def aim(m, share, counted_, says):
    """The most one result may cost at this platform, in cents: the part of what a sale leaves that may go to the ad, made smaller where the platform
    says more results than the shop counted sales. 0 when a sale leaves nothing; None when nobody knows yet."""
    if not m: return None
    s, n = m
    if s <= 0: return 0
    a, b = (counted_, says) if says >= X["least"] and counted_ < says else (1, 1)
    return max(1, s * share * a // (n * 100 * b))


def moves(old, new):
    """Whether the target has moved enough to be sent."""
    return new != old and (old is None or new is None or abs(new - old) * 100 > old * X["move_pct"])
