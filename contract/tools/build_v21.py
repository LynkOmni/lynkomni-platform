#!/usr/bin/env python3
"""Builds contract version 21 from version 20 (DRIVER UPDATE part C, master blueprint section 95, 2026-11-28): every record says how it
came in (D59), and the events of the ladder's last two steps (D18 to D22).

Version 21 adds to every event a device may write two optional fields: came_in (hardware, stand_in, by_hand, file or paper) and intake_id
(the file, photo or paper form it came from, only with file or paper). An event without came_in was written before version 21 and is
never rewritten (upcaster 20 to 21 only raises the version). It adds six events:
  HardwareEntryTyped       device  a value typed by hand because the hardware and its stand-in were down, with a reason (never a value)
  HardwareEntryChecked     device  a second person checked a typed entry that touches money or stock (never the person who typed it)
  HardwareIntakeSent       device  a file, photo or paper form sent instead, by its fingerprint and type from its bytes (never its name or content)
  HardwareIntakeChecked    server  its check report: how many rows, how many errors, whether a second person must check
  HardwareIntakeJoined     server  its rows joined as the same events the hardware writes, marked file or paper; a second person checked money and stock
  HardwareMemoryRead       server  records a device kept while cut off, joined once by device and sequence number (D22)
No event carries a value typed, a file's name or content, a person's name, or a photo.

    python3 contract/tools/build_v21.py          writes contract/event-payloads.v21.json and contract/command-policy-register.v21.json
    python3 contract/tools/build_v21.py --check  fails when either file is out of date (tests/test_contract_v21.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 21
U7 = {"$ref": "#/$defs/uuid7"}
UU = {"$ref": "#/$defs/uuid"}
SHA = {"$ref": "#/$defs/sha256"}
COUNT = {"type": "integer", "minimum": 0}
# Frozen with version 21 (a published version never reads a later register change): the five ways in, the hardware kinds and the
# file types of catalog/drivers.v1.json on 2026-11-28.
CAME_IN = ["hardware", "stand_in", "by_hand", "file", "paper"]
REASONS = ["hardware_down", "no_stand_in", "hardware_wrong", "other"]
TYPES = ["csv", "json", "png", "jpeg", "webp", "pdf", "mp4"]
FORMS = ["attendance_sheet", "stock_count_sheet", "meter_readings", "gate_log", "visitor_log"]


def kinds():
    with open(os.path.join(os.path.dirname(ROOT), "catalog", "drivers.v1.json"), encoding="utf-8") as f:
        return [k["id"] for k in json.load(f)["kinds"]]


KINDS = kinds()[:45]           # the 45 kinds of 2026-11-28; a later kind joins a later version


def ev(origins, note, required, props):
    return {"origins": origins, "since": "v21", "blueprint": "95 DRIVER UPDATE", "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


DEV, SRV = ["device", "server"], ["server"]
EVENTS = {
    "HardwareEntryTyped": ev(DEV, "D18 step 5: a value typed by hand because the hardware and its stand-in were down, with a reason. The value itself is in the record it "
                             "belongs to (marked came_in by_hand), never here. A door, gate or turnstile opened by hand carries the manager's or owner's role (D24).",
                             ["entry_id", "kind", "reason"], {"entry_id": U7, "kind": {"enum": KINDS}, "reason": {"enum": REASONS}, "record_id": UU,
                                                              "pin_role": {"enum": ["owner", "manager"]}, "needs_second": {"type": "boolean"}}),
    "HardwareEntryChecked": ev(DEV, "A second person checked a typed entry that touches money or stock; never the person who typed it (the cloud flags the same actor).",
                               ["entry_id", "result"], {"entry_id": U7, "result": {"enum": ["confirmed", "returned"]}}),
    "HardwareIntakeSent": ev(DEV, "D19 to D21: a file, photo or paper form sent instead of the hardware, by its fingerprint and the type read from its bytes; never its name or "
                             "content. Offline it waits sealed and shows queued.", ["intake_id", "kind", "came_in", "sha256", "file_type", "rows"],
                             {"intake_id": U7, "kind": {"enum": KINDS}, "came_in": {"enum": ["file", "paper"]}, "sha256": SHA, "file_type": {"enum": TYPES},
                              "form": {"enum": FORMS}, "rows": COUNT, "document_id": U7}),
    "HardwareIntakeChecked": ev(SRV, "The check report of an intake (D20): rows read, errors found and whether a second person must check money and stock. Nothing joins while errors > 0.",
                                ["intake_id", "rows", "errors", "needs_second"], {"intake_id": U7, "rows": COUNT, "errors": COUNT, "needs_second": {"type": "boolean"}}),
    "HardwareIntakeJoined": ev(SRV, "An intake's accepted rows joined as the same events the hardware writes, marked came_in file or paper with this intake_id; a record already "
                               "in the log by device and sequence number joins once (D22).", ["intake_id", "joined", "duplicates"],
                               {"intake_id": U7, "joined": COUNT, "duplicates": COUNT, "checked_by_second": {"type": "boolean"}}),
    "HardwareMemoryRead": ev(SRV, "D22: records a fingerprint clock, tracker or recorder kept while cut off, read when it came back and joined once by device and sequence number.",
                             ["device_id", "kind", "joined", "duplicates"], {"device_id": UU, "kind": {"enum": KINDS}, "joined": COUNT, "duplicates": COUNT,
                                                                             "first_seq": COUNT, "last_seq": COUNT}),
}
DEVICE_NEW = [n for n, e in EVENTS.items() if "device" in e["origins"]]
COMMANDS = [{"name": f"Record{n}", "class": "A", "v21": True, "emits": [n], "permission": None, "channels": ["mobile", "web"], "local_only": True,
             "local_rejections": ["not_allowed_for_role"], "offline": {"allowed": True}, "cloud_may_reject": False, "cloud_outcomes": ["accepted", "accepted_flagged"],
             "ui_states": ["recorded", "pending_sync", "accepted"]} for n in DEVICE_NEW]


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def build():
    v = copy.deepcopy(load("event-payloads.v20.json"))
    v["$id"] = "lynkomni/event-payloads.v21"
    v["description"] = ("Contract version 21 (DRIVER UPDATE part C, master blueprint section 95): version 20, with came_in and intake_id on every event a device "
                        "may write (D59) and the events of typing by hand, files, photos and paper forms, and device memory (D18 to D22). Upcaster 20 to 21 in "
                        "contract/upcasters.v1.json only raises the version; an older event has no came_in and is never rewritten.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
        if "device" in e["origins"]:
            props = e["payload"].setdefault("properties", {})
            props["came_in"] = {"enum": CAME_IN}
            props["intake_id"] = U7
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 20")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        if "device" in e["origins"]:
            e["payload"]["properties"]["came_in"] = {"enum": CAME_IN}
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v20.json"))
    reg["$id"] = "lynkomni/command-policy-register.v21"
    reg["description"] = ("Command register version 21 (DRIVER UPDATE part C): version 20's commands plus typing by hand, its second check and sending a file, photo "
                          "or paper form instead (class A: recorded on the device, offline too, accepted by the cloud).")
    names = {c["name"] for c in reg["commands"]}
    for c in COMMANDS:
        if c["name"] in names:
            raise SystemExit(f"command {c['name']} already exists")
        reg["commands"].append(copy.deepcopy(c))
    return {"event-payloads.v21.json": v, "command-policy-register.v21.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v21.py)")
        return 1
    print("contract v21 is current" if check else "wrote contract v21")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
