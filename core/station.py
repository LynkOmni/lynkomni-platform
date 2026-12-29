"""LynkStation's reference rules (STATION UPDATE, master blueprint section 88; catalog/station.v1.json): what a fill costs, where a
prepaid pump stops, prices with more decimals than money, meters that roll over, tanks, leaks, deliveries by compartment, chargers that
share one site limit, the price of a charge, fleet limits and rationing. The port is ts/src/station.ts; shared cases in
contract/vectors/station.v1.json (`python3 tools/station_vectors.py` after a change). Whole numbers only: money in minor units, a price
per unit in thousandths of a minor unit, a quantity in thousandths of the unit. Worked exactly, rounded once, half up."""
import json
import os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "station.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)
DAY = 86_400


def whole(*v):
    return all(type(x) is int and x >= 0 for x in v)


def half_up(num, den):
    """num / den rounded half up, away from zero below nothing."""
    q = (2 * abs(num) + den) // (2 * den)
    return q if num >= 0 else -q


# ---- fills -------------------------------------------------------------------------------------------------------------------
def amount(qty, price):
    """What a quantity costs, in minor units."""
    if not whole(qty, price):
        raise ValueError("whole numbers only")
    return half_up(qty * price, 1_000_000)


def stop_at(money, price):
    """The most a prepaid pump gives: the largest quantity whose amount is not above the money paid."""
    if not whole(money, price) or price == 0:
        raise ValueError("a price above nothing")
    return (money * 1_000_000 + 499_999) // price


def cash_total(total, step):
    """The total in cash where the smallest coin is worth more than one minor unit."""
    return half_up(total, step) * step


def convert(qty, a, b):
    """A quantity from one unit of volume to another. A kilogram and a kWh are never turned into a volume."""
    x, y = REG["units"][a]["nl"], REG["units"][b]["nl"]
    if a == b:
        return qty
    if x is None or y is None:
        raise ValueError("not both volumes")
    return half_up(qty * x, y)


def meter_moved(start, end, digits):
    """What went through a meter between two readings; one that passed its last number starts again at nothing."""
    top = 10 ** digits
    if not whole(start, end) or start >= top or end >= top:
        raise ValueError("a reading outside the meter")
    return end - start if end >= start else end + top - start


def discounted(price, off, legal=None):
    """The price for each unit after a discount; never below nothing, nor below the regulated price where the law forbids it."""
    return max(price - off, legal if legal is not None else 0, 0) if price >= (legal or 0) else price


# ---- tanks -------------------------------------------------------------------------------------------------------------------
def at_base(qty, tenths, factor):
    """The volume at the base temperature. factor is the expansion in millionths for each degree; None: nothing is corrected."""
    return qty if factor is None else half_up(qty * (10_000_000 - factor * (tenths - REG["temperature"]["base_tenths"])), 10_000_000)


def from_dip(chart, mm):
    """The volume for a dip-stick reading from the tank's own chart [[mm, quantity], ...], on the straight line between two marks;
    None outside the chart: never made up."""
    for (a, qa), (b, qb) in zip(chart, chart[1:]):
        if a <= mm <= b:
            return qa + half_up((qb - qa) * (mm - a), b - a)
    return None


