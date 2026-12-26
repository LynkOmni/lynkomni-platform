"""What LynkAds does beyond any single platform (ADS piece 12; improvements 218 to 220 and 224 to 232), on catalog/ad-better.v1.json. The page's twin is
ts/src/adbetter.ts (contract/vectors/ad-better.v1.json). Nothing here follows a person, chooses by itself or shows an ad to more people."""
import json, os

from core import ad_choices as CH
from core.ad_plan import together

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ad-better.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
STARTS = {x["id"]: x for x in R["starts"]}
WEEK_HALVES = [[[0, 2, 4], 0, 1440], [6, 0, 720]], [[[1, 3, 5], 0, 1440], [6, 720, 1440]]


# ---- 218: where the shop's own orders come from
def best_areas(rows, chosen=()):
    """rows: {place: orders}. ([[place, orders]] with enough orders and not chosen yet, the most first; how many places have too few to be named)."""
    A = R["areas"]; good = sorted(((p, n) for p, n in rows.items() if n >= A["least"] and p not in chosen), key=lambda x: (-x[1], x[0]))
    return [list(x) for x in good[:A["most"]]], sum(0 < n < A["least"] for n in rows.values())


# ---- 219: own ads after the same people
def _meet(a, b):
    """Whether two audiences can hold the same person: every choice both make must leave room for the other's."""
    if not set(a.get("countries", [])) & set(b.get("countries", [])): return False
    x, y = a.get("age"), b.get("age")
    if x and y and (x[0] > (999 if y[1] is None else y[1]) or y[0] > (999 if x[1] is None else x[1])): return False
    if any(a.get(f) and b.get(f) and not set(a[f]) & set(b[f]) for f in ("gender", "languages", "devices")): return False
    places = lambda w: {(f, str(r.get("name") or r.get("place", "")).strip().lower()) for f in ("regions", "cities", "postcodes", "near") for r in ([w[f]] if isinstance(w.get(f), dict) else w.get(f) or [])}  # noqa: E731
    p, q = places(a), places(b); return not (p and q) or bool(p & q)


def _alike(a, b): return [c["id"] for c in CH.R["choices"] if c.get("person") and not c.get("asks") and a.get(c["field"]) and a.get(c["field"]) == b.get(c["field"])]


def same_people(ads):
    """ads: [{id, start, end, of (the test it belongs to), groups: [{who, hours, platforms}]}]. Pairs that can reach the same people on the same days,
    on whichever platforms: [[older, newer, platforms of both or of each, the choices they share]]. Two arms of one test are meant to be alike."""
    out = []
    for i, a in enumerate(ads):
        for b in ads[i + 1:]:
            if a["start"] > b["end"] or b["start"] > a["end"] or (a.get("of") and a.get("of") == b.get("of")): continue
            hit = [(g, h) for g in a["groups"] for h in b["groups"] if _meet(g["who"], h["who"]) and together(g["hours"], h["hours"])]
            if hit: out.append([a["id"], b["id"], sorted({p for g, h in hit for p in (*g["platforms"], *h["platforms"])}), sorted({c for g, h in hit for c in _alike(g["who"], h["who"])})])
    return out


def apart():
    """Two sets of hours that never meet and are equally long: every other day, and half of Sunday each."""
    return [[[list(d) if isinstance(d, list) else [d], a, b] for d, a, b in half] for half in WEEK_HALVES]


