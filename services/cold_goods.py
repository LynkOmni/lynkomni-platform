"""Cold goods in LynkStock (SERVICES UPDATE 67.3, build section 7B): the temperature of each fridge, cold room or container is watched
by a sensor through LynkDriver, and someone is told before the goods spoil.

- Whole tenths of a degree Celsius, and whole seconds. The limits, and how long outside them is still normal (a door that was opened),
  are the business's own; nothing here says which temperature is safe.
- A reading counts once by its time, may come late, and is never made up: a silence is told as its own thing, because a dead sensor
  looks the same as a cold fridge.
- One crossing is told once, by the automation cold-goods-alert, and again only after the place was back inside. Whether goods may
  still be used is decided by a person, never here. The careful rule between two readings is LynkTrace's (catalog/shipping.v1.json cold)."""
import json
import os
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "shipping.v1.json"), encoding="utf-8") as _f:
    COLD = json.load(_f)["cold"]
FUTURE_S = 120
MANAGE = ("owner", "manager")


def _whole(*v):
    return all(isinstance(x, int) and not isinstance(x, bool) for x in v)


class ColdGoods:
    def __init__(s, p, now=time.time):
        s.p, s.db, s.now = p, p.c.store.db, now
        s.db.executescript("""
        create table if not exists cold_places(place text, merchant text, name text, low integer, high integer, after_s integer, since integer, told text, primary key(merchant, place));
        create table if not exists cold_readings(merchant text, place text, t integer, d integer, primary key(merchant, place, t));""")

    def _now(s, now):
        return int(s.now() if now is None else now)

    def _place(s, m, place):
        r = s.db.execute("select name, low, high, after_s, since, told from cold_places where merchant=? and place=?", (m, place)).fetchone()
        if not r:
            raise KeyError("no such cold place in this business")
        return dict(zip(("name", "low", "high", "after_s", "since", "told"), r))

    def set_place(s, m, place, name, low, high, after_s, role, now=None):
        """A fridge, cold room or container with the business's own limits. Changing the limits starts the watch afresh."""
        if role not in MANAGE:
            raise PermissionError("the owner or a manager sets the limits")
        if not name.strip() or not _whole(low, high, after_s) or low >= high or after_s < 0:
            raise ValueError("a name, a lower and a higher limit, and whole numbers")
        s.db.execute("insert or replace into cold_places values(?,?,?,?,?,?,?,'')", (place, m, name.strip(), low, high, after_s, s._now(now)))
        s.db.commit()

    # ---- readings
    def read(s, m, place, rows, now=None):
        """Readings from the sensor, in any order. Returns how many were kept, and what the place says now."""
        s._place(m, place)
        n, kept = s._now(now), 0
        for r in rows:
            if _whole(r.get("t"), r.get("d")) and r["t"] <= n + FUTURE_S:
                kept += s.db.execute("insert or ignore into cold_readings values(?,?,?,?)", (m, place, r["t"], r["d"])).rowcount
        s.db.commit()
        return {"kept": kept, "says": s.look(m, place, n)["says"]}

    def look(s, m, place, now=None):
        """"inside", "outside" (longer than the business allows), "door" (outside, but not for long) or "silent", with since when."""
        p, n = s._place(m, place), s._now(now)
        last = s.db.execute("select t, d from cold_readings where merchant=? and place=? order by t desc limit 1", (m, place)).fetchone()
        heard = max(p["since"], last[0]) if last else p["since"]
        base = {"name": p["name"], "low": p["low"], "high": p["high"], "last": {"t": last[0], "d": last[1]} if last else None}
        if n - heard > COLD["gap_s"]:
            return dict(base, says="silent", since=heard)
        if last is None or last[0] < p["since"] or p["low"] <= last[1] <= p["high"]:
            return dict(base, says="inside", since=heard)
        # outside since the first reading after the last good one
        good = s.db.execute("select max(t) from cold_readings where merchant=? and place=? and d between ? and ?", (m, place, p["low"], p["high"])).fetchone()[0]
        first = s.db.execute("select min(t) from cold_readings where merchant=? and place=? and t>? and t>=?", (m, place, -1 if good is None else good, p["since"])).fetchone()[0]
        return dict(base, says="outside" if last[0] - first >= p["after_s"] else "door", since=first)

    def watch(s, now=None):
        """The minute clock: each crossing and each silence is offered to LynkFlow once, and once again only after the place was well."""
        n, out = s._now(now), []
        for m, place in s.db.execute("select merchant, place from cold_places order by merchant, place").fetchall():
            v, told = s.look(m, place, n), s._place(m, place)["told"]
            now_told = v["says"] if v["says"] in ("outside", "silent") else told if v["says"] == "door" else ""
            if now_told == told:
                continue
            s.db.execute("update cold_places set told=? where merchant=? and place=?", (now_told, m, place))
            s.db.commit()
            if now_told:
                out.append((m, place, now_told))
                s.p.flow.on_event(m, {"id": f"cold:{m}:{place}:{now_told}:{v['since']}", "type": "SensorThresholdCrossed",
                                      "payload": {"place": place, "what": now_told, "since": v["since"], "reading": v["last"]["d"] if v["last"] and now_told == "outside" else None,
                                                  "low": v["low"], "high": v["high"]}}, now=n)
        return out

    def report(s, m, place, start, end):
        """The record for an inspector between two times: lowest, highest, how long outside and what is missing. Never a verdict on the goods."""
        p, rows = s._place(m, place), s.db.execute("select t, d from cold_readings where merchant=? and place=? and t between ? and ? order by t", (m, place, start, end)).fetchall()

        def off(d):
            return not p["low"] <= d <= p["high"]
        marks = [start, *(t for t, _ in rows), end]
        gaps = [{"from": a, "to": b} for a, b in zip(marks, marks[1:]) if b - a > COLD["gap_s"]]
        outside = sum(b[0] - a[0] for a, b in zip(rows, rows[1:]) if off(a[1]) or off(b[1]))
        return {"name": p["name"], "low": p["low"], "high": p["high"], "readings": len(rows), "lowest": min((d for _, d in rows), default=None), "highest": max((d for _, d in rows), default=None),
                "outside_s": outside, "gaps": gaps}


def register(flow, platform):
    cold = platform.cold

    def tell(f, m, p, now):
        platform.c.store.append(m, "server", "AlertSent", {"kind": "cold_goods_alert", "ref": p["place"], "detail": {k: p[k] for k in ("what", "since", "reading", "low", "high")}, "by_automation": "cold-goods-alert"})
        return {"place": p["place"], "what": p["what"], "why": "a cold place was outside its limits for longer than the business allows" if p["what"] == "outside" else "a cold place has not been heard from for half an hour"}
    flow.handle("cold-goods-alert", tell)

    def minute(kind, _subjects, now):
        if kind == "minutely":
            cold.watch(now)
        return []
    flow.tick_hooks.append(minute)
