"""Where an ad shows (ADS piece 2; improvements 161, 162, 216 and 217): one list of places for every platform, a pasted list, places found by any of
their names, an area as distances that never leave it, and whether the audience is too narrow or too wide. The rules of which platform takes which
place are only in core/ad_choices.py. The page's twin is ts/src/adwhere.ts (vectors contract/vectors/ad-where.v1.json).

A place: {kind, cc, name, id, at, km, out}. kind: country, region, city, postcode or pin; id and at (micro-degrees) come from LynkMap; out: left out."""
import re, unicodedata

from core.ad_formats import R
from core.location import distance_mm, in_zone, lon_diff, off_line_mm

W = R["where"]
FIELD = {"region": "regions", "city": "cities", "postcode": "postcodes", "pin": "near"}


def fold(s):
    """A name without capitals, marks and signs, in any script."""
    s = "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.category(c).startswith("M")).lower()
    return " ".join("".join(c if unicodedata.category(c)[0] in "LN" else " " for c in s).split())


def differ(a, b, most):
    """How many letters differ (one swapped pair counts once), giving up above most."""
    if abs(len(a) - len(b)) > most: return most + 1
    row, before = list(range(len(b) + 1)), []
    for i in range(1, len(a) + 1):
        new = [i]
        for j in range(1, len(b) + 1):
            v = min(row[j] + 1, new[j - 1] + 1, row[j - 1] + (a[i - 1] != b[j - 1]))
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]: v = min(v, before[j - 2] + 1)
            new.append(v)
        if min(new) > most: return most + 1
        before, row = row, new
    return row[len(b)]


def find(index, text, countries=(), most=8):
    """Places by any of their names. index: [{id, kind, cc, names, at}]. [[id, how]], how: same, begins or like; the surest first, never a guess between two."""
    q = fold(text); out = []
    if not q: return []
    slack = 0 if len(q) < 5 else 1 if len(q) < 9 else 2
    for p in index:
        if countries and p["cc"] not in countries: continue
        names = [fold(n) for n in p["names"]]; d = min((differ(q, n, slack) for n in names if n), default=slack + 1)
        rank = 0 if q in names else 1 if any(n.startswith(q) for n in names) else 2 if d <= slack else 3
        if rank < 3: out.append([rank, d if rank == 2 else 0, names[0], p["id"]])
    return [[i, ("same", "begins", "like")[r]] for r, _, _, i in sorted(out)[:most]]


def _digits(s): return "".join(str(unicodedata.digit(c)) if unicodedata.category(c) == "Nd" else c for c in s)


def pasted(text, index, countries, lands):
    """A pasted list, one place in a line: "Douala, 20 km", "DE 10115", "-Yaounde" (left out). Returns (places, [[line, text, why, [ids meant]]]);
    a line with two possible places or a name nobody knows waits for a person. countries: those chosen; lands: every country code there is."""
    good, bad, seen = [], [], set(); by = {p["id"]: p for p in index}
    for n, raw in enumerate(text.splitlines(), 1):
        s = _digits(raw).strip()
        if not s: continue
        out = s[0] in "-\u2212\u2013"; s = s[1:].strip() if out else s; km = None
        m = re.search(r"(?:[,;]\s*(\d{1,4})\s*(km|mi)?|\s(\d{1,4})\s*(km|mi))$", s, re.I)
        if m: km = int(m[1] or m[3]); km = (km * 1609 + 500) // 1000 if (m[2] or m[4] or "").lower() == "mi" else km; s = s[:m.start()].strip()
        same = [i for i, how in find(index, s, countries) if how == "same"]; p = None
        if len(same) == 1: x = by[same[0]]; p = {"kind": x["kind"], "cc": x["cc"], "name": x["names"][0], "id": x["id"], "at": x["at"]}
        elif len(same) > 1: bad.append([n, raw.strip(), "which", same]); continue
        elif s.upper() in lands: p = {"kind": "country", "cc": s.upper(), "name": s.upper(), "id": s.upper(), "at": None}
        elif re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 -]{1,9}", s) and re.search(r"\d", s):
            c = re.match(r"([A-Za-z]{2})[ -](?=.*\d)", s); cc = c[1].upper() if c and c[1].upper() in lands else countries[0] if len(countries) == 1 else ""
            if not cc: bad.append([n, raw.strip(), "country", []]); continue
            code = (s[3:] if c and c[1].upper() == cc else s).upper(); p = {"kind": "postcode", "cc": cc, "name": code, "id": f"{cc}:{code}", "at": None}
        else: bad.append([n, raw.strip(), "meant" if (l := [i for i, _ in find(index, s, countries, 3)]) else "unknown", l]); continue
        if km is not None and (p["at"] is None or not W["km"][0] <= km <= W["km"][1]): bad.append([n, raw.strip(), "km", []]); continue
        if km is not None: p["kind"] = "pin"
        if (p["id"], p["kind"]) in seen: bad.append([n, raw.strip(), "twice", []]); continue
        seen.add((p["id"], p["kind"])); good.append({**p, "km": km if km is not None else W["near"] if p["kind"] == "pin" else None, "out": out})
    return good, bad


