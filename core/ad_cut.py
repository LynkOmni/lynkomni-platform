"""One photo or video made to fit every place (LynkAds Studio, ADS-04; build section 12). What must stay (a face, the product, writing) is marked first, by
a person or by the studio; a place whose shape would cut one of them gets the whole picture on a calm ground instead. Whole numbers only."""
from core.ad_formats import R

CLEAR = {"v": (14, 35)}                                                                # tall places: parts of 100 at the top and bottom where the platform draws its own buttons. Working values


def _ceil(a, b): return -(-a // b)


def place(shape, w, h, keep=(), outside=True):
    """keep: [[x, y, width, height]] in the file's own dots. {how: cut, box: [x, y, w, h]} or {how: whole, on: [width, height], box: where the whole picture lies on it};
    fine: False when the piece would be smaller than the place allows."""
    a, b = R["ratios"][shape]; top, low = CLEAR.get(shape, (0, 0)); cw = min(w, h * a // b); ch = min(h, cw * b // a); least = R["min"][shape]
    x0, y0 = min((k[0] for k in keep), default=w // 2), min((k[1] for k in keep), default=h // 2); x1, y1 = max((k[0] + k[2] for k in keep), default=w // 2), max((k[1] + k[3] for k in keep), default=h // 2)
    if not keep or not outside: top = low = 0                                          # LynkOmni's own screens draw no buttons over a picture
    xs = max(0, x1 - cw), min(w - cw, x0); ys = max(0, y1 - ch * (100 - low) // 100), min(h - ch, y0 - _ceil(ch * top, 100))
    if xs[0] <= xs[1] and ys[0] <= ys[1]:
        mid = lambda lo, hi, want: min(hi, max(lo, want)); box = [mid(*xs, (x0 + x1 - cw) // 2), mid(*ys, (y0 + y1 - ch) // 2), cw, ch]                    # noqa: E731
        return {"how": "cut", "box": box, "fine": cw >= least[0] and ch >= least[1]}
    W, H = R["best"][shape]; y, free = _ceil(H * top, 100), H * (100 - low) // 100 - _ceil(H * top, 100); pw = min(W, free * w // h); ph = min(free, pw * h // w)
    return {"how": "whole", "on": [W, H], "box": [(W - pw) // 2, y + (free - ph) // 2, pw, ph], "fine": pw <= w and ph <= h}


def seen(p, k):
    """Whether what must stay, k, is wholly inside what this place shows and clear of the platform's own buttons."""
    if p["how"] == "whole": return True
    x, y, w, h = p["box"]; return x <= k[0] and y <= k[1] and k[0] + k[2] <= x + w and k[1] + k[3] <= y + h


def shorter(ms, least, most, lines, must=None):
    """The piece of a video for a place that takes from least to most milliseconds, with its captions moved along. lines: [[from, to, words]]. must: [from, to] that has to be in it
    (the product, the offer). It begins and ends between captions, never inside one. {piece, lines} or None when that cannot be."""
    if ms < least: return None
    if ms <= most: return {"piece": [0, ms], "lines": [list(x) for x in lines]}
    m0, m1 = must or [0, 0]; inside = lambda t: any(a < t < z for a, z, _ in lines)                                                                       # noqa: E731
    starts = sorted({0, *(a for a, _, _ in lines), *(z for _, z, _ in lines), m0}); best = None
    for a in starts:
        if a > m0 or inside(a): continue
        ends = [t for t in {a + most, ms, *(x[0] for x in lines), *(x[1] for x in lines)} if least <= t - a <= most and t >= m1 and t <= ms and not inside(t)]
        if ends and (best is None or max(ends) - a > best[1] - best[0]): best = (a, max(ends))
    return best and {"piece": list(best), "lines": [[a - best[0], z - best[0], t] for a, z, t in lines if a >= best[0] and z <= best[1]]}
