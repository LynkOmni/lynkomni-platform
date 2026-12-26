"""Campaign, group, advert (LynkAds; build section 12), on the campaign block of catalog/ad-formats.v1.json: one goal and one budget at the
top, groups of places with their own hours and their own idea of who sees it, and LynkAds Spot, the whole thing from one screen. Who sees it
is about places everywhere; a choice about people goes only to an outside platform that takes it (core/ad_choices.py), never to LynkOmni's own places. Python reference;
ts/src/adcampaign.ts must agree on contract/vectors/ad-campaign.v1.json. Money is whole US cents."""
from core.ad_choices import money_wrong, people_wrong
from core.ad_formats import FORMAT, R, find
from core.ad_reach import split

C = R["campaign"]
WEEK = 7 * 1440


def key(platform, n): return platform if not n else f"{platform}.{n + 1}"             # the first group keeps the plain name
def platform_of(k): return k.split(".")[0]


def on_now(hours, minute):
    """hours: [[days, from, to]], days counted from Monday (0), minutes of the day; past midnight when to <= from. [] is always. minute: of the week."""
    if not hours: return True
    for days, a, b in hours:
        n = (b - a) if b > a else b - a + 1440
        if any((minute - (d * 1440 + a)) % WEEK < n for d in days): return True
    return False


def hours_wrong(hours):
    return any(not d or any(x not in range(7) for x in d) or not (0 <= a < 1440 and 0 <= b <= 1440) or a == b for d, a, b in hours)


def who_wrong(who):
    """What is wrong with who sees it; a part LynkAds does not know (an age group, an interest, a list of people) is refused, never ignored."""
    out = [["who", "personal"]] if set(who) - set(C["who"]) else []
    if not who.get("countries"): out.append(["who", "countries"])
    n = who.get("near"); lands = who.get("countries", []); some = n if isinstance(n, list) else [n] if n else []; out_ = who.get("places_out") or []
    if any(not x.get("place", "").strip() or not C["km"][0] <= (x.get("km") or 0) <= C["km"][1] for x in some + [x for x in out_ if x.get("kind") == "pin"]): out.append(["who", "near"])
    if any(not x.get("cc") and len(lands) != 1 for x in some): out.append(["who", "near_one"])
    if any(x.get("cc") and x["cc"] not in lands for f in ("regions", "cities", "postcodes") for x in who.get(f) or []) or any(x.get("cc") not in lands for x in out_) or any(x.get("cc") and x["cc"] not in lands for x in some): out.append(["who", "elsewhere"])
    return out + [["who", c] for c in people_wrong(who)]


def shares(total, groups):
    """{key: cents}: first over the groups by their weight, then evenly over each group's platforms. Every platform gets a share worth having;
    where the money is too little, the last platforms of the last groups are left out, never the first of all."""
    keep = [[k for k in dict.fromkeys(FORMAT[f]["platform"] for f in g["formats"])] for g in groups]
    while sum(map(len, keep)) > max(1, total // C["least"]):
        n = max(range(len(keep)), key=lambda i: (len(keep[i]), i)); keep[n].pop()
    out = {}
    for n, cents in split(total, {i: groups[i]["weight"] for i, x in enumerate(keep) if x}).items():
        out.update(split(cents, {key(k, n): 1 for k in keep[n]}))
    if out and min(out.values()) < C["least"] <= total: out = split(total, {k: 1 for k in out})
    return out


def problems(c, today):
    """Everything still wrong, all at once: [group number or -1, field, code]."""
    out = []
    if not c["name"].strip(): out.append([-1, "name", "name"])
    if c["goal"] not in R["goals"]: out.append([-1, "goal", "goal"])
    if c["total"] < C["least"]: out.append([-1, "total", "least"])
    out += [[-1, x, x] for x in money_wrong(c, c["total"])]
    if c["start"] < today: out.append([-1, "start", "past"])
    if c["end"] < c["start"]: out.append([-1, "end", "order"])
    elif c["end"] - c["start"] >= C["longest"]: out.append([-1, "end", "longest"])
    if not c["groups"]: out.append([-1, "groups", "none"])
    if len(c["groups"]) > C["groups"]: out.append([-1, "groups", "many"])
    for n, g in enumerate(c["groups"]):
        if not g["formats"]: out.append([n, "formats", "none"])
        if g["weight"] < 1: out.append([n, "weight", "weight"])
        if hours_wrong(g["hours"]): out.append([n, "hours", "hours"])
        out += [[n, *x] for x in who_wrong(g["who"])]
    return out


def spot(goal, have, plan, live, mine, total, own=()):
    """LynkAds Spot: the places for one advert made on one screen, as formats. LynkOmni's own places come first when the business may use them
    (own: those that take adverts now); then the best format of each joined platform for this goal, as many as the money is good for."""
    best = {}
    for f in find(goal, have, plan, live, mine):
        p = FORMAT[f]["platform"]
        if p != "lynkomni" or f in own: best.setdefault(p, f)
    if not best.get("lynkomni"):
        f = next((f for f in C["own_first"] if f in own and (FORMAT[f]["family"] not in ("photo", "cards", "video") or {"photo": "photo", "cards": "photo", "video": "video"}[FORMAT[f]["family"]] in have)), "")
        if f: best["lynkomni"] = f
    rows = sorted(best, key=lambda p: p != "lynkomni")
    return [best[p] for p in rows[:max(1, total // C["spot_each"])]]
