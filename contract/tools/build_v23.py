#!/usr/bin/env python3
"""Builds contract version 23 from version 22 (LOCATION UPDATE, master blueprint section 91, build section 7B, 2026-12-22): the events of
the ten 7B links of catalog/connections.v1.json, and the Emulator Panel learns the rest of the 7B emulators.

Nothing older changes (upcaster 22 to 23 only raises the version). It adds fourteen events:
  UnitAdded            device          a vehicle, vessel, aircraft, drone or other owned thing joined LynkMotion, by its id and kind
  TripStarted          device, server  a trip began; worked out from positions, never sent as one
  TripEnded            device, server  a trip ended, with its metres and seconds
  ExpenseClaimDrafted  device          a driver claimed business trips once, as a draft for LynkAcc to price by the organisation's policy
  FieldTaskDone        device          a field job ended at the customer's place: done or failed, and which proof was given
  RouteDeviated        device, server  a unit left its planned way or came back to it
  ManOverboard         device          one press on board; raised with no network on the vessel and sent when there is one
  AnchorDragged        device          the anchor or mooring watch's alarm: outside the circle, or no position to watch with
  FlightPlanFiled      device, server  a flight plan with its deadline was written in LynkMotion (never filed with an authority)
  FlightOverdue        server          the cloud saw a deadline pass; each step is told once
  TamperDetected       device, server  the tracker was opened, lost power, a seal broke or its positions stopped making sense
  TheftModeOn          device, server  the owner or a manager switched theft mode on or off
  ImmobiliseRequested  device          the owner asked for a safe stop, or the second person agreed; online only, never queued
  ImmobiliseAnswered   server          what became of a safe stop: sent, confirmed or failed by the fitting's own word, or dropped
No event carries a position, a place name, a plate, a person's name or contact, or anyone's words (a reason is only its sha256).
ImmobiliseAnswered is not among the links' planned events: it is here because a request with no answer could never be shown truthfully.

The eleven new emulator ids are frozen below (a published version never reads a later register change).

    python3 contract/tools/build_v23.py          writes contract/event-payloads.v23.json and contract/command-policy-register.v23.json
    python3 contract/tools/build_v23.py --check  fails when either file is out of date (tests/test_contract_v23.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 23
U7 = {"$ref": "#/$defs/uuid7"}
UU = {"$ref": "#/$defs/uuid"}
SHA = {"$ref": "#/$defs/sha256"}
WHEN = {"$ref": "#/$defs/timestamp_utc"}
COUNT = {"type": "integer", "minimum": 0}
CAME_IN = ["hardware", "stand_in", "by_hand", "file", "paper"]
# Frozen with version 23: the kinds of catalog/location.v1.json and the 7B emulators of catalog/emulators.v1.json on 2026-12-22.
KINDS = ["vehicle", "rail", "equipment", "vessel", "aircraft", "drone", "animal", "thing"]
EMULATORS = ["motion.map", "motion.tracker_phone", "motion.dispatch_desk", "motion.bridge", "motion.crew_phone", "motion.shore_office",
             "motion.cockpit", "motion.flight_ops", "motion.drone_pilot", "motion.hangar", "sentry.control_room"]
MAX_TRIPS = 500


def ev(origins, note, required, props):
    return {"origins": origins, "since": "v23", "blueprint": "91 LOCATION UPDATE", "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


DEV, BOTH, SRV = ["device"], ["device", "server"], ["server"]
EVENTS = {
    "UnitAdded": ev(DEV, "An owned vehicle, vessel, aircraft, drone or thing joined LynkMotion. Its name, plate or registration stays with LynkMotion and is never in an event. "
                    "A person is never a unit: a worker's consent and shift are not events.",
                    ["unit_id", "kind"], {"unit_id": UU, "kind": {"enum": KINDS}}),
    "TripStarted": ev(BOTH, "A trip began, worked out from positions on the device or in the cloud and never sent as a position.",
                      ["trip_id", "unit_id"], {"trip_id": U7, "unit_id": UU}),
    "TripEnded": ev(BOTH, "A trip ended, with its whole metres and seconds. Late positions may end the same trip again with other figures: the newest stands.",
                    ["trip_id", "unit_id", "distance_m", "duration_s"], {"trip_id": U7, "unit_id": UU, "distance_m": COUNT, "duration_s": COUNT}),
    "ExpenseClaimDrafted": ev(DEV, "A driver claimed their own business trips, each once. A draft: LynkAcc prices it by the organisation's own policy and a second person approves it there.",
                              ["claim_id", "trip_ids", "distance_m"],
                              {"claim_id": U7, "trip_ids": {"type": "array", "items": U7, "minItems": 1, "maxItems": MAX_TRIPS, "uniqueItems": True}, "distance_m": COUNT}),
    "FieldTaskDone": ev(DEV, "A field job at a customer's place ended: done or failed, and which proof was given. The customer is named only by their LynkCRM record id.",
                        ["job_id", "outcome"],
                        {"job_id": U7, "customer_id": UU, "outcome": {"enum": ["done", "failed"]}, "proof": {"enum": ["code", "photo", "signature", "note"]},
                         "fail_reason": {"enum": ["nobody_there", "refused", "address_problem", "damaged", "unit_problem", "unsafe_place"]}}),
    "RouteDeviated": ev(BOTH, "A unit left its planned way, or came back to it. Counted only when two good positions in a row agree; never an accusation.",
                        ["plan_id", "subject_id", "what"], {"plan_id": U7, "subject_id": UU, "what": {"enum": ["left", "back"]}}),
    "ManOverboard": ev(DEV, "One press on board, never refused. It sounds on the vessel with no network and is sent when there is one. spot_marked says whether the vessel "
                       "had a recent position to mark the spot; the spot itself is never in an event. LynkOmni never calls a rescue service by itself.",
                       ["incident_id", "vessel_id", "spot_marked"], {"incident_id": U7, "vessel_id": UU, "spot_marked": {"type": "boolean"}}),
    "AnchorDragged": ev(DEV, "The anchor or mooring watch's alarm: two good positions in a row outside the circle, or no good position for five minutes (the watch cannot see).",
                        ["watch_id", "vessel_id", "watch", "what"], {"watch_id": U7, "vessel_id": UU, "watch": {"enum": ["anchor", "mooring"]}, "what": {"enum": ["outside", "blind"]}}),
    "FlightPlanFiled": ev(BOTH, "A flight plan with its arrival deadline was written in LynkMotion, so the cloud can watch it. It is never filed with an authority, and LynkMotion Air "
                          "is advisory only.", ["flight_id", "craft_id", "kind", "deadline"],
                          {"flight_id": U7, "craft_id": UU, "kind": {"enum": ["aircraft", "drone"]}, "deadline": WHEN}),
    "FlightOverdue": ev(SRV, "The cloud saw a flight's deadline pass with no landing (cloud only, so it is raised even when the aircraft is silent). Each step is told once; the last "
                        "one tells people to call a rescue service themselves.", ["flight_id", "step", "late_s"],
                        {"flight_id": U7, "step": {"enum": ["ops", "contacts", "call_rescue"]}, "late_s": COUNT}),
    "TamperDetected": ev(BOTH, "The tracker was opened or taken off, lost the vehicle's power, a seal broke, or its positions stopped making sense. A signal, never an accusation.",
                         ["subject_id", "signal"], {"subject_id": UU, "signal": {"enum": ["tamper", "power_cut", "seal_broken", "jamming"]}}),
    "TheftModeOn": ev(BOTH, "The owner or a manager switched theft mode on or off for one unit. Switching it off ends every recovery link. LynkOmni never contacts the police by itself.",
                      ["subject_id", "on"], {"subject_id": UU, "on": {"type": "boolean"}}),
    "ImmobiliseRequested": ev(DEV, "A safe stop was asked for by the owner, or agreed by the second person, each after their own PIN. Online only: it is never queued, never sent by "
                              "voice, through the API or by LynkAssist. The reason is only its fingerprint.",
                              ["stop_id", "subject_id", "step", "reason_sha256"], {"stop_id": U7, "subject_id": UU, "step": {"enum": ["asked", "agreed"]}, "reason_sha256": SHA}),
    "ImmobiliseAnswered": ev(SRV, "What became of a safe stop (cloud only): sent to the certified fitting, confirmed or failed by the fitting's own answer, or dropped because the unit "
                             "moved, went offline or the second person did not agree in time. Nothing shows as stopped before confirmed.",
                             ["stop_id", "result"], {"stop_id": U7, "result": {"enum": ["sent", "confirmed", "failed", "dropped"]}}),
}
ONLINE_ONLY = ["ImmobiliseRequested"]
DEVICE_NEW = [n for n, e in EVENTS.items() if "device" in e["origins"] and n not in ONLINE_ONLY]
COMMANDS = [{"name": f"Record{n}", "class": "A", "v23": True, "emits": [n], "permission": None, "channels": ["mobile", "web"], "local_only": True,
             "local_rejections": ["not_allowed_for_role"], "offline": {"allowed": True}, "cloud_may_reject": False, "cloud_outcomes": ["accepted", "accepted_flagged"],
             "ui_states": ["recorded", "pending_sync", "accepted"]} for n in DEVICE_NEW]
COMMANDS.append({"name": "RequestSafeStop", "class": "C", "v23": True, "emits": ["ImmobiliseRequested"], "permission": None, "channels": ["mobile", "web"], "local_only": False,
                 "pre_auth": False, "any_authenticated": True,
                 "offline": {"allowed": False, "behavior": "refused with offline_not_possible; a safe stop is never queued (blueprint 49 and 91)"},
                 "cloud_may_reject": True, "cloud_outcomes": ["accepted_pending_provider", "rejected_provider_error"],
                 "local_rejections": ["offline_not_possible", "not_allowed_for_role", "pin_wrong", "session_expired", "device_locked"], "ui_states": ["sent", "confirmed", "failed"]})


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def build():
    v = copy.deepcopy(load("event-payloads.v22.json"))
    v["$id"] = "lynkomni/event-payloads.v23"
    v["description"] = ("Contract version 23 (LOCATION UPDATE, master blueprint section 91, build section 7B): version 22, with the events of the 7B links and the "
                        "Emulator Panel's events naming the rest of the 7B emulators. Upcaster 22 to 23 in contract/upcasters.v1.json only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
        prop = e["payload"].get("properties", {}).get("emulator")
        if isinstance(prop, dict) and "enum" in prop:
            prop["enum"] = prop["enum"] + [i for i in EMULATORS if i not in prop["enum"]]
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 22")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        if "device" in e["origins"] and name not in ONLINE_ONLY:
            e["payload"]["properties"]["came_in"] = {"enum": CAME_IN}
            e["payload"]["properties"]["intake_id"] = U7
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v22.json"))
    reg["$id"] = "lynkomni/command-policy-register.v23"
    reg["description"] = ("Command register version 23 (LOCATION UPDATE, build section 7B): version 22's commands plus recording units, trips, claims, field jobs, "
                          "deviations, man overboard, the anchor watch, flight plans, tamper signals and theft mode (class A), and the safe stop request (class C, "
                          "online only, never queued).")
    names = {c["name"] for c in reg["commands"]}
    for c in COMMANDS:
        if c["name"] in names:
            raise SystemExit(f"command {c['name']} already exists")
        reg["commands"].append(copy.deepcopy(c))
    return {"event-payloads.v23.json": v, "command-policy-register.v23.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v23.py)")
        return 1
    print("contract v23 is current" if check else "wrote contract v23")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
