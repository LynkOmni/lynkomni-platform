"""LynkRecover's rules (blueprint 67.9, section 14; catalog/recovery.v1.json): when a payment that did not go through is tried again, which
way is used, what the customer may choose and what the figures say. Whole numbers only; times are seconds, days ISO dates in the business's
own time zone (offset in minutes). Nothing here asks a provider or writes an event."""
import json, os
from datetime import date, datetime, timedelta, timezone

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "recovery.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
HOUR, DAY, FULL = 3600, 86400, 10_000
whole = lambda x: isinstance(x, int) and not isinstance(x, bool) and x >= 0
local = lambda t, off=0: datetime.fromtimestamp(t + off * 60, timezone.utc)
day_of = lambda t, off=0: local(t, off).date().isoformat()


def does(reason): return R["reasons"].get(reason if reason in R["reasons"] and reason != "note" else "unknown")["does"]


def policy_problem(p):
    a, b = R["limits"]["window_days"]; g = R["limits"]["grace_days"]; days = p.get("messages_on_days", [])
    if not whole(p.get("window_days")) or not a <= p["window_days"] <= b: return "window"
    if not whole(p.get("grace_days")) or not g[0] <= p["grace_days"] <= min(g[1], p["window_days"]): return "grace"
    if p.get("at_end") not in R["policy"]["at_end"]: return "at_end"
    if len(days) > R["limits"]["most_messages"] or any(not whole(d) or d > p["window_days"] for d in days) or any(y - x < 2 for x, y in zip(days, days[1:])): return "messages"
    if not whole(p.get("least", 0)): return "least"
    return None


def policy_for(policies, amount, kind):
    """The business's own policy for this amount and kind of payment: the one with the highest least amount that fits, else the default."""
    fit = [p for p in policies if amount >= p.get("least", 0) and (not p.get("kinds") or kind in p["kinds"])]
    return max(fit, key=lambda p: (p.get("least", 0), bool(p.get("kinds")))) if fit else R["policy"]["default"]


