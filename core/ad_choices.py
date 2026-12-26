"""What a business may choose for its ads, for each platform, goal and country (ADS piece 1, improvements 212 and 214; catalog/ad-choices.v1.json).
No page and no service holds such a list itself. The page's twin is ts/src/adchoices.ts (vectors contract/vectors/ad-choices.v1.json)."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "ad-choices.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
CHOICES = {c["id"]: c for c in R["choices"]}


def entry(platform, choice):
    """What is known of this choice at this platform; {} when nobody has looked at it there. A platform without any entry takes only the base."""
    if platform in R["platforms"]: return R["platforms"][platform].get(choice, {})
    return {"how": "exact", "base": True} if choice in R["base"] else {}


def way(platform, choice, goal="", countries=()):
    """[exact, hint or no, why]: why is "" , "unknown" (not looked at there), "platform", "goal" or "country"."""
    e = entry(platform, choice)
    if not e: return ["no", "unknown"]
    if e["how"] == "no": return ["no", "platform"]
    if goal and goal in e.get("goals_no", ()): return ["no", "goal"]
    if "only" in e and (not countries or set(countries) - set(e["only"])): return ["no", "country"]
    return [e["how"], ""]


def offered(platforms, goal="", countries=(), kind=""):
    """The choices that may show: {choice: {platform: [way, why]}}, only those at least one of these platforms can keep to or take as a hint."""
    out = {}
    for c in R["choices"]:
        if kind and c["kind"] != kind: continue
        ways = {p: way(p, c["id"], goal, countries) for p in platforms}
        if any(w[0] != "no" for w in ways.values()): out[c["id"]] = ways
    return out


def used(who):
    """The choices a group's "who sees it" makes use of. A list may show the ad to people or leave them out."""
    out = [c["id"] for c in R["choices"] if c["field"] != "lists" and who.get(c["field"])]
    return out + (["lists"] if who.get("lists") else [])


def misses(platform, who, goal=""):
    """What this platform cannot keep to: [[choice, why]]. A platform with a miss never gets the ad: nothing widens in silence."""
    out = []; lands = who.get("countries", [])
    for c in used(who):
        w, why = way(platform, c, goal, lands)
        if w == "no": out.append([c, why]); continue
        e, v = entry(platform, c), who[CHOICES[c]["field"]]
        if isinstance(v, list) and len(v) > e.get("most", len(v)): out.append([c, "most"])
        if c == "places_out" and (x := next((x for k in dict.fromkeys(q["kind"] for q in v) if (x := way(platform, k, goal, lands))[0] == "no" or entry(platform, k).get("in_only")), None)): out.append([c, x[1] or "platform"])
        if c == "pin" and "km" in e and not all(e["km"][0] <= x.get("km", 0) <= e["km"][1] for x in (v if isinstance(v, list) else [v])): out.append([c, "km"])
    return out


def hints(platform, who, goal=""):
    """What this platform takes only as a hint and may go beyond: said before sending."""
    return [c for c in used(who) if way(platform, c, goal, who.get("countries", []))[0] == "hint"]


def stale(day):
    """Entries nobody has looked at for too long, the oldest first: [[platform, choice, the day it was read]]. day: YYYY-MM-DD."""
    from datetime import date
    now = date.fromisoformat(day); return sorted(([p, c, e["day"]] for p, x in R["platforms"].items() for c, e in x.items() if (now - date.fromisoformat(e["day"])).days > R["stale"]), key=lambda x: (x[2], x[0], x[1]))


def problems():
    """What is wrong with the register itself."""
    out = []
    for p, x in R["platforms"].items():
        for c, e in x.items():
            if c not in CHOICES: out.append([p, c, "choice"]); continue
            if e.get("how") not in R["ways"]: out.append([p, c, "way"])
            if e.get("source") not in R["sources"] or len(e.get("day", "")) != 10: out.append([p, c, "source"])
            if set(e) - {"how", "source", "day", "km", "most", "only", "some", "goals_no", "asks", "other", "unsure", "in_only"}: out.append([p, c, "field"])
            if p == "lynkomni" and CHOICES[c].get("person") and e["how"] != "no": out.append([p, c, "person"])
        out += [[p, c, "base"] for c in R["base"] if x.get(c, {}).get("how") != "exact"]
    if set(R["platforms"]["lynkomni"]) != set(CHOICES): out.append(["lynkomni", "", "all"])
    return out
