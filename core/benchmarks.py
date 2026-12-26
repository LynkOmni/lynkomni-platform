"""LynkSurvey beside others in the same field (SURVEY UPDATE; catalog/feedback.v1.json benchmarks): one month's totals of many businesses become the
middle and the half around it, and nothing that could point at one of them. Whole numbers only; the results are those of feedlive.ts fbValue."""
import json
import os

with open(os.path.join(os.path.dirname(__file__), "..", "catalog", "feedback.v1.json"), encoding="utf-8") as _f:
    _REG = json.load(_f)
RULES, METRICS = _REG["benchmarks"], {k: v for k, v in _REG["metrics"].items() if k != "rule"}


def value(metric, good, bad, n):
    """A result in tenths: NPS good less bad, the others the share of good; half away from zero, once."""
    top = (good - bad if METRICS[metric]["result"] == "net" else good) * 1000
    q = (2 * abs(top) + n) // (2 * n)
    return q if top >= 0 else -q


def fits(metric, good, bad, n):
    return metric in METRICS and all(type(x) is int and x >= 0 for x in (good, bad, n)) and good + bad <= n and n >= RULES["answers_min"]


def _part(sorted_values, quarter):
    """The value a quarter (1, 2 or 3 of 4) of the way up, between two neighbours by whole steps, half away from zero."""
    at = quarter * (len(sorted_values) - 1); i, rest = divmod(at, 4)
    if not rest: return sorted_values[i]
    top = sorted_values[i] * (4 - rest) + sorted_values[i + 1] * rest; q = (2 * abs(top) + 4) // 8
    return q if top >= 0 else -q


def beside(rows, me, metric, field, country):
    """rows: {"id", "field", "country", "metric", "good", "bad", "n"}, one for each business. What `me` may see: its own result, the others' middle
    and the half around it, for its country where enough share and else for the world; or how many are needed."""
    own = next((r for r in rows if r["id"] == me and r["metric"] == metric), None)
    if own is None: return {"state": "waits"}
    others = [r for r in rows if r["id"] != me and r["metric"] == metric and r["field"] == field]
    for where, L in (("country", [r for r in others if r["country"] == country]), ("world", others)):
        if len(L) >= RULES["businesses_min"]:
            v = sorted(value(metric, r["good"], r["bad"], r["n"]) for r in L); mine = value(metric, own["good"], own["bad"], own["n"]); low, mid, high = (_part(v, q) for q in (1, 2, 3))
            return {"state": "shown", "where": where, "businesses": len(L) // 10 * 10, "low": low, "mid": mid, "high": high, "mine": mine, "stands": "above" if mine > high else "below" if mine < low else "among"}
    return {"state": "few", "needs": RULES["businesses_min"]}
