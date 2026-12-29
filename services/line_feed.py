"""A business's timetable for map apps, the cloud's side (LynkMotion, build section 13; rules in catalog/motion.v1.json lines, core/linefeed.py).

One person sends a timetable, another publishes it, and a published one never changes. Then anybody may fetch it without an account:
the timetable as a GTFS zip and the live times as GTFS Realtime. Live times come only from the business's own LynkMotion, as times of a
run at its stops; a place, a driver or a passenger is refused. When nobody knows, nothing is said."""
import hashlib
import json
import time

from core import linefeed as F
from services.improvements import Table

ROLES, FRESH_S, KEEP_LIVE_S = ("owner", "manager"), 180, 2 * 86_400
BOOK = {"agency": {"name", "url", "tz", "lang"}, "stops": {"id", "name", "place", "step_free"}, "lines": {"id", "short", "name", "kind"},
        "services": {"id", "days", "from", "to", "added", "removed"}, "runs": {"id", "line", "service", "head", "calls"}}


class LineFeed:
    def __init__(s, platform):
        s.p = platform
        s.books = Table(platform.c.store.db, "line_books")            # business|number -> {"from", "by", "book", "published", "at"}
        s.heads = Table(platform.c.store.db, "line_heads")            # business -> {"last"}
        s.now_known = Table(platform.c.store.db, "line_live")         # business -> {"run|day": what is known}

    def _may(s, role):
        if role not in ROLES:
            raise PermissionError("the owner or a manager")

    def _all(s, m):
        last = (s.heads.get(m) or {"last": 0})["last"]
        return [(n, s.books.get(f"{m}|{n}")) for n in range(1, last + 1)]

    def send(s, m, person, role, book, from_day):
        """A timetable to be published by somebody else. Only its own fields are kept, so nothing about a person can come in."""
        s._may(role)
        if set(book) != set(BOOK) or set(book["agency"]) != BOOK["agency"]:
            raise ValueError("fields")
        for part in ("stops", "lines", "services", "runs"):
            if any(set(x) != BOOK[part] for x in book[part]) or (part == "runs" and any(set(c) != {"stop", "arrive", "leave"} for r in book[part] for c in r["calls"])):
                raise ValueError("fields")
        if sum(len(r["calls"]) for r in book["runs"]) > F.RULES["calls_max"] or F._day(from_day) is None:
            raise ValueError("size or day")
        wrong = F.problems(book)
        if wrong:
            return {"ok": False, "why": "mistakes", "wrong": wrong}
        n = (s.heads.get(m) or {"last": 0})["last"] + 1
        s.books.put(f"{m}|{n}", {"from": from_day, "by": person, "book": book, "published": None, "at": None})
        s.heads.put(m, {"last": n})
        return {"ok": True, "n": n}

    def publish(s, m, person, role, n, now=None):
        s._may(role)
        now, x = int(time.time() if now is None else now), s.books.get(f"{m}|{n}")
        why = "no_timetable" if not x else "same_person" if x["by"] == person else "already" if x["published"] else "day" if x["from"] < time.strftime("%Y-%m-%d", time.gmtime(now)) else None
        if why:
            return {"ok": False, "why": why}
        s.books.put(f"{m}|{n}", {**x, "published": person, "at": now})
        return {"ok": True}

    def _on(s, m, day):
        """The published timetable of a day: the one that began last. Before the first begins, the one that comes next."""
        done = [(x["from"], x["at"], n, x) for n, x in s._all(m) if x and x["published"]]
        begun = [x for x in done if x[0] <= day]
        best = max(begun, key=lambda x: x[:3]) if begun else min(done, key=lambda x: x[:3], default=None)
        return best and (best[2], best[3])

    def feed(s, m, known=None, now=None):
        """What anybody gets: the zip and its mark. `known` is the mark an app already has; then nothing is sent again."""
        got = s._on(m, time.strftime("%Y-%m-%d", time.gmtime(time.time() if now is None else now)))
        if not got:
            return None
        data = F.packed(got[1]["book"], f"{got[1]['from']}-{got[0]}")
        mark = hashlib.sha256(data).hexdigest()
        return {"mark": mark, "type": "application/zip", "data": None if known == mark else data}

    def know(s, m, live, now=None):
        """What LynkMotion knows now of the business's own runs. An older word never replaces a newer one."""
        now, kept = int(time.time() if now is None else now), s.now_known.get(m) or {}
        for x in live:
            if not set(x) <= {"run", "day", "heard", "off", "calls"} or any(not set(c) <= {"call", "arrive", "leave"} for c in x.get("calls", [])):
                raise ValueError("only the times of a run")
            if F._day(x["day"]) is None or not F._whole(x["heard"]) or x["heard"] > now + 60:
                raise ValueError("time")
            k = f"{x['run']}|{x['day']}"
            if k not in kept or kept[k]["heard"] <= x["heard"]:
                kept[k] = json.loads(json.dumps(x))
        s.now_known.put(m, {k: x for k, x in kept.items() if now - x["heard"] <= KEEP_LIVE_S})

    def live(s, m, now=None):
        now = int(time.time() if now is None else now)
        got = s._on(m, time.strftime("%Y-%m-%d", time.gmtime(now)))
        return None if not got else {"type": "application/x-protobuf", "data": F.realtime(got[1]["book"], sorted((s.now_known.get(m) or {}).values(), key=lambda x: (x["day"], x["run"])), now, FRESH_S)}