def put(places, new):
    """A place joins the list: the same one is replaced, and in one country the whole country and a part of it never stand together."""
    keep = [p for p in places if (p["kind"], p["id"]) != (new["kind"], new["id"])]
    if not new["out"]: keep = [p for p in keep if p["out"] or p["cc"] != new["cc"] or (p["kind"] == "country") == (new["kind"] == "country")]
    return [*keep, new]


def who(places):
    """The list as "who sees it" (the fields of catalog/ad-choices.v1.json). countries holds every country with a place in it."""
    on = [p for p in places if not p["out"]]; out = {"countries": list(dict.fromkeys(p["cc"] for p in on))}
    row = lambda p: {"cc": p["cc"], "name": p["name"], **({"place": p["name"], "km": p["km"], "at": p["at"]} if p["kind"] == "pin" else {})}  # noqa: E731
    for k, f in FIELD.items():
        if x := [row(p) for p in on if p["kind"] == k]: out[f] = x
    if x := [{"kind": p["kind"], **row(p)} for p in places if p["out"]]: out["places_out"] = x
    return out


def only(who, countries):
    """The same audience in these countries only: places of other countries leave it (one country after another, services/ad_world.py)."""
    out = {**who, "countries": list(countries)}
    for f in ("regions", "cities", "postcodes", "near", "places_out"):
        if isinstance(who.get(f), list): out[f] = [r for r in who[f] if r.get("cc") in out["countries"]]
        if f in out and not out[f]: del out[f]
    return out


def wrong(places):
    """What is wrong with the list: none, many, out (a place left out of a country where nothing shows), or km."""
    on = {p["cc"] for p in places if not p["out"]}; bad = []
    if not on: bad.append("none")
    if len(places) > W["most"]: bad.append("many")
    if any(p["out"] and p["cc"] not in on for p in places): bad.append("out")
    if any(p["kind"] == "pin" and not (isinstance(p["km"], int) and W["km"][0] <= p["km"] <= W["km"][1]) for p in places): bad.append("km")
    return bad


def _move(lon, east): x = lon + east; return x - 360_000_000 if x > 180_000_000 else x + 360_000_000 if x < -180_000_000 else x


def inside(points, most=60):
    """An area drawn on LynkMap, or where the shop delivers, as distances around points: [[lat, lon, km]], the largest first. Every one stays inside the
    area, so nothing shows where the shop does not deliver; what is left between them is told as the share of the area that is reached (per cent)."""
    z = {"shape": "polygon", "points": [tuple(p) for p in points]}; line = [*z["points"], z["points"][0]]; w = [lon_diff(points[0][1], p[1]) for p in points]
    s, n, a, b = min(p[0] for p in points), max(p[0] for p in points), min(w), max(w); got = []
    at = lambda i, j, k: (s + (n - s) * (2 * i + 1) // (2 * k), _move(points[0][1], a + (b - a) * (2 * j + 1) // (2 * k)))  # noqa: E731
    k = W["grid"]; spots = [(c, off_line_mm(c, line)) for i in range(k) for j in range(k) if in_zone(c := at(i, j, k), z)]
    for r in W["rings"]:
        for c, edge in spots:
            if len(got) >= most: break
            if edge >= r * 1_000_000 and all(distance_mm(c, (g[0], g[1])) >= max(r, g[2]) * 1_000_000 for g in got): got.append([c[0], c[1], r])
    hit = sum(any(distance_mm(c, (g[0], g[1])) <= g[2] * 1_000_000 for g in got) for c, _ in spots)
    return got, hit * 100 // len(spots) if spots else 0


def verdict(people, seen=None):
    """narrow, good, wide, or "" when nobody has said how many people there are. people and seen: [low, high] or None; seen: how often the budget may show it."""
    if not people: return ""
    if people[1] < W["narrow"] or (seen and seen[0] > people[1] * W["often"]): return "narrow"
    return "wide" if seen and seen[1] * W["wide"] < people[0] else "good"