# ---- 220: how often one person may have seen it
def times(rows):
    """rows: {platform: [times shown, people, or None where the platform does not say]}. ([low, high] in hundredths or None, the platforms without a
    number). Low when nobody is on two platforms, high when everybody of the smaller ones is on the largest: following nobody, only this can be said."""
    known = {p: v for p, v in rows.items() if v[1]}; no = sorted(p for p, v in rows.items() if not v[1] and v[0])
    if not known: return None, no
    seen = sum(v[0] for v in known.values()); return [100 * seen // sum(v[1] for v in known.values()), -(-100 * seen // max(v[1] for v in known.values()))], no


# ---- 225, 226: who has seen enough, and what worked
def tired(was, now):
    """{group: "tired"|"fresh"|"few"}. was and now: {group: [spent, results]} of the days before and of these days."""
    T = R["tired"]; out = {}
    for k in sorted({*was, *now}):
        (a, m), (b, n) = was.get(k) or [0, 0], now.get(k) or [0, 0]; m, n = m or 0, n or 0
        out[k] = "few" if m < T["least"] or n < T["least"] else "tired" if b * m * 100 >= a * n * T["pct"] else "fresh"
    return out


def worked(runs, goal):
    """runs: [{goal, who, spent, results}] of ads that ended. The audiences with the cheapest results for this goal, each once: [[who, spent, results]]."""
    by = {}
    for x in runs:
        if x["goal"] == goal and x["who"]: r = by.setdefault(json.dumps(x["who"], sort_keys=True, ensure_ascii=False), [x["who"], 0, 0]); r[1] += x["spent"]; r[2] += x["results"]
    good = [r for r in by.values() if r[2] >= R["worked"]["least"]]
    import functools
    return sorted(good, key=functools.cmp_to_key(lambda a, b: a[1] * b[2] - b[1] * a[2] or b[2] - a[2]))[:R["worked"]["most"]]


# ---- 224: does it feel at home there
def look(platform, facts):
    """What this platform itself advises and the video does not have: [[code, number]]. facts: {shapes, ms, sound, captions, first}, None where nobody has said it."""
    L = R["look"].get(platform); out = []
    if not L or not facts.get("ms"): return out
    if L["shape"] not in facts["shapes"]: out.append(["shape", 0])
    if "good" in L and facts["ms"] < L["good"][0] * 1000: out.append(["short", L["good"][0]])
    if "good" in L and facts["ms"] > L["good"][1] * 1000: out.append(["long", L["good"][1]])
    if L.get("sound") and facts.get("sound") is False: out.append(["sound", 0])
    if L.get("captions") and facts.get("captions") is False: out.append(["captions", 0])
    if "first" in L and not facts.get("first"): out.append(["first", L["first"]])
    return out


# ---- 228: what a platform offers now, beside the register
def compare(platform, choices, formats, known, going=()):
    """choices and formats: what the platform's own connection lists today; known: {format: platform} of the register; going: what is known to end.
    [[kind, id, "new" or "gone"]]. A choice nobody ever looked at there is no news of its own; one the platform lists is."""
    mine = {c for c, e in CH.R["platforms"].get(platform, {}).items() if e["how"] != "no"}; own = {f for f, p in known.items() if p == platform}; out = []
    if choices is not None: out += [["choice", c, "new"] for c in sorted(set(choices) - mine)] + [["choice", c, "gone"] for c in sorted(mine - set(choices)) if c not in going]
    if formats is not None: out += [["format", f, "new"] for f in sorted(set(formats) - own)] + [["format", f, "gone"] for f in sorted(own - set(formats)) if f not in going]
    return out


# ---- 229: booked places and their last days
def to_tell(rows, today):
    """rows: [{id, cancel_by, told: [days on which its owner was told]}]. Those to be told today, and how many days are left: once at each step of the
    register, also when a day was missed, never after the last day."""
    out = []
    for x in rows:
        left = x["cancel_by"] - today; step = next((s for s in sorted(R["cancel"]["tell"]) if left <= s), None)
        if left >= 0 and step is not None and not any(x["cancel_by"] - d <= step for d in x["told"]): out.append([x["id"], left])
    return out


def moved(was, now, days):
    """An event moved: whether the booked days still stand beside it as they did. was, now: [first, last] of the event; days: the booked ones.
    (True, or the days that would stand as before)."""
    n = now[0] - was[0]; return True if n == 0 and now[1] == was[1] else [days[0] + n, days[1] + n]


def problems():
    out = [[p, "source"] for p, x in R["look"].items() if x.get("source") not in R["sources"] or len(x.get("day", "")) != 10 or p not in CH.R["platforms"]]
    return out + [[x["id"], "start"] for x in R["starts"] if set(x["interests"]) - set(CH.R["people"]["interests"]) or x["id"] not in CH.R["people"]["interests"]]
