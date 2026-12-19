#!/usr/bin/env python3
"""Partner register (enterprise build step 9): checks catalog/partners.v1.json and writes it into ts/src/partners.generated.ts.

    python3 tools/partners_register.py            writes the TypeScript copy
    python3 tools/partners_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "partners.v1.json")
TS = os.path.join(ROOT, "ts", "src", "partners.generated.ts")
CHART = os.path.join(ROOT, "contract", "chart-of-accounts.v16.json")


def problems(r):
    out = []
    if set(r["moves"]) != set(r["states"]) or any(t not in r["states"] for v in r["moves"].values() for t in v):
        out.append("every partner state has its moves")
    if r["moves"]["applied"] != ["active", "declined"] or r["moves"]["ended"] or r["moves"]["declined"]:
        out.append("a partner starts applied; ended and declined are final")
    if not set(r["fee_kinds"]) <= set(r["kinds"]):
        out.append("fee kinds are partner kinds")
    if "agreement" not in r["onboarding"]["steps"]:
        out.append("onboarding starts with the agreement")
    g = r["registration"]
    if set(g["moves"]) != set(g["states"]) or any(t not in g["states"] for v in g["moves"].values() for t in v):
        out.append("every registration state has its moves")
    if "approved" in g["moves"]["conflict"] and "conflict" in g["moves"].get("approved", []):
        out.append("a conflict never comes back by itself")
    if g["extend_max"] != 1 or not 0 < g["extend_days"] <= 90:
        out.append("a registration is extended at most once")
    if set(g["outcomes"]) != {"partner", "co_sell", "direct", "rejected"}:
        out.append("a conflict is settled for the partner, as co-selling, for the business or rejected")
    for k, roles in (("onboarding approve", r["onboarding"]["approve"]), ("registration decide", g["decide"]), ("fees approve", r["fees"]["approve"]), ("tiers set", r["tiers"]["set"])):
        if "staff" in roles:
            out.append(f"staff never {k}")
    f = r["fees"]
    if f["states"] != ["draft", "approved", "posted", "sent", "paid"]:
        out.append("a statement is drafted, approved, posted, sent and paid in that order")
    chart = json.load(open(CHART, encoding="utf-8"))["accounts"] if os.path.isfile(CHART) else {}
    if chart:
        if chart.get(f["accounts"]["expense"], {}).get("type") != "expense" or chart.get(f["accounts"]["payable"], {}).get("type") != "liability":
            out.append("fees post to an expense account and a liability account of the chart")
    p = r["portal"]
    if p["first_role"] not in p["roles"] or any("decide" in v or "approve" in v for v in p["roles"].values()):
        out.append("a partner's people never decide or approve")
    if "see" not in p["roles"]["view_only"] or not set(p["roles"]["view_only"]) <= {"see", "community_read"}:
        out.append("view only only sees")
    ld = r["leads"]
    if ld["states"][0] != "offered" or "staff" in ld["offer"] or not 1 <= ld["answer_days"]["default"] <= ld["answer_days"]["max"] <= 14:
        out.append("a lead is offered by an owner or manager with a time to answer of 1 to 14 days")
    fu = r["funds"]
    if fu["claim_states"] != ["submitted", "approved", "rejected", "posted", "sent", "paid"] or "staff" in fu["approve"] or "staff" in fu["budget"] or fu["claim_days"] < 1:
        out.append("a fund claim is submitted, approved or rejected, posted, sent and paid; staff never approve or budget")
    if chart and (chart.get(fu["accounts"]["expense"], {}).get("type") != "expense" or chart.get(fu["accounts"]["payable"], {}).get("type") != "liability"):
        out.append("fund claims post to an expense account and a liability account of the chart")
    cm = r["community"]
    if cm["states"] != ["held", "shown", "removed"] or "staff" in cm["moderate"] or not 0 < cm["text_max"] <= 5000:
        out.append("community posts start held and are moderated by an owner or manager")
    ex = r["exchange"]
    if not ex["formats"]["in"].endswith(".v1") or not ex["formats"]["out"].endswith(".v1") or "deal_stage" not in ex["updates"] or not 8 <= ex["ref_max"] <= 128:
        out.append("the exchange has versioned formats and sends deal stages back")
    for w in ("did not ask", "never invented", "never approved by itself", "nobody decides a registration they made", "extended at most once", "deal protection is honoured",
              "rounded once", "earned once", "never converted by guess", "did not prepare", "key prt:<statement>", "only on its confirmation", "only their own partner's records",
              "refusals included", "nobody changes their own role", "one active partner at a time", "time to answer is measured", "key mdf:<claim>",
              "never above what is left", "held until an owner or manager shows them", "email address or a phone number", "never a second one", "never a customer's contact details"):
        if w not in r["rule"]:
            out.append(f"the rule says: {w}")

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(floats(v) for v in x.values())) or (isinstance(x, list) and any(floats(v) for v in x))
    if floats(r):
        out.append("no decimals in the register")
    return out


def text(r):
    return ("// GENERATED by tools/partners_register.py from catalog/partners.v1.json. Do not edit by hand.\n"
            "export const PARTNER_PROGRAMME = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n")


def main(argv):
    with open(SRC, encoding="utf-8") as f:
        r = json.load(f)
    bad = problems(r)
    if bad:
        print("\n".join(bad))
        return 1
    t = text(r)
    if "--check" in argv:
        with open(TS, encoding="utf-8") as f:
            return 0 if f.read() == t else (print("ts/src/partners.generated.ts is stale: run python3 tools/partners_register.py") or 1)
    with open(TS, "w", encoding="utf-8") as f:
        f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
