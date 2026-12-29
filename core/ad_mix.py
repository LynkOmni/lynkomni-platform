"""How all channels work together (LynkAds, ADS-13; build section 12), from weekly totals only: what was spent in each channel and what the shop sold.
Nobody is followed. It is an estimate and says how sure it is; where the weeks cannot tell two channels apart it says so and names no winner."""
import math

WEEKS = 78                                                                             # fewer weeks than this say nothing about seasons
KEEP = (0.0, 0.25, 0.5, 0.75)                                                          # how much of a week's effect is still there the week after
ALIKE = 0.9                                                                            # channels that rise and fall together this much cannot be told apart
SURE = 2.0                                                                             # the range: twice the usual error, about 95 of 100


def _still(x, keep):
    out, last = [], 0.0
    for v in x: last = v + keep * last; out.append(last)
    return out


def _solve(a, b):
    """a x = b and the inverse of a, by elimination with the largest pivot; None when the weeks do not decide it."""
    n = len(a); m = [[*r, *b_, *(1.0 if i == j else 0.0 for j in range(n))] for i, (r, b_) in enumerate(zip(a, [[v] for v in b]))]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(m[r][c]))
        if abs(m[p][c]) < 1e-9: return None
        m[c], m[p] = m[p], m[c]; d = m[c][c]; m[c] = [v / d for v in m[c]]
        for r in range(n):
            if r != c and m[r][c]: f = m[r][c]; m[r] = [v - f * w for v, w in zip(m[r], m[c])]
    return [r[n] for r in m], [r[n + 1:] for r in m]


def _fit(cols, y):
    size = [max(1e-9, max(map(abs, c))) for c in cols]; z = [[v / s for v in c] for c, s in zip(cols, size)]; n = len(z)
    got = _solve([[sum(p * q for p, q in zip(z[i], z[j])) for j in range(n)] for i in range(n)], [sum(p * q for p, q in zip(z[i], y)) for i in range(n)])
    if not got: return None
    b, inv = got; miss = [v - sum(b[i] * z[i][t] for i in range(n)) for t, v in enumerate(y)]; var = sum(e * e for e in miss) / max(1, len(y) - n)
    return sum(e * e for e in miss), [b[i] / size[i] for i in range(n)], [math.sqrt(max(0.0, var * inv[i][i])) / size[i] for i in range(n)]


def _alike(a, b):
    n = len(a); p, q = sum(a) / n, sum(b) / n; u = sum((x - p) * (y - q) for x, y in zip(a, b)); v = math.sqrt(sum((x - p) ** 2 for x in a) * sum((y - q) ** 2 for y in b)); return u / v if v else 1.0


def mix(spent, sold):
    """spent: {channel: [cents each week]}, sold: [cents each week]. {state: ok | few, channels: {name: {state: ok | unsure | flat, back: [low, likely, high]
    cents of sales for each 100 cents spent, keep: how many of 100 parts still work the week after}}, alike: [[a, b]], alone: cents a week without any ad}."""
    names, n = sorted(spent), len(sold)
    if n < WEEKS or any(len(spent[k]) != n for k in names): return {"state": "few", "channels": {}, "alike": [], "alone": None}
    flat = [k for k in names if len(set(spent[k])) < 3]; use = [k for k in names if k not in flat]; alike = [[a, b] for i, a in enumerate(use) for b in use[i + 1:] if abs(_alike(spent[a], spent[b])) >= ALIKE]
    base = [[1.0] * n, [math.sin(2 * math.pi * t / 52) for t in range(n)], [math.cos(2 * math.pi * t / 52) for t in range(n)]]; keep = {k: 0.25 for k in use}
    go = lambda kp: _fit(base + [_still(spent[k], kp[k]) for k in use], sold); best = go(keep)                                       # noqa: E731
    for _ in range(4):
        was = dict(keep)
        for k in use:
            for v in KEEP:
                new = go({**keep, k: v})
                if new and (not best or new[0] < best[0] - 1e-9): best, keep = new, {**keep, k: v}
        if keep == was: break
    if not best: return {"state": "few", "channels": {}, "alike": alike, "alone": None}
    out = {k: {"state": "flat", "back": None, "keep": None} for k in flat}; twins = {k for p in alike for k in p}
    for i, k in enumerate(use):
        whole = 100 / (1 - keep[k]); b, e = best[1][3 + i] * whole, best[2][3 + i] * whole * SURE; r = [math.floor(b - e), round(b), math.ceil(b + e)]
        out[k] = {"state": "unsure" if k in twins or r[0] <= 0 else "ok", "back": r, "keep": round(keep[k] * 100)}
    return {"state": "ok", "channels": out, "alike": alike, "alone": round(best[1][0])}
