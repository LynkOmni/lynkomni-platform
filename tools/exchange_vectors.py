#!/usr/bin/env python3
"""Shared vectors for LynkExchange's price and book-value rules (EXCHANGE UPDATE, master blueprint 65): core/exchange.py is the
reference and ts/src/exchange.ts must agree. Also writes ts/src/exchange.generated.ts with the locked levels and tier parts.
  python3 tools/exchange_vectors.py          writes contract/vectors/exchange.v1.json and ts/src/exchange.generated.ts
  python3 tools/exchange_vectors.py --check  fails when either file is out of date (tests/test_exchange_office.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import exchange as X  # noqa: E402
from services import billing as B  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "exchange.v1.json")
TS = os.path.join(ROOT, "ts", "src", "exchange.generated.ts")
XC_LEVELS = [list(x) for x in B.EXCHANGE_LEVELS]
TIERS = [dict(B.FEATURES["lynkexchange"][0])]
for t in B.FEATURES["lynkexchange"][1:]:
    TIERS.append({**TIERS[-1], **t})
TIER_BPS = [t["lynkomni_part_bps"] for t in TIERS]


def _try(f, *a):
    try:
        return {"value": f(*a)}
    except ValueError:
        return {"error": True}


def problems(r):
    """What is wrong with catalog/exchange.v1.json."""
    out = []

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(map(floats, x.values()))) or (isinstance(x, list) and any(map(floats, x)))
    if floats(r):
        out.append("no decimals in the register")
    for w in ("never holds, pools or settles money", "first price shown is the full price", "Nothing about an exchange is queued offline", "alone holds or refuses",
              "LynkAssist never commits", "protections are on every plan", "works on its own"):
        if w not in r["rule"]:
            out.append(f"the rule says: {w}")
    for k, v in r["limits"].items():
        if [t[k] for t in TIERS] != v:
            out.append(f"{k} agrees with billing.FEATURES")
    for k in ("templates", "several_receivers", "hold_rate", "large_amounts_desk"):
        if [bool(t[k]) for t in TIERS] != [i >= r["tiers"].index(r["needs"][k]) for i in range(4)]:
            out.append(f"{k} starts at the plan billing says")
    st = r["states"]
    if any(n not in st for v in st.values() for n in v) or any(st[k] for k in ("settled", "failed", "refunded", "cancelled")):
        out.append("every state leads to a real one and a finished order never moves")
    if "settled" in st["placed"] or "settled" in st["waiting"] or "failed" in st["paid"]:
        out.append("nothing is settled before it was paid, and paid but not delivered is refund_due")
    if set(r["roles"]["approve"]) - {"owner", "manager"} or r["roles"]["set"] != ["owner"]:
        out.append("only an owner or a manager approves, and only the owner sets the rules")
    if r["crypto"]["referral_cents"] != 0:
        out.append("crypto referral fees stay at 0 until the lawyer approves")
    return out


def build():
    vols = [0, 99999, 100000, 999999, 1000000, 9999999, 10000000, 10 ** 12, -1]
    quotes = [(100000, 61, 100, 50), (100000, 1300, 1, 50), (12345, 7, 3, 20), (1, 1, 1, 0), (99, 1, 1, 50), (100000, 1, 1, 10000),
              (0, 1, 1, 50), (100, 0, 1, 50), (100, 1, 1, 1.5), (5000000, 11, 10, 40)]
    mids = [(100000, 60695, 61, 100), (100000, 61000, 61, 100), (100000, 61500, 61, 100), (1, 0, 0, 1), (5000000, 5478000, 11, 10)]
    costs = [(1000, 700, 1000), (1000, 700, 333), (1000, 700, 1), (3, 10, 1), (1000, 700, 0), (1000, 700, 1001)]
    return {
        "version": 1, "description": "LynkExchange's price and book-value rules (EXCHANGE UPDATE 65). core/exchange.py is the reference.",
        "levels": [{"v": v, "expect": _try(X.level_bps, B.EXCHANGE_LEVELS, v)} for v in vols],
        "part": [{"t": t, "v": v, "expect": _try(X.part_bps, t, B.EXCHANGE_LEVELS, v)} for t in TIER_BPS for v in (0, 100000, 10000000)],
        "quote": [{"a": q, "expect": _try(X.quote, *q)} for q in quotes],
        "mid": [{"a": m, "expect": _try(X.above_mid_bps, *m)} for m in mids],
        "arrives": [{"a": a, "expect": _try(X.arrives, *a)} for a in ((100000, 0, 605, 1, 50), (100000, 300, 605, 1, 50), (100, 100, 1, 1, 0), (5, 9, 1, 1, 0), (0, 0, 1, 1, 0), (10, -1, 1, 1, 0), (10, 0, 1, 1, 1001))],
        "need": [{"a": a, "expect": _try(X.net_need, *a)} for a in ((100000, 0, 605, 1, 50), (100000, 300, 1, 605, 50), (1, 0, 1, 1, 0), (999999, 1234, 92, 100, 20), (0, 0, 1, 1, 0), (7, 0, 3, 7, 1000))],
        "why": [{"a": a, "expect": _try(X.why, *a)} for a in ((100000, 300, [600, 1], [605, 1], 50), (100000, 0, [606, 1], [605, 1], 0), (33333, 7, [91, 100], [92, 100], 20))],
        "cross": [{"a": a, "expect": _try(X.cross, *a)} for a in (([92, 100], [656, 1]), ([1, 605], [129, 1]), ([1, 1], [0, 1]), ([2 ** 52 + 1, 1], [3, 1]))],
        "reached": [{"a": a, "expect": _try(X.reached, *a)} for a in (([620, 1], [620, 1]), ([6199, 10], [620, 1]), ([1241, 2], [620, 1]))],
        "shares": [{"a": a, "expect": _try(X.shares, *a)} for a in ((5964065, [3333, 3333, 1667, 1000, 667]), (100, [1, 1, 1]), (2, [1, 1, 1]), (0, [5]), (10 ** 15, [1, 2, 9997]), (5, []), (5, [1, 0]))],
        "cost": [{"a": c, "expect": _try(X.cost_out, *c)} for c in costs],
    }


def ts_source():
    return ("// GENERATED by tools/exchange_vectors.py from services/billing.py (locked prices) and catalog/exchange.v1.json. Do not edit by hand.\n"
            "import type { Levels } from \"./exchange.js\";\n"
            f"export const XC_LEVELS: Levels = {json.dumps(XC_LEVELS)};\n"
            f"export const TIER_PART_BPS: readonly number[] = {json.dumps(TIER_BPS)};\n"
            f"export const EXCHANGE_RULES = {json.dumps(X.REG, ensure_ascii=False, separators=(',', ':'))} as const;\n")


def main():
    vec = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    ts = ts_source()
    bad = problems(X.REG)
    if bad:
        print("catalog/exchange.v1.json:", "; ".join(bad))
        sys.exit(1)
    if "--check" in sys.argv:
        stale = [p for p, want in ((OUT, vec), (TS, ts)) if not os.path.exists(p) or open(p, encoding="utf-8").read() != want]
        if stale:
            print("out of date:", ", ".join(os.path.relpath(p, ROOT) for p in stale), "- run python3 tools/exchange_vectors.py")
            sys.exit(1)
        return
    for p, text in ((OUT, vec), (TS, ts)):
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)
    print("wrote", os.path.relpath(OUT, ROOT), "and", os.path.relpath(TS, ROOT))


if __name__ == "__main__":
    main()
