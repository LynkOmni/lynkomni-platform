"""The Suppliers' Calendar (LL piece 3, E16; owner 26 December 2026; section 8; blueprint 64.12.12): the reference of ts/src/supplycal.ts (contract/vectors/supply.v1.json,
`python3 tools/supply_calendar_vectors.py` after a change). Whole days, whole numbers; the same thing is never promised twice."""
from core.layouts import LAYOUTS

SC = LAYOUTS["needs"]


def _whole(n, a, z): return isinstance(n, int) and not isinstance(n, bool) and a <= n <= z


def thing_ok(x):
    return bool(x["id"]) and _whole(x["have"], 0, 10 ** 7) and _whole(x["out"], 0, x["have"]) and _whole(x["price"], 0, 2 ** 53 - 1) and _whole(x["gap"], 0, SC["gap_most"]) and _whole(x["size"], 0, 100) and x["item"] in SC["items"] and bool(x["name"].strip())


def live(u, now): return u["state"] == "booked" or u["until"] > now


def free(x, uses, from_, to, now, but=""):
    """Free in all of those days: what is promised, and what is still being cleaned, is away."""
    g = x["gap"]; l = [u for u in uses if u["thing"] == x["id"] and u["ref"] != but and live(u, now) and u["from"] <= to + g and u["to"] + g >= from_]
    at = [from_, *(u["from"] for u in l if from_ < u["from"] <= to + g)]
    return max(0, x["have"] - x["out"] - max(sum(u["n"] for u in l if u["from"] <= d <= u["to"] + g) for d in at))


def bad(n, from_, to, now):
    if not _whole(n, 1, 10 ** 7): return "number"
    if not isinstance(from_, int) or not isinstance(to, int) or to < from_ or to - from_ >= SC["days_most"]: return "days"
    return "late" if from_ < now // 86400 else ""


def short(x, uses, now):
    l = [u for u in uses if u["thing"] == x["id"] and live(u, now)]
    return sorted(d for d in {u["from"] for u in l} if sum(u["n"] for u in l if u["from"] <= d <= u["to"] + x["gap"]) > x["have"] - x["out"])
