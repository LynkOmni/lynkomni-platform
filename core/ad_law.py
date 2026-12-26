"""Each country's own rules for ads (LynkAds, ADS-34; build section 12): which kinds may not run, which words must stand in every ad, which words may not,
and from what age. The rules stand in the country's pack (ads_rules) and count only once its lawyer has confirmed them. A kind that needs a rule is
held where nobody has confirmed one: not knowing is never taken for a yes."""
from core.ad_formats import FORMAT, words

NEEDS_RULE = ("health", "medicine", "alcohol", "finance", "dating", "diet", "political")


def split(lands, category, brief, formats, rules):
    """rules: {land: {confirmed, off: [kinds], must: {kind: line}, never: {kind or "*": [words]}, age: {kind: years}}}. Returns {go: [{lands, brief,
    formats, no_room: [formats whose words have no place for the line], age}], held: [[land, why, what]]}: countries with the same line and age
    stand together, and every country is in exactly one place."""
    go, held = {}, []; say = [t for part in (brief["words"], brief.get("more", {})) for v in part.values() for t in v]; low = " ".join(say).casefold()
    for k in lands:
        r = rules.get(k) or {}
        if not r.get("confirmed"):
            if category in NEEDS_RULE: held.append([k, "unknown", category]); continue
            r = {}
        if category in r.get("off", ()): held.append([k, "off", category]); continue
        bad = [w for w in (*r.get("never", {}).get("*", ()), *r.get("never", {}).get(category, ())) if w.casefold() in low]
        if bad: held.append([k, "words", bad[0]]); continue
        go.setdefault((r.get("must", {}).get(category, ""), r.get("age", {}).get(category)), []).append(k)
    out = []
    for (line, age), ks in go.items():
        b = brief if not line else {**brief, "words": {**brief["words"], "text": [f"{t} {line}" for t in brief["words"].get("text", []) if t.strip()] or [line]}, "more": {**brief.get("more", {}), "text": [f"{t} {line}" for t in brief.get("more", {}).get("text", [])]}}
        ok = [f for f in formats if not line or _whole(f, b, line)]; none = [f for f in formats if f not in ok]
        if ok: out.append({"lands": ks, "brief": b, "formats": ok, "no_room": none, "age": age})
        else: held += [[k, "no_room", line] for k in ks]
    return {"go": out, "held": sorted(held)}


def _whole(f, brief, line):
    """Does every text of this format carry the whole line? A format without room for it is not used: the line is never cut and never left out."""
    part = FORMAT[f]["words"].get("text"); t = words(f, brief).get("text", []); return bool(part and t) and all(line in x and len(x) <= part[1] for x in t)
