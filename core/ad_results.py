"""One result page for every platform (LynkAds; build section 12): the same campaigns by platform, by campaign and by day, for a period and
the one before it, from the running totals each platform gave. Python reference; ts/src/adresults.ts must agree on
contract/vectors/ad-results.v1.json. Whole US cents. Small numbers of LynkOmni's own places are never shown."""
from core.ad_campaign import platform_of

FEW = 5


def at(days, k, day):
    """The running total [spent, results] a platform had by the end of that day; its latest word before it when it was silent."""
    d = max((x for x, v in days.items() if x <= day and k in v), default=None)
    return days[d][k] if d is not None else [0, 0]


def between(days, k, a, b):
    x, y = at(days, k, b), at(days, k, a - 1)
    n = x[1] - y[1]
    return x[0] - y[0], 0 if platform_of(k) == "lynkomni" and n < FEW else n


def each(spent, n):
    """What one result cost, to the nearest cent; None without a result."""
    return None if n <= 0 else (2 * spent + n) // (2 * n)


def table(camps, by, a, b):
    """camps: [{id, days: {day: {key: [spent, results]}}}]. by: platform, campaign or day. Rows [key, spent, results, cost of one], the most
    spent first, days in their order; a day adds up over the platforms."""
    out = {}
    for c in camps:
        for k in sorted({k for v in c["days"].values() for k in v}):
            spans = [(d, d, d) for d in range(a, b + 1)] if by == "day" else [(platform_of(k) if by == "platform" else c["id"], a, b)]
            for key, x, y in spans:
                s, n = between(c["days"], k, x, y); r = out.setdefault(key, [0, 0]); r[0] += s; r[1] += n
    rows = [[key, s, n, each(s, n)] for key, (s, n) in out.items() if by == "day" or s or n]
    return sorted(rows, key=(lambda r: r[0]) if by == "day" else (lambda r: (-r[1], r[0])))


def total(camps, a, b):
    t = table(camps, "campaign", a, b); s, n = sum(r[1] for r in t), sum(r[2] for r in t)
    return [s, n, each(s, n)]
