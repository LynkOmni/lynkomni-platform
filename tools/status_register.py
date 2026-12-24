#!/usr/bin/env python3
"""LynkStatus register (build section 6): checks catalog/status.v1.json and writes it, with every service of billing.SERVICES, into
ts/src/status.generated.ts, so a new service joins the status page by itself.

    python3 tools/status_register.py            writes the TypeScript copy
    python3 tools/status_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
SRC = os.path.join(ROOT, "catalog", "status.v1.json")
TS = os.path.join(ROOT, "ts", "src", "status.generated.ts")


def services():
    """Every service of billing.SERVICES under its name in the names register: one line per name, with the billing ids it covers
    (LynkMotion's three ladders are one name), in billing's order."""
    from services import billing
    with open(os.path.join(ROOT, "catalog", "names.v1.json"), encoding="utf-8") as f:
        names = json.load(f)["names"]
    by_family = {}
    for n in names:
        for fam in ([n["family"]] if n.get("family") else []) + list(n.get("families", [])):
            by_family.setdefault(fam, n["id"])
    out = {}
    for s in billing.SERVICES:
        out.setdefault(by_family[s], []).append(s)        # a service with no name fails here: the names register comes first
    return [{"id": k, "families": v} for k, v in out.items()]


def problems(r):
    out = []
    states = r["states"]
    if set(r["rank"]) != set(states) or set(r["lost_bp"]) != set(states):
        out.append("rank and lost_bp name exactly the states")
    if sorted(r["rank"].values()) != list(range(len(states))) or r["rank"]["normal"] != 0 or r["rank"]["down"] != len(states) - 1:
        out.append("rank runs from normal (0) to down, each number once")
    if r["lost_bp"]["down"] != 10000 or r["lost_bp"]["normal"] or r["lost_bp"]["planned_work"] or not all(0 <= v <= 10000 for v in r["lost_bp"].values()):
        out.append("down loses the whole minute, normal and planned work none")
    if r["steps"] != ["investigating", "identified", "monitoring", "resolved"]:
        out.append("the four steps of an incident")
    known = set(r["steps"]) | {"suggested", "dismissed"}
    for s, nxt in r["moves"].items():
        if s not in known or not set(nxt) <= known:
            out.append(f"moves of {s} name only known steps")
    if r["moves"]["resolved"] or r["moves"]["dismissed"]:
        out.append("a resolved or dismissed incident never moves again")
    if "suggested" in {x for nxt in r["moves"].values() for x in nxt}:
        out.append("nothing moves back to suggested")
    if set(r["works"]) != set(r["kinds"]):
        out.append("every kind says what still works")
    for k, w in r["works"].items():
        if "offline" not in w or "cash" not in w:
            out.append(f"{k}: selling offline and cash always still work")
    g = r["signals"]
    if g["readings"] < 3 or g["clear_readings"] != g["readings"] or g["within_minutes"] < g["readings"]:
        out.append("a signal needs at least three readings in a row, and as many good ones to clear")
    for m, x in g["metrics"].items():
        if x["kind"] not in r["kinds"] or x["state"] not in states or x["state"] == "normal" or not isinstance(x["over"], int) or x["over"] < 1:
            out.append(f"signal {m} names a kind, a state and a whole line of the register")
    if r["figures"]["min_readings"] < 5:
        out.append("a public figure needs at least 5 real measurements")
    for k, w in r["works_partner"].items():
        if k not in r["partner_names"]["slots"] or not {"offline", "cash"} <= set(w) <= {x for v in r["works"].values() for x in v}:
            out.append(f"{k}: a partner slot of the register, with selling offline, cash and known words")
    sc = r["scorecard"]
    if sc["hide_below"] < 5 or not 1 <= sc["months"] <= 24 or len({m["id"] for m in sc["measures"]}) != len(sc["measures"]):
        out.append("the scorecard hides figures below 5, keeps 1 to 24 months and names each measure once")
    out += [f"scorecard {m['id']}: {m['from']} does not exist" for m in sc["measures"] if not os.path.isfile(os.path.join(ROOT, m["from"]))]
    if "confirm" in r["roles"]["signal"] or r["roles"]["signal"] != ["suggest"]:
        out.append("a health signal only ever suggests")
    if not any("confirm" in v for k, v in r["roles"].items() if k != "signal"):
        out.append("a person can confirm")
    f = r["follow"]
    if set(f["channels"]) & set(f["never"]) or "text" not in f["never"] or "call" not in f["never"] or not set(f["channels"]) <= {"bell", "push", "email"}:
        out.append("followers are told by bell, push and email only, never by text or call")
    p = r["planned"]
    if not 0 < p["remind_minutes"] < p["notice_minutes"] or p["max_minutes"] <= 0 or not p["urgent_needs_reason"]:
        out.append("planned work: notice before the reminder, a longest length, urgent only with its reason")
    v = r["review"]
    if v["parts"] != ["cause", "effect", "done", "changes"] or v["publish_within_days"] < 1 or not set(v["major_states"]) <= set(states):
        out.append("What happened has its four parts and its days")
    if r["history"]["days"] != 90 or r["history"]["day_minutes"] != 1440:
        out.append("90 days of history, 1440 minutes a day")
    for must, where in (("only after a person confirms", r["rule"]), ("never estimated", r["rule"]), ("by text or call", r["rule"]), ("nothing at all when everything is normal", r["line"]["rule"]), ("never normal", r["history"]["rule"])):
        if must not in where:
            out.append(f"the rule says: {must}")

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(floats(y) for y in x.values())) or (isinstance(x, list) and any(floats(y) for y in x))
    if floats(r):
        out.append("no decimals in the register")
    return out


def text(r):
    return ("// GENERATED by tools/status_register.py from catalog/status.v1.json and services/billing.py SERVICES. Do not edit by hand.\n"
            "export const STATUS = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n"
            "export const STATUS_SERVICES: readonly { id: string; families: readonly string[] }[] = " + json.dumps(services(), ensure_ascii=False, separators=(",", ":")) + ";\n")


def main(argv):
    with open(SRC, encoding="utf-8") as f:
        r = json.load(f)
    bad = problems(r)
    if bad:
        print("\n".join(bad))
        return 1
    want = text(r)
    if "--check" in argv:
        have = open(TS, encoding="utf-8").read() if os.path.isfile(TS) else ""
        if have != want:
            print("ts/src/status.generated.ts is stale: run python3 tools/status_register.py")
            return 1
        return 0
    with open(TS, "w", encoding="utf-8") as f:
        f.write(want)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
