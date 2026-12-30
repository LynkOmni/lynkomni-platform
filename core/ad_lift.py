"""Did the adverts really help? (LynkAds; build section 12), on the lift block of catalog/ad-formats.v1.json. Places are paired by how much they
usually sell, chance decides which of the two gets the adverts, and the shop's own orders are compared, never what a platform claims. The sums are
exact (Wilcoxon's signed ranks, and the range that belongs to them), so a computer and a person with paper get the same. Python reference;
ts/src/adlift.ts must agree on contract/vectors/ad-lift.v1.json."""
import hashlib
from fractions import Fraction as Fr

from core.ad_formats import R

L = R["lift"]


def pairs(usual, seed):
    """usual: {place: its orders before}. [[with adverts, without]]: neighbours in size, chance picks the side, and anybody can check it from the
    seed. An odd place, the smallest, is left out."""
    rows = sorted(usual, key=lambda k: (-usual[k], k)); out = []
    for a, b in zip(rows[::2], rows[1::2]):
        n = int(hashlib.sha256(f"{seed}:{a}:{b}".encode()).hexdigest()[:8], 16); out.append([b, a] if n % 2 else [a, b])
    return out


def wrong(usual, before, days):
    out = []
    if len(usual) // 2 < L["pairs"][0] or len(usual) // 2 > L["pairs"][1]: out.append("places")
    if not L["days"][0] <= days <= L["days"][1] or not L["days"][0] <= before <= L["days"][2]: out.append("days")
    if sum(usual.values()) < L["orders"]: out.append("few")
    return out


def chances(n):
    """How many of the 2^n ways to share out the signs give each sum of ranks 0..n(n+1)/2 (ranks without ties)."""
    c = [1] + [0] * (n * (n + 1) // 2)
    for r in range(1, n + 1):
        for s in range(len(c) - 1, r - 1, -1): c[s] += c[s - r]
    return c


def ranked(d):
    """Twice the rank of every difference by its size (ties share theirs), so all stay whole."""
    size = [abs(x) for x in d]; return [sum(y < x for y in size) * 2 + sum(y == x for y in size) + 1 for x in size]


def luck(d):
    """How often chance alone gives a difference at least this clear, both ways, as [ways, of]. d: whole numbers, none of them 0."""
    rank, n = ranked(d), len(d); total = sum(rank); c = [1] + [0] * total
    for r in rank:
        for s in range(total, r - 1, -1): c[s] += c[s - r]
    w = sum(r for r, x in zip(rank, d) if x > 0); low = min(w, total - w)
    return [min(2 ** n, 2 * sum(c[:low + 1])), 2 ** n]


def spread(d, sure):
    """The middle of all averages of two, and the range that holds the truth except in sure of 10,000 cases: [low, middle, high], each times 4, so all stay whole."""
    n = len(d); w = sorted(d[i] + d[j] for i in range(n) for j in range(i, n)); m = len(w); c, run, k = chances(n), 0, 0
    while k < len(c) and 2 * (run + c[k]) * 10_000 <= sure * 2 ** n: run += c[k]; k += 1
    mid = w[(m - 1) // 2] + w[m // 2]; return [2 * w[k - 1], mid, 2 * w[m - k]] if k else [None, mid, None]


def result(rows, before, days, spent):
    """rows: [[with: orders before, during, without: before, during]] for each pair. {verdict: few | unsure | helped | hurt, luck, extra: [low, likely,
    high] orders brought by the adverts over all pairs, each: cents for one extra order or None}."""
    d = [before * (b - y) - days * (a - x) for a, b, x, y in rows]; full = d; d = [x for x in d if x]
    if len(d) < L["pairs"][0] or sum(b + y for _, b, _, y in rows) < L["orders"]: return {"verdict": "few", "luck": None, "extra": None, "each": None}
    p = luck(d); lo, mid, hi = spread(full, L["sure"]); of = lambda x: Fr(x * len(full), 4 * before)  # noqa: E731
    extra = [of(lo).__floor__() if lo is not None else None, (of(mid) + Fr(1, 2)).__floor__(), of(hi).__ceil__() if hi is not None else None]
    sure = p[0] * 10_000 <= L["sure"] * p[1]; v = "unsure" if not sure else "helped" if mid > 0 else "hurt"
    return {"verdict": v, "luck": p, "extra": extra, "each": spent // extra[1] if v == "helped" and extra[1] > 0 else None}
