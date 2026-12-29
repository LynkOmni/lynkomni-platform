#!/usr/bin/env python3
"""Builds contract version 29 from version 28 (SUPPORT, CCTV AND GATE and PAY A PROVIDER, master blueprint sections 124, 89 and 85; 2026-12-26).

Nothing older changes: one new event, and three lists grow.
  LynkSupport    a ticket of a business's own help desk moved: its number and the step, never who and never a word of it
  LynkCCTV       three more kinds of alarm (what the owner wrote, a place not opened, a place not closed) and the tracker of a person's request about video
  LynkGate       the control room's emulator
  LynkEssential  the tracker of a purchase from a provider
  LynkChat       voice messages, paid advice and small apps stopped in a chat: never who, never a word
More events join here until this version is on main: LynkMedix and LynkLayout have asked for theirs.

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
U7, MONEY, CURRENCY = ({"$ref": f"#/$defs/{x}"} for x in ("uuid7", "money", "currency"))
KEY = {"type": "string", "pattern": "^[A-Za-z0-9_-]{1,64}$", "description": "The service's own reference of a record; never a name, and it opens nothing by itself."}
SECONDS = {"type": "integer", "minimum": 0}
LANGUAGE = {"type": "string", "pattern": "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$"}
ADVICE_ENDS = ["given", "left_early", "adviser_absent", "customer_absent", "not_answered", "cancelled", "not_paid", "taken", "too_late"]
CHAT = "125 CHAT UPDATE"
EVENTS = {
    "OwnTicketMoved": ev(SRV, "124 SUPPORT", "A ticket of a business's own help desk moved. Never who, never a word of it.",
        ["ticket", "step"], {"ticket": TICKET, "step": one_of(TICKET_STEPS)}),
    "VoiceMessageLeft": ev(SRV, CHAT, "A voice message joined a conversation: how long, never its words or who spoke.",
        ["conversation_id", "message", "seconds", "side_of"], {"conversation_id": U7, "message": KEY, "seconds": {"type": "integer", "minimum": 1, "maximum": 180}, "side_of": one_of(["customer", "business"])}),
    "VoiceMessageWritten": ev(SRV, CHAT, "The speech partner wrote a voice message out: its language and whether it was clear. Never the words.",
        ["conversation_id", "message", "language", "clear"], {"conversation_id": U7, "message": KEY, "language": LANGUAGE, "clear": {"type": "boolean"}}),
    "AdviceOffered": ev(SRV, CHAT, "A business offered paid advice, by time or by question, at a price.",
        ["offer", "by", "amount", "currency"], {"offer": KEY, "by": one_of(["time", "question"]), "amount": MONEY, "currency": CURRENCY}),
    "AdviceOfferStopped": ev(SRV, CHAT, "An offer of paid advice is no longer sold.",
        ["offer"], {"offer": KEY}),
    "AdviceBought": ev(SRV, CHAT, "Somebody said yes to the whole price. Nothing starts before it is paid. Never who.",
        ["sale", "offer", "amount", "currency"], {"sale": KEY, "offer": KEY, "amount": MONEY, "currency": CURRENCY}),
    "AdvicePaid": ev(SRV, CHAT, "The payment partner confirmed the price of paid advice. late: the sale was over already, so all of it is owed back.",
        ["sale", "amount", "currency", "late"], {"sale": KEY, "amount": MONEY, "currency": CURRENCY, "late": {"type": "boolean"}}),
    "AdviceEnded": ev(SRV, CHAT, "Paid advice ended: how, and what is owed back. Never a word of it.",
        ["sale", "how", "owed", "currency"], {"sale": KEY, "how": one_of(ADVICE_ENDS), "owed": MONEY, "currency": CURRENCY}),
    "AdviceMoneyReturned": ev(SRV, CHAT, "The payment partner gave money for paid advice back.",
        ["sale", "amount", "currency"], {"sale": KEY, "amount": MONEY, "currency": CURRENCY}),
    "ChatAppStopped": ev(SRV, CHAT, "A small app in a chat asked for a secret, carried a link or took LynkOmni's name, and was stopped in this business.",
        ["app", "reason"], {"app": KEY, "reason": one_of(["secret", "link", "name"])}),
    "ChatAppAllowed": ev(SRV, CHAT, "The owner or a manager let a stopped small app back in.",
        ["app"], {"app": KEY}),
    "PhoneCallEnded": ev(SRV, CHAT, "A call on a business's phone line ended: how, and how long somebody waited and talked. Never who called.",
        ["line", "call", "how", "waited", "talked", "called_back"], {"line": KEY, "call": KEY, "how": one_of(["answered", "left", "voicemail", "not_reached"]), "waited": SECONDS, "talked": SECONDS, "called_back": {"type": "boolean"}}),
}


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def grow(prop, more): prop["enum"] = prop["enum"] + [x for x in more if x not in prop["enum"]]


def build():
    v = copy.deepcopy(load("event-payloads.v28.json"))
    v["$id"] = "lynkomni/event-payloads.v29"
    v["description"] = ("Contract version 29 (master blueprint sections 85, 89, 124 and 125): version 28, with a business's own help desk, LynkChat's voice messages, paid advice and small apps, three more kinds of camera alarm, "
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
