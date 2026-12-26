"""Speech to text on LynkOmni's own parts: how a language is measured, when it opens, and what of a heard text a person must look at
(catalog/rian-speech.v1.json). Whole numbers only."""
import json, os, re, unicodedata

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-speech.v1.json"), encoding="utf-8") as _f:
    SPEECH = json.load(_f)
_CLOSE = re.compile("[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff]")


_CYR = dict(zip("абвгдђежзијклљмнњопрстћуфхцчџш", ("a", "b", "v", "g", "d", "đ", "e", "ž", "z", "i", "j", "k", "l", "lj", "m", "n", "nj", "o", "p", "r", "s", "t", "ć", "u", "f", "h", "c", "č", "dž", "š")))


def one_script(text, lang):
    """Serbian has two alphabets that stand for each other letter by letter; only for counting mistakes."""
    return "".join(_CYR.get(c, c) for c in text.lower()) if lang == "sr" else text


def written(text, lang):
    """What the person sees: Serbian heard in Latin letters is shown in the Cyrillic ones LynkOmni writes it in; names with q, w, x or y stay."""
    if lang != "sr":
        return text
    back = {v: k for k, v in _CYR.items()}

    def word(m):
        w, out, i = m[0], "", 0
        if re.search("[qwxyQWXY]", w):
            return w
        while i < len(w):
            n = 2 if w[i:i + 2].lower() in ("lj", "nj", "dž") else 1
            c = back.get(w[i:i + n].lower(), w[i:i + n])
            out += c.upper() if w[i].isupper() else c
            i += n
        return out
    return re.sub(r"[^\W\d_]+", word, text)


def units(text):
    """What is counted: the words without marks and capitals, or the letters where a language writes without spaces."""
    t = re.sub("[\u064b-\u0652\u0670]", "", unicodedata.normalize("NFKC", text).lower().replace("\u200c", " "))   # vowel marks are optional in Arabic script, and a half space parts a word like a whole one
    t = "".join(c if unicodedata.category(c)[0] in "LMN" else "" if c in "'\u2019\u02bc\u02bb" or unicodedata.category(c) == "Cf" else " " for c in t)
    return [c for c in t if not c.isspace()] if _CLOSE.search(t) else t.split()


def wrong(said, heard):
    """(how many units were put in, left out or changed, how many were said): the fewest changes that turn one into the other."""
    a, b = units(said), units(heard)
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1], len(a)


def score(pairs):
    """[(said, heard)] of different recordings: {"clips", "errors_bp", "opens"}."""
    w = [wrong(a, b) for a, b in pairs]
    said = sum(n for _, n in w)
    bp = sum(e for e, _ in w) * 10_000 // said if said else 10_000
    o = SPEECH["opens"]
    return {"clips": len(w), "errors_bp": bp, "opens": len(w) >= o["clips_least"] and bp <= o["errors_most_bp"]}


def may_hear(lang):
    """Whether the microphone may be offered in a language; otherwise "coming soon", and typing."""
    return lang in SPEECH["open"]


def reader(lang):
    """(which model hears a language, its mark there), or None: the one trained for African languages where it knows the language, else the main one."""
    for m in SPEECH["others"]:
        if lang in m["code"]:
            return m["id"], m["code"][lang]
    return (SPEECH["model"]["id"], SPEECH["code"][lang]) if lang in SPEECH["code"] else None


def louder(samples):
    """A quiet recording made louder, or None when it holds no speech at all."""
    q = SPEECH["quiet"]
    top = max(map(abs, samples), default=0)
    if top < q["silence"]:
        return None
    return samples if top >= q["peak"] else [x * q["peak"] // top for x in samples]


def look_at(heard):
    """The places of a heard text a person looks at before using it: every figure, as (start, end). Never sent by itself."""
    return [m.span() for m in re.finditer(r"\d(?:[\d.,'\u2019\u00a0\u202f:/-]*\d)?", heard)]
