"""Ready for an ad (LynkAds, build section 12; improvements 94, 130 and 149): the public holidays that are coming in the shop's country, the
product list looked at before a platform refuses it, and the subjects and sites an ad never stands beside. The page's twin is
ts/src/adready.ts (vectors contract/vectors/ad-ready.v1.json)."""
import re

from core.ad_formats import R

A = R["avoid"]
AHEAD, LEAD, NAME = 90, 7, 150                                                            # days looked ahead, days an ad begins before, letters of a product's name
PART = re.compile(r"[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?")
STOPS = ("no_name", "no_price", "none_left")                                              # these keep a product out of an ad; the others only make it weaker


def seasons(days, today, ahead=AHEAD, lead=LEAD):
    """days: [day, whether only estimated]. [{day, first, estimated}] of the ones still to come, the nearest first; a run of days is one season."""
    out = []; end = None
    for d, sure in sorted((int(d), not e) for d, e in days):
        if today <= d <= today + ahead and (end is None or d > end + 1): out.append({"day": d, "first": max(today, d - lead), "estimated": not sure})
        if d >= today: end = d
    return out


def doctor(goods):
    """goods: [{id, name, cents, left, photo}], None for what is not known. {id: [what is wrong]}, only of those with something wrong."""
    out, seen = {}, {}
    for g in goods: n = " ".join((g["name"] or "").split()).lower(); seen[n] = seen.get(n, 0) + 1
    for g in goods:
        n = " ".join((g["name"] or "").split()); bad = []
        if not n: bad.append("no_name")
        elif len(n) > NAME: bad.append("long_name")
        if n and seen[n.lower()] > 1: bad.append("same_name")
        if len(n) > 7 and n == n.upper() and n != n.lower(): bad.append("capitals")
        if g["cents"] is not None and g["cents"] <= 0: bad.append("no_price")
        if g["photo"] is False: bad.append("no_photo")
        if g["left"] is not None and g["left"] <= 0: bad.append("none_left")
        if bad: out[g["id"]] = bad
    return out


def avoid(chosen):
    """The subjects no ad stands beside: those that are never allowed, and those the business chose."""
    return [*A["always"], *(k for k in A["choose"] if k in chosen)]


def site(text):
    """A site as it is kept: its name alone, in small letters. "" when it is none."""
    s = text.strip().lower(); s = s.split("://", 1)[1] if "://" in s else s
    for c in "/?#: ": s = s.split(c, 1)[0]
    s = s.removeprefix("www."); parts = s.split(".")
    return s if len(s) <= 253 and len(parts) > 1 and len(parts[-1]) > 1 and parts[-1][0].isalpha() and all(PART.fullmatch(p) for p in parts) else ""
