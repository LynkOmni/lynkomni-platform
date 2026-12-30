"""Profile pictures, logos, covers and brand colours (PROFILE AND BRAND UPDATE, master blueprint 106; catalog/branding.v1.json).

The palette engine turns one colour into an accessible light and dark palette with whole numbers only: the sRGB-to-light table is
worked out once here and shared with ts/src/branding.ts through contract/vectors/branding.v1.json, so every language gives the
same answer (python3 tools/branding_vectors.py after a change). Text always reaches 4.5:1 and a fill 3:1 against the page."""
import json
import os
import re
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "branding.v1.json"), encoding="utf-8") as _f:
    B = json.load(_f)
with open(os.path.join(ROOT, "design", "tokens.v1.json"), encoding="utf-8") as _f:
    _T = json.load(_f)

PAL = B["palette"]
KINDS = B["pictures"]["kinds"]
SCALE = 10_000_000                    # one channel's light, 0 to SCALE
LUM = 10_000                          # the weights 2126, 7152 and 722 add up to this
# the sRGB transfer, worked out once and rounded: the shared table every language reads
LIGHT = [round((((c / 255) / 12.92) if c / 255 <= 0.04045 else (((c / 255) + 0.055) / 1.055) ** 2.4) * SCALE) for c in range(256)]
_HEX = re.compile(r"^#?([0-9a-fA-F]{6})$")


def token(name, mode="light"):
    v = _T["themes"][mode].get(name) or _T["common"].get(name)
    return (v[0] if isinstance(v, list) else v).upper()


def parse(hex_):
    m = _HEX.match((hex_ or "").strip())
    if not m:
        return None
    s = m.group(1)
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def hexs(rgb):
    return "#%02X%02X%02X" % rgb


def luminance(rgb):
    """Relative luminance times SCALE * LUM, a whole number."""
    r, g, b = rgb
    return 2126 * LIGHT[r] + 7152 * LIGHT[g] + 722 * LIGHT[b]


def contrast_x100(a, b):
    """The contrast ratio of two colours times 100, rounded down (450 is 4.5:1)."""
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    off = SCALE * LUM // 20             # the 0.05 of the formula
    return (hi + off) * 100 // (lo + off)


def passes(a, b, min_x10):
    """At least min_x10 / 10 : 1, compared without rounding."""
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    off = SCALE * LUM // 20
    return (hi + off) * 10 >= min_x10 * (lo + off)


