"""The one button (LynkAds; owner 25 December 2026, project doc ONE BUTTON; build section 12): On LynkOmni, Outside LynkOmni or Everywhere, on the
areas block of catalog/ad-formats.v1.json. The list of areas is made only from the registers of places and platforms. What a business keeps is what
it unticked, so an area added later comes by itself. Python reference; ts/src/adareas.ts must agree on contract/vectors/ad-areas.v1.json. US cents."""
import functools
import json
import os

from core.ad_formats import FORMAT, R, misses, status
from core.ad_reach import split
from core.ad_sales import R as SALES, S, floor

A = R["areas"]
SIDES = ("in", "out", "all")
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ads.v1.json"), encoding="utf-8") as _f:
    PLACES = json.load(_f)


# ---- the list
def listed(places=None, platforms=None, never=()):
    """Every area there is now: [{id, side, group, name (a platform's own, "" for LynkOmni's: its words are translated), platform, stream}]. LynkOmni's
    own suggestions have no outside advertiser and are not an area; neither is anything on the never list."""
    out = []
    for p in sorted(PLACES["places"] if places is None else places, key=lambda p: p["id"]):
        st = [s for s, x in S.items() if p["id"] in x["places"]]; st = next((s for s in st if s in A["sold"]), st[0] if st else "")
        if st and p["kind"] != "house" and p["id"] not in PLACES["never"] and p["id"] not in never: out.append({"id": p["id"], "side": "in", "group": A["streams"][st], "name": "", "platform": "lynkomni", "stream": st})
    for x in R["platforms"] if platforms is None else platforms:
        if x["id"] == "lynkomni": continue
        for q in x.get("parts") or [{"id": "", "name": x["name"]}]: out.append({"id": f"{x['id']}:{q['id']}" if q["id"] else x["id"], "side": "out", "group": q.get("group", x["group"]), "name": q["name"], "platform": x["id"], "stream": ""})
    return out


def feeds(a):
    """The formats that can show in this area of an outside platform."""
    part = a["id"].partition(":")[2]
    return [f for f, x in FORMAT.items() if x["platform"] == a["platform"] and (not part or A["only"].get(f, "" if part not in A["apart"] else "-") in ("", part))]


def why(a, brief, c):
    """Why an area cannot be used now, "" when it can. c: {plan, live, mine, refused, on (adverts are open in this country), locked}. What has to be
    done first comes first: locked, own (it has its own kind of advert), country, coming, join, plan, law, booking, then what the advert misses."""
    if a["id"] in c["locked"] or f"group:{a['group']}" in c["locked"]: return "locked"
    if a["side"] == "in":
        if a["stream"] not in A["sold"]: return "own"
        if not c["on"]: return "country"
        w = brief["words"].get("text") or []; return "" if any(0 < len(x.strip()) <= SALES["words"]["max"] for x in w) else "words"
    fs = feeds(a); st = {f: status(f, c["plan"], c["live"], c["mine"], c["refused"]) for f in fs}; ok = [f for f in fs if st[f] == "open"]
    if not ok: return next((k for k in ("coming", "join", "plan", "law", "booking") if k in st.values()), "own")
    left = [(f, misses(f, brief)) for f in ok]
    if not all(m for _, m in left): return ""
    few = min(len(m) for _, m in left); need = {_need(FORMAT[f]["family"], p) for f, m in left if len(m) == few for p, *_ in m}
    return next(k for k in ("words", "photo", "cards", "video", "products") if k in need)


def _need(family, part):
    if part == "products": return "products"
    if not part.startswith("file"): return "words"
    return "video" if family in ("video", "short", "sound") else "cards" if family == "cards" else "photo"


def ticked(a, off): return a["id"] not in off and f"group:{a['group']}" not in off


def rows(areas, brief, c, off):
    """The list as the business sees it: [{id, side, group, why, on}]."""
    return [{"id": a["id"], "side": a["side"], "group": a["group"], "why": (w := why(a, brief, c)), "on": not w and ticked(a, off)} for a in areas]


def chosen(rs, side): return [r["id"] for r in rs if r["on"] and side in ("all", r["side"])]


def turn(areas, off, what, on):
    """What is unticked after a tap on one area or on "group:..."; the same tap again brings the old list back."""
    if what.startswith("group:"):
        ids = {a["id"] for a in areas if f"group:{a['group']}" == what}; out = [x for x in off if x != what and x not in ids]; return sorted(out if on else [*out, what])
    a = next(a for a in areas if a["id"] == what); g = f"group:{a['group']}"
    if on and g in off: off = [x for x in off if x != g] + [b["id"] for b in areas if b["group"] == a["group"] and b["id"] != what]
    return sorted((set(off) - {what}) | (set() if on else {what}))


