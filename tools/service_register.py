#!/usr/bin/env python3
"""Service register (enterprise build step 7a): checks catalog/service.v1.json and writes it into ts/src/service.generated.ts.

    python3 tools/service_register.py            writes the TypeScript copy
    python3 tools/service_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "service.v1.json")
TS = os.path.join(ROOT, "ts", "src", "service.generated.ts")


def problems(r):
    out = []
    if not set(r["channels"]) <= {"chat", "email", "portal", "phone", "text", "in_app"}:
        out.append("only the channels LynkOmni carries")
    c = r["case"]
    if not set(c["pauses"]) <= set(c["states"]):
        out.append("pauses are case states")
    if set(c["severity_floor"]) != set(c["severities"]) or not set(c["severity_floor"].values()) <= set(c["priorities"]):
        out.append("every severity names a lowest priority")
    t = r["sla"]["targets"]
    if set(t) != set(c["priorities"]):
        out.append("a target for every priority")
    for p, x in t.items():
        if not 0 < x["first"] <= x["resolve"]:
            out.append(f"{p}: first answer within the resolve time")
    if not 0 < r["sla"]["at_risk_bp"] < 10000:
        out.append("at risk is a share below the target")
    cal = r["calendars"]["sample"]
    if not (0 <= cal["open"] < cal["close"] <= 1440 and set(cal["days"]) <= set(range(1, 8))):
        out.append("the sample calendar's hours and days")
    for k, e in r["entitlements"]["levels"].items():
        if not 0 < e["scale_bp"] <= 10000 or not set(e["channels"]) <= set(r["channels"]):
            out.append(f"entitlement {k}: scale and channels")
    if r["escalation"]["levels"][-1] != "service_manager":
        out.append("the last escalation is the service manager")
    if r["routing"]["order"] != ["skills", "language", "entitlement", "availability", "business_hours", "workload"]:
        out.append("the routing order")
    if "never reads a customer's value" not in r["routing"]["rule"]:
        out.append("routing never reads a customer's value or score")
    if sum(r["qa"]["criteria"].values()) != 10000:
        out.append("scorecard weights add up to 10000")
    if r["csat"]["min_answers"] < 5:
        out.append("results hidden below 5 answers")
    if "internal notes never reach the customer" not in r["rule"]:
        out.append("the rule says: internal notes never reach the customer")
    if "other than its author" not in r["knowledge"]["rule"]:
        out.append("knowledge is approved by someone other than its author")
    if r["inbox"]["message_kinds"] != ["public", "note"]:
        out.append("message kinds public and note")

    cc = r["contact_centre"]
    af = r["answers_first"]
    if not set(af["channels"]) <= set(r["channels"]) or "phone" in af["channels"]:
        out.append("answers_first: only written channels the service desk carries")
    if not 0 < af["margin_bp"] < af["sure_bp"] <= 10000 or af["min_person_tests"] >= af["min_tests"] or af["right_bp"] < 5000:
        out.append("answers_first: how sure, the margin and the tests")
    if not set(af["approve"]) <= set(cc["agent_roles"]) - {"agent", "observer"} or "observer" in af["write"]:
        out.append("answers_first: only a lead or an admin approves, and an observer never writes")
    if set(cc["capacity"]) != set(r["channels"]) or not set(cc["live_channels"]) <= set(r["channels"]):
        out.append("contact centre: a capacity for every channel, live channels among them")
    if set(cc["targets"]) != set(cc["priorities"]) or any(set(t) != set(cc["metrics"]) or min(t.values()) <= 0 for t in cc["targets"].values()):
        out.append("contact centre: every priority has a target for every metric")
    if any(not set(s) <= set(cc["conversation_states"]) or "pending" in s or "solved" in s for s in cc["metrics"].values()):
        out.append("contact centre: clocks count only in states that are not waiting or solved")
    if "no two people ever answer the same message" not in cc["rule"] or "never a customer's value" not in cc["rule"]:
        out.append("contact centre: one answer per message; routing never reads a customer's value")

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(floats(v) for v in x.values())) or (isinstance(x, list) and any(floats(v) for v in x))
    if floats(r):
        out.append("no decimals in the register")
    return out


def code_words():
    """The words a code or password may hide behind, per language, from LynkChat's own word packs (ch_code_words)."""
    import glob
    import re
    out = {}
    for p in [os.path.join(ROOT, "web", "chat", "strings.en.json")] + sorted(glob.glob(os.path.join(ROOT, "web", "chat", "i18n", "*.json"))):
        with open(p, encoding="utf-8") as f:
            d = json.load(f)
        lang = "en" if p.endswith("strings.en.json") else os.path.basename(p)[:-5]
        out[lang] = [w.strip() for w in re.split("[,،、]", d.get("texts", d)["ch_code_words"]) if w.strip()]
    return out


def text(r):
    return ("// GENERATED by tools/service_register.py from catalog/service.v1.json. Do not edit by hand.\n"
            "export const SERVICE = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n")


def main(argv):
    with open(SRC, encoding="utf-8") as f:
        r = json.load(f)
    bad = problems(r)
    if bad:
        print("\n".join(bad))
        return 1
    r["code_words"] = code_words()
    t = text(r)
    if "--check" in argv:
        with open(TS, encoding="utf-8") as f:
            return 0 if f.read() == t else (print("ts/src/service.generated.ts is stale: run python3 tools/service_register.py") or 1)
    with open(TS, "w", encoding="utf-8") as f:
        f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
