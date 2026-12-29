"""Days, busy days, ceilings and the calendar (LynkAds; build section 12), on the plan block of catalog/ad-formats.v1.json: money let go day by
day, more of it on busy days; a most in one day and in one month over all campaigns together; and own adverts that bid against each other.
Python reference; ts/src/adplan.ts must agree on contract/vectors/ad-plan.v1.json. Whole US cents, days counted since 1970."""
import datetime

from core.ad_campaign import on_now
from core.ad_formats import R
from core.ad_reach import split

P = R["plan"]
SPANS = ("day", "month")


def times(busy, day):
    """How many times a usual day's money this day gets; where two busy stretches meet, the bigger one counts, never both."""
    return max([n for a, b, n in busy if a <= day <= b], default=1)


def busy_wrong(busy, start, end):
    """busy: [[first day, last day, times]]. What is wrong, once each: many, order, outside (not in the campaign's days), times."""
    out = ["many"] if len(busy) > P["busy"] else []
    for a, b, n in busy:
        for bad, code in ((b < a, "order"), (a < start or b > end, "outside"), (not P["times"][0] <= n <= P["times"][1], "times")):
            if bad and code not in out: out.append(code)
    return out


def shares(total, start, end, busy=()):
    """The money of each day, to the last cent; the days together are exactly the total."""
    out = split(total, {d: times(busy, d) for d in range(start, end + 1)}); return [out[d] for d in range(start, end + 1)]


def released(total, start, end, busy, today, least):
    """What may be out by today, today's own money included. What a quiet day left over stays usable; before the first day it is the first day's
    money, so that every place can be asked in time. Never less than least, never more than the total."""
    return min(total, max(least, sum(shares(total, start, end, busy)[:max(0, today - start) + 1])))


def first_of(span, day):
    """The first day of the day or the calendar month that this day belongs to."""
    if span == "day": return day
    d = datetime.date(1970, 1, 1) + datetime.timedelta(days=day); return day - d.day + 1


def base(opened, first):
    """What a campaign had spent when this span began. opened: {day: cents at that day's first look}. A day runs from its first look to the next
    day's; before the span's first look the older one counts, and late news counts in the span it is heard in: rather too much there than too little."""
    new, old = [d for d in opened if d >= first], [d for d in opened if d < first]
    return opened[min(new)] if new else opened[max(old)] if old else 0


def grant(rows, caps):
    """How much each campaign may hold now. rows: {id: {plan (what its days allow by now), now (what it was last told it may), most (what
    its platforms can still spend in all, higher than now until each has confirmed less), spent, base: {day, month}, open (it still runs)}};
    caps: {day, month}, None for no ceiling. Money still held counts as spent, so no ceiling can be passed, not even when a platform tells late.
    Less is taken from what is not spent; more is shared by what each one lacks, and only out of what nobody can spend any more."""
    out = {i: x["now"] for i, x in rows.items()}; used = lambda s, k: sum(x[k] - min(x["base"][s], x[k]) for x in rows.values())  # noqa: E731
    set_ = [s for s in SPANS if caps.get(s) is not None]; over = max([used(s, "now") - caps[s] for s in set_], default=0)
    if over > 0:
        free = {i: x["now"] - x["spent"] for i, x in rows.items() if x["open"] and x["now"] > x["spent"]}
        for i, n in split(min(over, sum(free.values())), free).items(): out[i] -= n
        return out
    lack = {i: x["plan"] - x["now"] for i, x in rows.items() if x["open"] and x["plan"] > x["now"]}
    more = min([sum(lack.values()), *(max(0, caps[s] - used(s, "most")) for s in set_)])
    for i, n in split(more, lack).items(): out[i] += n
    return out


def together(a, b):
    """Do two lists of hours ever run at the same minute of the week? One stretch always begins inside the other."""
    if not a or not b: return True
    starts = lambda h: [d * 1440 + x for days, x, _ in h for d in days]  # noqa: E731
    return any(on_now(b, m) for m in starts(a)) or any(on_now(a, m) for m in starts(b))


def one_place(who):
    """The one point a group shows around, by name; "" when it has none, several, or other places too, so that nothing is ever taken to be far apart by guess."""
    n = who.get("near") or []; n = n if isinstance(n, list) else [n]
    return n[0].get("place", "") if len(n) == 1 and not any(who.get(f) for f in ("regions", "cities", "postcodes")) else ""


def clashes(camps):
    """Own adverts that want the same place from the same people at the same time and so make each other dearer. camps: [{id, start, end, of (the
    test it belongs to, or ""), groups: [{places, countries, near, hours}]}]. Returns [[id, id, [places]]]."""
    out = []
    for i, a in enumerate(camps):
        for b in camps[i + 1:]:
            if a["start"] > b["end"] or b["start"] > a["end"] or (a["of"] and a["of"] == b["of"]): continue
            same = set()
            for g in a["groups"]:
                for h in b["groups"]:
                    far = g["near"] and h["near"] and g["near"].strip().lower() != h["near"].strip().lower()
                    if not far and set(g["countries"]) & set(h["countries"]) and together(g["hours"], h["hours"]): same |= set(g["places"]) & set(h["places"])
            if same: out.append([a["id"], b["id"], sorted(same)])
    return out


def ahead(camps, first, n):
    """The calendar: for each of n days from first, [day, the campaigns that run, the money their days give them]. camps as above, with total and busy."""
    each = {c["id"]: shares(c["total"], c["start"], c["end"], c["busy"]) for c in camps}
    return [[d, [c["id"] for c in camps if c["start"] <= d <= c["end"]], sum(each[c["id"]][d - c["start"]] for c in camps if c["start"] <= d <= c["end"])] for d in range(first, first + n)]
