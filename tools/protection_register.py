#!/usr/bin/env python3
"""LynkGuard's and LynkSentry's register (section 7B): checks catalog/protection.v1.json against the contract's alert names and
writes it into ts/src/guarding.generated.ts.

    python3 tools/protection_register.py            writes the TypeScript copy
    python3 tools/protection_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "protection.v1.json")
TS = os.path.join(ROOT, "ts", "src", "guarding.generated.ts")
CONTRACT = os.path.join(ROOT, "contract", "event-payloads.v22.json")


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def problems(r):
    out, ev = [], load(CONTRACT)["events"]
    names = lambda e, k: ev[e]["payload"]["properties"][k]["enum"]  # noqa: E731
    for a, v in r["alarms"].items():
        if a not in names("ProtectionAlertRaised", "alert"):
            out.append(f"{a} is an alarm of the contract")
        if v["level"] not in r["levels"] or (v["incident"] and v["incident"] not in names("SentryIncidentOpened", "kind")):
            out.append(f"{a} has a level and an incident of the contract")
        if v["level"] == "urgent" and not v["incident"]:
            out.append(f"{a} is urgent, so it opens an incident")
    if r["levels"] != names("ProtectionAlertRaised", "level") or r["incidents"]["outcomes"] != names("SentryIncidentClosed", "outcome"):
        out.append("levels and outcomes are the contract's")
    s = r["safe_stop"]
    if s["ask"] != ["owner"] or not {"vessel", "aircraft", "drone"}.isdisjoint(s["kinds"]):
        out.append("only the owner asks for a safe stop, and never for anything on water or in the air")
    if "sos" not in r["wall"]["private"]:
        out.append("the wall never shows that someone called for help")
    for w in ("never a person's name, a place or a note", "duress alert is never on it", "must never look calm", "never silenced"):
        if w not in r["wall"]["rule"]:
            out.append(f"the wall rule says: {w}")
    ga = r["gate"]
    if not set(ga["plan"]) | set(ga["allow"]) <= {"owner", "manager"} or not set(ga["never"]) <= set(ga["problems"]) or "theft_mode" not in ga["never"]:
        out.append("only the owner or a manager gives or overrides a pass, and nobody overrides theft mode at the gate")
    for w in ("never opens or closes a barrier", "never an accusation", "not the person at the gate", "used once"):
        if w not in ga["rule"]:
            out.append(f"the gate rule says: {w}")
    ro = r["rounds"]
    if not set(ro["plan"]) <= {"owner", "manager"} or any(v is not None and v not in r["alarms"] for v in ro["problems"].values()):
        out.append("only the owner or a manager plans a round, and a problem found on it raises an alarm of this register or none")
    for w in ("no position is kept", "never an accusation", "never blocked", "only as fingerprints"):
        if w not in ro["rule"]:
            out.append(f"the rounds rule says: {w}")
    for w in ("never contacts the police by itself", "never an accusation", "free on every plan"):
        if w not in r["rule"]:
            out.append(f"the rule says: {w}")
    for w in ("standing still", "never queued offline", "never by voice", "never through the API", "never by LynkAssist"):
        if w not in s["rule"]:
            out.append(f"the safe stop rule says: {w}")
    for part, words in (("playbooks", ("other than its writer approves", "never changes", "skipped with a reason")),
                        ("safe_check", ("never where they are", "never as safe", "free on every plan")),
                        ("after_review", ("cannot be typed", "did not write it", "never who to blame")),
                        ("sos", ("free on every plan", "the same press counts once", "still raised", "warned not to call", "the duress PIN looks the same", "no place is kept")),
                        ("hazards", ("only from official warning services", "never says a place is safe", "never shown as no danger", "A person decides"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r[part]["rule"]]
    kinds = load(os.path.join(ROOT, "catalog", "location.v1.json"))["kinds"]
    for k, v in r["things"]["types"].items():
        if v["kind"] not in kinds or v["kind"] == "person" or (v["moved_m"] is None) != (v["kind"] == "animal"):
            out.append(f"{k} is a kind of the location core, never a person, and only an animal has no spot")
        if v["moved_m"] and not r["guard"]["moved_m_range"][0] <= v["moved_m"] <= r["guard"]["moved_m_range"][1]:
            out.append(f"{k} starts inside the distances an owner may set")
    for part, words in (("things", ("never a thing to protect",)), ("loans", ("before they agree", "never stolen", "never an accusation")),
                        ("backup", ("never where",)), ("evidence", ("never sends it", "never a position of a person"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r[part]["rule"]]
    te = r["teams"]
    if not set(te["two_people"]) <= set(te["carry"]) or "ballots" not in te["two_people"] or not te["every_s"][0] <= te["alone_every_s"] <= te["every_s"][1] or not te["remind_s"] < te["late_s"] < te["urgent_s"]:
        out.append("ballots need two people, and a missed time goes from a reminder to an incident to an urgent one")
    for w in ("never an accusation", "never where they are", "never ends a call for help", "Nobody is forgotten", "free on every plan"):
        if w not in te["rule"]:
            out.append(f"the teams rule says: {w}")
    c = r["crash"]
    if not (0 < c["falling"] < 1000 < c["knock"] and 0 < c["still_mms"] < c["driving_mms"] and c["settle_ms"] < c["stand_ms"] <= c["apart_ms"] and 30_000 <= c["answer_ms"] <= 120_000 and c["pause_max_min"] <= 120):
        out.append("a crash: a knock is stronger than the earth's pull, a fall weaker, and there is time to answer")
    for w in ("nobody hears of it", "Only the person switches it on", "No place and no reading is kept", "never promises to feel every crash", "never calls a rescue service by itself", "assumptions until they are tried"):
        if w not in c["rule"]:
            out.append(f"the crash rule says: {w}")
    n = r["finder"]
    if n["near_s"] >= n["apart_s"] or n["again_s"] < 60 or n["keep_days"] > 30 or n["private_m"][0] >= n["private_m"][1] or "driver" in n["look"]:
        out.append("finding: a tag away from its owner keeps its number longer, and only the owner or a manager looks")
    for w in ("off until a person switches it on", "cannot read the place", "without saying whose phone", "never helps to find a tag that travels with it", "only while the thing is marked as lost", "never for a person or a child", "never sends it to the police by itself"):
        if w not in n["rule"]:
            out.append(f"the finding rule says: {w}")
    if r["evidence"]["give"] != ["owner"]:
        out.append("only the owner gives an evidence pack")
    return out


def main(argv):
    r = load(SRC)
    text = ("// GENERATED by tools/protection_register.py from catalog/protection.v1.json. Do not edit by hand.\n"
            "export const GUARDING = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n")
    bad = problems(r)
    if "--check" in argv:
        now = ""
        if os.path.exists(TS):
            with open(TS, encoding="utf-8") as f:
                now = f.read()
        if now != text:
            bad.append("ts/src/guarding.generated.ts is stale: run python3 tools/protection_register.py")
    elif not bad:
        with open(TS, "w", encoding="utf-8") as f:
            f.write(text)
    print("\n".join(bad) if bad else "protection: register and TypeScript copy agree")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
