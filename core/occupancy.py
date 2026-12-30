"""How full a place is, hour by hour (LynkAttend, build section 13). The rules alone, on whole seconds; the Python reference of
ts/src/occupancylive.ts (contract/vectors/occupancy.v1.json; run python3 tools/occupancy_vectors.py after a change). Numbers: catalog/occupancy.v1.json."""
import json, pathlib

R = json.loads((pathlib.Path(__file__).resolve().parent.parent / "catalog/occupancy.v1.json").read_text(encoding="utf-8"))


def day_hours(slots, stays, now):
    """slots: [hour on the place's clock, from, to] for one day (23, 24 or 25 of them). stays: [in, out or None].
    Gives {hour: [most people inside at one moment, people-seconds]} for every hour that has begun. Who leaves in the same second as
    someone arrives leaves first. An hour the clock shows twice is one hour with its higher number."""
    ends = [(a, b if b is not None else min(now, a + R["open_hours"] * 3600)) for a, b in stays]; ends = [(a, b) for a, b in ends if b > a]; out = {}
    for hour, x, y in slots:
        if x >= now: continue
        inside = most = sum(1 for a, b in ends if a <= x < b); secs = sum(max(0, min(b, y, now) - max(a, x)) for a, b in ends)
        for _, step in sorted([(a, 1) for a, b in ends if x < a < y] + [(b, -1) for a, b in ends if x < b < y]):
            inside += step; most = max(most, inside)
        was = out.get(hour, [0, 0]); out[hour] = [max(was[0], most), was[1] + secs]
    return out


def middle(xs):
    """The middle one; of two middle ones the higher, so nobody plans for too few."""
    return sorted(xs)[len(xs) // 2]


def usual_week(days):
    """days: [weekday 0 to 6 from Monday, {hour: most}]. Gives 7 rows of 24: the usual number, or None while there are too few such days."""
    open_days = [(w, h) for w, h in days if any(h.values())]
    return [[middle(v) if len(v := [h[k] for w, h in open_days if w == d and k in h]) >= R["least_days"] else None for k in range(24)] for d in range(7)]


def summary(days, room=None):
    """days: [day number, weekday, {hour: most}], in order. The busiest usual hour, the highest day, what is enough on 9 days of 10, and hours over the limit."""
    opened = [x for x in days if any(x[2].values())]; week = usual_week([(w, h) for _, w, h in opened]); best = None
    for d in range(7):
        for k in range(24):
            if week[d][k] and (best is None or week[d][k] > best[2]): best = [d, k, week[d][k]]
    tops = [[max(h.values()), n] for n, _, h in opened]; top = max(tops, key=lambda x: (x[0], x[1])) if tops else None
    usual = sorted(t for t, _ in tops)[(len(tops) * R["usual_percent"] + 99) // 100 - 1] if len(tops) >= R["least_days"] else None
    return {"days": len(opened), "week": week, "busiest": best, "top": top, "usual": usual, "over": sum(1 for _, _, h in opened for v in h.values() if v > room) if room else None}


def level(n, room):
    """quiet, busy, nearly, full or over; nothing when the business set no limit."""
    if not room: return None
    if n > room: return "over"
    return next(name for name, p in reversed(R["levels"]) if n * 100 >= p * room)


def room_ok(x): return x is None or (isinstance(x, int) and not isinstance(x, bool) and 1 <= x <= R["room_max"])
