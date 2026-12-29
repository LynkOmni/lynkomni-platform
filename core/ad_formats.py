"""Every advert type and format of LynkAds (owner 25 December 2026; build section 12), on catalog/ad-formats.v1.json: which are open for a
plan, a country and the connected platforms; what one brief still misses for each; and which formats suit a goal. Python reference;
ts/src/adformats.ts must agree on contract/vectors/ad-formats.v1.json."""
import json, os

from core import branding as BR

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ad-formats.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)
FAMILY = {x["id"]: x for x in R["families"]}
PLATFORM = {x["id"]: x for x in R["platforms"]}
FORMAT = {x["id"]: x for x in R["formats"]}


def tier(f): return R["tiers"].index(FORMAT[f].get("tier") or FAMILY[FORMAT[f]["family"]]["tier"])


def limit(plan, what): return R["plans"][what][R["tiers"].index(plan)]


def status(f, plan, live, chosen, refused=(), booked=(), ask=()):
    """"open", "booking" (sold by the platform's own people), "plan" (a higher plan has it), "law" (this country does not allow the
    family), "coming" (its platform is not connected in this country yet) or "join" (connected, but not one of the business's platforms).
    ask: platforms whose price has to be agreed first, and has not been; booked: those whose price was agreed, open like any other."""
    x = FORMAT[f]
    if x["family"] in refused: return "law"
    if tier(f) > R["tiers"].index(plan): return "plan"
    if x["platform"] != "lynkomni":
        if x["platform"] not in live or (x.get("once") and f not in live): return "coming"                     # once: only when the platform's connection itself offers it
        if x["platform"] not in chosen: return "join"
    return "booking" if x["platform"] in ask or (x["buy"] == "booked" and x["platform"] not in booked) else "open"


def may_join(plan, chosen):
    """One more outside platform on this plan?"""
    n = limit(plan, "platforms")
    return n < 0 or len(chosen) < n


def cuts(f, w, h, crop=None):
    """{shape: [left, top, width, height, big enough]} of one file for this format."""
    out, c = {}, crop or {}
    for s in FORMAT[f]["shapes"]:
        x, y, zoom = c.get(s) or [50, 50, 100]
        b = BR.crop_box("ad_photo", w, h, min(zoom, 300), x, y, R["ratios"][s])
        out[s] = [*b, b[2] >= R["min"][s][0] and b[3] >= R["min"][s][1]]
    return out


def misses(f, brief):
    """What this brief still misses for this format, all at once, as [part, code, number]. brief: {files: [{w, h, crop, ms}], words:
    {part: [text]}, products}. A part the format has and the brief lacks is only missing when it is the format's first part of words."""
    x, out, files = FORMAT[f], [], brief["files"]
    if x.get("post"): return [] if brief.get("post") else [["post", "none", 1]]           # it shows a post that is there already, with that post's own words and video
    need = FAMILY[x["family"]]["needs"]
    if x["shapes"] and "products" not in need:
        if not files: out.append(["files", "none", 1])
        elif "cards" in x and x["family"] != "photo":
            if len(files) < x["cards"][0]: out.append(["files", "few", x["cards"][0]])
            if len(files) > x["cards"][1]: out.append(["files", "many", x["cards"][1]])
        for i, a in enumerate(files):
            c = cuts(f, a["w"], a["h"], a.get("crop"))
            if not any(b[4] for b in c.values()): out.append([f"file{i}", "small", R["min"][x["shapes"][0]][0]])
    if "products" in need and not brief["products"]: out.append(["products", "none", 1])
    if "seconds" in x:
        v = [a["ms"] for a in files if a.get("ms")]
        if not v: out += [] if x.get("still") else [["files", "video", x["seconds"][0]]]
        elif v[0] < x["seconds"][0] * 1000: out.append(["files", "short", x["seconds"][0]])
        elif v[0] > x["seconds"][1] * 1000: out.append(["files", "long", x["seconds"][1]])
    for n, (part, (most, size)) in enumerate(x["words"].items()):
        t = [w for w in brief["words"].get(part, []) if w.strip()]
        if not t and not n: out.append([part, "none", size])
        if len(t) > most: out.append([part, "many", most])
        if any(len(w) > size for w in t): out.append([part, "long", size])
    return out


def words(f, brief):
    """The words this format is given: its own first, then the other headlines and texts of the brief (more: {part: [text]}) that fit it, up to as
    many as it takes. One that is too long for this format is left out here and never cut; it still goes where it fits."""
    out = {}
    for part, (most, size) in FORMAT[f]["words"].items():
        t = [w for w in brief["words"].get(part, []) if w.strip()]
        out[part] = [*t, *(w for w in dict.fromkeys(brief.get("more", {}).get(part, [])) if w.strip() and w not in t and len(w) <= size)][:max(most, len(t))]
    return out


def spread(brief, plan, live, chosen, refused=(), booked=(), ask=()):
    """One brief over every format it may use now: {format: what it misses}."""
    return {f: misses(f, brief) for f in FORMAT if status(f, plan, live, chosen, refused, booked, ask) == "open"}


def find(goal, have, plan, live, chosen, refused=()):
    """The formats that suit this goal with what the business has (words, photo, video, products, sound), the best first."""
    fam, out = R["goals"][goal], []
    for n, (f, x) in enumerate(FORMAT.items()):
        if x["family"] not in fam or status(f, plan, live, chosen, refused) != "open" or (x.get("post") and "post" not in have) or goal not in x.get("goals", [goal]): continue
        need = set(FAMILY[x["family"]]["needs"]) | ({"video"} if "seconds" in x and x["family"] != "sound" and not x.get("still") else set())
        if need & {"photo", "video", "products", "sound"} - set(have): continue
        out.append((-1 if "goals" in x else fam.index(x["family"]), PLATFORM[x["platform"]]["order"], n, f))
    return [x[3] for x in sorted(out)]


def problems():
    """What is wrong in the register itself (tests)."""
    out = []
    for f, x in FORMAT.items():
        if x["platform"] not in PLATFORM or x["family"] not in FAMILY: out.append((f, "unknown"))
        if any(s not in R["ratios"] for s in x["shapes"]): out.append((f, "shape"))
        if x["buy"] not in ("self", "booked"): out.append((f, "buy"))
        if x.get("tier", "free") not in R["tiers"]: out.append((f, "tier"))
        for k in ("seconds", "cards"):
            if k in x and not 0 < x[k][0] <= x[k][1]: out.append((f, k))
    for g, fam in R["goals"].items():
        if any(k not in FAMILY for k in fam): out.append((g, "goal"))
    out += [(k, "no format") for k in FAMILY if not any(x["family"] == k for x in FORMAT.values())]
    out += [(k, "no format") for k in PLATFORM if not any(x["platform"] == k for x in FORMAT.values())]
    return out