def best_hour(history, off=0, last_ok=None):
    """The hour that went through best in the business's own past answers [(time, ok)], once there are enough and it is clearly better than all hours together."""
    q = R["timing"]; usual = local(last_ok, off).hour if last_ok is not None else 10
    usual = min(max(usual, q["hour_from"]), q["hour_to"]); by = {}
    for t, ok in history: h = by.setdefault(local(t, off).hour, [0, 0]); h[0] += 1; h[1] += bool(ok)
    n = sum(a for a, _ in by.values()); won = sum(b for _, b in by.values())
    if n < q["min_history"]: return usual
    fit = [(b * FULL // a, a, -h) for h, (a, b) in by.items() if q["hour_from"] <= h <= q["hour_to"] and a * 5 >= q["min_history"]]
    if not fit: return usual
    top = max(fit); return -top[2] if top[0] >= won * FULL // n + q["smallest_edge_bp"] else usual


def best_days(history, off=0):
    """Days of the month on which payments that lacked money went through clearly more often: [(time, ok)] of tries after insufficient funds."""
    q = R["timing"]; by = {}
    for t, ok in history: d = by.setdefault(local(t, off).day, [0, 0]); d[0] += 1; d[1] += bool(ok)
    n = sum(a for a, _ in by.values()); won = sum(b for _, b in by.values())
    if n < q["min_history"]: return []
    return sorted(d for d, (a, b) in by.items() if a * 5 >= q["min_history"] and b * FULL // a >= won * FULL // n + q["smallest_edge_bp"])


def next_try(reason, tries, last, opened, window_days, hour, days=(), off=0, network_tries=0):
    """When to try the same way again, or None. tries: how often this way was asked for this payment; days: the business's good days of the month."""
    r = R["reasons"].get(reason) or R["reasons"]["unknown"]; end = opened + window_days * DAY
    if r["does"] != "wait" or tries >= R["limits"]["tries_a_way"]: return None
    if "hours" in r:
        k = min(network_tries, len(r["hours"]) - 1); t = last + r["hours"][k] * HOUR; return t if t <= end else None
    steps = r["days"]
    if tries > len(steps): return None
    d = local(last, off).date() + timedelta(days=steps[tries - 1])
    if reason == "insufficient_funds" and days:                                              # wait for a good day only when it is no further than a week from the plain one
        near = next((d + timedelta(days=i) for i in range(-1, 8) if (d + timedelta(days=i)).day in days and d + timedelta(days=i) > local(last, off).date()), None); d = near or d
    t = int(datetime(d.year, d.month, d.day, hour, tzinfo=timezone.utc).timestamp()) - off * 60
    t = max(t, last + R["limits"]["gap_hours"] * HOUR); return t if t <= end else None


def way_open(way, amount, now, asked):
    """Whether this saved way may be asked: agreed, not ended, inside the customer's cap for one payment, and not asked too often in thirty days."""
    if not way.get("agreed") or way.get("closed") or (way.get("ends") and now >= way["ends"]): return False
    if way.get("cap") is not None and amount > way["cap"]: return False
    return sum(1 for t in asked if now - t < R["limits"]["tries_days"] * DAY) < R["limits"]["tries_a_way"]


def outage(tries, now):
    """Whether a provider itself has a fault: [(time, reason or None when it went through)] of the last tries through it."""
    q = R["outage"]; new = [why for t, why in tries if 0 <= now - t < q["minutes"] * 60]; bad = sum(1 for w in new if w == "network")
    return len(new) >= q["min_tries"] and bad * FULL >= len(new) * q["failed_bp"]


def parts(amount, n, first, gap_days):
    """An amount in n parts that add up exactly; the first parts take what does not divide."""
    q = R["choices"]
    if n not in q["parts"] or gap_days not in q["parts_gap_days"] or not whole(amount) or amount < n: raise ValueError("parts")
    base, left = divmod(amount, n); d = date.fromisoformat(first)
    return [{"day": (d + timedelta(days=i * gap_days)).isoformat(), "amount": base + (1 if i < left else 0)} for i in range(n)]


def move_day(due, day):
    """The next due day on the customer's chosen day of the month: never earlier than due, and the last day of a shorter month where it does not exist."""
    if not whole(day) or not 1 <= day <= 31: raise ValueError("day")
    y, m, d0 = map(int, due.split("-"))
    for k in range(2):
        yy, mm = y + (m - 1 + k) // 12, (m - 1 + k) % 12 + 1; last = (date(yy + mm // 12, mm % 12 + 1, 1) - timedelta(days=1)).day; d = date(yy, mm, min(day, last))
        if d.isoformat() >= due: return d.isoformat()


def figures(cases):
    """What failed, what came back and how, per currency. Counted only once the provider confirmed; hidden for fewer than five customers."""
    out = {}
    for cur in sorted({c["currency"] for c in cases}):
        xs = [c for c in cases if c["currency"] == cur]; won = [c for c in xs if c["state"] == "won"]; over = [c for c in xs if c["state"] in ("won", "lost", "stopped")]
        if len({c["customer"] for c in xs}) < R["proof"]["smallest_group"]: out[cur] = None; continue
        fa, wa = sum(c["amount"] for c in over), sum(c["amount"] for c in won); by = lambda key: {k: sum(1 for c in won if c[key] == k) for k in sorted({c[key] for c in won})}
        out[cur] = {"failed": len(xs), "failed_amount": sum(c["amount"] for c in xs), "won": len(won), "won_amount": wa, "open": len(xs) - len(over), "rate_bp": len(won) * FULL // len(over) if over else 0, "amount_rate_bp": wa * FULL // fa if fa else 0, "by": by("won_by"), "reasons": {k: [sum(1 for c in xs if c["first_reason"] == k), sum(1 for c in won if c["first_reason"] == k)] for k in sorted({c["first_reason"] for c in xs})}, "days": sum(c["days"] for c in won) // len(won) if won else 0}
    return out
