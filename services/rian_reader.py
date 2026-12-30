"""LynkRian's reader of photos and scans on a computer of the business's own or on LynkOmni's server (owner, 25 December 2026). The letters are
read by Tesseract (Apache 2.0), free and without the internet; LynkOmni makes the picture even and straight first, has it read twice, and
core/rian_photo.py decides what may be used. The picture is held only while it is read. Where the reader or a language is not installed,
the answer says so and nothing is guessed."""
import shutil, subprocess

from core import rian_photo as P

LANGS = {"en": "eng", "fr": "fra", "es": "spa", "pt": "por", "de": "deu", "it": "ita", "nl": "nld", "ro": "ron", "pl": "pol", "sv": "swe", "nb": "nor", "hu": "hun", "hr": "hrv", "bs": "bos", "sr": "srp", "sr-Latn": "srp_latn", "bg": "bul", "ru": "rus", "uk": "ukr", "be": "bel",
         "el": "ell", "tr": "tur", "ar": "ara", "fa": "fas", "ur": "urd", "ps": "pus", "sd": "snd", "ckb": "ckb", "ug": "uig", "he": "heb", "yi": "yid", "hi": "hin", "bn": "ben", "ta": "tam", "th": "tha", "vi": "vie", "id": "ind", "ms": "msa", "fil": "fil", "ja": "jpn", "ko": "kor",
         "zh-Hans": "chi_sim", "zh-Hant": "chi_tra", "sw": "swa", "am": "amh", "yo": "yor", "qu": "que"}   # Tesseract's own names; a language missing here has no reader of its own
MOST_POINTS = 40_000_000
WIDTHS = (1700, 2250)   # the two readings are made at two sizes, so one mistake is seldom made twice


def installed():
    """The languages this computer can read."""
    if not shutil.which("tesseract"):
        return set()
    out = subprocess.run(["tesseract", "--list-langs"], capture_output=True, text=True, timeout=20).stdout.split("\n")[1:]
    have = {line.strip() for line in out}
    return {lang for lang, name in LANGS.items() if name in have}


def _size(w, h, grey, width, soft):
    """The picture at another width; soft smooths it a little first."""
    if soft:
        grey = [(4 * grey[y * w + x] + grey[y * w + max(0, x - 1)] + grey[y * w + min(w - 1, x + 1)] + grey[max(0, y - 1) * w + x] + grey[min(h - 1, y + 1) * w + x]) // 8 for y in range(h) for x in range(w)]
    height = max(1, h * width // w)
    out = bytearray()
    for y in range(height):
        fy = y * (h - 1) * 256 // max(1, height - 1)
        y0, dy = fy >> 8, fy & 255
        a, b = y0 * w, min(h - 1, y0 + 1) * w
        for x in range(width):
            fx = x * (w - 1) * 256 // max(1, width - 1)
            x0, dx = fx >> 8, fx & 255
            x1 = min(w - 1, x0 + 1)
            out.append(((grey[a + x0] * (256 - dx) + grey[a + x1] * dx) * (256 - dy) + (grey[b + x0] * (256 - dx) + grey[b + x1] * dx) * dy) >> 16)
    return height, bytes(out)


def _one(w, h, grey, width, soft, lang):
    height, data = _size(w, h, grey, width, soft)
    done = subprocess.run(["tesseract", "stdin", "stdout", "--psm", "6", "-l", LANGS[lang], "tsv"], input=b"P5\n%d %d\n255\n" % (width, height) + data, capture_output=True, timeout=120)
    words = []
    for row in done.stdout.decode("utf-8", "replace").split("\n")[1:]:
        c = row.split("\t")
        if len(c) > 11 and c[11].strip():
            x, y, ww, hh = (int(v) * w // width for v in c[6:10])
            words.append({"text": c[11].strip(), "sure": int(float(c[10])), "x": x, "y": y, "w": ww, "h": hh, "line": ".".join(c[2:5])})
    return words


def read_photo(w, h, grey, lang, second=None):
    """grey: one whole number from 0 to 255 for each point, row by row. {ok, rows} for the person to check, or {ok: False, why}: "language",
    "too_big" or "unclear". second(w, h, grey) -> all a second reader writes, or None (services/rian_eye.py): it looks at the picture as it came."""
    if lang not in installed():
        return {"ok": False, "why": "language"}
    if w < 1 or h < 1 or w * h > MOST_POINTS or len(grey) != w * h:
        return {"ok": False, "why": "too_big"}
    level = P.even(w, h, grey)
    level = P.straight(w, h, level, P.tilt(w, h, level))
    r = P.read(_one(w, h, level, WIDTHS[0], False, lang), _one(w, h, level, WIDTHS[1], True, lang))
    said = second(w, h, grey) if second and r["ok"] else None
    return {**r, "rows": P.with_second(r["rows"], said)} if said else r
