"""Learning from adverts without fooling anybody (LynkAds; build section 12), on the learn block of catalog/ad-formats.v1.json: a test of two
adverts that names a winner only when luck is a poor explanation, and a guess of the results that is compared with what happened. Python
reference; ts/src/adlearn.ts must agree on contract/vectors/ad-learn.v1.json. Whole numbers and exact fractions only."""
from fractions import Fraction as Fr
from math import isqrt

from core.ad_campaign import platform_of
from core.ad_formats import R
from core.ad_results import FEW, at

T, G = R["learn"]["test"], R["learn"]["guess"]
PARTS = ("words", "headline", "files", "link", "places", "hours", "who", "bid")


# ---- a test of two adverts
def differs(a, b):
    """What is not the same in two adverts; a test needs exactly one, or nobody can say what made the difference."""
    return [k for k in PARTS if a.get(k) != b.get(k)]


def day_of(days, k, d):
    x, y = at(days, k, d), at(days, k, d - 1); return x[0] - y[0], x[1] - y[1]


def pairs(a, b, first, last):
    """{platform: [spent A, results A, spent B, results B]} over the days on which both spent there. A platform of LynkOmni with a small
    number on either side is left out, so nobody can be found in it."""
    out = {}
    for k in sorted({k for v in a.values() for k in v} & {k for v in b.values() for k in v}):
        r = [0, 0, 0, 0]
        for d in range(first, last + 1):
            (sa, na), (sb, nb) = day_of(a, k, d), day_of(b, k, d)
            if sa > 0 and sb > 0: r = [r[0] + sa, r[1] + max(0, na), r[2] + sb, r[3] + max(0, nb)]
        if r[0] and not (platform_of(k) == "lynkomni" and min(r[1], r[3]) < FEW): out[k] = r
    return out


def verdict(rows, over):
    """running, few (too little to say), same (no clear difference), a or b. Each platform is compared with itself, by the money spent there,
    so an advert never wins only because more of its money went to the cheaper platform."""
    if not over: return "running"
    x = n = 0; e = v = Fr(0)
    for sa, na, sb, nb in rows.values():
        s, m = sa + sb, na + nb; x += na; n += m; e += Fr(m * sa, s); v += Fr(m * sa * sb, s * s)
    if n < T["results"] or min(e, n - e) < T["least_each"]: return "few"
    far = abs(x - e) - Fr(1, 2)
    if far <= 0 or far * far * 10_000 < T["sure"] * v: return "same"
    return "a" if x > e else "b"


# ---- a guess, and how good it was
def base(runs, today):
    """What the business's own last days say, by platform: [spent, results, how much the days jump about (a fraction), the dearest day]. A
    platform with too few days or results is not in it: no guess is better than a made-up one."""
    out = {}
    for p in sorted({platform_of(k) for r in runs for v in r["days"].values() for k in v}):
        rows = []
        for d in range(today - G["back"], today):
            s = n = 0
            for r in runs:
                for k in sorted({k for v in r["days"].values() for k in v if platform_of(k) == p}): a, b = day_of(r["days"], k, d); s += a; n += b
            if s > 0: rows.append((s, max(0, n)))
        S, N = sum(s for s, _ in rows), sum(n for _, n in rows)
        if len(rows) < G["days"] or N < G["results"]: continue
        phi = max(Fr(1), sum(Fr((n * S - s * N) ** 2, s * N * S) for s, n in rows) / (len(rows) - 1))
        phi = Fr(-(-phi.numerator * 1000 // phi.denominator), 1000)                       # thousandths, rounded up: never surer than the days allow
        out[p] = [S, N, int(phi * 1000), max(s for s, _ in rows)]
    return out


def knees(runs, today):
    """Where more money a day brought little more (BTN-12): {platform: US cents a day}. The business's own cheap days against its dear ones: a dear day has
    at least half as much money again, brought less than half as much for each extra cent, and by more than luck alone would show (twice the usual error)."""
    out = {}
    for p in sorted({platform_of(k) for r in runs for v in r["days"].values() for k in v}):
        rows = []
        for d in range(today - G["back"], today):
            s = n = 0
            for r in runs:
                for k in sorted({k for v in r["days"].values() for k in v if platform_of(k) == p}): a, b = day_of(r["days"], k, d); s += a; n += b
            if s > 0: rows.append((s, max(0, n)))
        rows.sort(); h = len(rows) // 2; low, top = rows[:h], rows[len(rows) - h:]
        if len(rows) < 2 * G["days"]: continue
        s1, n1, s2, n2 = sum(x[0] for x in low), sum(x[1] for x in low), sum(x[0] for x in top), sum(x[1] for x in top)
        if n1 < G["results"] or 2 * s2 < 3 * s1 or 2 * (n2 - n1) * s1 > n1 * (s2 - s1): continue
        want = Fr(n1 * s2, s1); error = Fr(n1 * s2 * s2, s1 * s1) + want                    # what the dear days should have brought, and how far luck moves it
        if want > n2 and (want - n2) ** 2 >= 4 * error: out[p] = low[-1][0]
    return out


def guess(known, money, days=0):
    """money: {place: cents}. {low, likely, high, unknown: platforms without a guess, beyond: more a day than was ever tried}; None when nothing is known."""
    by = {}
    for k, c in money.items(): by[platform_of(k)] = by.get(platform_of(k), 0) + c
    m = v = Fr(0); beyond = False; some = [p for p in sorted(by) if p in known]
    if not some: return None
    for p in some:
        S, N, phi, top = known[p]; c = by[p]; x = Fr(c * N, S); m += x; v += Fr(phi, 1000) * x * (1 + Fr(c, S))
        if days and c > G["beyond"] * top * days: beyond = True
    likely = (2 * m.numerator + m.denominator) // (2 * m.denominator); q = v * Fr(G["wide"], 10_000); q = -(-q.numerator // q.denominator)
    w = isqrt(q); w += w * w < q
    return {"low": max(0, likely - w), "likely": likely, "high": likely + w, "unknown": [p for p in sorted(by) if p not in known], "beyond": beyond}


def check(known, spent, got):
    """The guess for the money that was really spent, beside what really came: {low, likely, high, got, inside, off} (off: percent of the likely
    number). None where there was no guess or nothing was spent."""
    g = guess(known, {k: c for k, c in spent.items() if c > 0 and platform_of(k) in known})
    if not g or not g["likely"]: return None
    n = sum(v for k, v in got.items() if platform_of(k) in known and spent.get(k, 0) > 0)
    return {"low": g["low"], "likely": g["likely"], "high": g["high"], "got": n, "inside": g["low"] <= n <= g["high"], "off": abs(n - g["likely"]) * 100 // g["likely"]}
