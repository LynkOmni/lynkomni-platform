"""What a business may choose for its ads, for each platform, goal and country (ADS piece 1, improvements 212 and 214; catalog/ad-choices.v1.json).
No page and no service holds such a list itself. The page's twin is ts/src/adchoices.ts (vectors contract/vectors/ad-choices.v1.json)."""
import json, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "ad-choices.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
CHOICES = {c["id"]: c for c in R["choices"]}; M, LEARN, FAIR, REPORT = R["money"], R["learning"], R["fair"], R["report"]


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


def ages(platform, age):
    """The part of an age range this platform can keep to: [from, to] (to None: and older), or None. Never a year more than was chosen."""
    e = entry(platform, "age"); a, b = age; end = 999 if b is None else b
    if "bands" in e:
        inside = [x for x in e["bands"] if x[0] >= a and (999 if x[1] is None else x[1]) <= end]
        return [inside[0][0], inside[-1][1]] if inside else None
    top = e.get("top", 65)
    if b is not None and b >= top: b = top - 1                                                      # "55 and older" is the last it knows, so 60 is not an end it can keep to
    return [a, b] if a <= top and (b is None or b >= a) else None


def _where(platform, who, goal, less):
    """The places this platform can keep to, country by country. A left-out place it cannot leave out closes the whole country there, and a country
    whose chosen places are all gone is never opened as a whole."""
    lands = list(who.get("countries", [])); own = {}; had = {}; got = {}; shut = {}
    for r in who.get("places_out") or []:
        w = way(platform, "places_out", goal, [r["cc"]]); k = way(platform, r["kind"], goal, [r["cc"]])
        if w[0] == "no" or k[0] == "no" or entry(platform, r["kind"]).get("in_only"): shut.setdefault(r["cc"], w[1] or k[1] or "platform")
    if len(who.get("places_out") or []) > entry(platform, "places_out").get("most", 10 ** 9): shut.update({r["cc"]: "most" for r in who["places_out"] if r["cc"] not in shut})
    if shut: less.append(["places_out", next(iter(shut.values())), len(shut)])
    for c in ("region", "city", "postcode", "pin"):
        f = CHOICES[c]["field"]; rows = who.get(f)
        if not rows: continue
        one = isinstance(rows, dict); rows = [rows] if one else rows; e = entry(platform, c); keep, why = [], ""
        for r in rows:
            cc = (r.get("cc") if isinstance(r, dict) else None) or (lands[0] if lands else ""); had[cc] = True; w = way(platform, c, goal, [cc] if cc else [])
            if cc in shut: continue
            if w[0] == "no": why = why or w[1]
            elif c == "pin" and "km" in e and not e["km"][0] <= (r.get("km") or 0) <= e["km"][1]: why = why or "km"
            elif len(keep) >= e.get("most", 10 ** 9): why = why or "most"
            else: keep.append(r); got[cc] = True
        if why: less.append([c, why, len([r for r in rows if ((r.get("cc") if isinstance(r, dict) else None) or (lands[0] if lands else "")) not in shut]) - len(keep)])
        if keep: own[f] = keep[0] if one else keep
    own["countries"] = [c for c in lands if c not in shut and (c not in had or c in got) and way(platform, "country", goal, [c])[0] != "no"]
    if out := [r for r in who.get("places_out") or [] if r["cc"] in own["countries"]]: own["places_out"] = out
    return own


def shuts(who):
    """The choices of this audience that shut out an age, a gender or an area (or somebody by a list or a marriage): a home, a job or a loan may have none."""
    out = [c for c in used(who) if c in FAIR["shut"] and not (c == "age" and who["age"][0] <= R["people"]["age"][0] and who["age"][1] is None)]
    return out + (["interests"] if set(who.get("interests") or []) & set(FAIR["subjects"]) else [])


def fair(platform, who):
    """What a special kind of ad (who["about"]) closes here: [[choice, why]]. fair: LynkOmni's own rule, everywhere; platform and km: the platform's own."""
    a, lands = who.get("about"), set(who.get("countries") or [])
    if a == "politics": e = FAIR["politics"].get(platform); return [] if e and not lands & set(e["off"]) else [["about", "platform"]]
    if a not in FAIR["everybody"]: return []
    out = [[c, "fair"] for c in shuts(who)]; near = who.get("near") or []; near = [near] if isinstance(near, dict) else near; on = used(who)
    for e in FAIR["platforms"].get(platform, []):
        if not lands & set(e["lands"]) or a not in e.get("about", FAIR["everybody"]): continue
        if e.get("asks") and platform not in (who.get("permits") or ()): out.append(["about", "ask"])
        out += [[c, "platform"] for c in e["no"] if c in on and [c, "fair"] not in out]
        if any((r.get("cc") or next(iter(who.get("countries") or [""]))) in e["lands"] and (r.get("km") or 0) < e.get("km", 0) for r in near): out.append(["pin", "km"])
    return out


