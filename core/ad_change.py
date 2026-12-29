"""Changing ads that run, one or many at once, and the figures a business wants to see (LynkAds, EVERY OPTION piece 2). Rules: catalog/ad-change.v1.json.
The page's twin is ts/src/adchange.ts (contract/vectors/ad-change.v1.json). Whole US cents; what a platform does not say stays unsaid."""
import json
import os
import re
import time

from core.ad_campaign import C, platform_of
from core.ad_results import FEW, each

R = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ad-change.v1.json"), encoding="utf-8"))


def swap(text, a, b):
    """One word or phrase for another, exactly as written, everywhere in a text."""
    return text.replace(a, b) if a else text


def swap_all(words, a, b):
    """The same in every line of an ad; a line that becomes empty goes, and two that become the same are one."""
    return {k: list(dict.fromkeys(y for x in v if (y := re.sub(" {2,}", " ", swap(x, a, b)).strip() if a and a in x else x))) for k, v in words.items()}


def amount(way, n, now):
    """What a budget becomes. set, add and less in cents; up and down in whole per cent of what it is now, to the nearest cent."""
    if way == "set": return n
    if way in ("add", "less"): return now + (n if way == "add" else -n)
    return now + (1 if way == "up" else -1) * ((2 * now * n + 100) // 200)


def amount_wrong(way, n):
    return way not in R["many"]["ways"] or type(n) is not int or n < 1 or (way == "up" and n > R["many"]["up_most"]) or (way == "down" and n > R["many"]["down_most"])


def many(rows, way, n):
    """rows: {ad: [budget now, spent]}. {ad: [what it becomes, why not or ""]}: "least" too small to run, "spent" less than it has used, "same"."""
    out = {}
    for i, (now, spent) in rows.items():
        x = amount(way, n, now); out[i] = [x, "least" if x < C["least"] else "spent" if x < spent else "same" if x == now else ""]
    return out


def last_wrong(start, old, new, today, held=False):
    """A new last day: "past", "longest", "held" (booked places, or a test that runs), "same"; "" when it can be."""
    if new == old: return "same"
    if held: return "held"
    return "past" if new < max(today, start) else "longest" if new - start >= C["longest"] else ""


def busy_cut(busy, last):
    """The busy days that still fit before the new last day."""
    return [[a, min(b, last), x] for a, b, x in busy if a <= last]


# ---- figures
def rate(clicks, seen):
    """Clicks for ten thousand times seen; None when one of them is not said or it was never seen."""
    return None if clicks is None or not seen else (20_000 * clicks + seen) // (2 * seen)


def thousand(spent, seen):
    """What a thousand times seen cost, to the nearest cent."""
    return None if not seen else (2_000 * spent + seen) // (2 * seen)


def figure(k, spent, results, seen, clicks):
    return {"spent": spent, "results": results, "each": each(spent, results), "seen": seen, "clicks": clicks, "rate": rate(clicks, seen), "thousand": thousand(spent, seen)}[k]


def figures(wanted):
    """The figures a business chose, in its own order; without a choice the usual ones."""
    out = list(dict.fromkeys(k for k in wanted if k in R["figures"])); return out or list(R["start"])


def at(days, k, day):
    d = max((int(x) for x, v in days.items() if int(x) <= day and k in v), default=None); return [0, 0] if d is None else (days.get(d) or days[str(d)])[k]


def between(days, k, a, b):
    """days: {day: {platform part: [seen, clicks] so far, None where it does not say}}. What came between two days."""
    x, y = at(days, k, b), at(days, k, a - 1); out = [None if p is None or q is None else max(0, p - q) for p, q in zip(x, y)]
    return [None if n is not None and 0 < n < FEW and platform_of(k) == "lynkomni" else n for n in out]


def looks(runs, by, a, b):
    """runs: [{id, days}]. {platform or ad: [seen, clicks]}; one part that does not say makes the sum unsaid, so nothing looks smaller than it is."""
    out = {}
    for c in runs:
        for k in sorted({k for v in c["days"].values() for k in v}):
            r = out.setdefault(platform_of(k) if by == "platform" else c["id"], [0, 0])
            for n, v in enumerate(between(c["days"], k, a, b)): r[n] = None if r[n] is None or v is None else r[n] + v
    return out


def mail_wrong(every, people, team):
    """The email report: how often, and who of the team gets it."""
    out = [] if every in R["mail"]["every"] else ["every"]
    if not people: out.append("nobody")
    if len(people) > R["mail"]["people"]: out.append("many")
    if set(people) - set(team): out.append("team")
    return out


def mail_due(every, last, day):
    """day: days since 1970. A week starts on Monday; a month on its first day; each one once."""
    if every == "week": now = (day + 3) // 7; was = (last + 3) // 7 if last is not None else None
    else: now, was = (time.gmtime(x * 86400)[:2] if x is not None else None for x in (day, last))
    return was is not None and now != was


def problems():
    from core.ad_learn import PARTS
    b = [f"no source {k}" for k, v in R["sources"].items() if not v.startswith("https://")]
    if set(R["start"]) - set(R["figures"]): b.append("start")
    if len(R["test"]) != len(set(R["test"])) or not PARTS: b.append("test")
    return b
