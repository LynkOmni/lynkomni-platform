"""How people find you (SEO UPDATE, blueprint 97; build table 97.6): the rules of a business's own report inside LynkGrow, on
catalog/found.v1.json. A row is a total for one day: {"day", "what": "open" or an act, "way", "page", "country", "lang", "n"}; it never
holds a person or a device. The port is ts/src/found.ts (`python3 tools/found_vectors.py` after a change)."""
import json
import os
from collections import Counter

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "found.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
LEAST = RULES["hide_below"]


def way(tag=None, referrer=""):
    """How an opening came: the tag LynkOmni's own links and codes carry, else the site before it, else the address was typed."""
    if tag in RULES["ways"]: return tag
    host = str(referrer or "").split("//")[-1].split("/")[0].split(":")[0].lower(); parts = host.split(".")
    if not host: return "typed"
    if len(parts) > 1 and any(p in RULES["search_hosts"] for p in parts[:-1]): return "search"
    return "market" if host == "shop.lynkomni.com" else "link"


def is_robot(agent):
    a = str(agent or "").lower(); return not a or any(w in a for w in RULES["robot_words"])


def groups(counts):
    """The groups that may be shown, most first, and how many belong to groups that may not. When what is left out could be worked out
    (one group alone, or fewer than LEAST together), the smallest shown group is left out too."""
    rows = sorted(((k, n) for k, n in counts.items() if n > 0), key=lambda x: (-x[1], x[0]))
    shown, few = [r for r in rows if r[1] >= LEAST], [r for r in rows if r[1] < LEAST]
    while few and shown and (len(few) == 1 or sum(n for _, n in few) < LEAST): few.insert(0, shown.pop())
    return {"shown": [list(r) for r in shown], "rest": sum(n for _, n in few) if sum(n for _, n in few) >= LEAST else 0, "hidden": bool(few)}


def change(now, before):
    """The change in basis points, rounded half away from zero; None when either time has too few to say."""
    if now < LEAST or before < LEAST: return None
    d = (now - before) * 10000; q = (2 * abs(d) + before) // (2 * before); return q if d >= 0 else -q


def report(rows, tier, period, today, facts=None):
    """The report for the days before today. facts: {"languages": the shop's own, "search_on", "no_picture": items without a picture}."""
    T = RULES["tiers"][tier]
    if period not in T["periods"]: raise ValueError("period")
    days, parts = RULES["periods"][period], T["parts"]; first = today - days
    now = [r for r in rows if first <= r["day"] < today]; opens = [r for r in now if r["what"] == "open"]; total = sum(r["n"] for r in opens)
    out = {"from": first, "to": today - 1, "total": total if total >= LEAST or total == 0 else None}
    if out["total"] is None or not total: return out
    def by(key, src=opens):
        c = Counter()
        for r in src: c[r[key]] += r["n"]
        return c
    for part, key in (("ways", "way"), ("pages", "page"), ("countries", "country"), ("languages", "lang")):
        if part in parts: out[part] = groups(by(key))
    if "acts" in parts: out["acts"] = groups(by("what", [r for r in now if r["what"] != "open"]))
    if "days" in parts and days > 1:
        c = by("day"); few = groups(c); kept = {k for k, _ in few["shown"]}; out["days"] = [[d, c[d] if d in kept or (c[d] == 0) else None] for d in range(first, today)]
    if "compare" in parts:
        before = sum(r["n"] for r in rows if first - days <= r["day"] < first and r["what"] == "open"); out["change_bp"] = change(total, before)
    if "tips" in parts: out["tips"] = tips(out, by("way"), total, facts or {})
    return out


def tips(out, ways, total, facts):
    """At most three things to do next, each from the business's own figures and settings."""
    t, found = RULES["tips"], []
    own = set(facts.get("languages", ()))
    for lang, n in out["languages"]["shown"] if "languages" in out else []:
        if own and lang not in own and n * 10000 >= total * t["language_share_bp"]: found.append({"tip": "language", "lang": lang, "n": n}); break
    if facts.get("search_on") is False: found.append({"tip": "search"})
    if facts.get("no_picture"): found.append({"tip": "pictures", "n": facts["no_picture"]})
    if not ways["code"]: found.append({"tip": "code"})
    if not ways["map"]: found.append({"tip": "map"})
    return found[:t["at_most"]]
