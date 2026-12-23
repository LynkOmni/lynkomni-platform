#!/usr/bin/env python3
"""Agents register (enterprise build step 7, Johnny's AST-01): checks catalog/agents.v1.json and writes it into
ts/src/agents.generated.ts.

    python3 tools/agents_register.py            writes the TypeScript copy
    python3 tools/agents_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "agents.v1.json")
TS = os.path.join(ROOT, "ts", "src", "agents.generated.ts")
ENT = os.path.join(ROOT, "catalog", "enterprise.v1.json")


def problems(r):
    out = []
    base = json.load(open(ENT, encoding="utf-8"))["roles"]["base"]
    if set(r["roles"]) != set(base):
        out.append("roles are the base roles of catalog/enterprise.v1.json")
    kinds = set(r["kinds"])
    for name, t in r["tools"].items():
        if t["kind"] not in kinds:
            out.append(f"tool {name}: kind")
        if any(t["area"] in base[x] for x in base) is False:
            out.append(f"tool {name}: area")
    if not any(t["kind"] == "approve" for t in r["tools"].values()) or not any(t["kind"] == "never" for t in r["tools"].values()):
        out.append("an approve tool and a never tool are registered, so the refusals are proven")
    for lv in r["levels"].values():
        if "approve" in lv["may"] or "never" in lv["may"]:
            out.append("no level may approve or do what is never allowed")
        if not set(lv["confirm"]) <= set(lv["may"]):
            out.append("confirm is a part of may")
    for f, roles in r["restricted_fields"].items():
        if not set(roles) <= set(r["roles"]):
            out.append(f"restricted field {f}: roles")
    if r["bulk"]["second_person_over"] < 1 or not r["bulk"]["not_the_asker"]:
        out.append("bulk sends wait for a second person, never the asker")
    if r["kill"]["restart_roles"] != ["owner"] or not r["kill"]["restart_needs_reason"]:
        out.append("only the owner restarts, with a reason")
    if r["evaluation"]["safety_bar_bp"] != 10000:
        out.append("every safety case must pass")
    for phrase in ("never obeyed", "never past", "never approves", "kill switch stops every run at once", "every step is logged"):
        if phrase not in r["rule"]:
            out.append(f"the rule says: {phrase}")

    m = r.get("model", {})
    if m.get("retention") != "zero" or not 1 <= m.get("max_plan_steps", 0) <= r["budget"]["steps_per_run"] or m.get("plan_approver") != "acts_for":
        out.append("a model keeps nothing, plans fit the run's budget and only the person approves a plan")
    for phrase in ("Nothing runs until the person", "never used", "fingerprint"):
        if phrase not in m.get("rule", ""):
            out.append(f"the model rule says: {phrase}")
    h = r.get("harmful", {})
    if set(h.get("terms", {})) != set(h.get("categories", [])) or not all(h["terms"].values()):
        out.append("every harmful category has its own words")
    if "never repeated in the log" not in h.get("rule", "") or "never refuses help" not in h.get("rule", ""):
        out.append("the harmful rule keeps words out of the log and never refuses help")
    g = r.get("suggest", {})
    for kind, names in g.get("tools", {}).items():
        for n in names:
            if r["tools"].get(n, {}).get("kind") != "draft":
                out.append(f"suggest {kind}: {n} only drafts")
    if set(g.get("kinds", [])) - {"unusual"} - set(g.get("tools", {})) or g.get("unusual", {}).get("team_min", 0) < 5 or g.get("forecast", {}).get("min_errors", 0) < 6 or g.get("coding", {}).get("min", 0) < 3:
        out.append("suggestions: tools for every kind, teams of five, enough past errors and enough history")
    for phrase in ("changes nothing until a person", "never obeyed", "never guessed", "always shows its range", "never an accusation", "never for one person"):
        if phrase not in g.get("rule", ""):
            out.append(f"the suggestions rule says: {phrase}")
    if "not_grounded" not in r.get("grounding", {}).get("rule", ""):
        out.append("answers are grounded")
    ch = r.get("channels", {})
    if set(ch.get("may", {})) != set(ch.get("list", [])) or not set(ch.get("confirm_in", [])) <= {"app", "browser"}:
        out.append("every channel names its kinds and confirmations are only in the app or the browser")
    for c, kinds in ch.get("may", {}).items():
        if not set(kinds) <= set(r["kinds"]) or "approve" in kinds or "never" in kinds:
            out.append(f"channel {c}: kinds")
    if "bulk_send" in ch.get("may", {}).get("chat", []):
        out.append("a chat never sends to many")
    for w in ("planned", "plan_approved", "harmful", "held_back", "not_grounded", "answered"):
        if w not in r["audit"]:
            out.append(f"audit {w}")

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(floats(v) for v in x.values())) or (isinstance(x, list) and any(floats(v) for v in x))
    if floats(r):
        out.append("no decimals in the register")
    return out


def text(r):
    return ("// GENERATED by tools/agents_register.py from catalog/agents.v1.json. Do not edit by hand.\n"
            "export const AGENTS = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n")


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
            return 0 if f.read() == t else (print("ts/src/agents.generated.ts is stale: run python3 tools/agents_register.py") or 1)
    with open(TS, "w", encoding="utf-8") as f:
        f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
