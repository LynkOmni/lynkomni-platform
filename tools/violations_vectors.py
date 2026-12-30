#!/usr/bin/env python3
"""WARNING's register: checks catalog/violations.v1.json, writes ts/src/violations.generated.ts and contract/vectors/violations.v1.json
(core/violations.py on the cases below); ts/test/violations.test.ts proves the port agrees.

    python3 tools/violations_vectors.py            writes both
    python3 tools/violations_vectors.py --check    fails when one is stale or the register is broken"""
import itertools
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import violations as V  # noqa: E402

TS = os.path.join(ROOT, "ts", "src", "violations.generated.ts")
VEC = os.path.join(ROOT, "contract", "vectors", "violations.v1.json")
PLACES = ["account", "storefront", "blog", "letter", "feedback"]


def problems(r):
    from services import billing
    with open(os.path.join(ROOT, "catalog", "safety.v1.json"), encoding="utf-8") as f:
        safety = json.load(f)
    out = []
    steps, sev = list(r["steps"]), r["severities"]
    if set(r["services"]) != set(billing.SERVICES) | set(PLACES):
        out.append("services: every service of billing and the places outside them, and no other: " + ", ".join(sorted(set(r["services"]) ^ (set(billing.SERVICES) | set(PLACES)))))
    for s in r["services"]:
        if not any(d["on"] != "all" and s in d["on"] for d in r["violations"].values()):
            out.append(f"{s}: has no violation of its own yet")
    for k, d in r["violations"].items():
        if d["severity"] not in sev or d["fix"] not in r["fixes"] or d["reason"] not in safety["reasons"]:
            out.append(f"{k}: its severity, fix and LynkSafety reason are in the registers")
        if d["on"] != "all" and (not d["on"] or not set(d["on"]) <= set(r["services"]) or len(set(d["on"])) != len(d["on"])):
            out.append(f"{k}: names services of the register, each once")
        if not d["actions"] or not set(d["actions"]) <= set(r["actions"]):
            out.append(f"{k}: has an action of the register")
    for a in r["actions"].values():
        if a["undo"] is not True:
            out.append("every action can be undone")
    if set(r["actions"]) != {a for d in r["violations"].values() for a in d["actions"]} or set(r["fixes"]) != {d["fix"] for d in r["violations"].values()}:
        out.append("every action and fix is used")
    order = ["minor", "moderate", "serious", "severe"]
    if list(sev) != order or [steps.index(sev[s]["start"]) for s in order] != sorted(steps.index(sev[s]["start"]) for s in order):
        out.append("a heavier kind never starts lower")
    for s in order:
        if steps.index(sev[s]["start"]) > steps.index(sev[s]["highest"]):
            out.append(f"{s}: starts at or below its highest step")
    if sev["minor"]["highest"] in ("suspended", "closed") or sev["moderate"]["highest"] == "closed":
        out.append("nobody loses an account over something small")
    if r["steps"]["closed"]["people"] < 2 or r["new_start"]["people"] < 2:
        out.append("closing and a new start need two people")
    if r["steps"]["limit"]["days"] != safety["decisions"]["limit"]["days"] or r["steps"]["suspended"]["days"][0] * 1440 > safety["interim"]["max_minutes"]:
        out.append("limits and suspensions keep LynkSafety's lengths")
    if r["appeal"]["first_days"] != safety["appeal"]["days"] or r["appeal"]["second_days"] < 15 or r["appeal"]["hours_blocked"] > 24 or r["appeal"]["hours"] > 72:
        out.append("the appeal keeps its days and hours")
    if r["severe"]["look_minutes"] != safety["first_look_minutes"]["now"]:
        out.append("severe is looked at within the hour")
    if "severe" not in r["new_start"]["never"] or r["new_start"]["after_days"] != 365:
        out.append("a new start after one year, never for severe")
    if set(r["never_counts"]) != {"cry_for_help", "account_taken_over"} or set(r["never_taken"]) != {"money_earned", "under_way", "own_records", "emergency", "support_and_appeal", "the_team"}:
        out.append("what never counts and what is never taken away stays")
    return out


def mark(violation, service, step, ago, at, state="on", days=0, group="", n=1):
    return {"id": f"m{n}", "violation": violation, "service": service, "step": step, "days": days, "at": at - ago * V.DAY, "state": state, "group": group}


