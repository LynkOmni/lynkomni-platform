"""A delivery company's jobs (blueprint 104.6; catalog/delivery-jobs.v1.json): which step may follow which and what each step needs, for a real company and in a
practice place alike. Pure functions; the store is services/delivery_jobs.py."""
import json
import os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "delivery-jobs.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
SAYS = REG["says"]


def problem(state, b, now):
    """Why this request cannot move a job from its state, or None: b has to, and what that step needs."""
    to, eta = b["to"], b.get("arrives_at")
    if to not in REG["asks"] or to not in REG["steps"][state]: return "step"
    if to == "turned_down" and b.get("reason") not in REG["turn_down_reasons"] or to == "failed" and b.get("reason") not in REG["fail_reasons"]: return "reason"
    if to == "on_the_way" and not b.get("rider"): return "rider"
    if to == "delivered" and not b.get("code"): return "code"
    return "eta" if eta is not None and not now < eta <= now + REG["longest_eta_days"] * 86400 else None


def problems():
    out = [f"{a}: {b} is no step" for a, l in REG["steps"].items() for b in l if b not in REG["steps"]] + [f"{a} is no step" for a in REG["asks"] if a not in REG["steps"]]
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "market.v1.json"), encoding="utf-8") as f:
        shop = json.load(f)["orders"]["fail_reasons"]
    return out + [f"{r}: the shop's order knows no such reason" for r in REG["fail_reasons"] if r not in shop]
