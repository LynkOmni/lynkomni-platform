"""Unusual patterns at an agent point (catalog/agent-watch.v1.json; automation fraud-signal, build section 12). Pure rules on whole numbers:
rows are one agent point's requests at one partner on one day, {"service", "amount", "state", "customer", "at"}; past is the confirmed
total of each earlier day it worked. It only names signs with their counts: never a customer, never an accusation."""
import json, os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "agent-watch.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)
IN, OUT = ("cash_deposit",), ("cash_withdrawal", "money_transfer", "remittance")


def middle(v):
    v = sorted(v); return v[(len(v) - 1) // 2] if v else None


def signs(rows, past, limit):
    """[(sign, count)] in the register's order. limit: the partner's limit for one transaction, by service."""
    s, out, ok = R["signs"], [], [r for r in rows if r["state"] == "confirmed"]
    near = sum(1 for r in ok if limit.get(r["service"]) and r["amount"] * 10_000 >= limit[r["service"]] * s["just_under_limit"]["from_bp"])
    if near >= s["just_under_limit"]["count"]: out.append(("just_under_limit", near))
    usual = middle(past) if len(past) >= R["past_least_days"] else None
    if usual and len(ok) >= s["far_above_usual"]["count"]:
        times = sum(r["amount"] for r in ok) // usual
        if times >= s["far_above_usual"]["times"]: out.append(("far_above_usual", times))
    who = {}
    for r in rows:
        if r["customer"]: who[r["customer"]] = who.get(r["customer"], 0) + 1
    most = max(who.values(), default=0)
    if most >= s["same_customer"]["count"]: out.append(("same_customer", most))
    ended = [r for r in rows if r["state"] in ("confirmed", "failed")]; bad = len(ended) - len(ok)
    if len(ended) >= s["many_failed"]["count"] and bad * 10_000 >= len(ended) * s["many_failed"]["from_bp"]: out.append(("many_failed", bad))
    f, used, pairs = s["fast_in_and_out"], set(), 0
    for r in sorted((r for r in ok if r["service"] in IN), key=lambda r: r["at"]):
        k = next((i for i, x in enumerate(ok) if i not in used and x["service"] in OUT and x["amount"] == r["amount"] and 0 <= x["at"] - r["at"] <= f["minutes"] * 60), None)
        if k is not None: used.add(k); pairs += 1
    if pairs >= f["count"]: out.append(("fast_in_and_out", pairs))
    return out