def sent(areas, ids, formats):
    """What a platform is really asked for: {platform: {"formats", "places" (LynkOmni's) or "without" (areas it must not use)}}. A format of an
    unticked part is not sent, and neither is one whose places the platform chooses alone once a part is unticked. Nothing ticked, not in it."""
    out = {}
    for p in dict.fromkeys(a["platform"] for a in areas if a["id"] in ids):
        mine = [a for a in areas if a["platform"] == p]; use = [a for a in mine if a["id"] in ids]; no = [a["id"] for a in mine if a["id"] not in ids]
        if p == "lynkomni": out[p] = {"formats": [], "places": [a["id"] for a in use], "without": no}; continue
        fs = [f for f in formats if any(f in feeds(a) for a in use) and not (no and f in A["itself"])]
        if fs: out[p] = {"formats": fs, "places": [], "without": no}
    return out


# ---- the money
def payers(total, weights, paid):
    """One limit, two payers: ({platform: cents}, what cannot be placed). weights: {platform: weight}; paid: what was paid ahead and is free.
    LynkOmni's part never passes it; the rest goes outside, and where nothing is outside it stays with the business."""
    out = split(total, weights); over = max(0, out.get("lynkomni", 0) - max(0, paid))
    if over:
        out["lynkomni"] -= over; rest = {k: n for k, n in weights.items() if k != "lynkomni" and n}
        for k, n in split(over, rest).items(): out[k] += n
        if rest: over = 0
    return out, over


def best_first(platforms, known, fit):
    """The order without favour: the cheapest known result first ({platform: [spent, results]}, compared as fractions), then how well the goal
    fits (small is good), then the name. LynkOmni is one name among the others."""
    def has(k): return bool(known.get(k) and known[k][1])
    def cmp(a, b):
        if has(a) != has(b): return -1 if has(a) else 1
        if has(a) and (d := known[a][0] * known[b][1] - known[b][0] * known[a][1]): return d
        return (fit.get(a, 99) - fit.get(b, 99)) or (1 if a > b else -1)
    return sorted(platforms, key=functools.cmp_to_key(cmp))


def begin(total, order):
    """A small budget begins in few places: the first of order it is good for, at least one. The others wait for results."""
    n = max(1, total // A["each"]); return order[:n], order[n:]


def newcomer(left, least):
    """What a new area starts with out of the money that is left; 0 when that is too little to begin with."""
    n = left * A["start_pct"] // 100; return n if n >= least else 0


def changed(was, now, off):
    """What the business is told when the registers changed: came (new and ticked), asks (new, but its group is unticked), left (gone)."""
    old, new = {a["id"] for a in was}, {a["id"] for a in now}; fresh = [a for a in now if a["id"] not in old]
    return {"came": [a["id"] for a in fresh if ticked(a, off)], "asks": [a["id"] for a in fresh if not ticked(a, off)], "left": [a["id"] for a in was if a["id"] not in new]}


# ---- the estimate
def own_estimate(cents, streams, indexes, room=None):
    """What cents bring on LynkOmni at today's prices: {seen: [low, high] or None, clicks: the same}. High is at the lowest price an advert may
    offer, low at dear_pct of it, because others may offer more. The money is shared evenly over the streams; places sold by the click do not
    say how often they are seen. room: {stream: the most showings its screens have}, where it is known."""
    seen, clicks, some = [0, 0], [0, 0], set()
    for st, n in split(cents, {s: 1 for s in sorted(streams)}).items():
        how = S[st]["how"][0]
        if how not in ("cpm", "cpc"): continue
        price = floor(st, how, indexes); some.add(how); box, times = (seen, 1000) if how == "cpm" else (clicks, 1); most = (room or {}).get(st) if how == "cpm" else None
        for k, x in enumerate((n * times * 100 // (price * A["dear_pct"]), n * times // price)): box[k] += x if most is None else min(x, most)
    return {"seen": seen if "cpm" in some else None, "clicks": clicks if "cpc" in some else None}


def together(parts):
    """Several estimates as one. Times seen may be added; people never are, so there is no such number. None where nobody says anything."""
    out = {}
    for k in ("seen", "clicks"): x = [p[k] for p in parts if p and p.get(k)]; out[k] = [sum(v[0] for v in x), sum(v[1] for v in x)] if x else None
    return out


def least(streams, days, day_min):
    """The smallest budget that is worth sending to these places of LynkOmni for so many days."""
    return len(streams) * max(1, days) * day_min


def advice(known, mine):
    """The one plain recommendation: (choice, reason). known: {platform: [spent, results]}; mine: the platforms connected. Only the business's own
    results speak for one side; without them Everywhere finds out, and with nothing connected LynkOmni can begin today."""
    if not mine: return "in", "begin"
    a, b = known.get("lynkomni"), [known[k] for k in sorted(known) if k != "lynkomni" and known[k][1]]
    if not (a and a[1]) or not b: return "all", "learn"
    s, n = sum(x[0] for x in b), sum(x[1] for x in b)
    if a[0] * n * 2 <= s * a[1]: return "in", "cheaper"
    if s * a[1] * 2 <= a[0] * n: return "out", "cheaper"
    return "all", "both"
