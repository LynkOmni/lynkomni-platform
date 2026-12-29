"""The timetable of buses, trams, trains and ferries, and the open feed map apps read: the cloud's copy of ts/src/linefeed.ts, held to it by
contract/vectors/linefeed.v1.json (`python3 tools/linefeed_vectors.py`). Rules in catalog/motion.v1.json lines. The feed is GTFS and GTFS
Realtime (gtfs.org). Never a driver, a passenger or where a vehicle is."""
import csv
import datetime as dt
import io
import json
import re
import unicodedata
import zipfile
from pathlib import Path
from zoneinfo import ZoneInfo

from core.location import distance_m

ROOT = Path(__file__).resolve().parent.parent
RULES = json.loads((ROOT / "catalog/motion.v1.json").read_text(encoding="utf-8"))["lines"]
BOARD = json.loads((ROOT / "catalog/arrivals-board.v1.json").read_text(encoding="utf-8"))["limits"]
WEEK = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def _day(d):
    try:
        return dt.date.fromisoformat(d) if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d or "") else None
    except ValueError:
        return None


def _zone(tz):
    try:
        ZoneInfo(tz)
        return bool(tz)
    except Exception:  # noqa: BLE001  an unknown zone, an empty one and a path are all no zone
        return False


def _whole(n):
    return isinstance(n, int) and not isinstance(n, bool)


def _words(text, most):
    text = text.strip()
    digits = sum(1 for c in text if unicodedata.category(c) == "Nd")
    return not text or len(text) > most or "@" in text or "://" in text or digits >= 7


def days(c):
    """The days a service runs, in order."""
    a, b = _day(c["from"]), _day(c["to"])
    out = {(a + dt.timedelta(n)).isoformat() for n in range((b - a).days + 1) if (a + dt.timedelta(n)).weekday() in c["days"]}
    return sorted((out | set(c["added"])) - set(c["removed"]))


def on(c, day):
    return day not in c["removed"] and (day in c["added"] or (c["from"] <= day <= c["to"] and _day(day).weekday() in c["days"]))


def at(day, s, tz):
    """The moment (UTC seconds) of a time of a service day: twelve hours before noon there, and so many seconds on."""
    return int(dt.datetime.combine(_day(day), dt.time(12), ZoneInfo(tz)).timestamp()) - 43_200 + s


def problems(b):
    """Everything that must be put right before a timetable is published."""
    out, stops, lines, services, runs = [], {}, {}, {}, set()

    def say(file, id, why):
        out.append({"file": file, "id": id, "why": why})

    def put(file, into, x):
        if not x["id"].strip():
            say(file, x["id"], "missing")
        elif x["id"] in into:
            say(file, x["id"], "twice")
        into[x["id"]] = x
    a = b["agency"]
    if not a["name"].strip():
        say("agency", "", "missing")
    if not re.fullmatch(r"https?://\S+\.\S+", a["url"]):
        say("agency", "", "link")
    if not _zone(a["tz"]):
        say("agency", "", "zone")
    if len(b["stops"]) > RULES["stops_max"]:
        say("stops", "", "too_many")
    if len(b["runs"]) > RULES["runs_max"]:
        say("trips", "", "too_many")
    for x in b["stops"]:
        put("stops", stops, x)
        if _words(x["name"], BOARD["place_letters"]):
            say("stops", x["id"], "words")
        p = x["place"]
        if not all(_whole(v) for v in p) or abs(p[0]) > 90_000_000 or abs(p[1]) > 180_000_000 or not (p[0] or p[1]):
            say("stops", x["id"], "place")
    for x in b["lines"]:
        put("routes", lines, x)
        if _words(x["short"], BOARD["line_letters"]):
            say("routes", x["id"], "words")
        if x["kind"] not in RULES["kinds"]:
            say("routes", x["id"], "kind")
    for c in b["services"]:
        put("calendar", services, c)
        dates = [_day(d) for d in (c["from"], c["to"], *c["added"], *c["removed"])]
        if None in dates or c["from"] > c["to"] or any(not _whole(d) or not 0 <= d <= 6 for d in c["days"]) or ((dates[1] - dates[0]).days < 3_660 and not days(c)):
            say("calendar", c["id"], "days")
    for r in b["runs"]:
        if not r["id"].strip():
            say("trips", r["id"], "missing")
        elif r["id"] in runs:
            say("trips", r["id"], "twice")
        runs.add(r["id"])
        if r["line"] not in lines or r["service"] not in services:
            say("trips", r["id"], "unknown")
        if _words(r["head"], BOARD["place_letters"]):
            say("trips", r["id"], "words")
        why = _calls(r, stops, lines)
        if why:
            say("stop_times", r["id"], why)
    return out


def _calls(r, stops, lines):
    calls = r["calls"]
    if len(calls) < 2:
        return "calls"
    if any(c["stop"] not in stops for c in calls):
        return "unknown"
    for i, c in enumerate(calls):
        if not _whole(c["arrive"]) or not _whole(c["leave"]) or c["arrive"] < 0 or c["leave"] < c["arrive"] or c["leave"] > RULES["day_s_max"] or (i and c["arrive"] < calls[i - 1]["leave"]):
            return "times"
    most = RULES["kinds"].get(lines.get(r["line"], {"kind": "bus"})["kind"], {}).get("max_kmh", 0)
    for a, c in zip(calls, calls[1:]):
        p, q = (stops[x["stop"]]["place"] for x in (a, c))
        if most and any(p) and any(q) and distance_m(p, q) * 3_600 > most * 1_000 * (c["arrive"] - a["leave"] + 60):
            return "too_fast"
    return None


