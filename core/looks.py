"""What something looks like, in whole numbers (LynkCCTV, improvements 11 and 12; catalog/eyes.v1.json looks): the colours of its upper,
middle and lower part. Never a face: a person's head is left out. ts/src/camlooks.ts compares; this file makes and compares alike."""
from core.eyes import REG

RULES = REG["looks"]
COLOURS = RULES["colours"]


def colour(r, g, b):
    """One point's plain colour name. Whole numbers only."""
    top, low = max(r, g, b), min(r, g, b)
    if top < RULES["dark_v"]:
        return "black"
    d = top - low
    if d * 255 < RULES["grey_s"] * top:                       # hardly any colour in it
        return "white" if top >= RULES["light_v"] else "grey"
    h = (60 * (g - b) // d) % 360 if top == r else 120 + 60 * (b - r) // d if top == g else 240 + 60 * (r - g) // d
    return next(k for k, (a, z) in RULES["hues"].items() if (a <= h < z if a < z else h >= a or h < z))


def has_colour(rows):
    """Whether the camera sees colours now: at night most see only light and dark. rows: rows of (r, g, b) over the whole picture."""
    pts = [p for row in rows for p in row]
    return sum(max(p) - min(p) > 12 for p in pts) * 10_000 >= len(pts) * RULES["no_colour_bp"]


def points(box, person):
    """Where to look inside a box: a grid of points away from its edges, below the head for a person. In whole pixels."""
    x0, y0, x1, y1 = box
    w, h, (n, m), side = x1 - x0, y1 - y0, RULES["points"], RULES["side_bp"]
    top = y0 + (h * RULES["head_bp"] // 10_000 if person else 0)
    left, wide, tall = x0 + w * side // 10_000, w - 2 * (w * side // 10_000), y1 - top
    return [[(left + wide * (2 * i + 1) // (2 * n), top + tall * (2 * j + 1) // (2 * m)) for i in range(n)] for j in range(m)]


def look(rows):
    """rows: the colours at those points. How much of each colour in each third, in thousandths; every third adds up to 1000 exactly."""
    out, third = [], len(rows) // 3
    for k in range(3):
        names = [colour(*p) for row in rows[k * third:(k + 1) * third] for p in row]
        n = [names.count(c) for c in COLOURS]
        part = [x * 1000 // len(names) for x in n]
        for i in sorted(range(len(n)), key=lambda i: (-(n[i] * 1000 % len(names)), i))[:1000 - sum(part)]:
            part[i] += 1
        out += part
    return out


def named(x):
    """The one colour a person would say, from the upper part for a person and all of it otherwise given as thirds; None when no colour is clear."""
    share = {c: v for c, v in zip(COLOURS, x)}
    best = max(share, key=lambda c: (share[c], c))
    return best if share[best] * 10 >= RULES["named_bp"] and best in RULES["nameable"] else None


def name_of(x, person):
    n = len(COLOURS)
    return named(x[:n]) if person else named([(x[i] + x[n + i] + x[2 * n + i]) // 3 for i in range(n)])


def alike_bp(a, b):
    """How much of one look is in the other: 10,000 the same, 0 nothing."""
    return 0 if len(a) != len(b) or not a else sum(min(p, q) for p, q in zip(a, b)) * 10_000 // (1000 * (len(a) // len(COLOURS)))
