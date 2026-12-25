"""LynkRian reads photos and scans (owner, 25 December 2026; catalog/rian-photo.v1.json). LynkOmni makes the picture even and straight,
a reader reads it twice, and these rules decide what may be used: a figure counts only when both readings agree and are sure, when the
paper's own sums prove it, or when the person confirms it. Whole numbers only.

The Python reference; ts/src/rianphoto.ts must agree on every case of contract/vectors/rian-photo.v1.json."""
import json, os, re, unicodedata

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-photo.v1.json"), encoding="utf-8") as _f:
    PHOTO = json.load(_f)
_P = PHOTO["picture"]


def even(w, h, grey):
    """The same light everywhere: each point is measured against the paper around it."""
    b = max(_P["block_min"], max(w, h) // _P["blocks"])
    cols, rows = (w + b - 1) // b, (h + b - 1) // b
    top = [0] * (cols * rows)
    for y in range(h):
        for x in range(w):
            i = y // b * cols + x // b
            if grey[y * w + x] > top[i]:
                top[i] = grey[y * w + x]
    paper = []
    for r in range(rows):
        for c in range(cols):
            near = [top[y * cols + x] for y in range(max(0, r - 1), min(rows, r + 2)) for x in range(max(0, c - 1), min(cols, c + 2))]
            paper.append(max(1, sum(near) // len(near)))
    return [min(255, grey[y * w + x] * _P["paper"] // paper[y // b * cols + x // b]) for y in range(h) for x in range(w)]


def tilt(w, h, grey):
    """How far the lines climb, in 1/256 of the width: the slope at which the ink falls into the clearest lines."""
    f = max(1, max(w, h) // _P["tilt_size"])
    ink = []
    for y in range(h // f):
        for x in range(w // f):
            if sum(grey[(y * f + j) * w + x * f + i] for j in range(f) for i in range(f)) < _P["ink"] * f * f:
                ink.append((x - w // f // 2, y))
    best = (0, 0)
    for step in range(0, 2 * _P["tilt_most"] + 1):
        s = (step + 1) // 2 * (1 if step % 2 else -1)   # 0, 1, -1, 2, -2: the smallest turn wins when two are as clear
        lines = {}
        for x, y in ink:
            k = y - (x * s >> 8)
            lines[k] = lines.get(k, 0) + 1
        score = sum(n * n for n in lines.values())
        if score > best[0]:
            best = (score, s)
    return best[1]


def straight(w, h, grey, s):
    """The picture with its lines level; what comes in from outside is paper."""
    out = []
    for y in range(h):
        for x in range(w):
            yy = y + ((x - w // 2) * s >> 8)
            out.append(grey[yy * w + x] if 0 <= yy < h else _P["paper"])
    return out


_FIGURE = re.compile(r"\d")


def value(word):
    """A figure in hundredths, or None: 12,500 and 12.500 are thousands, 12.50 has cents."""
    t = "".join(str(unicodedata.digit(c)) if c.isdecimal() else c for c in word)
    t = t.replace("\u066c", ",").replace("\u066b", ".").strip("()[]:;*=|")
    if re.fullmatch(r"\d{1,12}", t):
        return int(t) * 100
    if re.fullmatch(r"\d{1,3}(,\d{3}){1,4}", t) or re.fullmatch(r"\d{1,3}(\.\d{3}){1,4}", t) or re.fullmatch(r"\d{1,3}('\d{3}){1,4}", t):
        return int(re.sub(r"\D", "", t)) * 100
    m = re.fullmatch(r"(\d{1,12}|\d{1,3}(?:,\d{3}){1,4})\.(\d{2})", t) or re.fullmatch(r"(\d{1,12}|\d{1,3}(?:\.\d{3}){1,4}),(\d{2})", t)
    return int(re.sub(r"\D", "", m[1])) * 100 + int(m[2]) if m else None


def _glue(words):
    """A figure cut in two at its comma is one figure again."""
    out = []
    for w in words:
        p = out[-1] if out else None
        beside = p is not None and p["line"] == w["line"] and abs(w["x"] - p["x"] - p["w"]) <= w["h"]
        if beside and (re.search(r"\d[.,]$", p["text"]) and re.match(r"\d{3}(?!\d)", w["text"]) or re.search(r"\d$", p["text"]) and re.match(r"[.,](\d{3}(?!\d)|$)", w["text"])):
            p["text"] += w["text"]
            p["sure"] = min(p["sure"], w["sure"])
            p["w"] = w["x"] + w["w"] - p["x"]
        else:
            out.append(dict(w))
    return [w for w in out if re.search(r"\w", w["text"].replace("_", ""))]


def _twin(w, others):
    cx, cy = 2 * w["x"] + w["w"], 2 * w["y"] + w["h"]
    return next((o for o in others if abs(2 * o["x"] + o["w"] - cx) <= w["w"] + w["h"] and abs(2 * o["y"] + o["h"] - cy) <= w["h"] and o["text"] == w["text"]), None)


def _near(a, b):
    """Two figures of the same length that differ in one or two digits: one of them is probably misread."""
    x, y = str(a), str(b)
    return a != b and len(x) == len(y) and sum(p != q for p, q in zip(x, y)) <= PHOTO["proof"]["near_digits"]


def _prove(rows):
    """The paper's own sums. Count x price = amount in one line proves the three. A sum that almost works out means a misread figure, so the
    person looks. A total that adds up proves nothing: the same digit can be misread in the total and in the line above it."""
    least = PHOTO["proof"]["least"] * 100
    figures = [[(i, value(w["text"])) for i, w in enumerate(r) if _FIGURE.search(w["text"]) and value(w["text"]) is not None] for r in rows]
    proved = 0
    for r, f in zip(rows, figures):
        found = [(a, b, c) for x, a in enumerate(f) for y, b in enumerate(f[x + 1:], x + 1) for c in f[y + 1:] if a[1] > 100 and b[1] > 100 and c[1] >= least]
        hit = next((t for t in found if t[0][1] * t[1][1] == t[2][1] * 100), None)
        close = next((t for t in found if t[0][1] * t[1][1] % 100 == 0 and _near(t[0][1] * t[1][1] // 100, t[2][1])), None)
        for one in hit or close or ():
            r[one[0]]["why"] = "sum" if hit else "check"
        proved += hit is not None
    if proved >= PHOTO["proof"]["rows_for_doubt"]:   # the other lines of this paper work out; in one that does not, a figure may be misread
        for r, f in zip(rows, figures):
            if len(f) >= 2 and f[-1][1] >= least and all(r[i]["why"] != "sum" for i, _v in f):
                for i, _v in f:
                    r[i]["why"] = "check"
    ends = [(n, f[-1]) for n, f in enumerate(figures) if f]
    for k, (_n, last) in enumerate(ends):
        total, near = 0, None
        for back in range(1, min(k, PHOTO["proof"]["sum_rows_most"]) + 1):
            total += ends[k - back][1][1]
            if back >= PHOTO["proof"]["sum_rows_least"] and total >= least:
                if total == last[1]:
                    near = None
                    break
                if near is None and _near(total, last[1]):
                    near = back
        for m, one in ends[k - near:k + 1] if near else ():
            if rows[m][one[0]]["why"] != "sum":
                rows[m][one[0]]["why"] = "check"


def read(first, second):
    """Two readings of one picture, each a list of {text, sure, x, y, w, h, line}. Gives {ok, rows: [[{text, why}]]}: why is "both",
    "sum" (proved: count x price = amount), "word" (a word that may be wrong) or "check" (a figure the person must confirm)."""
    a, b = _glue(first), _glue(second)
    rows, line = [], None
    for w in a:
        if w["line"] != line:
            rows.append([])
            line = w["line"]
        figure = _FIGURE.search(w["text"]) is not None
        o = _twin(w, b)
        good = not re.match(r"[.,]\d", w["text"]) and o is not None and min(w["sure"], o["sure"]) >= PHOTO["sure"]["figure" if figure else "word"]
        rows[-1].append({"text": w["text"], "why": "both" if good else "check" if figure else "word"})
    _prove(rows)
    weak = sum(w["why"] in ("word", "check") for row in rows for w in row)
    if not a or weak * 100 > PHOTO["unclear_over_percent"] * len(a):
        return {"ok": False, "why": "unclear"}
    return {"ok": True, "rows": rows}


def to_check(rows):
    """The figures the person must look at: [row, place] in reading order."""
    return [[r, i] for r, row in enumerate(rows) for i, w in enumerate(row) if w["why"] == "check"]


def text(rows, answers):
    """The text that may be used. An unconfirmed figure is never in it: [?] stands in its place."""
    out = []
    for r, row in enumerate(rows):
        out.append(" ".join(w["text"] if w["why"] != "check" else (answers.get(f"{r}.{i}", "").strip() or PHOTO["unread"]) for i, w in enumerate(row)))
    return "\n".join(out)
