#!/usr/bin/env python3
"""Builds contract version 25 from version 24 (LOCATION, GATE, ATTACH and DRIVER UPDATES, master blueprint sections 91, 90, 94 and 95;
2026-12-24): what LynkGuard, LynkSentry, LynkMotion and LynkGate write down beyond version 24, files in conversations, a business's own
hardware, three chat cards, ten kinds of tracker and the LynkTrace rider's phone.

Nothing older changes (upcaster 24 to 25 only raises the version). The events are listed in EVENTS below, each with its own note.
  LynkGuard and LynkSentry  passes and the gate post, patrol rounds, loans, "are you safe?", calls for help, a sensor's limit
  LynkMotion                a job's steps, vehicle checks and their faults, voyages and calls in port, shared flights, the hangar
  LynkGate                  passes, passages, remote and emergency openings, tolls, permits, lanes closed, opened and turned
  Files in conversations    sent, looked at, held, let go, refused, asked for, answered, a new version, sealed
  Hardware                  a device added, changed or removed
No event carries a position, a place name, a plate, a tag, a person's name or contact, a pass's code, a file's name or anyone's words.
LynkCheck's events are not here: they come with LynkCheck's own engine, in the version after this one.
The estimate, late voyage and unknown tag signals stay in merchant/events.v1.json: the cloud alone writes them, for LynkFlow.

The lists below are frozen (a published version never reads a later register change).

    python3 contract/tools/build_v25.py          writes contract/event-payloads.v25.json and contract/command-policy-register.v25.json
    python3 contract/tools/build_v25.py --check  fails when either file is out of date (tests/test_contract_v25.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 25
U7 = {"$ref": "#/$defs/uuid7"}
UU = {"$ref": "#/$defs/uuid"}
SHA = {"$ref": "#/$defs/sha256"}
WHEN = {"$ref": "#/$defs/timestamp_utc"}
MONEY = {"$ref": "#/$defs/money"}
CURRENCY = {"$ref": "#/$defs/currency"}
COUNT = {"type": "integer", "minimum": 0}
YES = {"type": "boolean"}
CAME_IN = ["hardware", "stand_in", "by_hand", "file", "paper"]
# Frozen with version 25 from the registers of 2026-12-24 (tests/test_contract_v25.py compares them while they are the newest).
CARDS = ["alert", "product", "open_vote"]
EMULATORS = ["trace.rider"]
TRACKING_KINDS = ["shipment", "asset_trip", "rental", "theft_recovery", "sentry_incident", "trip", "voyage", "flight", "unit_service", "unit_document"]
POST_PROBLEMS = ["no_pass", "too_early", "too_late", "other_driver", "seal_differs", "theft_mode"]
SOS_SOURCES = ["phone", "tracker", "button", "basic_phone", "someone_else"]
SOS_WAYS = ["internet", "nearby", "text", "satellite"]
JOB_STATES = ["offered", "accepted", "on_the_way", "arrived", "done", "failed", "cancelled"]
CHECK_ITEMS = ["brakes", "tyres", "lights", "steering", "fluids", "mirrors", "belts", "load"]
PASS_KINDS = ["visitor", "delivery", "taxi", "staff", "resident", "season", "day", "fleet", "exempt"]
OPENED = ["pass", "account", "ticket", "paid", "exempt", "person", "remote", "emergency"]
GATE_FLAGS = ["passback", "tailgate", "cloned_tag", "tag_plate_differ", "plate_unsure", "watch_list", "overweight", "dangerous_goods", "below_zero", "no_payment", "overstay"]
URGENT = ["ambulance", "fire", "police", "fire_alarm", "evacuation"]


def ev(origins, blueprint, note, required, props):
    return {"origins": origins, "since": "v25", "blueprint": blueprint, "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


def one_of(values): return {"enum": list(values)}
def some_of(values): return {"type": "array", "items": one_of(values), "maxItems": len(values), "uniqueItems": True}


DEV, BOTH, SRV = ["device"], ["device", "server"], ["server"]
LOC, GATE, FILES, HW = "91 LOCATION UPDATE", "90 GATE UPDATE", "94 ATTACH UPDATE", "95 DRIVER UPDATE"
EVENTS = {
    # ---- LynkGuard and LynkSentry
    "VehiclePassGiven": ev(DEV, LOC, "The owner or a manager wrote which of their own vehicles may leave, and until when. The driver stays with LynkGuard.",
                           ["pass_id", "unit_id", "valid_from", "valid_until"], {"pass_id": U7, "unit_id": UU, "valid_from": WHEN, "valid_until": WHEN}),
    "VehiclePassCancelled": ev(DEV, LOC, "A vehicle's pass was taken back before it was used.", ["pass_id"], {"pass_id": UU}),
    "GatePostRecorded": ev(DEV, LOC, "The gate post let a vehicle out, held it, took it back in, or found it had left unchecked. Problems are reasons to look, never an accusation.",
                           ["entry_id", "unit_id", "what"],
                           {"entry_id": U7, "unit_id": UU, "what": one_of(["out", "in", "held", "unchecked"]), "pass_id": UU, "problems": some_of(POST_PROBLEMS)}),
    "PatrolRoundStarted": ev(DEV, LOC, "A guard began a planned round. Works with no network.", ["round_id", "plan_id"], {"round_id": U7, "plan_id": UU}),
    "PatrolRoundEnded": ev(DEV, LOC, "A round ended: how many points it has, how many were scanned, marked by hand and missed, and how many problems were written down.",
                           ["round_id", "points", "scanned", "by_hand", "missed", "problems"],
                           {"round_id": UU, "points": COUNT, "scanned": COUNT, "by_hand": COUNT, "missed": COUNT, "problems": COUNT}),
    "LoanMade": ev(DEV, LOC, "The owner or a manager lent a vehicle to one named adult for a set time. Who it is stays with LynkGuard.",
                   ["loan_id", "unit_id", "kind", "until"], {"loan_id": U7, "unit_id": UU, "kind": one_of(["rental", "shared", "work"]), "until": WHEN}),
    "LoanStepMarked": ev(DEV, LOC, "The borrower agreed, took it or gave it back, or an owner or manager ended the loan.",
                         ["loan_id", "step"], {"loan_id": UU, "step": one_of(["agreed", "taken", "given_back", "ended"])}),
    "LoanLimitPassed": ev(BOTH, LOC, "A lent vehicle went past a limit its borrower had agreed to, told once each time. Never where it was.",
                          ["loan_id", "limit"], {"loan_id": UU, "limit": one_of(["outside_hours", "left_zone", "too_fast", "late_back"])}),
    "SafeCheckAsked": ev(BOTH, LOC, "Everyone in a place was asked if they are safe: how many, never who.", ["safe_check_id", "asked"], {"safe_check_id": U7, "asked": COUNT, "incident_id": UU}),
    "SafeCheckAnswered": ev(BOTH, LOC, "Someone answered. Who answered stays with LynkSentry.", ["safe_check_id", "answer"], {"safe_check_id": UU, "answer": one_of(["safe", "need_help"])}),
    "HelpCalled": ev(BOTH, LOC, "Someone called for help. Never refused, and kept even when it comes late. Who called and where stay with LynkSentry; LynkOmni never calls a rescue service by itself.",
                     ["call_id", "source", "way"], {"call_id": U7, "source": one_of(SOS_SOURCES), "way": one_of(SOS_WAYS), "incident_id": UU, "late_s": COUNT}),
    "SensorThresholdCrossed": ev(BOTH, LOC, "A sensor went outside the limits the owner set, or came back inside them. The reading itself stays with its service.",
                                 ["subject_id", "measure", "what"],
                                 {"subject_id": UU, "measure": one_of(["temperature", "humidity", "light", "shock", "tilt", "fuel", "battery"]), "what": one_of(["above", "below", "back"])}),
    # ---- LynkMotion
    "JobStepMarked": ev(BOTH, LOC, "A dispatched job moved on. Marks made without a network count at their own time and never overwrite a decision.", ["job_id", "step"], {"job_id": UU, "step": one_of(JOB_STATES)}),
    "VehicleChecked": ev(DEV, LOC, "The walk-round before driving: how many small and unsafe faults were found. An unsafe fault keeps the vehicle in.",
                         ["check_id", "unit_id", "minor", "unsafe"], {"check_id": U7, "unit_id": UU, "minor": COUNT, "unsafe": COUNT}),
    "VehicleFaultMoved": ev(DEV, LOC, "A fault was repaired, or cleared by someone other than who repaired it.",
                            ["check_id", "item", "step"], {"check_id": UU, "item": one_of(CHECK_ITEMS), "step": one_of(["fixed", "cleared"])}),
    "VoyageStarted": ev(BOTH, LOC, "A vessel left on a planned voyage, with the deadline the cloud watches.", ["voyage_id", "vessel_id", "deadline"], {"voyage_id": U7, "vessel_id": UU, "deadline": WHEN}),
    "PortCallRecorded": ev(BOTH, LOC, "A vessel arrived in a port on its way, or left it. The port's name stays with LynkMotion.", ["voyage_id", "what"], {"voyage_id": UU, "what": one_of(["arrived", "left"])}),
    "VoyageEnded": ev(BOTH, LOC, "A voyage ended or was cancelled before it left.", ["voyage_id", "how"], {"voyage_id": UU, "how": one_of(["ended", "cancelled"])}),
    "FlightShared": ev(BOTH, LOC, "An owner shared one flight with chosen people until a set time. They see its state and a share of the way, never a position.",
                       ["share_id", "flight_id", "until"], {"share_id": U7, "flight_id": UU, "until": WHEN}),
    "FlightShareEnded": ev(BOTH, LOC, "A shared flight stopped being shared: it landed, its time ended, or the owner stopped it.",
                           ["share_id", "why"], {"share_id": UU, "why": one_of(["landed", "time", "stopped"])}),
    "InspectionSigned": ev(DEV, LOC, "The engineer signed an inspection of an aircraft or drone in the hangar. LynkMotion Air is advisory only.",
                           ["inspection_id", "craft_id"], {"inspection_id": U7, "craft_id": UU}),
    "DefectRecorded": ev(DEV, LOC, "A defect was written down. A grounding defect keeps the next flight from being started here until it is released.",
                         ["defect_id", "craft_id", "grounding"], {"defect_id": U7, "craft_id": UU, "grounding": YES}),
    "DefectReleased": ev(DEV, LOC, "The engineer released a repaired defect.", ["defect_id"], {"defect_id": UU}),
    # ---- LynkGate
    "PassIssued": ev(BOTH, GATE, "A gate pass was made. The visitor's name, plate and code stay with LynkGate.",
                     ["pass_id", "site_id", "kind", "valid_until"], {"pass_id": U7, "site_id": UU, "kind": one_of(PASS_KINDS), "valid_until": WHEN}),
    "GatePassageRecorded": ev(BOTH, GATE, "Something went through a lane: which way and what opened it. A flag is Please check, never an accusation.",
                              ["passage_id", "lane_id", "direction", "opened_by"],
                              {"passage_id": U7, "lane_id": UU, "direction": one_of(["in", "out"]), "opened_by": one_of(OPENED), "flags": some_of(GATE_FLAGS)}),
    "GateOpenedRemotely": ev(DEV, GATE, "A person in the control room opened a lane, after their own PIN and with a reason (kept as its fingerprint). Online only, never queued, never by LynkAssist or the API.",
                             ["opening_id", "lane_id", "reason_sha256"], {"opening_id": U7, "lane_id": UU, "reason_sha256": SHA, "second_person": YES}),
    "EmergencyOpenUsed": ev(BOTH, GATE, "Lanes were opened for an emergency, or the emergency was ended by the owner or a manager. No PIN is asked to open and nothing is charged.",
                            ["emergency_id", "what", "kind", "lanes"], {"emergency_id": UU, "what": one_of(["opened", "ended"]), "kind": one_of(URGENT), "lanes": COUNT}),
    "TollCharged": ev(BOTH, GATE, "A price was charged for a passage. It counts as paid only with its payment event.",
                      ["charge_id", "passage_id", "amount", "currency"], {"charge_id": U7, "passage_id": UU, "amount": MONEY, "currency": CURRENCY}),
    "PermitIssued": ev(BOTH, GATE, "A season permit was given to the next one waiting.", ["permit_id", "area_id", "valid_until"], {"permit_id": U7, "area_id": UU, "valid_until": WHEN}),
    "LaneClosed": ev(BOTH, GATE, "A lane was closed, from and until when.", ["lane_id", "valid_from"], {"lane_id": UU, "valid_from": WHEN, "valid_until": WHEN}),
    "LaneOpened": ev(BOTH, GATE, "A closed lane is open again.", ["lane_id"], {"lane_id": UU}),
    "LaneDirectionChanged": ev(BOTH, GATE, "A lane that turns now runs the other way, after it was closed, seen empty and confirmed. It is never open both ways.",
                               ["lane_id", "direction"], {"lane_id": UU, "direction": one_of(["in", "out"])}),
    # ---- files in conversations
    "AttachmentSent": ev(DEV, FILES, "A file was sent in a conversation or a case: its kind, size and fingerprint, never its name or what is in it.",
                         ["attachment_id", "group", "bytes", "sha256"], {"attachment_id": U7, "thread_id": UU, "group": one_of(["media", "records", "tools", "support"]), "bytes": COUNT, "sha256": SHA}),
    "AttachmentScanned": ev(SRV, FILES, "The file was looked at before anyone received it, and is safe.", ["attachment_id"], {"attachment_id": UU}),
    "AttachmentHeld": ev(SRV, FILES, "The file waits for a person to look at it. It is never lost.", ["attachment_id"], {"attachment_id": UU}),
    "AttachmentReleased": ev(SRV, FILES, "A person let a held file through.", ["attachment_id"], {"attachment_id": UU}),
    "AttachmentRefused": ev(SRV, FILES, "The file was not delivered, and its sender was told why.", ["attachment_id"], {"attachment_id": UU}),
    "FileRequested": ev(SRV, FILES, "Someone was asked for a file.", ["request_id"], {"request_id": U7, "thread_id": UU, "until": WHEN}),
    "FileRequestAnswered": ev(SRV, FILES, "The file that was asked for came.", ["request_id", "attachment_id"], {"request_id": UU, "attachment_id": UU}),
    "AttachmentVersioned": ev(SRV, FILES, "A newer version took the place of a file; the older one stays readable.", ["attachment_id", "version"], {"attachment_id": UU, "version": {"type": "integer", "minimum": 2}}),
    "AttachmentSealed": ev(SRV, FILES, "A file was sealed: a change to it now shows.", ["attachment_id", "sha256"], {"attachment_id": UU, "sha256": SHA}),
    # ---- the business's own hardware
    "HardwareChanged": ev(DEV, HW, "One of the business's own devices was added, moved, replaced, blocked, allowed again or removed by an owner or manager.",
                          ["hardware_id", "what"], {"hardware_id": UU, "what": one_of(["added", "moved", "replaced", "blocked", "allowed", "removed"]), "replaced_by": UU}),
}
ONLINE_ONLY = {"GateOpenedRemotely": "RequestGateOpen"}
COMMANDS = [{"name": f"Record{n}", "class": "A", "v25": True, "emits": [n], "permission": None, "channels": ["mobile", "web"], "local_only": True,
             "local_rejections": ["not_allowed_for_role"], "offline": {"allowed": True}, "cloud_may_reject": False, "cloud_outcomes": ["accepted", "accepted_flagged"],
             "ui_states": ["recorded", "pending_sync", "accepted"]} for n, e in EVENTS.items() if "device" in e["origins"] and n not in ONLINE_ONLY]
COMMANDS.append({"name": "RequestGateOpen", "class": "C", "v25": True, "emits": ["GateOpenedRemotely"], "permission": None, "channels": ["mobile", "web"], "local_only": False,
                 "pre_auth": False, "any_authenticated": True,
                 "offline": {"allowed": False, "behavior": "refused with offline_not_possible; opening a lane from afar is never queued (blueprint 90)"},
                 "cloud_may_reject": True, "cloud_outcomes": ["accepted_pending_provider", "rejected_provider_error"],
                 "local_rejections": ["offline_not_possible", "not_allowed_for_role", "pin_wrong", "session_expired", "device_locked"], "ui_states": ["sent", "confirmed", "failed"]})


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def grow(prop, more): prop["enum"] = prop["enum"] + [x for x in more if x not in prop["enum"]]


def build():
    v = copy.deepcopy(load("event-payloads.v24.json"))
    v["$id"] = "lynkomni/event-payloads.v25"
    v["description"] = ("Contract version 25 (master blueprint sections 90, 91, 94 and 95): version 24, with the events of patrols, loans, calls for help, jobs, voyages, the hangar, "
                        "gates, files in conversations and hardware, three chat cards, ten tracking kinds and one emulator id. Upcaster 24 to 25 only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
        prop = e["payload"].get("properties", {}).get("emulator")
        if isinstance(prop, dict) and "enum" in prop: grow(prop, EMULATORS)
    grow(v["events"]["TrackingStepMarked"]["payload"]["properties"]["kind"], TRACKING_KINDS)
    grow(v["events"]["ConversationCardSent"]["payload"]["properties"]["card"], CARDS)
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 24")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        if "device" in e["origins"] and name not in ONLINE_ONLY:
            e["payload"]["properties"]["came_in"] = {"enum": CAME_IN}
            e["payload"]["properties"]["intake_id"] = U7
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v24.json"))
    reg["$id"] = "lynkomni/command-policy-register.v25"
    reg["description"] = ("Command register version 25: version 24's commands plus recording what LynkGuard, LynkSentry, LynkMotion, LynkGate, conversations and hardware write "
                          "(class A), and opening a lane from afar (class C, online only, never queued).")
    names = {c["name"] for c in reg["commands"]}
    for c in COMMANDS:
        if c["name"] in names:
            raise SystemExit(f"command {c['name']} already exists")
        reg["commands"].append(copy.deepcopy(c))
    return {"event-payloads.v25.json": v, "command-policy-register.v25.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v25.py)")
        return 1
    print("contract v25 is current" if check else "wrote contract v25")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
