"""Device profiles from makers and developers (DRIVER UPDATE D32 and D57; catalog/hardware.v1.json makers): the open format, reading what a
scale sends, and the free self-test. The reference for ts/src/makerkit.ts (shared cases in contract/vectors/hardware.v1.json; python3
tools/hardware_vectors.py after a change). A profile only describes a device; it can hold no program, command or address."""
import re
from core import drivers, hardware as H

M = H.REGISTER["makers"]
FIELDS = {"maker", "model", "kind", "ways", "standard", "width_mm", "cut", "read", "samples"}
_KIND = {k["id"]: k for k in drivers.REGISTER["kinds"]}


def _whole(v, low, high): return isinstance(v, int) and not isinstance(v, bool) and low <= v <= high


def _word(v, most): return isinstance(v, str) and 0 < len(v.strip()) and len(v) <= most and v.isprintable()


def read(rule, line):
    """The weight a scale means, in whole grams, or None when the line does not say one. Worked out exactly and rounded once, half up."""
    part = line[rule["from"] - 1:rule["from"] - 1 + rule["length"]].strip()
    m = re.fullmatch(r"([0-9]+)(?:[.,]([0-9]+))?", part, re.ASCII)
    if not m or len(line) < rule["from"] - 1 + rule["length"]: return None
    digits, places = m[1] + (m[2] or ""), len(m[2]) if m[2] else rule["decimals"]
    n, by = M["units"][rule["unit"]]
    top, low = int(digits) * n, by * 10 ** places
    g = (2 * top + low) // (2 * low)
    return g if g <= M["most_grams"] else None


def self_test(p, taken=()):
    """Every check with yes or no, in the register's order. taken: maker and model of the profiles already there."""
    kind, r, sm = _KIND.get(p.get("kind")) if p.get("kind") in M["kinds"] else None, p.get("read"), p.get("samples") or []
    n = M["name_letters"]
    form = _word(p.get("maker"), n) and _word(p.get("model"), n) and kind is not None and isinstance(p.get("ways"), list) and bool(p["ways"])
    if kind and kind["id"] in ("receipt_printer", "label_printer"): form = form and _whole(p.get("width_mm"), *M["width_mm"])
    good = True
    if kind and kind["id"] == "scale":
        form = form and isinstance(r, dict) and _whole(r.get("from"), 1, M["line_letters"]) and _whole(r.get("length"), *M["digits"]) and _whole(r.get("decimals"), *M["decimals"]) and r.get("unit") in M["units"]
        good = bool(form) and M["samples"][0] <= len(sm) <= M["samples"][1] and len({s["line"] for s in sm}) == len(sm) and all(_whole(s.get("grams"), 0, M["most_grams"]) and read(r, s["line"]) == s["grams"] for s in sm)
    text = [str(p.get(k) or "") for k in ("maker", "model")] + [str(s.get("line", "")) for s in sm]
    safe = set(p) <= FIELDS and all(t.isprintable() and "://" not in t and len(t) <= M["line_letters"] for t in text) and p.get("kind") in M["kinds"]
    fits = kind is not None and p.get("standard") in kind["standards"] and set(p.get("ways") or []) <= set(kind["connections"]) and bool(p.get("ways"))
    free = name(p) not in {name(t) for t in taken}
    return {"form": bool(form), "standard": fits, "samples": good, "safe": safe, "free": free}


def name(p): return (str(p.get("maker") or "").strip().lower(), str(p.get("model") or "").strip().lower())


def passed(result): return all(result[c] for c in M["checks"])


def mark(p): return H.signature(p)


def settings(p):
    """What a device of this model can do, for its profile on every business's Hardware page."""
    return {k: p[k] for k in ("width_mm", "cut", "read") if p.get(k) is not None}