def tank_day(opening, delivered, sold, back, reading):
    """The daily check: what should be there against what is there. back: drawn for a test and poured back."""
    expected = opening + delivered - sold + back; t = REG["tanks"]
    diff = reading - expected
    return {"expected": expected, "diff": diff, "check": abs(diff) > t["allow_qty"] + sold * t["allow_bp"] // 10_000}


def leak(diffs):
    """A steady loss, told apart from days that go both ways: at least so many days, a mean loss above the smallest that counts, and
    three times its own uncertainty. Only ever Please check."""
    r = REG["tanks"]["leak"]; d = diffs[-r["days_max"]:]; n, s, q = len(d), sum(d), sum(x * x for x in d)
    if n < r["days_min"] or s >= 0 or -s < n * r["daily_min"]:
        return False
    return s * s * (n - 1) > r["strength_sq"] * (n * q - s * s)


def delivery(parts, factor=None, base=False):
    """A tanker by compartment: {"noted", "noted_tenths", "before", "after", "tenths", "sold"}. What came in is the tank after, less
    before, plus what was sold meanwhile. A shortage above the tolerance is paid only for what came in."""
    out = []
    for p in parts:
        came = p["after"] - p["before"] + p["sold"]; note = p["noted"]
        if base:
            came, note = at_base(came, p["tenths"], factor), at_base(note, p["noted_tenths"], factor)
        short = note - came; bad = short > note * REG["delivery"]["tolerance_bp"] // 10_000
        out.append({"came": came, "noted": note, "short": short, "check": bad, "pay": came if bad else note})
    return {"parts": out, "short": sum(p["short"] for p in out if p["check"]), "pay": sum(p["pay"] for p in out)}


# ---- charging ----------------------------------------------------------------------------------------------------------------
def share_power(limit, cars):
    """Each car's watts, in the order they came: [{"id", "most", "least"?}]. The limit is never passed. Every car that charges gets the
    same share, or its own most when that is less; when there is not enough for all, the last ones wait."""
    least = lambda c: min(c.get("least", REG["charging"]["least_watts"]), c["most"])
    on, used = [], 0
    for c in cars:
        if used + least(c) <= limit:
            on.append(c); used += least(c)
    give = {c["id"]: 0 for c in cars}
    for c in on:
        give[c["id"]] = least(c)
    left, open_ = limit - used, sorted((c for c in on if c["most"] > least(c)), key=lambda c: (c["most"], c["id"]))
    lo, hi = 0, max([c["most"] for c in on], default=0)
    cost = lambda level: sum(min(c["most"], max(least(c), level)) for c in on)
    while lo < hi:                                                       # the highest even level that fits
        mid = (lo + hi + 1) // 2
        if cost(mid) <= limit:
            lo = mid
        else:
            hi = mid - 1
    if open_ and left:
        for c in on:
            give[c["id"]] = min(c["most"], max(least(c), lo))
    return give


def _band(bands, t, offset):
    m = (t + offset) % DAY // 60
    return next(i for i, b in enumerate(bands) if (b["from_min"] <= m < b["to_min"] if b["from_min"] < b["to_min"] else m >= b["from_min"] or m < b["to_min"]))


def _borders(bands, a, b, offset):
    """Every moment between a and b when another price starts."""
    day0 = (a + offset) // DAY * DAY - offset
    return sorted({day0 + k * DAY + x["from_min"] * 60 for k in range((b - a) // DAY + 2) for x in bands if a < day0 + k * DAY + x["from_min"] * 60 < b})


def charge_bill(readings, plan, offset=0, left=None):
    """A charging session: readings [[seconds, watt-hours], ...] of its own meter, plan {"bands": [{"from_min", "to_min", "kwh"}],
    "minute", "start", "idle_minute", "idle_free_s"}. Energy at each time's own price; the meter at a border between two readings is
    on the straight line between them and is then marked worked_out. Idle time counts from the last reading to when the car left."""
    if len(readings) < 2 or any(b[0] < a[0] or b[1] < a[1] for a, b in zip(readings, readings[1:])):
        raise ValueError("readings only go up")
    a, b = readings[0][0], readings[-1][0]; worked = False
    def meter(t):                                   # the last reading at or before the border, or on the straight line to the next one
        nonlocal worked
        i = max(k for k, r in enumerate(readings) if r[0] <= t); t0, w0 = readings[i]
        if t0 == t:
            return w0
        worked = True; t1, w1 = readings[i + 1]
        return w0 + half_up((w1 - w0) * (t - t0), t1 - t0)
    cuts = [a, *_borders(plan["bands"], a, b, offset)]; energy = {}
    at = [readings[0][1], *(meter(t) for t in cuts[1:]), readings[-1][1]]        # two readings in the same second lose nothing
    for k, x in enumerate(cuts):
        i = _band(plan["bands"], x, offset); energy[i] = energy.get(i, 0) + at[k + 1] - at[k]
    lines = [{"band": i, "wh": w, "amount": amount(w, plan["bands"][i]["kwh"])} for i, w in sorted(energy.items())]
    minutes = -(-(b - a) // 60); idle = max(0, (left if left is not None else b) - b - plan["idle_free_s"]); idle_min = -(-idle // 60)
    time_ = half_up(minutes * plan["minute"], 1000); idle_ = half_up(idle_min * plan["idle_minute"], 1000)
    return {"lines": lines, "start": plan["start"], "minutes": minutes, "time": time_, "idle_minutes": idle_min, "idle": idle_, "worked_out": worked,
            "total": sum(x["amount"] for x in lines) + plan["start"] + time_ + idle_}


# ---- fleet and rationing -----------------------------------------------------------------------------------------------------
def fleet_why(card, ask):
    """Every reason a fleet card does not cover this fill, in one fixed order; empty when it does. card: {"state", "grades", "stations",
    "days", "from_min", "to_min", "fill", "day", "month", "used_day", "used_month", "fuel", "tank"}; None is no limit."""
    out = []
    if card["state"] != "on": out.append("card_off")
    if card["fuel"] is not None and ask["grade"] not in card["fuel"]: out.append("wrong_fuel")
    if card["grades"] is not None and ask["grade"] not in card["grades"]: out.append("grade")
    if card["stations"] is not None and ask["station"] not in card["stations"]: out.append("station")
    if card["days"] is not None and ask["weekday"] not in card["days"]: out.append("day")
    a, b = card["from_min"], card["to_min"]
    if a is not None and not (a <= ask["minute"] < b if a < b else ask["minute"] >= a or ask["minute"] < b): out.append("hours")
    if card["fill"] is not None and ask["qty"] > card["fill"]: out.append("fill")
    if card["day"] is not None and card["used_day"] + ask["qty"] > card["day"]: out.append("day_limit")
    if card["month"] is not None and card["used_month"] + ask["qty"] > card["month"]: out.append("month_limit")
    return out


def fleet_left(card):
    """The most this card may still take in one fill; None without any limit."""
    x = [v for v in (card["fill"], None if card["day"] is None else card["day"] - card["used_day"], None if card["month"] is None else card["month"] - card["used_month"], card["tank"]) if v is not None]
    return max(0, min(x)) if x else None


def ration_left(limit, used):
    return max(0, limit - used)
