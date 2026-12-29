"""Visitors who are invited before the day (LynkAttend, build section 13). The rules alone, on whole days and minutes of the place; the Python
reference of ts/src/visitorlive.ts (contract/vectors/visitors.v1.json; run python3 tools/visitors_vectors.py after a change). Numbers: catalog/visitors.v1.json."""
import datetime as dt, hashlib, json, pathlib, unicodedata

R = json.loads((pathlib.Path(__file__).resolve().parent.parent / "catalog/visitors.v1.json").read_text(encoding="utf-8"))


def day_no(d):
    """The number of a calendar day YYYY-MM-DD, or None when there is no such day."""
    try: x = dt.date.fromisoformat(d) if isinstance(d, str) and len(d) == 10 else None
    except ValueError: return None
    return x.toordinal() if x else None


def problems(v, today):
    """Everything wrong with an invitation, at once: names, host, days, times."""
    names = [n.strip() for n in v["names"] if n.strip()]; a, z, t = day_no(v["from"]), day_no(v["until"]), day_no(today); out = []
    if not 1 <= len(names) <= R["names_at_once"] or any(len(n) > R["name_max"] for n in names): out.append("names")
    if not v["host"]: out.append("host")
    if a is None or z is None or a < t or z < a or z - a >= R["longest_days"] or a - t > R["ahead_days"]: out.append("days")
    if not 0 <= v["start"] < v["end"] <= 1439: out.append("times")
    return out


def plain_name(name):
    """A name for comparing only: small letters, no accents, no signs, the words in order of the alphabet. Mensah Ama is Ama Mensah."""
    s = "".join(c for c in unicodedata.normalize("NFD", name) if not "\u0300" <= c <= "\u036f")
    s = "".join(c if unicodedata.category(c)[0] in "LNM" else " " for c in unicodedata.normalize("NFC", s).lower()); return " ".join(sorted(s.split()))


def on_list(name, rows, today):
    """The first name to check that is the same name and still kept; None when there is none."""
    n, t = plain_name(name), day_no(today)
    return next((r for r in rows if n and plain_name(r["name"]) == n and t - day_no(r["added"]) <= R["list_kept_days"]), None)


def state(v, today):
    """waiting, expected, inside, over, no_show, refused or cancelled."""
    if v["cancelled"]: return "cancelled"
    if v["refused"]: return "refused"
    if v["log"] and v["log"][-1]["out"] is None: return "inside"
    if v["approved"] is None: return "waiting" if today <= v["until"] else "over"
    return "expected" if today <= v["until"] else "over" if v["log"] else "no_show"


def door(v, today, minute):
    """What the kiosk says when a right code is typed: ok, inside, or why not now."""
    s = state(v, today)
    if s == "inside": return "inside"
    if s != "expected": return "ask"
    if today < v["from"]: return "other_day"
    if minute < v["start"] - R["early_minutes"]: return "early"
    return "ask" if minute > v["end"] else "ok"


def paper_mark(title, text):
    """The fingerprint of a paper: a visitor signs exactly this."""
    return hashlib.sha256(f"{title}\n{text}".encode()).hexdigest()


def steps(v, paper, doc, listed):
    """What is still missing before the visitor may go in: paper, document, then a manager or nothing."""
    if v["paper"] and paper and (v["signed"] or {}).get("mark") != paper["mark"]: return "paper"
    if doc not in R["documents"]: return "document"
    return "manager" if doc == "none" or listed else "in"
