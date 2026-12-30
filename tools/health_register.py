#!/usr/bin/env python3
"""LynkMedix's register (MED, owner 24 December 2026): checks catalog/health.v1.json and writes it into ts/src/health.generated.ts.

    python3 tools/health_register.py            writes the TypeScript copy
    python3 tools/health_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
SRC = os.path.join(ROOT, "catalog", "health.v1.json")
TS = os.path.join(ROOT, "ts", "src", "health.generated.ts")
TS_SPEECH = os.path.join(ROOT, "ts", "src", "speech.generated.ts")
TS_CLOUD = os.path.join(ROOT, "ts", "src", "healthcloud.generated.ts")
DECIDES = {"prescribe", "order", "settle", "answer"}


def load(path=SRC):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _floats(x, at=""):
    if isinstance(x, float):
        yield at
    for k, v in (x.items() if isinstance(x, dict) else enumerate(x) if isinstance(x, list) else ()):
        yield from _floats(v, f"{at}/{k}")


def problems(r):
    out = [f"{p}: whole numbers only" for p in _floats(r)]
    roles = r["roles"]
    for act, who in r["can"].items():
        if not who or not set(who) <= set(roles):
            out.append(f"can {act}: real roles only")
    for act in DECIDES:
        if not set(r["can"][act]) <= {"doctor", "clinical_lead"}:
            out.append(f"can {act}: only a clinician decides")
    for role in ("reception", "pharmacist", "laboratory", "billing", "community", "nurse", "owner", "privacy"):
        if "locked" in roles[role]:
            out.append(f"{role} never sees the extra-locked parts by role alone")
    if {"notes", "tests", "medicines", "allergies"} & set(roles["reception"] + roles["billing"] + roles["owner"] + roles["privacy"]):
        out.append("reception, billing, the owner and the privacy lead never see care details")
    c = r["cover"]
    if set(c["moves"]) != set(c["states"]) or any(set(v) - set(c["states"]) for v in c["moves"].values()):
        out.append("cover: every state has its moves")
    if not {"asked", "part_approved", "approved", "refused", "paid"} <= set(c["only_insurer"]):
        out.append("cover: LynkMedix is only the middle link; the insurer alone decides and pays")
    if c["emergency_never_waits"] is not True or "notes" not in c["never_for_the_insurer"]:
        out.append("cover: emergency care never waits and the insurer never sees the record")
    t = r["tiers"]
    for fam in ("care", "cover", "supply"):
        n = [t[fam][k] for k in ("free", "plus", "pro", "max")]
        if n != sorted(set(n)):
            out.append(f"tiers {fam}: each tier holds more than the one before")
    if t["cents"] != {"free": 0, "plus": 1900, "pro": 5900, "max": 14900}:
        out.append("tiers: the prices the owner approved")
    if r["counts"]["smallest_group"] < 5 or r["chase"]["again_minutes"] > 5 or r["chase"]["first_call_minutes"] != 0:
        out.append("groups below five are hidden and a critical result is called at once and again within five minutes")
    ph = r["pharmacy"]
    if not {"dispense", "count", "write_off"} <= set(ph["two_people_for"]) or ph["door_needs_a_yes"] is not True or not {"item", "how", "reason"} <= set(ph["message_never_says"]):
        out.append("pharmacy: two people for a controlled medicine, a yes before the door, and no message says what the medicine is")
    lb = r["laboratory"]
    if not all(lb[k] is True for k in ("control_before_a_result", "never_guess_a_sample", "correction_needs_a_reason")) or not {"patient", "test"} <= set(lb["parcel_never_says"]):
        out.append("laboratory: a control before a result, never a guessed sample, a reason for every correction, and no parcel says whose or what")
    if not all(r["ward"][k] is True for k in ("wristband_before_a_dose", "shift_ends_when_taken_over", "doctor_before_leaving")):
        out.append("ward: the wristband before a dose, a shift that ends when it is taken over, and a doctor before anybody leaves")
    if not all(r["homes"][k] is True for k in ("every_sign_is_asked", "danger_needs_an_answer", "position_is_never_kept")):
        out.append("homes: every sign is asked, danger needs an answer, and a position is never kept")
    if not all(r["check_in"][k] is True for k in ("never_says_who_is_known", "never_shows_a_name", "never_gives_a_colour")) or r["roles"]["kiosk"]:
        out.append("check_in: the screen never says who is known, never shows a name, never gives a colour, and the kiosk sees nothing")
    bo = r["board"]
    if not all(bo[k] is True for k in ("never_shows_a_name", "never_says_why", "never_calls_somebody_in_danger", "nobody_is_dropped")) or not 1 <= bo["voices"] <= 2:
        out.append("board: numbers only, never a name or a reason, staff go to somebody in danger, nobody is dropped, and at most two languages are read")
    ch = r["chart"]
    if not all(ch[x] is True for x in ("details_never_in_the_record", "sick_note_never_says_why", "a_yes_can_be_taken_back")) or any(set(x) != {"id", "unit", "places"} for x in ch["signs"]):
        out.append("chart: details stay beside the record, a sick note never says why, a yes can be taken back, and no limit of a sign is written here")
    if ch["bills"]["paid_only_by_the_partner"] is not True or not {"what", "patient", "reason"} <= set(ch["bills"]["link_never_says"]):
        out.append("bills: only the payment partner says paid, and a pay link never says for whom or for what")
    sd = r["supply_desk"]
    if not all(sd[x] is True for x in ("licence_stops", "a_flag_is_a_question", "ends_first_leaves_first", "every_batch_read", "two_people_for_controlled", "courier_never_told_what", "less_says_why", "recall_open_until_all_answer")):
        out.append("supply_desk: an ended licence stops, every batch is read, two people pack a controlled medicine, and a recall stays open until every place has answered")
    cd = r["cover_desk"]
    if not all(cd[x] is True for x in ("flagged_never_by_rule", "a_no_needs_a_person", "appeal_by_another", "two_people_to_pay", "paid_only_by_the_partner", "never_holds_money", "terms_and_money_before_a_card")):
        out.append("cover_desk: a person says no, another one hears the appeal, two people pay, only the partner says paid, and no card before terms and money")
    if not {"diagnose", "prescribe", "sign", "decide_claim"} <= set(r["assist"]["never"]):
        out.append("LynkAssist never diagnoses, prescribes, signs or decides a claim")
    from core import connections  # the services a journey may name are the real ones
    from services import billing
    real = set(billing.SERVICES) | set(connections.PLATFORM)
    for j, steps in r["journeys"].items():
        for s in steps:
            if s["person"] not in roles or (s["with"] is not None and s["with"] not in real):
                out.append(f"journey {j}: step {s['step']} names a real service and a real role")
            if s["with"] == "lynkbet":
                out.append(f"journey {j}: LynkBet is never connected to health")
        if len({s["step"] for s in steps}) != len(steps):
            out.append(f"journey {j}: each step once")
    if len(r["journeys"]) != 12:
        out.append("journeys: the twelve the owner approved")
    if set(r["journey_may_carry"]) & set(r["private_words"]["fields"]):
        out.append("journeys: nothing private may cross to another service")
    if r["listening"]["hours"] > 24:
        out.append("listening: a recording is never kept longer than a day")
    for part, who in r["assist"]["may_read"].items():
        if not who or not set(who) <= set(roles):
            out.append(f"assist {part}: real roles only")
    if not {"medicine_list", "critical_limits", "danger_signs", "vaccine_dates"} <= set(r["handed_in"]):
        out.append("clinical numbers and lists are handed in, never written here")
    return out


def main(argv):
    r = load()
    bad = problems(r)
    from core import health_rules as HR
    keep = {**{k: v for k, v in r.items() if k not in ("agreed", "rule")}, "law": list(HR.ALLOW)}
    text = ("// GENERATED by tools/health_register.py from catalog/health.v1.json. Do not edit by hand.\n"
            f"export const HEALTH_REG = {json.dumps(keep, ensure_ascii=False, separators=(',', ':'))} as const;\n")
    with open(os.path.join(ROOT, "catalog", "speech.v1.json"), encoding="utf-8") as f:
        sp = json.load(f)
    speech = ("// GENERATED by tools/health_register.py from catalog/speech.v1.json. Do not edit by hand.\n"
              f"export const SPEECH_LANGUAGES: Readonly<Record<string, {{ state: \"practice\" | \"open\" | \"closed\"; watch: readonly string[] }}>> = {json.dumps(sp['languages'], ensure_ascii=False, separators=(',', ':'))};\n")
    from core import health_cloud as HC
    bad += [f"cloud: {x}" for x in HC.problems()]
    cloud = ("// GENERATED by tools/health_register.py from catalog/health-cloud.v1.json. Do not edit by hand.\n"
             f"export const HEALTH_CLOUD = {json.dumps(HC.ENTRY, separators=(',', ':'))} as const;\n")
    if "--check" in argv:
        if not os.path.exists(TS_CLOUD) or open(TS_CLOUD, encoding="utf-8").read() != cloud:
            bad.append("ts/src/healthcloud.generated.ts is stale: run python3 tools/health_register.py")
        if not os.path.exists(TS_SPEECH) or open(TS_SPEECH, encoding="utf-8").read() != speech:
            bad.append("ts/src/speech.generated.ts is stale: run python3 tools/health_register.py")
        now = open(TS, encoding="utf-8").read() if os.path.exists(TS) else ""
        if now != text:
            bad.append("ts/src/health.generated.ts is stale: run python3 tools/health_register.py")
    elif not bad:
        for path, x in ((TS, text), (TS_CLOUD, cloud), (TS_SPEECH, speech)):
            with open(path, "w", encoding="utf-8") as f:
                f.write(x)
    for b in bad:
        print("health register:", b)
    if not bad:
        print("health register: ok")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
