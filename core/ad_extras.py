"""What a business can add to an ad at one platform beyond its photo, video and words (LynkAds, ADS piece 8; improvements 177 and 178), on
catalog/ad-extras.v1.json. The page's twin is ts/src/adextras.ts (contract/vectors/ad-extras.v1.json). No page and no service holds such a list itself."""
import json, os, re, unicodedata

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ad-extras.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
E = {x["id"]: x for x in R["extras"]}
WIDE = re.compile("[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]")


def host(url):
    """The website of a link, without www, or "" when it is none that opens safely."""
    m = re.fullmatch(r"https://([a-z0-9.-]+\.[a-z0-9-]{2,63})(?:/[^\s]*)?", url.strip(), re.I)
    return re.sub(r"^www\.", "", m[1].lower()) if m else ""


def letters(text, wide=1): return sum(wide if WIDE.match(c) else 1 for c in text)


def fits(i, formats, goal=""):
    """The chosen kinds of ad that carry this extra; [] where it has no place or the goal is closed for it."""
    x = E[i]; return [f for f in formats if f in x["formats"]] if not goal or goal in x.get("goals", [goal]) else []


def offered(formats, goal=""): return [i for i in E if fits(i, formats, goal)]


def wrong(i, v, c, have=()):
    """What is wrong with an extra, each reason once. v: products [ids]; event {name, at: minutes, remind}; links [[words, address]]; offer: its id.
    c: {goods: {id: in stock}, offers: {id: {first, last, goods}}, first, last: days, now: minutes, link}. have: the other extras of the ad."""
    x, out = E[i], []
    if "with" in x and x["with"] not in have: out.append("with")
    if x["kind"] == "products":
        if len(v) < x["least"]: out.append("few")
        if len(v) > x["most"] or len(set(v)) < len(v): out.append("many")
        if any(not c["goods"].get(p) for p in v): out.append("gone")
    elif x["kind"] == "event":
        n = v.get("name", "").strip(); at = v.get("at"); day = at // 1440 if type(at) is int else None
        if not 1 <= len(n) <= R["name"]: out.append("name")
        if day is None or at <= c["now"] or day < c["first"]: out.append("when")
        elif x.get("ends_after") and c["last"] < day: out.append("after")
        if v.get("remind") not in x["remind"]: out.append("remind")
    elif x["kind"] == "links":
        w = [unicodedata.normalize("NFC", a.strip()) for a, _ in v]
        if len(v) < x["least"]: out.append("few")
        if len(v) > x["most"] or len({a.casefold() for a in w}) < len(w): out.append("many")
        if any(not 1 <= letters(a, x["wide"]) <= x["letters"] or re.search(r"[!►★]|^\W", a) for a in w): out.append("words")
        if any(not host(b) or host(b) != host(c["link"]) for _, b in v): out.append("site")
    else:
        o = c["offers"].get(v)
        if not o or o["last"] < c["first"] or o["first"] > c["last"]: out.append("offer")
    return out


def now(i, v, goods, offers, day, have=()):
    """What still stands of an extra today: products in stock, an offer that runs. None when it leaves; it comes back when it stands again."""
    x = E[i]
    if "with" in x and x["with"] not in have: return None
    if x["kind"] == "products": v = [p for p in v if goods.get(p)]; return v if len(v) >= x["least"] else None
    if x["kind"] == "offer": o = offers.get(v); return v if o and o["first"] <= day <= o["last"] else None
    if x["kind"] == "event": return v if v["at"] // 1440 >= day else None
    return v


def standing(extras, goods, offers, day):
    """The same for all extras of an ad, those that lean on another after it."""
    out = {}
    for i in sorted(extras, key=lambda k: "with" in E[k]):
        if (v := now(i, extras[i], goods, offers, day, out)) is not None: out[i] = v
    return out


def problems(formats):
    """What is wrong with the register itself. formats: those of catalog/ad-formats.v1.json by their id."""
    out = [[x["id"], "format", f] for x in R["extras"] for f in x["formats"] if formats.get(f, {}).get("platform") != x["platform"]]
    return out + [[x["id"], "entry"] for x in R["extras"] if x["kind"] not in R["kinds"] or x["source"] not in R["sources"] or len(x["day"]) != 10 or x.get("with", x["id"]) not in E]
