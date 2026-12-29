"""Calendar files (.ics, the open iCalendar standard, RFC 5545): how dates and tasks leave LynkOmni for any calendar or work tool, and how tasks come
in from one. A file is handed over, never a secret address that anyone who sees it could open. A date is a whole day, so no time zone can move it."""
import datetime as dt, re

MOST, LONGEST, TITLE = 2000, 5_000_000, 300
DAY0 = dt.date(1970, 1, 1)
STATES = {"COMPLETED": "done", "CANCELLED": "cancelled", "IN-PROCESS": "doing", "NEEDS-ACTION": "todo"}


def _text(v): return re.sub(r"\r\n|\r|\n", r"\\n", re.sub(r"([\\;,])", r"\\\1", v))
def _plain(v): return re.sub(r"\\(.)", lambda m: "\n" if m[1] in "nN" else m[1], v)
def _fold(line):
    """A line holds at most 75 bytes; what is left goes on in the next one, never cutting a letter in two."""
    out, now = [], b""
    for c in line:
        b = c.encode()
        if len(now) + len(b) > (75 if not out else 74): out.append(now); now = b""
        now += b
    return b"\r\n ".join([*out, now]).decode()


def write(items, made, name="LynkOmni"):
    """items: [{"ref", "title", "day": days since 1970, "state"?}]; an entry that has an hour gives "from" and "to" in seconds instead of "day", written in UTC so every calendar shows its own hour. The same record always gets the same UID, so a calendar that reads a newer file changes
    the entry instead of adding a second one. made: when the file is written, in seconds."""
    hour = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ"); at = hour(made); day = lambda n: (DAY0 + dt.timedelta(days=n)).strftime("%Y%m%d"); l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LynkOmni//Calendar file 1//EN", "CALSCALE:GREGORIAN", f"X-WR-CALNAME:{_text(name)}"]
    for x in items: l += ["BEGIN:VEVENT", f"UID:{_text(x['ref'])}@lynkomni.com", f"DTSTAMP:{at}", *([f"DTSTART:{hour(x['from'])}", f"DTEND:{hour(x['to'])}"] if "from" in x else [f"DTSTART;VALUE=DATE:{day(x['day'])}", f"DTEND;VALUE=DATE:{day(x['day'] + 1)}"]), f"SUMMARY:{_text(x['title'])}", *([] if "from" in x else ["TRANSP:TRANSPARENT"]), *(["STATUS:CANCELLED"] if x.get("state") == "cancelled" else []), "END:VEVENT"]
    return "\r\n".join(_fold(x) for x in [*l, "END:VCALENDAR"]) + "\r\n"


def read(text):
    """The tasks and events of a calendar file: ([{"uid", "title", "day" or None, "state"}], how many could not be used). A repeating entry comes in once, on its
    first day; an entry without a name or an id is counted, never made up."""
    if not isinstance(text, str) or len(text) > LONGEST or not re.match(r"\ufeff?BEGIN:VCALENDAR\r?\n", text): raise ValueError("this is not a calendar file")
    out, left, now, inner = {}, 0, None, 0
    for line in re.sub(r"\r?\n[ \t]", "", text).splitlines():
        m = re.match(r'([A-Za-z0-9-]+)((?:;[^:;"]+(?:"[^"]*")?)*):(.*)$', line)
        if not m: continue
        k, v = m[1].upper(), m[3]
        if k == "BEGIN": inner += now is not None; now = {} if now is None and v.upper() in ("VTODO", "VEVENT") else now; continue
        if now is None: continue
        if k == "END":
            if inner: inner -= 1; continue
            title, uid = " ".join(_plain(now.get("SUMMARY", "")).split())[:TITLE], now.get("UID", "").strip(); d = re.match(r"(\d{4})(\d\d)(\d\d)(?:T|$)", now.get("DUE") or now.get("DTSTART") or "", re.A)
            try: day = (dt.date(int(d[1]), int(d[2]), int(d[3])) - DAY0).days if d else None
            except ValueError: day = None
            if title and uid and len(uid) <= 500 and (day is None or 0 <= day < 100_000):
                if uid not in out: out[uid] = {"uid": uid, "title": title, "day": day, "state": STATES.get(now.get("STATUS", "").upper(), "todo")}
            else: left += 1
            now = None; continue
        if not inner and k not in now: now[k] = v
    if len(out) > MOST: raise ValueError(f"a calendar file brings in at most {MOST:,} entries")
    return list(out.values()), left
