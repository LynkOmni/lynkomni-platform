"""How LynkMap's search orders places: the reference for services that ask it in the cloud. The same rules as LiveMap.search in
ts/src/maplive.ts; contract/vectors/map-find.v1.json (written by tools/map_find_vectors.py) keeps the two alike.

A place comes first by how well its words fit, then by how near it is. No place can pay to stand higher."""
import unicodedata

from core.location import distance_mm

LESS = 10          # a landmark or a kind counts a little less than a name


def fold(s):
    s = "".join(c for c in unicodedata.normalize("NFKD", s) if unicodedata.category(c)[0] != "M").lower()
    return " ".join("".join(c if unicodedata.category(c)[0] in "LN" else " " for c in s).split())


def differ(a, b, most):
    """How many letters differ, giving up above the limit; two neighbours that changed places count once."""
    if abs(len(a) - len(b)) > most: return most + 1
    row, before = list(range(len(b) + 1)), []
    for i in range(1, len(a) + 1):
        nxt = [i]
        for j in range(1, len(b) + 1):
            v = min(row[j] + 1, nxt[j - 1] + 1, row[j - 1] + (a[i - 1] != b[j - 1]))
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]: v = min(v, before[j - 2] + 1)
            nxt.append(v)
        if min(nxt) > most: return most + 1
        before, row = row, nxt
    return row[len(b)]


def score(text, place):
    """0 to 100: how well a place's name, landmark or kind fits every word that was searched."""
    q, best = fold(text).split(), 0
    if not q: return 0
    for what, s in (("name", place["name"]), *(("name", x) for x in (place.get("names") or {}).values()), ("landmark", place.get("landmark") or ""), ("kind", place["kind"].replace("_", " ", 1))):
        words, total = fold(s).split(), 0
        if not words: continue
        for x in q:
            most, one = 0 if len(x) < 4 else 1 if len(x) < 8 else 2, 0
            for y in words: one = max(one, 100 if x == y else 85 if y.startswith(x) and len(x) > 1 else 70 if most and differ(x, y, most) <= most else 0)
            if not one: total = 0; break
            total += one
        best = max(best, total // len(q) - (0 if what == "name" else LESS))
    return max(0, best)


def order(text, places, near, limit=10):
    """The places a person near this spot is shown, best first."""
    l = [(score(text, p), p) for p in places]
    l = [(-n, int(distance_mm(tuple(near), tuple(p["at"])) + 500) // 1000, p["place_id"]) for n, p in l if n > 0]
    return [i for _, _, i in sorted(l)][:limit]
