"""Official warnings for LynkSentry (section 7B; rules in catalog/protection.v1.json hazards): reads a message in the open Common
Alerting Protocol (CAP 1.1 and 1.2, ITU X.1303), as national services publish them, into the plain form ts/src/sentryin.ts
LiveHazards takes. Whole numbers only: seconds, micro-degrees, metres. The words stay the service's own. A message that is a test,
not public, malformed or without a usable area is refused with its reason, never guessed. Nothing in a message is ever run:
document types and entities are refused before reading, and a message has a size limit."""
import datetime as dt
from decimal import Decimal, InvalidOperation
from xml.etree import ElementTree as ET

MAX_BYTES = 500_000
DEFAULT_S = 86_400                    # a warning without an end is kept for one day after it was sent
MAX_POINTS = 200
EVENTS = {"Geo": "earthquake", "Met": "weather", "Fire": "fire", "Transport": "road"}
WORDS = (("flood", "flood"), ("tsunami", "flood"), ("earthquake", "earthquake"), ("wildfire", "fire"), ("forest fire", "fire"))
SEVERITY = {"minor": "minor", "moderate": "moderate", "severe": "severe", "extreme": "extreme", "unknown": "moderate"}


def _no(why):
    return {"ok": False, "why": why}


def _time(text):
    """CAP times carry their own offset; one without an offset is not guessed."""
    try:
        t = dt.datetime.fromisoformat(text.strip().replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return None
    return None if t.tzinfo is None else int(t.timestamp())


def _micro(text, scale=1_000_000):
    try:
        d = Decimal(text.strip())
    except (InvalidOperation, AttributeError):
        return None
    return int((d * scale).to_integral_value()) if d.is_finite() and abs(d) < 1_000_000 else None


def _place(text):
    a = text.split(",")
    if len(a) != 2:
        return None
    lat, lon = _micro(a[0]), _micro(a[1])
    return None if lat is None or lon is None or abs(lat) > 90_000_000 or abs(lon) > 180_000_000 else [lat, lon]


def _areas(info):
    out = []
    for area in info.findall("area"):
        for c in area.findall("circle"):
            p, _, r = (c.text or "").strip().partition(" ")
            at, m = _place(p), _micro(r, 1000)                    # the radius is written in kilometres
            if at and m is not None and m >= 0:
                out.append({"shape": "circle", "lat": at[0], "lon": at[1], "radius_m": min(500_000, max(20, m))})
        for g in area.findall("polygon"):
            pts = [_place(x) for x in (g.text or "").split()]
            if len(pts) > 1 and pts[0] == pts[-1]:
                pts = pts[:-1]
            if len(pts) < 3 or None in pts:
                continue
            if len(pts) > MAX_POINTS:                             # too fine to keep: the box around it, so nothing warned is left out
                la, lo = [p[0] for p in pts], [p[1] for p in pts]
                pts = [[min(la), min(lo)], [min(la), max(lo)], [max(la), max(lo)], [max(la), min(lo)]]
            out.append({"shape": "polygon", "points": pts})
    return out


def read_cap(text, language="en"):
    """One message. {"ok": True, "warning": {...}} , {"ok": True, "ends": [ids], "source": s} for a cancelled one, or {"ok": False, "why": ...}.
    An update also names the messages it replaces in "replaces"."""
    if len(text.encode("utf-8", "replace")) > MAX_BYTES:
        return _no("too_big")
    if "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper():
        return _no("not_allowed")
    try:
        root = ET.fromstring(text.lstrip("\ufeff \t\r\n").encode("utf-8") if not text.lstrip().startswith("<?xml") else text[text.index("?>") + 2:].strip().encode("utf-8"))
    except (ET.ParseError, ValueError):
        return _no("unreadable")
    for e in root.iter():
        e.tag = e.tag.rsplit("}", 1)[-1] if isinstance(e.tag, str) else ""
    get = lambda e, k: (e.findtext(k) or "").strip()  # noqa: E731
    if root.tag != "alert":
        return _no("unreadable")
    if get(root, "status") != "Actual":
        return _no("not_actual")                                  # an exercise, a test or a draft is never shown as a warning
    if get(root, "scope") not in ("", "Public"):
        return _no("not_public")
    sender, ident, sent = get(root, "sender"), get(root, "identifier"), _time(get(root, "sent"))
    if not sender or not ident or sent is None:
        return _no("unreadable")
    before = [f"{r.split(',')[0]}:{r.split(',')[1]}" for r in get(root, "references").split() if r.count(",") >= 2]
    kind = get(root, "msgType")
    if kind == "Cancel":
        return {"ok": True, "ends": before} if before else _no("nothing_to_end")
    if kind not in ("Alert", "Update"):
        return _no("not_a_warning")
    infos = root.findall("info")
    if not infos:
        return _no("nothing_said")
    want = language.lower().split("-")[0]
    info = next((i for i in infos if get(i, "language").lower().split("-")[0] == want), infos[0])
    if get(info, "responseType") == "AllClear":
        return {"ok": True, "ends": before} if before else _no("nothing_to_end")
    area = _areas(info)
    if not area:
        return _no("no_area")
    start = _time(get(info, "onset")) or _time(get(info, "effective")) or sent
    end = _time(get(info, "expires")) or sent + DEFAULT_S
    if end <= start:
        return _no("time")
    said = get(info, "event")
    event = next((v for w, v in WORDS if w in said.lower()), EVENTS.get(get(info, "category"), "other"))
    return {"ok": True, "replaces": before, "warning": {
        "id": f"{sender}:{ident}", "event": event, "severity": SEVERITY.get(get(info, "severity").lower(), "moderate"),
        "title": (get(info, "headline") or said)[:200], "advice": get(info, "instruction")[:1000],
        "source": (get(info, "senderName") or sender)[:120], "made": sent, "from": start, "until": end, "area": area}}


def read_all(messages, language="en"):
    """Several messages in any order: {"warnings": [...], "ended": [...], "refused": {why: count}}. An update or a cancellation takes
    away what it names, whichever came first."""
    warnings, ended, refused = {}, set(), {}
    for m in messages:
        r = read_cap(m, language)
        if not r["ok"]:
            refused[r["why"]] = refused.get(r["why"], 0) + 1
            continue
        ended.update(r.get("ends", []) + r.get("replaces", []))
        if "warning" in r:
            warnings[r["warning"]["id"]] = r["warning"]
    return {"warnings": [w for i, w in sorted(warnings.items()) if i not in ended], "ended": sorted(ended), "refused": refused}
