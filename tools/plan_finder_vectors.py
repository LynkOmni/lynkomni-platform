"""Writes contract/vectors/plan-finder.v1.json: the plan finder's data and cases, from core/plan_finder.py (the reference).
Run after a change to core/plan_finder.py or to a price, bundle or inclusion in services/billing.py."""
import itertools, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import plan_finder as pf
from services import billing


def cases():
    d = pf.data(); out = []
    members = sorted(m for m in billing.SUITE_MEMBERS)
    sets = [billing.OPS_MEMBERS, billing.OPS_MEMBERS + ["lynkpos"], members, members[:3], ["lynkpos", "lynkrewards"], ["lynkschool", "lynkacademy"],
            ["lynkacc"], [], ["lynkattend", "lynkqueue", "lynkacc", "lynkinv"]]
    for fams in sets:
        for tier in ("free", "plus", "pro", "max"):
            for yearly in (False, True):
                out.append({"needs": {f: tier for f in fams}, "yearly": yearly})
    for a, b in itertools.product(("plus", "pro", "max"), repeat=2):          # mixed tiers: the highest tier wins beside a bundle
        out.append({"needs": {"lynkacc": a, "lynkinv": b, "lynkcrm": "plus", "lynkstat": "plus"}, "yearly": False})
        out.append({"needs": {"lynkpos": a, "lynkrewards": b}, "yearly": False})
        out.append({"needs": {"lynkschool": a, "lynkacademy": b}, "yearly": True})
    out += [{"needs": {"lynksuite": "plus"}, "yearly": False}, {"needs": {"nothing": "plus"}, "yearly": False}, {"needs": {"lynkacc": "gold"}, "yearly": False}]
    for c in out: c["out"] = pf.find(c["needs"], c["yearly"], d)
    return {"data": d, "currency": billing.PRICE_CURRENCY, "cases": out}


if __name__ == "__main__":
    path = os.path.join(ROOT, "contract", "vectors", "plan-finder.v1.json")
    v = cases()
    json.dump(v, open(path, "w", encoding="utf-8"), indent=1, sort_keys=True); open(path, "a").write("\n")
    print(f"{len(v['cases'])} plan finder cases -> contract/vectors/plan-finder.v1.json")
