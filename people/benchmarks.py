"""LynkSurvey's comparison with others in the same field, in the cloud (catalog/feedback.v1.json benchmarks, core/benchmarks.py). The owner says
yes once; each month the business's finished totals go in; the comparison is worked out once a month for everybody and kept, so asking again, or
asking before and after a business joined or left, tells nothing new. What a business gave is deleted the moment it stops, and only the
comparison already finished for this month stays until the month ends. Nobody at LynkOmni or elsewhere is shown one business's row; there is no list, no best and no worst."""
import time

from core import benchmarks as B


def _month(t): return time.strftime("%Y-%m", time.gmtime(t))
def _back(month, n):
    y, m = map(int, month.split("-")); k = y * 12 + m - 1 - n; return f"{k // 12:04d}-{k % 12 + 1:02d}"


class Benchmarks:
    def __init__(s, platform, now=time.time): s.p, s.now, s.joined, s.given, s.kept = platform, now, {}, {}, {}

    def join(s, m, role, field):
        if role != "owner": raise PermissionError("only the owner shares the business's totals")
        if field not in B.RULES["fields"]: raise ValueError("choose a field from the list")
        s.joined[m] = {"field": field, "country": s.p.c.profile(m)["country"], "since": s.now()}; s.p.c.store.append(m, "server", "survey.totals_shared", {"on": True, "field": field})

    def leave(s, m, role):
        if role != "owner": raise PermissionError("only the owner stops it")
        if not s.joined.pop(m, None): return False
        s.given = {k: v for k, v in s.given.items() if k[0] != m}; s.p.c.store.append(m, "server", "survey.totals_shared", {"on": False}); return True

    def give(s, m, month, metric, good, bad, n):
        """One finished month's totals. A small month is not taken at all, and the same month again replaces itself until it is worked out."""
        if m not in s.joined: raise PermissionError("the owner has not said yes")
        if month >= _month(s.now()): raise ValueError("the month is not over yet")
        if not B.fits(metric, good, bad, n): return False
        s.given[(m, month, metric)] = (good, bad, n); return True

    def work_out(s, now=None):
        """Once a month, for all: each business's last months become one row. What was worked out for a month never changes."""
        month = _month(s.now() if now is None else now)
        if month in s.kept or int(time.strftime("%d", time.gmtime(s.now() if now is None else now))) < B.RULES["ready_day"]: return False
        since, sums = _back(month, B.RULES["months"]), {}
        for (m, at, metric), v in s.given.items():
            if since <= at < month: sums[(m, metric)] = tuple(a + b for a, b in zip(sums.get((m, metric), (0, 0, 0)), v))
        s.kept[month] = [{"id": m, "field": s.joined[m]["field"], "country": s.joined[m]["country"], "metric": metric, "good": g, "bad": b, "n": n} for (m, metric), (g, b, n) in sorted(sums.items())]
        for old in [k for k in s.kept if k < month]: del s.kept[old]
        return True

    def seen(s, m, metric):
        """Only for a business that shares: the newest comparison, or why there is none."""
        me = s.joined.get(m)
        if not me: return {"state": "off"}
        rows = s.kept[max(s.kept)] if s.kept else []
        return B.beside(rows, m, metric, me["field"], me["country"])
