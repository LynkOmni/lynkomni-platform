#!/usr/bin/env python3
"""Builds contract version 22 from version 21 (PROFILE AND BRAND UPDATE, master blueprint section 106, 2026-12-01): a business's
pictures and brand colours.

Nothing older changes (upcaster 21 to 22 only raises the version). It adds seven events:
  PictureAdded         device  a logo, cover photo or product photo was added, by its id, kind and fingerprint (never its bytes)
  PictureChecked       server  the safety scan's answer: shown, held for a person, or refused
  PictureRemoved       device  a picture was removed and deleted
  PicturesReordered    device  a product's photos in a new order; the first is the cover
  PictureDescribed     device  a person confirmed a photo's description for screen readers (only its fingerprint, never the words)
  BrandColoursSet      device  the business's main and optional second colour, and whether the palette moved them so text stays readable
  BrandLookReset       device  back to the neutral LynkOmni theme
No event carries a picture, a description's words or a person's name; a person's own picture is on their identity stream
(identity/events.v1.json ProfilePictureChanged and ProfilePictureRemoved).

    python3 contract/tools/build_v22.py          writes contract/event-payloads.v22.json and contract/command-policy-register.v22.json
    python3 contract/tools/build_v22.py --check  fails when either file is out of date (tests/test_contract_v22.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 22
U7 = {"$ref": "#/$defs/uuid7"}
UU = {"$ref": "#/$defs/uuid"}
SHA = {"$ref": "#/$defs/sha256"}
COUNT = {"type": "integer", "minimum": 0}
HEX = {"type": "string", "pattern": "^#[0-9A-F]{6}$"}
# Frozen with version 22 (a published version never reads a later register change): the business picture kinds of
# catalog/branding.v1.json on 2026-12-01 and the most photos an item may have.
KINDS = ["logo", "cover", "product_photo"]
MAX_PHOTOS = 10
CAME_IN = ["hardware", "stand_in", "by_hand", "file", "paper"]


def ev(origins, note, required, props):
    return {"origins": origins, "since": "v22", "blueprint": "106 PROFILE AND BRAND UPDATE", "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


DEV, SRV = ["device", "server"], ["server"]
EVENTS = {
    "PictureAdded": ev(DEV, "A logo, cover photo or product photo was added (offline it waits queued). The bytes are kept by the picture store, cleaned of location "
                       "and camera data; the event has only the id, the kind, the fingerprint of the cleaned picture, the item and its place in the order.",
                       ["picture_id", "kind", "sha256"], {"picture_id": U7, "kind": {"enum": KINDS}, "sha256": SHA, "for_id": UU,
                                                          "order_index": {"type": "integer", "minimum": 0, "maximum": MAX_PHOTOS - 1}}),
    "PictureChecked": ev(SRV, "The picture safety scan's answer (ledger picture_safety): shown, held until a person looks, or refused and deleted. Nothing shows before shown.",
                         ["picture_id", "result"], {"picture_id": U7, "result": {"enum": ["shown", "held", "refused"]}}),
    "PictureRemoved": ev(DEV, "A picture was removed; every size is deleted.", ["picture_id"], {"picture_id": U7}),
    "PicturesReordered": ev(DEV, "An item's photos in a new order; the first is the cover.", ["for_id", "order"],
                            {"for_id": UU, "order": {"type": "array", "items": U7, "minItems": 1, "maxItems": MAX_PHOTOS, "uniqueItems": True}}),
    "PictureDescribed": ev(DEV, "A person confirmed a photo's description for screen readers (LynkAssist may only suggest one). Only its fingerprint, never the words.",
                           ["picture_id", "sha256"], {"picture_id": U7, "sha256": SHA}),
    "BrandColoursSet": ev(DEV, "The business's main and optional second colour (upper-case #RRGGBB). adjusted says the palette moved them so every text stays readable "
                          "(WCAG 2.2 AA); near_lynkomni is a signal for the impersonation review, never a block by itself.",
                          ["main", "adjusted"], {"main": HEX, "second": HEX, "adjusted": {"type": "boolean"}, "near_lynkomni": {"type": "boolean"}}),
    "BrandLookReset": ev(DEV, "Back to the neutral LynkOmni theme; pictures stay until removed one by one.", [], {}),
}
DEVICE_NEW = [n for n, e in EVENTS.items() if "device" in e["origins"]]
COMMANDS = [{"name": f"Record{n}", "class": "A", "v22": True, "emits": [n], "permission": None, "channels": ["mobile", "web"], "local_only": True,
             "local_rejections": ["not_allowed_for_role"], "offline": {"allowed": True}, "cloud_may_reject": False, "cloud_outcomes": ["accepted", "accepted_flagged"],
             "ui_states": ["recorded", "pending_sync", "accepted"]} for n in DEVICE_NEW]


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def build():
    v = copy.deepcopy(load("event-payloads.v21.json"))
    v["$id"] = "lynkomni/event-payloads.v22"
    v["description"] = ("Contract version 22 (PROFILE AND BRAND UPDATE, master blueprint section 106): version 21, with the events of a business's pictures and "
                        "brand colours. Upcaster 21 to 22 in contract/upcasters.v1.json only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 21")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        if "device" in e["origins"]:
            e["payload"]["properties"]["came_in"] = {"enum": CAME_IN}
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v21.json"))
    reg["$id"] = "lynkomni/command-policy-register.v22"
    reg["description"] = ("Command register version 22 (PROFILE AND BRAND UPDATE): version 21's commands plus adding, removing, ordering and describing pictures "
                          "and setting or resetting the brand colours (class A: recorded on the device, offline too, accepted by the cloud).")
    names = {c["name"] for c in reg["commands"]}
    for c in COMMANDS:
        if c["name"] in names:
            raise SystemExit(f"command {c['name']} already exists")
        reg["commands"].append(copy.deepcopy(c))
    return {"event-payloads.v22.json": v, "command-policy-register.v22.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v22.py)")
        return 1
    print("contract v22 is current" if check else "wrote contract v22")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