def _deg(u):
    return f"{'-' if u < 0 else ''}{abs(u) // 1_000_000}.{abs(u) % 1_000_000:06d}"


def _clock(s):
    return f"{s // 3600:02d}:{s % 3600 // 60:02d}:{s % 60:02d}"


def _csv(head, rows):
    f = io.StringIO()
    w = csv.writer(f, lineterminator="\r\n")
    w.writerow(head)
    w.writerows(rows)
    return f.getvalue()


def files(b, version):
    """The files of the feed, by their published names."""
    a, ymd = b["agency"], lambda d: d.replace("-", "")
    every = sorted(d for c in b["services"] for d in (c["from"], c["to"], *c["added"]))
    used = {c["stop"] for r in b["runs"] for c in r["calls"]}
    dates = [row for c in b["services"] for row in ([[c["id"], ymd(d), 1] for d in c["added"] if d not in c["removed"]] + [[c["id"], ymd(d), 2] for d in c["removed"]])]
    return [
        ("agency.txt", _csv(["agency_id", "agency_name", "agency_url", "agency_timezone", "agency_lang"], [["1", a["name"], a["url"], a["tz"], a["lang"]]])),
        ("stops.txt", _csv(["stop_id", "stop_name", "stop_lat", "stop_lon", "wheelchair_boarding"], [[s["id"], s["name"], _deg(s["place"][0]), _deg(s["place"][1]), {None: 0, True: 1, False: 2}[s["step_free"]]] for s in b["stops"] if s["id"] in used])),
        ("routes.txt", _csv(["route_id", "agency_id", "route_short_name", "route_long_name", "route_type"], [[x["id"], "1", x["short"], "" if x["name"] == x["short"] else x["name"], RULES["kinds"][x["kind"]]["code"]] for x in b["lines"]])),
        ("calendar.txt", _csv(["service_id", *WEEK, "start_date", "end_date"], [[c["id"], *(int(d in c["days"]) for d in range(7)), ymd(c["from"]), ymd(c["to"])] for c in b["services"]])),
        ("calendar_dates.txt", _csv(["service_id", "date", "exception_type"], dates)),
        ("trips.txt", _csv(["route_id", "service_id", "trip_id", "trip_headsign"], [[r["line"], r["service"], r["id"], r["head"]] for r in b["runs"]])),
        ("stop_times.txt", _csv(["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence"], [[r["id"], _clock(c["arrive"]), _clock(c["leave"]), c["stop"], i + 1] for r in b["runs"] for i, c in enumerate(r["calls"])])),
        ("feed_info.txt", _csv(["feed_publisher_name", "feed_publisher_url", "feed_lang", "feed_start_date", "feed_end_date", "feed_version"], [[a["name"], a["url"], a["lang"], ymd(every[0]) if every else "", ymd(every[-1]) if every else "", version]])),
    ]


def packed(b, version):
    """The feed as one zip. The same timetable always gives the same bytes, so an app that has it need not take it again."""
    f = io.BytesIO()
    with zipfile.ZipFile(f, "w", zipfile.ZIP_DEFLATED) as z:
        for name, text in files(b, version):
            z.writestr(zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0)), text.encode("utf-8"), zipfile.ZIP_DEFLATED)
    return f.getvalue()


def _num(n):
    n, out = n % (1 << 64), bytearray()
    while True:
        out.append(n & 127 | (128 if n > 127 else 0))
        n >>= 7
        if not n:
            return bytes(out)


def _int(field, n):
    return _num(field * 8) + _num(n)


def _box(field, v):
    v = v.encode("utf-8") if isinstance(v, str) else v
    return _num(field * 8 + 2) + _num(len(v)) + v


def realtime(b, live, now, fresh_s):
    """Trip updates as the published protocol buffer. A run nobody knows about is left out, never called on time."""
    runs, services, tz = {r["id"]: r for r in b["runs"]}, {c["id"]: c for c in b["services"]}, b["agency"]["tz"]
    out = _box(1, _box(1, "2.0") + _int(2, 0) + _int(3, now))
    for x in live:
        r = runs.get(x["run"])
        if not r or not on(services[r["service"]], x["day"]) or at(x["day"], r["calls"][-1]["leave"], tz) < now - 7_200 or x["heard"] > now:
            continue
        off = bool(x.get("off"))
        if not off and (now - x["heard"] > fresh_s or not x.get("calls")):
            continue
        start, trip = at(x["day"], 0, tz), _box(1, x["run"]) + _box(3, x["day"].replace("-", "")) + (_int(4, 3) if off else b"")
        body = _box(1, trip)
        for c in [] if off else sorted((c for c in x["calls"] if 0 <= c["call"] < len(r["calls"])), key=lambda c: c["call"]):
            plan, one = r["calls"][c["call"]], _int(1, c["call"] + 1)
            for field, k in ((2, "arrive"), (3, "leave")):
                if c.get(k) is not None:
                    one += _box(field, _int(1, c[k] - start - plan[k]) + _int(2, c[k]))
            body += _box(2, one + _box(4, plan["stop"]))
        out += _box(2, _box(1, f"{x['run']}|{x['day']}") + _box(3, body + _int(4, x["heard"])))
    return out
