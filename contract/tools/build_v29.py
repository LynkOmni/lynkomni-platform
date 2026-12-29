#!/usr/bin/env python3
"""Builds contract version 29 from version 28 (SUPPORT, CCTV AND GATE and PAY A PROVIDER, master blueprint sections 124, 89 and 85; 2026-12-26).

Nothing older changes: one new event, and three lists grow.
  LynkSupport    a ticket of a business's own help desk moved: its number and the step, never who and never a word of it
  LynkCCTV       three more kinds of alarm (what the owner wrote, a place not opened, a place not closed) and the tracker of a person's request about video
  LynkGate       the control room's emulator
  LynkEssential  the tracker of a purchase from a provider
More events join here until this version is on main: LynkMedix, LynkChat for people and LynkLayout have asked for theirs.

The lists below are frozen (a published version never reads a later register change).

    python3 contract/tools/build_v29.py          writes contract/event-payloads.v29.json and contract/command-policy-register.v29.json
    python3 contract/tools/build_v29.py --check  fails when either file is out of date (tests/test_contract_v29.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 29
EMULATORS = ["gate.control_room"]
TRACKING_KINDS = ["essential_purchase", "camera_request"]
ALARMS = ["own", "not_opened", "not_closed"]
TICKET = {"type": "string", "pattern": "^LOCASE-[0-9]{4}-[0-9]{4}-[0-9]{4}$", "description": "The ticket's public number."}
TICKET_STEPS = ["opened", "answered", "waiting_for_customer", "passed", "solved", "reopened", "closed", "rated"]


def ev(origins, blueprint, note, required, props):
    return {"origins": origins, "since": "v29", "blueprint": blueprint, "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


def one_of(values): return {"enum": list(values)}


SRV, DEV = ["server"], ["device", "server"]
EVENTS = {
    "OwnTicketMoved": ev(SRV, "124 SUPPORT", "A ticket of a business's own help desk moved. Never who, never a word of it.",
        ["ticket", "step"], {"ticket": TICKET, "step": one_of(TICKET_STEPS)}),
}


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def grow(prop, more): prop["enum"] = prop["enum"] + [x for x in more if x not in prop["enum"]]


def build():
    v = copy.deepcopy(load("event-payloads.v28.json"))
    v["$id"] = "lynkomni/event-payloads.v29"
    v["description"] = ("Contract version 29 (master blueprint sections 85, 89 and 124): version 28, with a business's own help desk, three more kinds of camera alarm, "
                        "one emulator id and two tracking kinds. Upcaster 28 to 29 only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
        prop = e["payload"].get("properties", {}).get("emulator")
        if isinstance(prop, dict) and "enum" in prop: grow(prop, EMULATORS)
    grow(v["events"]["TrackingStepMarked"]["payload"]["properties"]["kind"], TRACKING_KINDS)
    grow(v["events"]["CameraAlarmRaised"]["payload"]["properties"]["kind"], ALARMS)
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 28")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        if "device" in e["origins"]:                                     # how it came in, as every event a device may write (version 21)
            e["payload"]["properties"].update(copy.deepcopy({k: v["events"]["BookingCheckedIn"]["payload"]["properties"][k] for k in ("came_in", "intake_id")}))
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v28.json"))
    reg["$id"] = "lynkomni/command-policy-register.v29"
    reg["description"] = "Command register version 29: the commands of version 28; no new one."
    like = next(c for c in reg["commands"] if c["name"] == "RecordHardwareChanged")
    for name, e in EVENTS.items():
        if "device" in e["origins"]:
            c = {k: x for k, x in copy.deepcopy(like).items() if k != "v25"}
            reg["commands"].append({"name": f"Record{name}", "class": c["class"], "v29": True, **{k: x for k, x in c.items() if k not in ("name", "class", "emits")}, "emits": [name]})
    return {"event-payloads.v29.json": v, "command-policy-register.v29.json": reg}


def main(check=False):
    stale = []
    for name, data in build().items():
        text = json.dumps(data, indent=1, ensure_ascii=False) + "\n"
        path = os.path.join(ROOT, name)
        if check:
            if not os.path.isfile(path) or open(path, encoding="utf-8").read() != text:
                stale.append(name)
        else:
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
    if stale:
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v29.py)")
        return 1
    print("contract v29 is current" if check else "wrote contract v29")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
