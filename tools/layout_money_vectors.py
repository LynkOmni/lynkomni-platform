"""Writes ts/src/layoutmoney.generated.ts (catalog/layout-money.v1.json with the locked rates of services/billing.py) and contract/vectors/layout-money.v1.json, which holds
core/layout_money.py and ts/src/layoutmoney.ts together. Run after a change to any of them; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_money as M  # noqa: E402
from services import billing  # noqa: E402

R, T0 = M.rates(billing), 1_800_000_000


def _try(f):
    try: return f()
    except M.Bad as e: return str(e)


def vectors():
    r, shares, runs = random.Random(5), [], []
    for _ in range(160):
        x = {"earning": r.choice(list(M.EARN)), "amount": r.choice([0, 1, 3, 49, 50, 99, r.randint(1, 10 ** 6), r.randint(1, 10 ** 9)]), "source": r.choice(["lynkbooking", "lynkbooking", "own_link", "returning", "partner"]), "tier": r.choice(["free", "plus", "pro", "max", "gold"]),
             "cur": r.choice(["USD", "USD", "RWF"]), "fixed": r.choice([{}, {"ticket": 300, "guest": 300, "cap": 6000, "store_cap": 60000}]), "guests": r.randint(0, 9), "tickets": r.randint(0, 9)}
        shares.append({**x, "share": _try(lambda: M.share(R, x["earning"], x["amount"], x["source"], x["tier"], x["cur"], x["fixed"], x["guests"], x["tickets"]))})
    for _ in range(50):
        l, steps = [], []
        for i in range(r.randint(1, 6)):
            a = r.randint(1, 100000); p = r.randint(0, a // 5); how = r.choice(["online", "cash"]); at = T0 + r.randint(0, 40) * 86400; make = [f"o{i}", r.choice(["E1h", "E1g", "E2", "E3s", "E14"]), how, r.choice(["USD", "RWF"]), a, p, at, r.choice(["RW", "KE"])]; e = M.entry(*make); do = []
            for _ in range(r.randint(0, 4)):
                k = r.choice(["earn", "refund", "receive"]); t = at + r.randint(0, 40) * 86400; n = r.randint(1, a) if k == "refund" else r.randint(-50, p + 1) if k == "receive" else 0
                if k == "refund" and e["refunded"] + n > a: continue
                e = M.earn(e, t) if k == "earn" else M.refund(e, n, t) if k == "refund" else M.receive(e, n, t); do.append([k, n, t])
            l.append(e); steps.append({"make": make, "do": do, "state": M.state(e), "left": M.left(e)})
        a = T0 + r.randint(0, 40) * 86400; b = a + 30 * 86400; runs.append({"steps": steps, "all": M.count(l), "month": [a, b, M.count(l, a, b)], "rows": M.rows(l), "views": [[k, by, *M.period(k, M.day_of(a)), M.view(M.rows(l), *M.period(k, M.day_of(a)), by)] for k, by in (("day", None), ("week", "earning"), ("month", "channel"), ("year", "land"))]})
    return {"$comment": "Made by tools/layout_money_vectors.py; ts/test/layoutmoney.test.ts holds ts/src/layoutmoney.ts against it.", "shares": shares, "runs": runs}


def files():
    reg = {k: v for k, v in M.LM.items() if k != "$comment"}; reg["rates"] = R
    return {"ts/src/layoutmoney.generated.ts": "/** Made by tools/layout_money_vectors.py from catalog/layout-money.v1.json and the locked rates of services/billing.py. Never edit it by hand. */\nexport const LAYOUT_MONEY = " + json.dumps(reg, separators=(", ", ": ")) + " as const;\n",
            "contract/vectors/layout-money.v1.json": json.dumps(vectors(), separators=(",", ":")) + "\n"}


if __name__ == "__main__":
    bad = []
    for p, text in files().items():
        f = os.path.join(ROOT, p)
        if "--check" in sys.argv: bad += [] if os.path.exists(f) and open(f, encoding="utf-8").read() == text else [p]
        else: open(f, "w", encoding="utf-8").write(text); print("wrote", p)
    if bad: print("out of date (run python3 tools/layout_money_vectors.py):", *bad); sys.exit(1)
