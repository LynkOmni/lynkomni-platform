"""Business calendars (the same rules as ts/src/bizcal.ts): a fixed offset from UTC in minutes, working days (1 Monday to 7 Sunday), the opening and
closing minute of the day, and holidays. Times are whole minutes since 1970 (UTC), so the device and the cloud agree to the minute."""
import datetime as dt

DAY = 1440
ALWAYS = {"id": "always", "offset": 0, "days": [1, 2, 3, 4, 5, 6, 7], "open": 0, "close": DAY, "holidays": []}


def _works(cal, d):
    """Is day d (days since 1970, in the calendar's own clock) a working day? 1970-01-01 was a Thursday."""
    return (d + 3) % 7 + 1 in cal["days"] and (dt.date(1970, 1, 1) + dt.timedelta(days=d)).isoformat() not in cal["holidays"]


def problems(cal):
    """Why a calendar cannot be used; an empty list when it can."""
    out = []
    whole = lambda v: isinstance(v, int) and not isinstance(v, bool)
    if not whole(cal.get("offset")) or not -720 <= cal["offset"] <= 840: out.append("offset")
    if not cal.get("days") or not all(whole(x) and 1 <= x <= 7 for x in cal["days"]): out.append("days")
    if not whole(cal.get("open")) or not whole(cal.get("close")) or not 0 <= cal["open"] < cal["close"] <= DAY: out.append("hours")
    for h in cal.get("holidays") or []:
        try: ok = dt.date.fromisoformat(h).isoformat() == h
        except (TypeError, ValueError): ok = False
        if not ok: out.append("holidays"); break
    if not all(whole(c.get("from")) and whole(c.get("offset")) and -720 <= c["offset"] <= 840 for c in cal.get("changes") or []): out.append("changes")
    return out


def _offset(cal, d):
    """The offset in force on day d, read at its noon: a clock changes at night, never inside opening hours (changes: from this moment, this offset)."""
    o = cal["offset"]
    for c in cal.get("changes") or []:
        if d * DAY + 720 - c["offset"] >= c["from"]: o = c["offset"]
    return o


def minutes(cal, a, b):
    """Business minutes in [a, b)."""
    if b <= a: return 0
    if cal.get("changes"):
        n = 0
        for d in range(a // DAY - 1, b // DAY + 2):
            if _works(cal, d): o = _offset(cal, d); n += max(0, min(b, d * DAY + cal["close"] - o) - max(a, d * DAY + cal["open"] - o))
        return n
    la, lb, n = a + cal["offset"], b + cal["offset"], 0
    for d in range(la // DAY, (lb - 1) // DAY + 1):
        if _works(cal, d): n += max(0, min(lb, d * DAY + cal["close"]) - max(la, d * DAY + cal["open"]))
    return n


def add(cal, start, n):
    """The moment when n business minutes have passed after start."""
    if n <= 0: return start
    if cal.get("changes"):
        for d in range(start // DAY - 1, start // DAY + 3999):
            if not _works(cal, d): continue
            o = _offset(cal, d); s, e = max(start, d * DAY + cal["open"] - o), d * DAY + cal["close"] - o
            if e <= s: continue
            if e - s >= n: return s + n
            n -= e - s
        raise ValueError("calendar has no open hours")
    l = start + cal["offset"]; d = l // DAY
    for d in range(d, d + 4000):
        if not _works(cal, d): continue
        s, e = max(l, d * DAY + cal["open"]), d * DAY + cal["close"]
        if e <= s: continue
        if e - s >= n: return s + n - cal["offset"]
        n -= e - s
    raise ValueError("calendar has no open hours")
