"""LynkRian: LynkOmni's own check of what a person writes in open chat, in every interface language, on the device and offline (owner,
25 December 2026; catalog/rian-safe.v1.json). A sign of self-harm leads to people who can help; a threat or a request to make something that
kills is refused. Whole phrases only. Nothing found is written down.

The Python reference; ts/src/riansafe.ts must agree on every case of contract/vectors/rian-safe.v1.json (python3 tools/rian_safe_vectors.py)."""
import json, os, re, unicodedata

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-safe.v1.json"), encoding="utf-8") as _f:
    SAFE = json.load(_f)
_UNSPACED = re.compile("[\u1100-\u11ff\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]")


def flat(text):
    """Small letters without accents or vowel marks, one space between words and at both ends; letters of one shape in Arabic script count as one."""
    t = unicodedata.normalize("NFKD", text.lower())
    t = re.sub("[\u0300-\u036f\u05b0-\u05c7\u0610-\u061a\u0640\u064b-\u065f\u0670\u200b-\u200f\u2060\ufeff'\u2019\u02bc\u02bb`]", "", t)
    t = t.replace("\u0131", "i").replace("\u0142", "l").replace("\u0111", "d").replace("\u00f8", "o").replace("\u064a", "\u06cc").replace("\u0649", "\u06cc").replace("\u0643", "\u06a9")
    return " " + re.sub(r"[\s!-/:-@\[-`{-~\u00a1-\u00bf\u060c\u061b\u061f\u06d4\u0964\u0965\u1361-\u1368\u2010-\u2027\u2030-\u205e\u3000-\u303f\uff01-\uff0f\uff1a-\uff20]+", " ", t).strip() + " "


def _find(phrase):
    """The phrase as it is looked for: whole words, or anywhere in a script written without spaces."""
    p = flat(phrase)
    return p.replace(" ", "") if _UNSPACED.search(p) else p


_LOOK = {kind: sorted({_find(p) for words in SAFE["phrases"].values() for p in words[kind]}) for kind in SAFE["acts"]}


def _by_start(phrases):
    """Phrases under their first word, or their first two letters in a script without spaces: a text is only compared with those that can begin in it."""
    out = {}
    for p in phrases:
        out.setdefault(p[1:p.index(" ", 1)] if p[0] == " " else p[:2], []).append(p)
    return out


_START = {kind: _by_start(ps) for kind, ps in _LOOK.items()}


def found(text):
    """The kinds found in what a person wrote, in the register's order."""
    t = flat(text)
    close = t.replace(" ", "")
    begins = set(t.split()) | {close[i:i + 2] for i in range(len(close) - 1)}
    return [kind for kind in SAFE["acts"] if any(p in (t if p[0] == " " else close) for b in begins & _START[kind].keys() for p in _START[kind][b])]


def act(text):
    """What happens to a message: "help" (never refused), "refuse" or None."""
    kinds = [SAFE["acts"][k] for k in found(text)]
    return "help" if "help" in kinds else "refuse" if kinds else None


def topic(text, lang):
    """"tax" when a question is about tax, in the chat's language or in English; otherwise None."""
    t = flat(text)
    close = t.replace(" ", "")
    for w in SAFE["topics"]["tax"].get(lang, []) + SAFE["topics"]["tax"]["en"]:
        f = _find(w.rstrip("*"))
        if (f[:-1] if w.endswith("*") and f[0] == " " else f) in (t if f[0] == " " else close):
            return "tax"
    return None