def mix(a, b, pct_b):
    """pct_b per cent of b into a, rounded to the nearest whole number."""
    return tuple((x * (100 - pct_b) + y * pct_b + 50) // 100 for x, y in zip(a, b))


def _toward(colour, target, ok):
    """Move colour toward target in equal steps until ok(colour); returns (colour, moved)."""
    step = PAL["step_pct"]
    for pct in range(0, 101, step):
        c = mix(colour, target, pct)
        if ok(c):
            return c, pct > 0
    return target, True


def _mode(rgb, mode):
    m = PAL["modes"][mode]
    page = parse(token(m["page"], mode))
    text = parse(token(m["text"], mode))
    toward = parse(m["toward"])
    white, black = (255, 255, 255), (0, 0, 0)
    t, u = PAL["text_min_x10"], PAL["ui_min_x10"]

    def fill_ok(c):
        return passes(c, page, u) and (passes(white, c, t) or passes(black, c, t))
    fill, moved_fill = _toward(rgb, toward, fill_ok)
    on_fill = white if passes(white, fill, t) and contrast_x100(white, fill) >= contrast_x100(black, fill) else (
        black if passes(black, fill, t) else white)
    ink, moved_ink = _toward(rgb, toward, lambda c: all(passes(c, parse(token(b, mode)), t) for b in PAL["ink_on"]))
    subtle = mix(rgb, page, PAL["subtle_mix_pct"][mode])
    subtle, _ = _toward(subtle, page, lambda c: passes(text, c, t))
    return {"fill": hexs(fill), "on_fill": hexs(on_fill), "ink": hexs(ink), "subtle": hexs(subtle), "on_subtle": hexs(text)}, moved_fill or moved_ink


def palette(hex_):
    """One colour to the accessible palette for light and dark. None means the neutral LynkOmni theme (no colour chosen or not a colour)."""
    rgb = parse(hex_)
    if rgb is None:
        return None
    light, a = _mode(rgb, "light")
    dark, b = _mode(rgb, "dark")
    return {"colour": hexs(rgb), "light": light, "dark": dark, "adjusted": a or b, "near_lynkomni": near_lynkomni(rgb)}


def near_lynkomni(rgb):
    """True when the colour is close to LynkOmni's own violet: a signal only; a hold needs the name or logo too."""
    v = parse(token("brand-primary", "light"))
    return sum((x - y) ** 2 for x, y in zip(rgb, v)) <= PAL["near_lynkomni_distance_sq"]


def all_pass(p):
    """The checks every palette keeps (used by tests): text 4.5:1 and fill 3:1 against the page, in both modes."""
    if p is None:
        return True
    for mode in ("light", "dark"):
        page = parse(token(PAL["modes"][mode]["page"], mode))
        m = {k: parse(v) for k, v in p[mode].items()}
        if not (passes(m["on_fill"], m["fill"], PAL["text_min_x10"]) and passes(m["fill"], page, PAL["ui_min_x10"])
                and all(passes(m["ink"], parse(token(b, mode)), PAL["text_min_x10"]) for b in PAL["ink_on"]) and passes(m["on_subtle"], m["subtle"], PAL["text_min_x10"])):
            return False
    return True


# ---- initials -------------------------------------------------------------------------------------------------------------------
_NO_SPACE_SCRIPTS = ("CJK", "HIRAGANA", "KATAKANA", "HANGUL", "THAI", "LAO", "KHMER", "MYANMAR")


def _first_letter(word):
    """The first letter of a word with the marks that belong to it (so a letter and its accent stay together)."""
    out = ""
    for ch in word:
        cat = unicodedata.category(ch)
        if not out:
            if cat[0] in "LN":
                out = ch
            continue
        if cat[0] == "M":
            out += ch
        else:
            break
    return out


def initials(name):
    """Up to two letters from a display name, kept in their own case. Never from a username or a legal name."""
    words = [w for w in re.split(r"\s+", (name or "").strip()) if any(unicodedata.category(c)[0] in "LN" for c in w)]
    if not words:
        return ""
    first = _first_letter(words[0])
    if not first:
        return ""
    try:
        script = unicodedata.name(first[0])
    except ValueError:
        script = ""
    if any(script.startswith(s) for s in _NO_SPACE_SCRIPTS) or len(words) == 1 or B["initials"]["max_letters"] < 2:
        return first
    return first + _first_letter(words[-1])


# ---- pictures -------------------------------------------------------------------------------------------------------------------
def picture_problems(kind, width, height, size_bytes):
    """Every rule of the kind this picture breaks, all at once, each with the numbers to show: too heavy (file size), too small,
    too big (pixels) and the wrong shape. An empty list means the size, dimensions and shape are right."""
    k = KINDS.get(kind)
    if not k:
        return [{"reason": "unknown_kind"}]
    out = []
    if size_bytes > k["max_bytes"]:
        out.append({"reason": "too_heavy", "have": size_bytes, "limit": k["max_bytes"]})
    if width < k["min"][0] or height < k["min"][1]:
        out.append({"reason": "too_small", "have": [width, height], "need": list(k["min"])})
    if width > k["max"][0] or height > k["max"][1]:
        out.append({"reason": "too_big", "have": [width, height], "limit": list(k["max"])})
    rw, rh = k["ratio"]
    longer, shorter = max(width * rh, height * rw), min(width * rh, height * rw)
    limit, tol = k.get("max_ratio"), k.get("shape_tolerance_pct")
    if (limit is not None and longer > shorter * limit) or (tol is not None and (longer - shorter) * 100 > shorter * tol):
        out.append({"reason": "wrong_shape", "have": [width, height], "need": list(k["ratio"])})
    return out


def picture_problem(kind, width, height, size_bytes):
    """The first rule broken, or None (picture_problems has them all)."""
    p = picture_problems(kind, width, height, size_bytes)
    return p[0]["reason"] if p else None


def size_rules(kind):
    """What the upload screen shows before a file is chosen: best, smallest and largest size, file size, shape and types."""
    k = KINDS[kind]
    return {"best": list(k["best"]), "min": list(k["min"]), "max": list(k["max"]), "max_bytes": k["max_bytes"], "ratio": list(k["ratio"]),
            "any_shape_up_to": k.get("max_ratio"), "types": list(B["pictures"]["accept"]), "checks": list(B["pictures"]["scan"]["checks"][kind])}


def crop_box(kind, width, height, zoom_pct=100, x_pct=50, y_pct=50, ratio=None):
    """The part of the picture kept for this kind (or a named crop's ratio): the largest box of the right shape, made smaller by
    zoom (100 to 400) and placed by x and y (0 to 100). Whole pixels; (left, top, width, height)."""
    rw, rh = ratio or KINDS[kind]["ratio"]
    if width * rh >= height * rw:
        bh = height
        bw = height * rw // rh
    else:
        bw = width
        bh = width * rh // rw
    zoom = min(400, max(100, zoom_pct))
    bw, bh = max(1, bw * 100 // zoom), max(1, bh * 100 // zoom)
    x, y = min(100, max(0, x_pct)), min(100, max(0, y_pct))
    return ((width - bw) * x // 100, (height - bh) * y // 100, bw, bh)


def safe_area(width, height):
    """The cover's safe area in pixels (left, top, width, height): what stays clear of the name, logo and buttons."""
    s = KINDS["cover"]["safe_area_pct"]
    dx, dy = width * s["inline"] // 100, height * s["block"] // 100
    return (dx, dy, width - 2 * dx, height - 2 * dy)


def themed(place):
    """True only for the business's own customer-facing places; payment, PIN, security and LynkOmni's own screens never are."""
    if place in B["never_themed"]:
        return False
    return place in B["themed_places"]


def visible(visibility, viewer):
    """May this viewer see a person's picture? viewer: self, business (one the person deals with) or anyone."""
    if viewer == "self":
        return True
    if visibility == "everyone":
        return True
    if visibility == "businesses":
        return viewer == "business"
    return False