def vectors():
    at = 29_500_000
    J = {"new": at - 5 * V.DAY, "known": at - 200 * V.DAY, "old": at - 900 * V.DAY}
    proposes = []

    def add(**k):
        proposes.append({"in": k, "out": V.propose(**k)})
    picks = {"minor": ("wrong_details", "storefront"), "moderate": ("false_price", "storefront"), "serious": ("fake_goods", "storefront"), "severe": ("fraud", "storefront")}
    for (vio, svc), who, step, ago, state in itertools.product(picks.values(), J, [None] + V.STEPS, [1, 20, 89, 90, 179, 364, 365], ["on", "fixed", "overturned"]):
        if step is None and (ago != 1 or state != "on"):
            continue
        ms = [] if step is None else [mark(vio, svc, step, ago, at, state, 7 if step == "limit" else 0)]
        add(violation=vio, service=svc, at=at, joined=J[who], marks=ms)
    for (vio, svc), n in itertools.product(picks.values(), range(1, 5)):
        add(violation=vio, service=svc, at=at, joined=J["known"], marks=[mark(vio, svc, "limit", 10 * i + 10, at, days=7, n=i) for i in range(n)])
        add(violation=vio, service=svc, at=at, joined=J["known"], marks=[mark("insult", svc, "warning", 10 * i + 10, at, n=i) for i in range(n)])
        add(violation=vio, service=svc, at=at, joined=J["known"], marks=[mark("insult", "lynkchat", "warning", 10 * i + 10, at, n=i) for i in range(n)])
        add(violation=vio, service=svc, at=at, joined=J["known"], marks=[mark("fraud", "lynkchat", "suspended", 10, at, days=7)])
    for (vio, svc), g, pub, why in itertools.product(picks.values(), ["", "same"], [None, 90, 91], ["", "cry_for_help", "account_taken_over"]):
        add(violation=vio, service=svc, at=at, joined=J["known"], marks=[mark(vio, svc, "warning", 3, at, group="same")], published=None if pub is None else at - pub * V.DAY, group=g, because=why)
    add(violation="voter_pressure", service="storefront", at=at, joined=J["known"], marks=[])
    add(violation="nothing", service="storefront", at=at, joined=J["known"], marks=[])
    forces = []
    for step, state, days, ago, lift in itertools.product(V.STEPS, V.STATES, [0, 7], [0, 6, 7], [False, True]):
        m = mark("false_price", "storefront", step, ago, at, state, days)
        forces.append({"mark": m, "at": at, "lifted": lift, "in_force": V.in_force(m, at, lift), "counts": V.counts(m, at), "standing": V.standing([m], at),
                       "lesson": [V.lesson_ok(m, at, x) for x in (None, at - 364 * V.DAY, at - 365 * V.DAY)]})
    appeals = [{"stage": s, "ago": a, "out": V.may_appeal(s, at - a * V.DAY, at)} for s in (0, 1, 2, 3) for a in (0, 15, 16, 183, 184)]
    lifts = [{"violation": v, "step": s, "hours": h, "answered": d, "out": V.lifted(v, s, at - h * 60, d, at)}
             for v in ("false_price", "fraud") for s in V.STEPS for h in (24, 25, 72, 73) for d in (False, True)]
    choices = [{"proposed": p, "chosen": c, "lead": lead, "reason": w, "out": V.may_choose(p, c, lead, w)}
               for p in [None, *V.STEPS] for c in [None, *V.STEPS] for lead in (False, True) for w in ("", "x")]
    starts = [{"violation": v, "refused": r, "out": V.new_start_from(v, at, None if r is None else at + r * V.DAY)} for v in ("fake_goods", "fraud") for r in (None, 10, 366)]
    times = [{"violation": v, "asked": n, "out": V.more_time(v, n, at)} for v in V.REG["violations"] for n in (0, 1)]
    return {"note": "GENERATED by tools/violations_vectors.py from core/violations.py. Do not edit by hand.", "at": at, "proposes": proposes, "forces": forces, "appeals": appeals,
            "lifts": lifts, "choices": choices, "starts": starts, "times": times, "services": {s: V.for_service(s) for s in V.REG["services"]}}


def texts():
    ts = ("// GENERATED by tools/violations_vectors.py from catalog/violations.v1.json. Do not edit by hand.\n"
          "export const VIOLATION_RULES = " + json.dumps(V.REG, ensure_ascii=False, separators=(",", ":")) + " as const;\n")
    return {TS: ts, VEC: json.dumps(vectors(), ensure_ascii=False, separators=(",", ":")) + "\n"}


def main(argv):
    bad = problems(V.REG)
    if bad:
        print("\n".join(bad))
        return 1
    for path, t in texts().items():
        if "--check" in argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != t:
                    print(f"{os.path.relpath(path, ROOT)} is stale: run python3 tools/violations_vectors.py")
                    return 1
        else:
            with open(path, "w", encoding="utf-8") as f:
                f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
