"""Selling adverts (build section 12; blueprint 67.14, 79.10, 93.6), on catalog/ad-sales.v1.json and billing's AD_PRICES. This module is
the Python reference; ts/src/adsales.ts must agree on contract/vectors/ad-sales.v1.json (python3 tools/ad_sales_vectors.py after a change).

Money is whole US cents. While counting, a thousandth of a cent ("milli") is the unit, so a price for 1,000 showings never needs a
fraction; an invoice rounds down once, on the whole campaign, and what is left over joins the next one. Days are days since 1970,
times are minutes since 1970. A step returns "" when it was done, otherwise a short code of why not."""
import json, os

from core import ad_media
from services import billing

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "ad-sales.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)
with open(os.path.join(_ROOT, "catalog", "ads.v1.json"), encoding="utf-8") as _f:
    _ADS = json.load(_f)
S, P, CATS, RULES, DAY = R["streams"], billing.AD_PRICES, _ADS["categories"], _ADS["review"]["reasons"], 1440


# ---- prices
def floor(stream, how, indexes):
    """The lowest price an advert may offer: cents for cpm, cpc and month (the dearest of its countries' regional prices), or
    hundredths of a percent for a share, which is the same everywhere. indexes: each country's regional price index in hundredths."""
    base = P[stream][how]
    return base if how == "share" else max(1, max(((base * i + 50) // 100 for i in indexes), default=base))


# ---- before it is sent
def problems(ad, countries, today):
    """Everything that is still wrong, all at once, as [field, code]. countries: {code: {index, blocked, allowed, on}}."""
    st, w, out = S.get(ad["stream"]), R["words"], []
    if not st or ad["how"] not in st["how"]: return [["stream", "stream"]]
    if not ad["name"].strip(): out.append(["name", "name"])
    if not ad["places"] or any(p not in st["places"] for p in ad["places"]): out.append(["places", "places"])
    on = [countries[c] for c in ad["countries"] if c in countries]
    if not ad["countries"] or len(on) < len(ad["countries"]) or not all(c["on"] for c in on): out.append(["countries", "countries"])
    k = ad["category"]
    if k not in R["about"] + CATS["blocked"] + CATS["age_sensitive"] + CATS["regulated"]: out.append(["category", "category"])
    elif k in CATS["blocked"] or any(k in c["blocked"] for c in on): out.append(["category", "never"])
    elif k in CATS["age_sensitive"] and not all(k in c["allowed"] for c in on): out.append(["category", "age"])
    elif k in CATS["regulated"] and any(c not in ad["licensed"] for c in ad["countries"]): out.append(["category", "licence"])
    if not ad["words"] or any(not x.strip() for x in ad["words"].values()): out.append(["words", "words"])
    elif any(len(x) > w["max"] for x in ad["words"].values()): out.append(["words", "long"])
    low = floor(ad["stream"], ad["how"], [c["index"] for c in on])
    if ad["price"] < low or (ad["how"] == "share" and ad["price"] != low): out.append(["price", "price"])
    if ad["start"] < today: out.append(["start", "past"])
    if ad["end"] < ad["start"]: out.append(["end", "order"])
    elif ad["end"] - ad["start"] >= R["days"]["longest"]: out.append(["end", "longest"])
    if ad["how"] == "month":
        if ad["total"] != sponsor_cents(ad): out.append(["total", "fixed"])
    else:
        if ad["day"] < P["day_min"]: out.append(["day", "day"])
        if ad["total"] < ad["day"]: out.append(["total", "total"])
    return out + ad_media.problems(ad["stream"], ad.get("media"))


def sponsor_cents(ad):
    """A sponsor pays its price for each started month, in each country."""
    m = R["days"]["month"]
    return ad["price"] * len(ad["countries"]) * max(0, (ad["end"] - ad["start"] + m) // m)


def signs(words, media=None):
    """What LynkAssist points out to the person who looks (automation ads-prescreen): signs only, it never decides."""
    w, out = R["words"], set()
    for x in list(words.values()) + ad_media.texts(media):
        low = x.lower()
        if x.upper() == x and sum(c.lower() != c for c in x) >= w["min_shout"]: out.add("shout")
        if any(k in low for k in ("http", "www.", ".com")): out.add("link")
        if sum("0" <= c <= "9" for c in x) >= w["phone_digits"]: out.add("phone")
        if any(k in low for k in w["promises"]): out.add("promise")
        if "!!" in x: out.add("marks")
    return sorted(out | set(ad_media.signs(media)))


# ---- what it costs
def spent(ad, days):
    """What a campaign has cost so far, in milli. days: {day: [how many count, their value in cents]}; never above the budget for a day
    or in all, whatever a device without internet showed."""
    out = 0
    for n, value in days.values():
        d = n * ad["price"] if ad["how"] == "cpm" else n * ad["price"] * 1000 if ad["how"] == "cpc" else value * ad["price"] // 10
        out += min(d, ad["day"] * 1000)
    return min(out, ad["total"] * 1000)


def may_show(ad, at, today, so_far, local=None):
    """Whether an approved advert may be handed out now. today and so_far: milli spent today and in all.
    local: the day it is where the screen stands, so the first and last day begin and end by its own clock; the money of a day follows one clock (UTC)."""
    minute = at % DAY
    if not ad["start"] <= (at // DAY if local is None else local) <= ad["end"]: return False
    if ad["how"] == "month": return True
    return so_far < ad["total"] * 1000 and today < ad["day"] * 1000 * min(DAY, minute + R["pacing"]["ahead_minutes"]) // DAY


def alert(ad, day, so_far):
    """"ended", "low" or "": what the advertiser is told, each once."""
    if day > ad["end"] or (ad["how"] != "month" and so_far >= ad["total"] * 1000): return "ended"
    return "low" if ad["how"] != "month" and so_far * 100 >= ad["total"] * 1000 * R["pacing"]["low_pct"] else ""


# ---- odd clicks
def odd(clicks, views):
    """The signs that ask a person to look. clicks: [id, shop, device, at]; views: {shop: how many were seen}. Each find names its clicks."""
    v, out, by_dev, by_shop = R["invalid"], [], {}, {}
    for c in sorted(clicks, key=lambda c: (c[3], c[0])): by_dev.setdefault((c[1], c[2]), []).append(c); by_shop.setdefault(c[1], []).append(c)
    for (shop, dev), cs in sorted(by_dev.items()):
        hit = set()
        for i in range(len(cs) - v["burst"] + 1):
            if cs[i + v["burst"] - 1][3] - cs[i][3] < v["burst_minutes"]: hit |= {c[0] for c in cs[i:i + v["burst"]]}
        if hit: out.append({"sign": "burst", "shop": shop, "device": dev, "clicks": sorted(hit)})
    for shop, cs in sorted(by_shop.items()):
        if len(cs) >= v["shop_clicks"] and len(cs) * 100 >= views.get(shop, 0) * v["shop_pct"]:
            out.append({"sign": "rate", "shop": shop, "device": "", "clicks": sorted(c[0] for c in cs)})
    return out


# ---- the month's invoice
def month_doc(rows):
    """rows: [{id, spent (cents so far), billed, managed, fee_billed}]. One line for each campaign with something new; a credit note
    when more is paid back than owed."""
    lines = []
    for x in rows:
        fee = x["spent"] * P["managed_bps"] // 10_000 if x["managed"] else 0
        a, f = x["spent"] - x["billed"], fee - x["fee_billed"]
        if a or f: lines.append({"id": x["id"], "amount": a, "fee": f})
    t = sum(x["amount"] + x["fee"] for x in lines)
    return {"kind": "invoice" if t > 0 else "credit" if t < 0 else "none", "lines": lines, "total": abs(t)}


class Sales:
    """Each advertiser's adverts and invoices. teams: {person: advertiser it works for, or "staff"}."""
    def __init__(s, teams=None): s.teams, s.ads, s.docs = teams if teams is not None else {}, {}, []

    def _own(s, who, i):
        a = s.ads.get(i)
        return a if a and s.teams.get(who) == a["advertiser"] else None

    def draft(s, who, i, ad):
        """Keep a draft, or the changed version of one. A running advert's words never change here (words). LynkOmni's people may draft a
        managed campaign for an advertiser; only the advertiser itself sends it, which is its yes to the plan and the service fee."""
        org, a = s.teams.get(who, ""), s.ads.get(i)
        if org == "staff" and ad["managed"]: org = ad.get("advertiser", "")
        if not org or org == "staff" or (a and a["advertiser"] != org): return "not_yours"
        if a and a["state"] not in ("draft", "change"): return "state"
        s.ads[i] = {**ad, "media": ad.get("media"), "id": i, "advertiser": org, "maker": who, "state": "draft", "sent": None, "due": None, "by": "", "rule": "", "why": "", "decided": None, "new": None, "new_media": None, "told": []}
        return ""

    def send(s, who, i, countries, at):
        a = s._own(who, i)
        if not a: return "not_yours"
        if a["state"] != "draft": return "state"
        if problems(a, countries, at // DAY): return "problems"
        a.update(state="checking", sent=at, due=at + R["look"]["hours"] * 60)
        return ""

    def words(s, who, i, words, at, media=None):
        """New words, or new words and files, for an advert that runs: the old ones go on showing until a person has looked. media is
        {"now": the block, or None for words alone}; left out, the files stay as they are."""
        a = s._own(who, i)
        if not a: return "not_yours"
        if a["state"] not in ("approved", "paused"): return "state"
        if not words or any(not x.strip() or len(x) > R["words"]["max"] for x in words.values()): return "problems"
        if media and ad_media.problems(a["stream"], media["now"]): return "problems"
        a.update(new=dict(words), new_media=media, sent=at, due=at + R["look"]["hours"] * 60, maker=who)
        return ""

    def waiting(s): return [a["id"] for a in sorted(s.ads.values(), key=lambda a: (a["due"] or 0, a["id"])) if a["state"] == "checking" or a["new"]]

    def look(s, who, i, outcome, rule, why, at):
        a = s.ads.get(i)
        if s.teams.get(who) != "staff": return "role"
        if not a or not (a["state"] == "checking" or a["new"]): return "missing"
        if a["maker"] == who: return "own"
        if outcome not in R["look"]["outcomes"]: return "outcome"
        if outcome in R["look"]["needs_rule"] and rule not in RULES: return "rule"
        if outcome in R["look"]["needs_rule"] and not why.strip(): return "why"
        if a["new"]:
            if outcome == "approved":
                a["words"] = a["new"]
                if a["new_media"]: a["media"] = a["new_media"]["now"]
            a["new"] = a["new_media"] = None
        else: a["state"] = outcome
        a.update(by=who, rule="" if outcome == "approved" else rule, why="" if outcome == "approved" else why.strip(), decided=at, due=None)
        return ""

    def pause(s, who, i, on):
        a = s._own(who, i)
        if not a: return "not_yours"
        if a["state"] != ("approved" if on else "paused"): return "state"
        a["state"] = "paused" if on else "approved"
        return ""

    def end(s, who, i):
        a = s._own(who, i)
        if not a: return "not_yours"
        if a["state"] not in ("approved", "paused", "checking", "change", "draft"): return "state"
        a.update(state="ended", new=None, new_media=None, due=None)
        return ""

    def budget(s, who, i, day, total, so_far):
        """A new budget needs no new look; it never goes below what is already spent (so_far, milli)."""
        a = s._own(who, i)
        if not a: return "not_yours"
        if a["state"] not in ("approved", "paused") or a["how"] == "month": return "state"
        if day < P["day_min"]: return "day"
        if total < day or total * 1000 < so_far: return "total"
        a.update(day=day, total=total, told=[x for x in a["told"] if x != "low"])
        return ""

    def tell(s, i, day, so_far):
        """What to tell the advertiser now, each thing once; an advert that is over ends by itself."""
        a = s.ads[i]
        if a["state"] not in ("approved", "paused"): return ""
        k = alert(a, day, so_far)
        if k == "ended": a["state"] = "ended"
        if not k or k in a["told"]: return ""
        a["told"].append(k)
        return k

    # ---- invoices
    def close_month(s, org, month, so_far, at):
        """One document a month. so_far: {advert: cents spent}. None when nothing is new."""
        if any(d["org"] == org and d["month"] == month for d in s.docs): return None
        def was(i, k): return sum(l[k] for d in s.docs for l in d["lines"] if l["id"] == i)
        doc = month_doc([{"id": i, "spent": so_far.get(i, 0), "billed": was(i, "amount"), "managed": s.ads[i]["managed"], "fee_billed": was(i, "fee")} for i in sorted(s.ads) if s.ads[i]["advertiser"] == org])
        if doc["kind"] == "none": return None
        d = {**doc, "n": len(s.docs) + 1, "org": org, "month": month, "at": at, "due": at + R["invoice"]["due_days"] * DAY if doc["kind"] == "invoice" else None, "paid": None}
        s.docs.append(d)
        return d

    def paid(s, n, at):
        """Only the payment partner's own answer calls this."""
        d = next((d for d in s.docs if d["n"] == n), None)
        if not d or d["kind"] != "invoice" or d["paid"] is not None: return "missing"
        d["paid"] = at
        return ""

    def held(s, org, at): return any(d["org"] == org and d["kind"] == "invoice" and d["paid"] is None and at >= d["due"] + R["invoice"]["hold_days"] * DAY for d in s.docs)

    def running(s, i, at, today, so_far, local=None):
        a = s.ads[i]
        return a["state"] == "approved" and may_show(a, at, today, so_far, local) and not s.held(a["advertiser"], at)
