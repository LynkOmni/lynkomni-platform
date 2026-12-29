#!/usr/bin/env python3
"""Sourcing register (enterprise build step 4c): checks catalog/sourcing.v1.json and writes it into ts/src/sourcing.generated.ts.

    python3 tools/sourcing_register.py            writes the TypeScript copy
    python3 tools/sourcing_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "sourcing.v1.json")
TS = os.path.join(ROOT, "ts", "src", "sourcing.generated.ts")


def problems(r):
    out = []
    reg = r["registration"]
    if not set(reg["required"]) <= set(reg["checks"]) or "screening" not in reg["required"]:
        out.append("required checks are among the checks, screening included")
    if not 1 <= reg["revalidate_months"] <= 36:
        out.append("revalidation every 1 to 36 months")
    if r["events"]["min_invited"] < 2:
        out.append("a sourcing event invites at least two suppliers")
    if r["events"]["states"][0] != "draft" or "opened" not in r["events"]["states"]:
        out.append("events start as draft and are opened")
    sc = r["spend"]["scorecard"]
    if sum(sc.values()) != 10000:
        out.append("scorecard weights add up to 10,000")
    if not 0 < r["spend"]["concentration_bps"] < 10000:
        out.append("concentration is a share below 10,000")
    if r["screening"]["results"] != ["clear", "possible_match"]:
        out.append("screening answers are clear or possible_match")
    if not set(r["agreements"]["kinds"]) >= {"contract", "framework"}:
        out.append("agreements include contracts and frameworks")
    po = r.get("portal", {})
    roles = po.get("roles", {})
    if set(roles) != {"supplier_admin", "bidder", "viewer"} or roles.get("viewer") != ["view"]:
        out.append("the supplier portal's roles are supplier_admin, bidder and viewer, and a viewer only views")
    if any(x in roles.get(k, []) for k in ("bidder", "viewer") for x in ("people", "register")) or "people" not in roles.get("supplier_admin", []):
        out.append("only a supplier admin registers the company and manages its people")
    if not set(po.get("staff_roles", [])) <= {"owner", "manager"} or not po.get("staff_roles"):
        out.append("only an owner or a manager accepts what a supplier sends")
    if po.get("submissions") != ["evidence", "certificate", "detail"] or po.get("details") != ["bank", "legal_name", "tax_id"] or po.get("detail_needs_letter") != ["bank"]:
        out.append("a supplier sends evidence, certificates and changes of its own details (new bank details with the bank letter), nothing else")
    if not 1 <= po.get("invite_days", 0) <= 30:
        out.append("a supplier invitation lasts 1 to 30 days")
    for words in ("nothing of any other supplier", "never another supplier's name or price", "refusals included", "Screening is never sent by the supplier"):
        if words not in po.get("rule", ""):
            out.append(f"the supplier portal's rule says: {words}")
    fa = r.get("fair", {})
    qs = fa.get("questions", [])
    if len({q["id"] for q in qs}) != len(qs) or {q["part"] for q in qs} != set(fa.get("parts", [])) or not all(1 <= q["weight"] <= 5 for q in qs):
        out.append("the fair business questions are named once, cover every part and weigh 1 to 5")
    if {q["id"] for q in qs if q["stop"]} < {"child_labour", "forced_labour", "bribery"} or not 0 <= fa.get("claimed_bp", -1) < 10000 or not 1 <= fa.get("valid_months", 0) <= 36:
        out.append("children at work, forced work and bribery stop a supplier; an unseen answer counts for less; answers last 1 to 36 months")
    for words in ("never an accusation", "never gives a supplier a certificate", "sees only its own answers"):
        if words not in fa.get("rule", ""):
            out.append(f"the fair business rule says: {words}")
    ac = r.get("supplier_account", {})
    cat, inv, auc = ac.get("catalogue", {}), ac.get("invoice", {}), ac.get("auction", {})
    if cat.get("columns", [])[:4] != ["item", "name", "unit", "price"] or not 1 <= cat.get("max_rows", 0) <= 100000:
        out.append("a catalogue has item, name, unit and price, and a limit of rows")
    if inv.get("states") != ["held", "sent", "taken", "turned_down"]:
        out.append("a supplier's invoice is held, sent, taken or turned down")
    if auc.get("min_invited", 0) < 2 or auc.get("max_extensions", 0) < 1 or auc.get("shows") != ["rank", "rank_and_best"]:
        out.append("an auction invites at least two, has a limit of extensions and shows a rank, never a name")
    for part, words in ((cat, "nothing joins while one row is wrong"), (inv, "never more than it shipped"), (auc, "never a name"), (ac.get("ship_notice", {}), "never counts as goods received")):
        if words not in part.get("rule", ""):
            out.append(f"the supplier account's rule says: {words}")

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(floats(v) for v in x.values())) or (isinstance(x, list) and any(floats(v) for v in x))
    fi = r.get("finder", {})
    if fi.get("states") != ["waiting", "answered", "declined", "expired"] or not all(isinstance(fi.get(k), int) and fi[k] > 0 for k in ("about_most", "items_most", "countries_most", "open_asks_most", "answer_days", "results_most")):
        out.append("the finder needs its four states and its whole limits")
    if any(fi.get(k) not in po.get("roles", {}).get("supplier_admin", []) for k in ("writes", "answers")) or fi.get("writes") in po.get("roles", {}).get("bidder", []):
        out.append("only a supplier admin writes the profile buyers see")
    if floats(r):
        out.append("no decimals in the register")
    return out


def text(r):
    return ("// GENERATED by tools/sourcing_register.py from catalog/sourcing.v1.json. Do not edit by hand.\n"
            "export const SOURCING = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n")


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
            return 0 if f.read() == t else (print("ts/src/sourcing.generated.ts is stale: run python3 tools/sourcing_register.py") or 1)
    with open(TS, "w", encoding="utf-8") as f:
        f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
