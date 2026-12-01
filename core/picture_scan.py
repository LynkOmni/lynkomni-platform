"""LynkOmni's own picture scanner (owner request 2026-12-01; catalog/branding.v1.json pictures.scan).

Every display picture (profile picture, logo, cover photo, product photo) is scanned before it is kept, on the device first and in
the cloud again; only the cloud's answer counts. It finds:
- writing on the picture (rows of letter-like marks; a logo may keep up to two lines of its own lettering),
- watermarks (faint writing laid over the picture, or small writing in a corner),
- codes (QR codes and barcodes),
- frames (bars on two opposite sides), blank, too dark, too bright and blurry pictures,
and gives a fingerprint (dHash) so the same product photo is not added twice.

The input is the picture already made small (longest side at most scan.size, RGBA bytes, row by row). Whole numbers only, so the
TypeScript port ts/src/picturescan.ts gives exactly the same answer (contract/vectors/picture-scan.v1.json; run
python3 tools/picture_scan_vectors.py after a change). Boxes are in the small picture's pixels: (left, top, width, height).
The scanner never recognises a face or a person and keeps nothing."""
from core.branding import B

S = B["pictures"]["scan"]
CHECKS = S["checks"]


def grey_of(w, h, rgba):
    """Grey 0 to 255 for every pixel, on white where it is see-through."""
    g = [0] * (w * h)
    for i in range(w * h):
        r, gg, b, a = rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2], rgba[4 * i + 3]
        if a < 255:
            r = (r * a + 255 * (255 - a) + 127) // 255
            gg = (gg * a + 255 * (255 - a) + 127) // 255
            b = (b * a + 255 * (255 - a) + 127) // 255
        g[i] = (299 * r + 587 * gg + 114 * b + 500) // 1000
    return g