def looks(texts):
    """The special kind these words look like, or "". A word counts where a word begins, with any ending; in writing without spaces, anywhere."""
    t = " ".join(unicodedata.normalize("NFC", str(x)) for x in texts).lower().replace("\u2019", "'")
    for k in FAIR["kinds"]:
        for w in FAIR["words"][k]:
            i = t.find(w)
            while i >= 0:
                if i == 0 or not t[i - 1].isalpha() or ord(w[0]) > 0x3000 or 0xE00 <= ord(w[0]) < 0xE80: return k
                i = t.find(w, i + 1)
    return ""


def turn(platform, who, goal=""):
    """One audience in this platform's own choices (improvement 213): (what it gets, [[choice, why, what is left]] where that is less than was
    chosen, [[choice, why]] when it cannot keep to it at all and gets nothing). Less is always narrower, never wider."""
    less, no = [], fair(platform, who); own = _where(platform, who, goal, less); lands = own["countries"]
    if not lands: return None, [], [x[:2] for x in less] or [["country", "platform"]]
    no += [[c, "gone"] for c in used(who) if c in (who.get("gone") or ()) and not any(x[0] == c for x in no)]                                                  # the platform takes it away before this ad is over
    for c in used(who):
        if CHOICES[c]["kind"] == "where": continue
        f = CHOICES[c]["field"]; v = who[f]; w, why = way(platform, c, goal, lands); e = entry(platform, c)
        if CHOICES[c].get("asks") and (w == "no" or who.get("about") in FAIR["everybody"]): continue                                     # only an offer to look further: without it the ad stays narrower
        if w == "no": no.append([c, why]); continue
        if c == "age":
            x = ages(platform, v)
            if not x: no.append([c, "bands"]); continue
            if x != list(v): less.append([c, "bands", x])
            v = x
        elif c == "devices" and "kinds" in e:
            x = [k for g in e["kinds"] if set(g) & set(v) for k in g if k in v]
            if not x: no.append([c, "kinds"]); continue
            if len(x) < len(v): less.append([c, "kinds", x])
            v = x
        elif c == "events":
            x = [y for y in v if "run" not in who or (who["run"][0] <= y["end"] + e["closes"] and who["run"][1] >= y["start"] - e["opens"])]
            if not x: no.append([c, "closed"]); continue
            if len(x) < len(v): less.append([c, "closed", [y["name"] for y in x]])
            v = x
        elif c == "words_out" and len(v) > e.get("most", len(v)): no.append([c, "most"]); continue                             # a word that is not left out would show the ad to more people
        elif isinstance(v, list) and len(v) > e.get("most", len(v)): v = v[:e["most"]]; less.append([c, "most", len(v)])
        own[f] = v
    return (None, [], no) if no else (own, less, [])


def open_days(platform, events, first, last):
    """The days an ad for these events may run at this platform inside its own days: from the first that opens to the last that closes."""
    e = entry(platform, "events"); return [max(first, min(x["start"] for x in events) - e["opens"]), min(last, max(x["end"] for x in events) + e["closes"])]


def misses(platform, who, goal=""):
    """What this platform cannot keep to at all: [[choice, why]]. A platform with a miss never gets the ad: nothing widens in silence."""
    return turn(platform, who, goal)[2]


def money(c, k=None):
    """The goal, the bid and how often one person sees it, as fields of the register: what a campaign asks of every platform beside who sees it.
    k: the platform whose target is wanted when the ad bids for profit; without a target yet it is 1, so that only the possibility is asked."""
    b = c.get("bid") or {}; g = f"goal_{c.get('goal', '')}"
    a = c.get("about") if c.get("about") in FAIR["kinds"] else c.get("looks")
    return {**({"about": a} if a else {}), **({g: True} if g in CHOICES else {}), **({"bid_each": (c.get("aims") or {}).get(k) or 1} if b and b["how"] == "profit" else {f"bid_{b['how']}": b["n"]} if b and b["how"] != "most" else {}), **({"often": c["often"]} if c.get("often") else {})}


def money_wrong(c, total):
    """What is wrong with the bid and with how often: "bid" and "often", each once. n: cents for one result, or per cent for back."""
    b, o, out = c.get("bid"), c.get("often"), []
    if b and (b.get("how") not in M["bids"] or (b["how"] != "most" and (type(b.get("n")) is not int or not ((M["back"][0] <= b["n"] <= M["back"][1]) if b["how"] == "back" else 1 <= b["n"] <= (100 if b["how"] == "profit" else total))))): out.append("bid")
    elif b and b["how"] == "profit" and c.get("goal") is not None and c["goal"] not in M["profit"]["goals"]: out.append("bid")
    if o and (type(o.get("times")) is not int or not M["times"][0] <= o["times"] <= M["times"][1] or o.get("days") not in M["days"]): out.append("often")
    return out


