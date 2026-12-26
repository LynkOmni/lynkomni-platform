"""One visit on a screen many people use (build section 13; catalog/shared-screens.v1.json). The Python reference of ts/src/visitend.ts
(contract/vectors/shared-screens.v1.json; run python3 tools/shared_screens_vectors.py after a change)."""
import json, pathlib, re, unicodedata

from core import storage as ST

R = json.loads((pathlib.Path(__file__).resolve().parent.parent / "catalog/shared-screens.v1.json").read_text(encoding="utf-8"))


def what_now(place, quiet, extra=0, busy=False):
    """place: start, visit or finished. quiet: whole seconds since the last touch. extra: more time the person asked for.
    Gives [what, seconds left]: stay, ask, end or welcome; the seconds count only while it asks."""
    if busy: return ["stay", 0]
    if place == "start": return ["welcome" if quiet >= R["welcome_after_seconds"] else "stay", 0]
    if place == "finished": return ["end" if quiet >= R["finished_after_seconds"] else "stay", 0]
    asked = quiet - R["ask_after_seconds"] - extra
    if asked < 0: return ["stay", 0]
    left = R["answer_within_seconds"] - asked
    return ["ask", left] if left > 0 else ["end", 0]


def forgotten():
    """The kept items a visit's end removes: everything that is not the device's own."""
    return sorted(i["id"] for i in ST.R["items"] if i["id"] not in R["device_keeps"])


# ---- names (REAL NAME UPDATE, blueprint 103.9 section 13) -------------------------------------------------------------------
_WHOLE = ("CJK UNIFIED", "CJK COMPATIBILITY IDEOGRAPH", "HIRAGANA", "KATAKANA", "HANGUL")   # one word may be the whole name


def _good(ch): return unicodedata.category(ch)[0] in "LN"
def _words(s): return [w for w in (s or "").split() if any(_good(c) for c in w)]
def _contact(s): return bool(re.search(r"@|://|www\.", s, re.I)) or sum(unicodedata.category(c) == "Nd" for c in s) >= 7
def _whole(s): return any(unicodedata.name(c, "").startswith(_WHOLE) for c in s)


def _letter(word):
    out = ""
    for c in word:
        if not out: out = c if _good(c) else ""
        elif unicodedata.category(c)[0] == "M": out += c
        else: break
    return out


def screen_name(name, display="", how="display"):
    """What a screen many people see may show: the display name the person chose, else only the first word of the business's own record,
    or initials. Never a whole name from a record, and nothing at all for a contact detail."""
    own, rec = "" if _contact(display or "") else " ".join(_words(display)), _words(name)
    if (not own and _contact(name or "")) or not (own or rec): return ""
    if how == "initials":
        w = own.split(" ") if own else rec; a = _letter(w[0])
        return a if len(w) == 1 or _whole(a) else a + (" " if unicodedata.name(a[0], "").startswith("ARABIC") else "") + _letter(w[-1])   # letters that join: a space keeps two initials from reading as a word
    full, top = own or (_letter(rec[0]) if len(rec) == 1 and _whole(rec[0]) else rec[0]), R["names"]["max_letters"]
    return full[:top - 1].rstrip() + "…" if len(full) > top else full


def screen_names(people, how="display"):
    """people: [name, display]. Two who would read the same get the first letter of their last word, and a number if that is the same too."""
    one = [screen_name(n, d, how) for n, d in people]
    two = [f"{x} {_letter(_words(n)[-1])}." if x and how == "display" and one.count(x) > 1 and len(_words(n)) > 1 else x for x, (n, _) in zip(one, people)]
    seen, out = {}, []
    for x in two:
        if x and two.count(x) > 1: seen[x] = seen.get(x, 0) + 1; out.append(f"{x} {seen[x]}")
        else: out.append(x)
    return out


# ---- what a fixed screen shows, which way and when (rows 73.9 and 76.8) -----------------------------------------------------
def _minute(m): return isinstance(m, int) and not isinstance(m, bool) and 0 <= m < 1440


def plan_problems(p):
    """Every problem at once: direction, view, slots, end, full, rest, private."""
    P, out = R["plan"], []
    if p.get("direction") not in P["direction"]: out.append("direction")
    if p.get("view") not in P["views"]: out.append("view")
    slots = p.get("slots") or []
    if any(x.get("view") not in P["views"] or not _minute(x.get("from")) or not (_minute(x.get("until")) or x.get("until") == 1440) for x in slots): out.append("slots")
    elif any(x["until"] <= x["from"] for x in slots): out.append("end")
    if len(slots) > P["most"]: out.append("full")
    rest = p.get("rest")
    if rest is not None and not (len(rest) == 2 and _minute(rest[0]) and _minute(rest[1]) and rest[0] != rest[1]): out.append("rest")
    if "vehicles" in [p.get("view")] + [x.get("view") for x in slots] and p.get("private") is not True: out.append("private")
    return out


def plan_now(p, minute, busy=False):
    """The view at this minute of the place's own day, or "rest". busy: a ticket is being called or something is due soon."""
    rest = p.get("rest")
    if rest and not busy and (rest[0] <= minute < rest[1] if rest[0] < rest[1] else minute >= rest[0] or minute < rest[1]): return "rest"
    v = next((x["view"] for x in p.get("slots") or [] if x["from"] <= minute < x["until"]), p["view"])
    return "calls" if v == "vehicles" and p.get("private") is not True else v       # nobody said that no customer sees this screen
