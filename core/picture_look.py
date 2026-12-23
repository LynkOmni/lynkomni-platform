"""What a picture looks like, for LynkMarket's search with a picture (section 7; blueprint 104.6): the colours, the outline and the light
of the thing in it, in whole numbers, so the device (ts/src/picturelook.ts) and the cloud work out the same look. A look describes a
thing on sale, never a person: it finds no face, holds no picture and cannot be turned back into one. Numbers: catalog/market.v1.json
picture. Changes here change the shared cases (python3 tools/market_vectors.py)."""
from core.market import MARKET

P = MARKET["picture"]
CELLS = 8


def _bin(r, g, b):
    """Which of 15 colours: black, grey or white, or one of twelve hues."""
    top, low = max(r, g, b), min(r, g, b)
    if (top - low) * 100 < P["grey_pct"] * max(top, 1) or top < P["dark"]:
        return 0 if top < P["dark"] else 1 if top < P["light"] else 2
    d = top - low
    h = (60 * (g - b) // d) % 360 if top == r else 120 + 60 * (b - r) // d if top == g else 240 + 60 * (r - g) // d
    return 3 + ((h + 15) % 360) // 30


def _hex(bits):
    v = 0
    for b in bits:
        v = (v << 1) | (1 if b else 0)
    return format(v, "016x")


def look(w, h, rgba):
    """{colours: 15 parts of 1000, shape: 64 bits, light: 64 bits, wide: width for each 100 of height}, or None for no picture."""
    if w < CELLS or h < CELLS or len(rgba) < w * h * 4:
        return None
    k = -(-max(w, h) // P["side"])                                          # a big picture is made small by averaging whole blocks
    if k > 1 and min(w, h) // k >= CELLS:
        W, H = w // k, h // k
        px = [tuple(sum(rgba[((y * k + v) * w + x * k + u) * 4 + c] for v in range(k) for u in range(k)) // (k * k) for c in range(3)) for y in range(H) for x in range(W)]
        w, h = W, H
    else:
        px = [(rgba[i], rgba[i + 1], rgba[i + 2]) for i in range(0, w * h * 4, 4)]
    edge = [px[x] for x in range(w)] + [px[(h - 1) * w + x] for x in range(w)] + [px[y * w] for y in range(1, h - 1)] + [px[y * w + w - 1] for y in range(1, h - 1)]
    back = [sum(e[c] for e in edge) // len(edge) for c in range(3)]
    thing = [max(abs(p[c] - back[c]) for c in range(3)) > P["apart"] for p in px]
    n = sum(thing)
    if n * 100 < P["least_pct"] * w * h or n * 100 > P["most_pct"] * w * h:          # nothing stands out from its background: the whole picture
        thing = [True] * (w * h)
    rows = [y for y in range(h) if sum(thing[y * w:(y + 1) * w]) * 100 >= P["speck_pct"] * w]
    cols = [x for x in range(w) if sum(thing[x::w]) * 100 >= P["speck_pct"] * h]
    if not rows or not cols or rows[-1] - rows[0] + 1 < CELLS or cols[-1] - cols[0] + 1 < CELLS:
        rows, cols, thing = [0, h - 1], [0, w - 1], [True] * (w * h)
    across = [[x for x in range(w) if thing[y * w + x]] or [w, -1] for y in range(h)]          # what lies inside the outline is the thing too: a pale screen, a label
    down = [[y for y in range(h) if thing[y * w + x]] or [h, -1] for x in range(w)]
    thing = [across[y][0] <= x <= across[y][-1] and down[x][0] <= y <= down[x][-1] for y in range(h) for x in range(w)]
    x0, y0, W, H = cols[0], rows[0], cols[-1] - cols[0] + 1, rows[-1] - rows[0] + 1
    counts, total, shape, light = [0] * 15, 0, [], []
    for j in range(CELLS):
        grey = []
        for i in range(CELLS + 1):
            lum = area = 0
            for y in range(y0 + j * H // CELLS, y0 + max(j * H // CELLS + 1, (j + 1) * H // CELLS)):
                for x in range(x0 + i * W // (CELLS + 1), x0 + max(i * W // (CELLS + 1) + 1, (i + 1) * W // (CELLS + 1))):
                    r, g, b = px[y * w + x]
                    lum += (r * 299 + g * 587 + b * 114) // 1000
                    area += 1
            grey.append(lum // area)
        light += [grey[i] > grey[i + 1] + P["flat"] for i in range(CELLS)]
        for i in range(CELLS):
            got = area = 0
            for y in range(y0 + j * H // CELLS, y0 + max(j * H // CELLS + 1, (j + 1) * H // CELLS)):
                for x in range(x0 + i * W // CELLS, x0 + max(i * W // CELLS + 1, (i + 1) * W // CELLS)):
                    area += 1
                    if thing[y * w + x]:
                        got += 1
                        total += 1
                        counts[_bin(*px[y * w + x])] += 1
            shape.append(got * 2 >= area)
    return {"colours": [c * 1000 // max(total, 1) for c in counts], "shape": _hex(shape), "light": _hex(light), "wide": W * 100 // H}


def apart(a, b):
    """How different two looks are, 0 (the same) to 1000."""
    bits = lambda x, y: bin(int(x, 16) ^ int(y, 16)).count("1") * 1000 // 64
    colour = min(1000, sum(abs(x - y) for x, y in zip(a["colours"], b["colours"])) // 2)
    wide = 1000 - 1000 * min(a["wide"], b["wide"]) // max(a["wide"], b["wide"], 1)
    s = P["shares_pct"]
    return (colour * s["colours"] + bits(a["shape"], b["shape"]) * s["shape"] + bits(a["light"], b["light"]) * s["light"] + wide * s["wide"]) // 100


def valid(k):
    """Whether what a device sent is a look and nothing else."""
    bits = lambda v: isinstance(v, str) and len(v) == 16 and all(c in "0123456789abcdef" for c in v)
    n = lambda v, most: isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= most
    return isinstance(k, dict) and set(k) == {"colours", "shape", "light", "wide"} and isinstance(k["colours"], list) and len(k["colours"]) == 15 \
        and all(n(c, 1000) for c in k["colours"]) and bits(k["shape"]) and bits(k["light"]) and n(k["wide"], 100000)


def alike(mine, listings, shown):
    """The items on sale that look most like the picture, the closest first; none when nothing is close enough. Being out of stock or
    paying LynkOmni moves nothing."""
    if not mine:
        return []
    near = sorted((min(apart(mine, k) for k in x["looks"]), x["id"]) for x in listings if shown(x) and x.get("looks"))
    return [i for d, i in near if d <= P["most_apart"]][:P["show"]]
