"""What LynkOmni adds to a stock photo: a cut for each screen that keeps the subject, a light first look, and the measured strength
of the veil under the words. The veil itself is drawn by web/photos/photo.css, never painted into the photo."""
import base64, io, json, os

from PIL import Image, ImageFilter

from core import photos as PH

D = PH.P["design"]
with open(os.path.join(PH.ROOT, "design", "tokens.v1.json"), encoding="utf-8") as _f:
    THEMES = json.load(_f)["themes"]


def rgb(theme, token):
    h = THEMES[theme][token][0].lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def light_of(c):
    v = [x / 255 for x in c]
    v = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]


def contrast(a, b):
    x, y = sorted((light_of(a), light_of(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def focus(im):
    """(x, y) of the subject from 0 to 1: the middle of the detail, held towards the centre."""
    s = im.convert("L").resize((48, 32)).filter(ImageFilter.FIND_EDGES).crop((1, 1, 47, 31))
    px, t, sx, sy = s.tobytes(), 0, 0, 0
    for i, v in enumerate(px):
        v = v * v
        t += v; sx += v * (i % 46); sy += v * (i // 46)
    if not t:
        return 0.5, 0.5
    return tuple(round(min(0.75, max(0.25, c)), 3) for c in (sx / t / 45, sy / t / 29))


def cut(im, ratio, at):
    """The biggest part of the picture in this shape, around the subject."""
    rw, rh = ratio
    w = min(im.width, im.height * rw // rh); h = min(im.height, round(w * rh / rw))
    x = min(im.width - w, max(0, round(at[0] * im.width - w / 2)))
    y = min(im.height - h, max(0, round(at[1] * im.height - h / 2)))
    return im.crop((x, y, x + w, y + h))


def veil(im, side, theme):
    """The least strength in percent that gives the words their contrast on this side, or None when it would be too much."""
    k = 120 / im.width
    s = im.resize((120, max(1, round(im.height * k)))).filter(ImageFilter.GaussianBlur(max(0.5, D["blur_px"] * k)))
    n = D["words_share_pct"][side]
    box = {"start": (0, 0, s.width * n // 100, s.height), "end": (s.width * (100 - n) // 100, 0, s.width, s.height),
           "bottom": (0, s.height * (100 - n) // 100, s.width, s.height)}[side]
    b = s.crop(box).tobytes(); px = [tuple(b[i:i + 3]) for i in range(0, len(b), 3)]
    ink, base = rgb(theme, "text-primary"), rgb(theme, "bg-base")
    px.sort(key=light_of, reverse=light_of(ink) > light_of(base))          # the hardest places for this ink first
    worst = px[:max(1, len(px) // 50)]
    for p in range(0, D["veil_most"] + 1, D["veil_step"]):
        if all(contrast(ink, tuple(round((c * (100 - p) + d * p) / 100) for c, d in zip(q, base))) * 10 >= D["contrast_x10"] for q in worst):
            return p
    return None


def veils(im, sides):
    return {t: {s: veil(im, s, t) for s in sides} for t in ("light", "dark")}


def first_look(im):
    """A tiny blurred picture that stands in the place at once, so nothing jumps while the photo comes."""
    s = im.copy(); s.thumbnail((24, 24)); b = io.BytesIO(); s.save(b, "WEBP", quality=40)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()


def fitted(im, kb):
    """WebP bytes inside the size budget: a little less quality until it fits, never under 50."""
    for q in range(84, 49, -6):
        b = io.BytesIO(); im.save(b, "WEBP", quality=q, method=6)
        if len(b.getvalue()) <= kb * 1024:
            break
    return b.getvalue()
