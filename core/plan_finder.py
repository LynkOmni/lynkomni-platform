"""The plan finder (catalog/automations.v1.json plan-finder, build section 5): what the plans a business ticked cost together.

Pure: prices, other deals and what a plan carries inside it come only from services/billing.py, in whole US cents, and the whole set
is priced by LynkSaver's one sum (core/saver.py). A plan that comes inside another one is never paid twice. On the website the same
sum answers in the plan mixer (ts/src/orbitsite.ts)."""
from core import saver
from services import billing


def data():
    """Everything the finder reads, as plain data."""
    return {k: {"tiers": list(v[2]), "cents": [int(round(p * 100)) for p in v[3]]} for k, v in billing.FAMILIES.items() if len(v[2]) == 4}


def problems(needs, d=None):
    d = d or data(); bad = []
    for fam, tier in sorted(needs.items()):
        if fam not in d: bad.append(f"{fam}: not a product a plan can be found for")
        elif tier not in d[fam]["tiers"]: bad.append(f"{fam}: no plan called {tier}")
    return bad


def find(needs, yearly=False, d=None):
    """needs: family -> the plan needed (free needs nothing). Every plan with its own part of the price, and what the set really saves."""
    d = d or data()
    bad = problems(needs, d)
    if bad: return {"ok": False, "problems": bad}
    times = billing.YEARLY_MONTHS if yearly else 1
    held = [{"id": f, "tier": t, "tiers": {x: c * times for x, c in zip(d[f]["tiers"], d[f]["cents"])}} for f, t in sorted(needs.items()) if d[f]["tiers"].index(t) > 0]
    r = saver.plans(held, saver.REGISTER["own"]["plans"]["steps"], rules=billing.PLAN_DEALS, includes=billing.INCLUDES)
    separate = sum(h["tiers"][h["tier"]] for h in held)
    return {"ok": True, "currency": billing.PRICE_CURRENCY, "period": "year" if yearly else "month",
            "picks": [{"family": h["id"], "tier": h["tier"], "cents": c} for h, n, c in zip(held, r["prices"], r["lines"]) if n],
            "total_cents": r["pay"], "separate_cents": separate, "saves_cents": separate - r["pay"], "count": r["count"]}
