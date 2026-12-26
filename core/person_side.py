"""The person side's rules (catalog/person-side.v1.json): opening hours, warranties, waiting orders, card renewals and spending
rules. Whole numbers and calendar days only; nothing here knows a person's name or contact."""
import calendar, json, os
from datetime import date, timedelta

R = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "person-side.v1.json"), encoding="utf-8"))
DAYS, DAY_MIN = R["hours"]["days"], 1440


def whole(x): return isinstance(x, int) and not isinstance(x, bool) and x >= 0


# ---- opening hours: {"mon": [[540, 1080]], ..., "special": {"2026-12-25": []}}, minutes from midnight; an end at or before its start is the next day
def hours_ok(h):
    if not isinstance(h, dict) or set(h) - set(DAYS) - {"special"}: return False
    def spans(xs):
        if not isinstance(xs, list) or len(xs) > R["hours"]["most_a_day"]: return False
        if not all(isinstance(x, list) and len(x) == 2 and whole(x[0]) and whole(x[1]) and x[0] < DAY_MIN and x[1] <= DAY_MIN for x in xs): return False
        ends = sorted((a, b if b > a else b + DAY_MIN) for a, b in xs)
        return all(ends[i][1] <= ends[i + 1][0] for i in range(len(ends) - 1))
    try: days = all(date.fromisoformat(d) and spans(v) for d, v in h.get("special", {}).items())
    except (ValueError, TypeError): return False
    return days and all(spans(h[d]) for d in DAYS if d in h)


def _of(h, d): return h.get("special", {}).get(d.isoformat(), h.get(DAYS[d.weekday()], []))


def open_until(h, day, minute):
    """The minute of `day` the shop closes when it is open now (over 1440: after midnight), else None."""
    d = date.fromisoformat(day)
    for a, b in _of(h, d):
        if a <= minute < (b if b > a else b + DAY_MIN): return b if b > a else b + DAY_MIN
    for a, b in _of(h, d - timedelta(days=1)):
        if b <= a and minute < b: return b
    return None


def next_open(h, day, minute):
    """The next opening after now as (day, minute), or None when nothing is known for the coming days."""
    d = date.fromisoformat(day)
    for i in range(R["hours"]["look_ahead_days"] + 1):
        x = d + timedelta(days=i)
        for a, _ in sorted(_of(h, x)):
            if i or a > minute: return x.isoformat(), a
    return None


def add_months(day, n):
    """The same day n months later, or the month's last day when it has no such day."""
    d = date.fromisoformat(day); m = d.month - 1 + n; y, m = d.year + m // 12, m % 12 + 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1])).isoformat()


def add_days(day, n): return (date.fromisoformat(day) + timedelta(days=n)).isoformat()


def arrived(orders, product, got):
    """Goods received go to the longest waiting orders first. orders: [{"id", "product", "need", "have", "at"}]. Returns the ids now complete."""
    done = []
    for o in sorted((x for x in orders if x["product"] == product and x["have"] < x["need"]), key=lambda x: (x["at"], x["id"])):
        take = min(got, o["need"] - o["have"]); o["have"] += take; got -= take
        if o["have"] == o["need"]: done.append(o["id"])
        if not got: break
    return done


def renewal(days):
    """The next day a subscription is likely to take money, from the days it did, or None: {"day", "period"}. An estimate."""
    ds = sorted({date.fromisoformat(x) for x in days}); n = R["card_renewal"]["least_payments"]
    if len(ds) < n: return None
    gaps = [(b - a).days for a, b in zip(ds[-n:], ds[-n + 1:])]
    for period, (lo, hi) in R["card_renewal"]["periods"].items():
        if all(lo <= g <= hi for g in gaps):
            last = ds[-1].isoformat()
            return {"period": period, "day": (ds[-1] + timedelta(days=7)).isoformat() if period == "week" else add_months(last, 1 if period == "month" else 12)}
    return None


def outside(rules, amount, day, kind):
    """Which of the organisation's own card rules a payment is outside: a reason is asked, nothing is stopped."""
    out = []
    if rules.get("over_amount") is not None and amount > rules["over_amount"]: out.append("over_amount")
    if rules.get("weekend") and date.fromisoformat(day).weekday() >= 5: out.append("weekend")
    if rules.get("kinds") is not None and kind not in rules["kinds"]: out.append("kind_of_shop")
    return out


def payout_ok(price, charges, share, paid): return all(whole(x) for x in (price, charges, share, paid)) and price - charges - share == paid