def shrink(w, h, g, size):
    """Box average down to a longest side of at most size (whole-number factor)."""
    f = (max(w, h) + size - 1) // size
    if f <= 1:
        return w, h, g
    W, H = max(1, w // f), max(1, h // f)
    out = [0] * (W * H)
    for y in range(H):
        for x in range(W):
            t = 0
            for yy in range(y * f, y * f + f):
                row = yy * w
                for xx in range(x * f, x * f + f):
                    t += g[row + xx]
            out[y * W + x] = t // (f * f)
    return W, H, out


def local_means(W, H, g):
    r = max(S["window_min"], max(W, H) // S["window_div"])
    ii = [0] * ((W + 1) * (H + 1))
    for y in range(H):
        run = 0
        for x in range(W):
            run += g[y * W + x]
            ii[(y + 1) * (W + 1) + x + 1] = ii[y * (W + 1) + x + 1] + run
    m = [0] * (W * H)
    for y in range(H):
        y0, y1 = max(0, y - r), min(H, y + r + 1)
        for x in range(W):
            x0, x1 = max(0, x - r), min(W, x + r + 1)
            t = ii[y1 * (W + 1) + x1] - ii[y0 * (W + 1) + x1] - ii[y1 * (W + 1) + x0] + ii[y0 * (W + 1) + x0]
            m[y * W + x] = t // ((y1 - y0) * (x1 - x0))
    return m


def components(W, H, mask):
    """4-connected groups of marked pixels: (left, top, right, bottom, count)."""
    seen = bytearray(W * H)
    out = []
    for start in range(W * H):
        if not mask[start] or seen[start]:
            continue
        seen[start] = 1
        stack = [start]
        x0 = x1 = start % W
        y0 = y1 = start // W
        n = 0
        while stack:
            i = stack.pop()
            n += 1
            x, y = i % W, i // W
            if x < x0: x0 = x
            if x > x1: x1 = x
            if y < y0: y0 = y
            if y > y1: y1 = y
            for j in ((i - 1) if x > 0 else -1, (i + 1) if x < W - 1 else -1, (i - W) if y > 0 else -1, (i + W) if y < H - 1 else -1):
                if j >= 0 and mask[j] and not seen[j]:
                    seen[j] = 1
                    stack.append(j)
        out.append((x0, y0, x1, y1, n))
    return out


def letters(W, H, comps):
    c = S["char"]
    out = []
    for x0, y0, x1, y1, n in comps:
        bw, bh = x1 - x0 + 1, y1 - y0 + 1
        if bh < c["min_h"] or bh * 100 > H * c["max_h_pct"] or bw * 10 > bh * c["max_w_x10"] or n < c["min_area"]:
            continue
        fill = n * 100 // (bw * bh)
        if c["fill_pct"][0] <= fill <= c["fill_pct"][1]:
            out.append((x0, y0, x1, y1))
    out.sort()
    return out


def lines(W, H, chars, min_chars):
    """Rows of letter-like marks of a similar height side by side: (left, top, width, height, how many)."""
    L = S["line"]
    n = len(chars)
    parent = list(range(n))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    reach = (H * S["char"]["max_h_pct"] // 100) * L["gap_x10"] // 10 + 1
    for i in range(n):
        ax0, ay0, ax1, ay1 = chars[i]
        ah = ay1 - ay0 + 1
        for j in range(i + 1, n):
            bx0, by0, bx1, by1 = chars[j]
            if bx0 > ax1 + reach:
                break
            bh = by1 - by0 + 1
            hi, lo = max(ah, bh), min(ah, bh)
            if hi * 10 > lo * L["height_x10"]:
                continue
            if abs((ay0 + ay1) - (by0 + by1)) * 10 > 2 * hi * L["centre_x10"]:
                continue
            gap = bx0 - ax1 - 1
            if gap * 10 > hi * L["gap_x10"] or gap < -2:
                continue
            parent[find(j)] = find(i)
    groups = {}
    for i in range(n):
        groups.setdefault(find(i), []).append(chars[i])
    out = []
    for g in groups.values():
        if len(g) < min_chars or len({c[2] - c[0] for c in g}) < L["widths"]:
            continue
        x0, y0 = min(c[0] for c in g), min(c[1] for c in g)
        x1, y1 = max(c[2] for c in g), max(c[3] for c in g)
        out.append((x0, y0, x1 - x0 + 1, y1 - y0 + 1, len(g)))
    out.sort()
    return out


def in_corner(W, H, box):
    x, y, w, h = box[:4]
    p = S["corner_pct"]
    side = x + w <= W * p // 100 or x >= W * (100 - p) // 100
    end = y + h <= H * p // 100 or y >= H * (100 - p) // 100
    return side and end and h * 100 <= H * S["corner_height_pct"]


def finders(W, H, dark):
    """QR finder squares (dark, light, dark three times as wide, light, dark), confirmed across and down. dark holds 1 for clearly
    dark, 0 for clearly light and 2 for neither, which breaks a run."""
    q = S["qr"]

    def runs(get, n):
        hits = []
        rl, start, cur = [], 0, get(0)
        for i in range(1, n + 1):
            v = get(i) if i < n else -1
            if v != cur:
                rl.append((cur, start, i - start))
                start, cur = i, v
        for k in range(len(rl) - 4):
            if [rl[k + t][0] for t in range(5)] != [1, 0, 1, 0, 1]:
                continue
            lens = [rl[k + t][2] for t in range(5)]
            total = sum(lens)
            if total < q["min_total"]:
                continue
            if all(abs(lens[t] * 7 - e * total) <= total for t, e in enumerate((1, 1, 3, 1, 1))):
                hits.append((rl[k][1] + total // 2, total))
        return hits
    across = []
    for y in range(H):
        for cx, total in runs(lambda i: dark[y * W + i], W):
            across.append((cx, y, total))
    down = set()
    for x in range(W):
        for cy, total in runs(lambda i: dark[i * W + x], H):
            down.add((x, cy, total))
    found = []
    for cx, y, total in across:
        u = max(1, total // 7)
        if any(abs(dx - cx) <= u and abs(dy - y) <= u and abs(dt - total) * 10 <= total * 3 for dx, dy, dt in down):
            for f in found:
                if abs(f[0] - cx) * 2 <= total and abs(f[1] - y) * 2 <= total:
                    break
            else:
                found.append((cx, y, total))
    return found


def qr_triple(found):
    """Three finders of a similar size at the corners of a square: two equal sides at a right angle."""
    q = S["qr"]
    n = len(found)
    for a in range(n):
        for b in range(a + 1, n):
            for c in range(b + 1, n):
                p = [found[a], found[b], found[c]]
                ts = [f[2] for f in p]
                if max(ts) * 10 > min(ts) * q["size_x10"]:
                    continue
                for k in range(3):
                    o, u, v = p[k], p[(k + 1) % 3], p[(k + 2) % 3]
                    d1 = (u[0] - o[0]) ** 2 + (u[1] - o[1]) ** 2
                    d2 = (v[0] - o[0]) ** 2 + (v[1] - o[1]) ** 2
                    d3 = (u[0] - v[0]) ** 2 + (u[1] - v[1]) ** 2
                    if min(d1, d2) * 4 < (3 * max(ts)) ** 2:
                        continue
                    if abs(d1 - d2) * 100 <= max(d1, d2) * q["square_x100"] and abs(d1 + d2 - d3) * 100 <= d3 * q["corner_x100"]:
                        return p
    return None


def barcode(W, H, dark):
    b = S["barcode"]
    R = b["rows"]
    boxes = []
    for y0 in range(0, H - R + 1, R // 2):
        const = [dark[y0 * W + x] != 2 and all(dark[(y0 + r) * W + x] == dark[y0 * W + x] for r in range(R)) for x in range(W)]
        x = 0
        while x < W:
            if not const[x]:
                x += 1
                continue
            s = x
            while x < W and const[x]:
                x += 1
            widths, cur, run = [], dark[y0 * W + s], 0
            for xx in range(s, x):
                v = dark[y0 * W + xx]
                if v == cur:
                    run += 1
                else:
                    widths.append(run)
                    cur, run = v, 1
            widths.append(run)
            inner = widths[1:-1]
            if x - s >= b["min_width"] and len(widths) - 1 >= b["stripes"] and len(set(inner)) >= b["widths"] and max(inner or [0]) * 4 <= (x - s):
                boxes.append((s, y0, x - s, R))
    return boxes


def dhash(W, H, g):
    """A 64-bit fingerprint (16 hex characters): 9 by 8 averages, each bit says whether a cell is brighter than the next."""
    cells = []
    for j in range(8):
        y0, y1 = j * H // 8, max(j * H // 8 + 1, (j + 1) * H // 8)
        row = []
        for i in range(9):
            x0, x1 = i * W // 9, max(i * W // 9 + 1, (i + 1) * W // 9)
            t = n = 0
            for y in range(y0, min(y1, H)):
                for x in range(x0, min(x1, W)):
                    t += g[y * W + x]
                    n += 1
            row.append(t // max(1, n))
        cells.append(row)
    v = 0
    for row in cells:
        for i in range(8):
            v = (v << 1) | (1 if row[i] > row[i + 1] else 0)
    return format(v, "016x")


def distance(a, b):
    """How many of the 64 bits differ between two fingerprints."""
    return bin(int(a, 16) ^ int(b, 16)).count("1")


def frame(W, H, g):
    """Bars of one colour on two opposite sides (not all four: a plain background is fine). The box inside, or None."""
    tol = S["frame_tolerance"]

    def uniform(vals):
        return max(vals) - min(vals) <= tol, sum(vals) // len(vals)

    def count(get, n, m):
        ok0, first = uniform(get(0))
        if not ok0:
            return 0, first
        k = 0
        while k < n:
            ok, mean = uniform(get(k))
            if not ok or abs(mean - first) > tol:
                break
            k += 1
        return k, first
    row = lambda y: g[y * W:(y + 1) * W]
    col = lambda x: g[x::W]
    top, ct = count(row, H, W)
    bottom, cb = count(lambda k: row(H - 1 - k), H, W)
    left, cl = count(col, W, H)
    right, cr = count(lambda k: col(W - 1 - k), W, H)
    p = S["frame_pct"]
    tb = top * 100 >= H * p and bottom * 100 >= H * p and abs(ct - cb) <= tol and top + bottom < H
    lr = left * 100 >= W * p and right * 100 >= W * p and abs(cl - cr) <= tol and left + right < W
    if tb and lr:
        return None
    if tb:
        return (0, top, W, H - top - bottom)
    if lr:
        return (left, 0, W - left - right, H)
    return None


def scan(kind, w, h, rgba):
    """{"problems": [{"reason", "boxes"}], "fingerprint", "size": [W, H]} for a picture of this kind (rgba: w*h*4 bytes)."""
    checks = CHECKS[kind]
    W, H, g = shrink(w, h, grey_of(w, h, rgba), S["size"])
    n = W * H
    total = sum(g)
    sq = sum(v * v for v in g)
    var_n2 = n * sq - total * total
    mean = total // n
    problems = []

    def add(reason, boxes=()):
        if reason in checks:
            problems.append({"reason": reason, "boxes": [list(b[:4]) for b in boxes]})
    if mean < S["dark_mean"]:
        add("too_dark")
    elif mean > S["bright_mean"] and var_n2 < S["bright_var"] * n * n:
        add("too_bright")
    elif var_n2 < S["blank_var"] * n * n:
        add("blank")
    if problems:
        return {"problems": problems, "fingerprint": dhash(W, H, g), "size": [W, H]}
    if "blurry" in checks and W > 2 and H > 2:
        active = energy = 0
        for y in range(1, H - 1):
            for x in range(1, W - 1):
                i = y * W + x
                lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W]
                if abs(lap) >= S["blur_active"]:
                    active += 1
                    energy += lap * lap
        inner = (W - 2) * (H - 2)
        if active * 1000 >= inner * S["blur_min_active_per_mille"] and energy < S["blur_energy"] * active:
            add("blurry")
    if "frame" in checks:
        f = frame(W, H, g)
        if f:
            add("frame", [f])
    m = local_means(W, H, g)
    clear = S["qr"]["clear"]
    tri = bytearray(1 if m[i] - g[i] > clear else 0 if g[i] - m[i] > clear else 2 for i in range(n))
    qr = qr_triple(finders(W, H, tri)) or []
    bars = barcode(W, H, tri)
    codes = []
    if qr:
        x0 = max(0, min(cx - t // 2 for cx, cy, t in qr))
        y0 = max(0, min(cy - t // 2 for cx, cy, t in qr))
        x1 = min(W, max(cx + t // 2 for cx, cy, t in qr))
        y1 = min(H, max(cy + t // 2 for cx, cy, t in qr))
        codes.append((x0, y0, x1 - x0, y1 - y0))
    if bars:
        x0, y0 = min(b[0] for b in bars), min(b[1] for b in bars)
        codes.append((x0, y0, max(b[0] + b[2] for b in bars) - x0, max(b[1] + b[3] for b in bars) - y0))

    def in_code(b):
        for c in codes:
            ox = min(b[0] + b[2], c[0] + c[2]) - max(b[0], c[0])
            oy = min(b[1] + b[3], c[1] + c[3]) - max(b[1], c[1])
            if ox > 0 and oy > 0 and ox * oy * 2 >= b[2] * b[3]:
                return True
        return False
    C, (F0, F1) = S["contrast"], S["faint"]
    strong, faint = [], []
    for sign in (1, -1):
        hard = bytearray(n)
        soft = bytearray(n)
        for i in range(n):
            d = (m[i] - g[i]) * sign
            if d > C:
                hard[i] = 1
            elif F0 < d <= F1:
                soft[i] = 1
        strong += lines(W, H, letters(W, H, components(W, H, hard)), S["line"]["min_chars"])
        faint += [b for b in lines(W, H, letters(W, H, components(W, H, soft)), S["line"]["faint_min_chars"])
                  if b[2] * 100 >= W * S["line"]["faint_min_width_pct"]]
    strong = sorted(b for b in strong if not in_code(b))
    faint = sorted(b for b in faint if not in_code(b))
    marks = [b for b in strong if in_corner(W, H, b) and b[4] >= S["corner_min_chars"]] + faint
    writing = [b for b in strong if not in_corner(W, H, b)]
    if kind == "logo" and len(writing) <= S["logo_lettering_lines"]:
        writing = []
    if writing:
        add("text", writing)
    if marks:
        add("watermark", marks)
    if codes:
        add("code", codes)
    return {"problems": problems, "fingerprint": dhash(W, H, g), "size": [W, H]}
