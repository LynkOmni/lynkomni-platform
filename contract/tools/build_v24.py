#!/usr/bin/env python3
"""Builds contract version 24 from version 23 (MAP UPDATE, master blueprint section 120; sections 6 and 7 trackers; 2026-12-24): the names
of places that change, a signature request that ends before it is signed, and six more kinds of tracker.

Nothing older changes (upcaster 23 to 24 only raises the version). It adds four events, all written by the cloud alone:
  PlaceNameChanged           a checked new name of a place reached its day
  PlaceNameUndone            a name that was wrong was taken back; the name before it shows again
  PlaceSucceeded             places joined, one was split, or one is gone: what it became
  SignatureRequestCancelled  a request for signatures ended before everyone signed: stopped by the sender, or the file changed or went
No event carries a place's name, a position, a person's name or anyone's words: a place is only its reference, and the map gives its name.

The six new tracking kinds are frozen below (a published version never reads a later register change).

    python3 contract/tools/build_v24.py          writes contract/event-payloads.v24.json and contract/command-policy-register.v24.json
    python3 contract/tools/build_v24.py --check  fails when either file is out of date (tests/test_contract_v24.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 24
U7 = {"$ref": "#/$defs/uuid7"}
UU = {"$ref": "#/$defs/uuid"}
PLACE = {"type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9:._-]{0,63}$", "description": "The map's own reference of a place, never its name or its position."}
# Frozen with version 24: the names' kinds of catalog/map.v1.json and the tracking kinds of catalog/tracking.v1.json on 2026-12-24.
PLACE_KINDS = ["country", "region", "town", "area", "street", "road", "station", "water", "place"]
TRACKING_KINDS = ["support_case", "safety_report", "market_order", "refund", "market_return", "market_problem"]


def ev(blueprint, note, required, props):
    return {"origins": ["server"], "since": "v24", "blueprint": blueprint, "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


MAP, SIGN = "120 MAP UPDATE", "69 SIX SERVICES UPDATE"
EVENTS = {
    "PlaceNameChanged": ev(MAP, "Cloud only: a checked new name of a place reached its day. Never the name itself: every service asks the map for it.",
                           ["change_id", "place_ref", "kind"], {"change_id": UU, "place_ref": PLACE, "kind": {"enum": PLACE_KINDS}}),
    "PlaceNameUndone": ev(MAP, "Cloud only: a name that was wrong was taken back by a person, with a reason kept in the map's own log. The name before it shows again.",
                          ["change_id", "place_ref", "kind"], {"change_id": UU, "place_ref": PLACE, "kind": {"enum": PLACE_KINDS}}),
    "PlaceSucceeded": ev(MAP, "Cloud only: places joined into one, one was split, or one is gone. The old one stays findable and points to what it became.",
                         ["place_ref", "how", "next_refs"],
                         {"place_ref": PLACE, "how": {"enum": ["merged", "split", "removed"]}, "next_refs": {"type": "array", "items": PLACE, "maxItems": 50, "uniqueItems": True}}),
    "SignatureRequestCancelled": ev(SIGN, "Cloud only: a request for signatures ended before everyone signed. The sender stopped it, or its file got a new version or was deleted; a signature "
                                    "already given stays in the file's own log.", ["request_id", "document_id", "reason"],
                                    {"request_id": U7, "document_id": U7, "reason": {"enum": ["sender", "file_changed", "file_deleted"]}}),
}


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def build():
    v = copy.deepcopy(load("event-payloads.v23.json"))
    v["$id"] = "lynkomni/event-payloads.v24"
    v["description"] = ("Contract version 24 (MAP UPDATE, master blueprint section 120): version 23, with the names of places that change, a signature request that is "
                        "cancelled, and six more tracking kinds. Upcaster 23 to 24 in contract/upcasters.v1.json only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
    enum = v["events"]["TrackingStepMarked"]["payload"]["properties"]["kind"]["enum"]
    enum += [k for k in TRACKING_KINDS if k not in enum]
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 23")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v23.json"))
    reg["$id"] = "lynkomni/command-policy-register.v24"
    reg["description"] = "Command register version 24 (MAP UPDATE): version 23's commands. The four new events are written by the cloud alone, so no device command joins."
    return {"event-payloads.v24.json": v, "command-policy-register.v24.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v24.py)")
        return 1
    print("contract v24 is current" if check else "wrote contract v24")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