def learning(platform, results, days):
    """Where an ad stands in its learning since its start or last big change: ["learning", results still missing or None], ["few", missing] when the
    platform's days are over without enough, ["done", 0], or ["", 0] where the platform says nothing about it."""
    e = LEARN["platforms"].get(platform)
    if not e: return ["", 0]
    if "results" not in e: return ["learning", None] if days < 7 else ["", 0]
    left = max(0, e["results"] - results)
    return ["done", 0] if not left else ["learning" if days < e["days"] else "few", left]


def send_at(results, last, now):
    """When a change that starts the learning again goes out: now, or together with the others at the end of the day since the last one. last, now: seconds."""
    return now if not results or now - last >= LEARN["gather_hours"] * 3600 else last + LEARN["gather_hours"] * 3600


def leaves(old, new):
    """Whether the new audience leaves a place the old one had: such a change goes at once."""
    out = lambda w: {(r.get("kind"), r.get("cc"), r.get("name") or r.get("place"), r.get("km")) for r in w.get("places_out") or []}  # noqa: E731
    return bool(set(old.get("countries") or []) - set(new.get("countries") or []) or out(new) - out(old) or set(new.get("lists") or []) - set(old.get("lists") or []))


def cheaper(old, new):
    """Whether the new bid, or the new number of times, can only make the ad spend less for each result or show less often."""
    a, b = old.get("bid") or {"how": "most"}, new.get("bid") or {"how": "most"}; x, y = old.get("often"), new.get("often")
    bid = a == b or (a["how"] == b["how"] != "most" and (b["n"] > a["n"] if b["how"] == "back" else b["n"] < a["n"])) or (a["how"] == "most" and b["how"] != "most")
    return bid and (x == y or (bool(y) and (not x or (x["days"] == y["days"] and y["times"] < x["times"]))))


def people_wrong(who):
    """What is wrong with the choices about people: the choice's name, each once. Nobody under 18, and only the subjects of the register."""
    P = R["people"]; out = []; some = lambda f, known, most=99: f not in who or (isinstance(who[f], list) and 0 < len(who[f]) <= most and len(set(who[f])) == len(who[f]) and (known is None or not set(who[f]) - set(known)))  # noqa: E731
    if "age" in who and not (isinstance(who["age"], list) and len(who["age"]) == 2 and isinstance(who["age"][0], int) and P["age"][0] <= who["age"][0] <= P["age"][1] and (who["age"][1] is None or (isinstance(who["age"][1], int) and who["age"][0] <= who["age"][1] < P["age"][1]))): out.append("age")
    if not some("gender", P["genders"], 1): out.append("gender")
    if not some("interests", [*P["interests"], *P["habits"]]): out.append("interests")
    if not some("jobs", P["jobs"]): out.append("jobs")
    if not some("ready", P["interests"]): out.append("ready")
    if not some("words", None, P["words"]) or any(not str(w).strip() or len(str(w)) > P["letters"] for w in who.get("words", [])): out.append("words")
    k = who.get("knows")
    if k is not None and not (isinstance(k, dict) and k.get("how") and not set(k["how"]) - set(P["knows"]) and isinstance(k.get("days"), int) and P["days"][0] <= k["days"] <= P["days"][1]): out.append("knows")
    for f in ("similar",):
        if not some(f, None, 20): out.append(f)
    for f, known in (("devices", P["devices"]), ("systems", P["systems"])):
        if not some(f, known): out.append(f)
    if "wifi" in who and who["wifi"] is not True: out.append("wifi")
    if not some("carriers", None, P["carriers"]) or any(not str(w).strip() or len(str(w)) > P["letters"] for w in who.get("carriers", [])): out.append("carriers")
    c = who.get("phone_price"); step, top = P["phone_price"]
    if c is not None and not (isinstance(c, list) and len(c) == 2 and type(c[0]) is int and 0 <= c[0] <= top and c[0] % step == 0 and (c[1] is None or (type(c[1]) is int and c[0] < c[1] <= top and c[1] % step == 0)) and c != [0, None]): out.append("phone_price")
    c = who.get("channels")
    if c is not None and not (isinstance(c, dict) and set(c) <= {"in", "out"} and 0 < len(c.get("in", [])) + len(c.get("out", [])) <= P["channels"] and all(channel(x) for x in [*c.get("in", []), *c.get("out", [])])): out.append("channels")
    if not some("topics", None, P["topics"]) or any(not str(w).strip() or len(str(w)) > P["letters"] for w in who.get("topics", [])): out.append("topics")
    a = who.get("acts")
    if a is not None and not (isinstance(a, dict) and a.get("how") and not set(a["how"]) - set(P["acts"]) and not set(a.get("about") or []) - set(P["interests"]) and a.get("days") in P["acts_days"]): out.append("acts")
    if not some("venues", P["venues"]): out.append("venues")
    for f in ("said", "words_out"):
        if not some(f, None, P[f]) or any(not str(w).strip() or len(str(w)) > P["letters"] for w in who.get(f, [])): out.append(f)
    if not some("fans", None, P["fans"]) or any(not handle(str(w)) for w in who.get("fans", [])): out.append("fans")
    v = who.get("events")
    if v is not None and not (isinstance(v, list) and 0 < len(v) <= P["events"] and len({x.get("id") for x in v}) == len(v) and all(x.get("id") and str(x.get("name", "")).strip() and type(x.get("start")) is int and type(x.get("end")) is int and x["start"] <= x["end"] for x in v)): out.append("events")
    if not some("hashtags", None, P["hashtags"]) or any(not 0 < len(str(w)) <= 80 or any(c != "_" and unicodedata.category(c)[0] not in "LNM" for c in str(w)) for w in who.get("hashtags", [])): out.append("hashtags")
    return out


def handle(text):
    """An account name on a platform, tidied to @name, or "" when it is none."""
    m = re.fullmatch(r"(?:https://(?:www\.)?(?:x|twitter)\.com/)?@?([A-Za-z0-9_]{1,15})/?", str(text).strip()); return "@" + m[1] if m else ""


def beside(platform, avoid):
    """What an ad stands next to at one platform: (what goes there of words, accounts and level, the names of what it cannot keep to)."""
    e = R["beside"]["platforms"].get(platform, {"keeps": []}); own, no = {}, []
    for k, v in (("words", avoid.get("words") or []), ("accounts", avoid.get("accounts") or []), ("level", "strict" if avoid.get("level") == "strict" else "")):
        if v: own.update({k: v}) if k in e["keeps"] else no.append(k)
    return own, no


def channel(text):
    """A YouTube channel (@name) or video, tidied, or "" when it is neither."""
    m = re.fullmatch(r"(?:https?://)?(?:(?:www\.|m\.)?youtube\.com/)?(@[\w.-]{3,30})/?", text.strip())
    if m: return m[1]
    m = re.fullmatch(r"(?:https?://)?(?:(?:www\.|m\.)?youtube\.com/(?:watch\?v=|shorts/)|youtu\.be/)([A-Za-z0-9_-]{11})(?:[?&].*)?", text.strip())
    return m[1] if m else ""


def hints(platform, who, goal=""):
    """What this platform takes only as a hint and may go beyond: said before sending."""
    part = lambda c: c == "devices" and any(set(g) & set(who["devices"]) and set(g) - set(who["devices"]) for g in entry(platform, c).get("kinds", []))  # noqa: E731
    go = bool(who.get("alone")) and who.get("about") not in FAIR["everybody"] and way(platform, "alone", goal, who.get("countries", []))[0] != "no"
    return [c for c in used(who) if (w := way(platform, c, goal, who.get("countries", []))[0]) == "hint" or (w == "exact" and (part(c) or (go and c in R["people"]["alone"])))]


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
            if set(e) - {"how", "source", "day", "km", "most", "only", "some", "goals_no", "asks", "other", "unsure", "in_only", "bands", "top", "kinds", "good", "opens", "closes"}: out.append([p, c, "field"])
            if p == "lynkomni" and CHOICES[c].get("person") and e["how"] != "no": out.append([p, c, "person"])
        out += [[p, c, "base"] for c in R["base"] if x.get(c, {}).get("how") != "exact"]
    out += [[p, "fair", "source"] for p, es in [*FAIR["platforms"].items(), *((p, [e]) for p, e in FAIR["politics"].items())] for e in es if e.get("source") not in R["sources"] or p not in R["platforms"]]
    out += [[p, "beside", "source"] for p, e in R["beside"]["platforms"].items() if e.get("source") not in R["sources"] or p not in R["platforms"] or set(e["keeps"]) - {"level", "words", "accounts"}]
    out += [["", c, "fair"] for c in FAIR["shut"] if c not in CHOICES] + [["", w, "words"] for k in FAIR["kinds"] for w in FAIR["words"][k] if w != w.lower() or len(w) < 2]
    out += [[p, "learning", "source"] for p, e in LEARN["platforms"].items() if e.get("source") not in R["sources"] or p not in R["platforms"]]
    out += [[p, "report", "source"] for p, e in REPORT["platforms"].items() if {e.get("source"), e.get("parts"), *([e["judge"].get("source")] if "judge" in e else [])} - set(R["sources"]) or p not in R["platforms"] or e["start"][0] not in range(e["click"][0], e["click"][-1] + 1)]
    if set(R["platforms"]["lynkomni"]) != set(CHOICES): out.append(["lynkomni", "", "all"])
    return out
