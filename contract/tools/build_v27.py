#!/usr/bin/env python3
"""Builds contract version 27 from version 26 (SUPPORT, CHAT, BOOKING and SCHOOL UPDATES, master blueprint sections 124, 125, 64 and 80;
2026-12-25): why a support ticket went where it went, a booking that moved, shared chats about one thing, an agreement both sides tapped,
the product card and LynkSchool's staff phone.

Nothing older changes: the new fields are optional and the lists only grow.
  Conversations  ConversationRouted and ConversationHandedOver may say why (one of the routing register's reasons) and whether it was the
                 end of somebody's shift, and name every desk LynkSupport has
  LynkBooking    a booking moved to another time
  LynkSchool     what its staff phone and office write down: the register, who left early, visitors, the roll call, the bus, meals, and what
                 goes to LynkInv, LynkAttend and LynkAcademy
  LynkChat       a shared chat opened and ended, an agreement both sides said yes to, and the card "product"
A learner is only their own reference, never a name, a reason, a health note or a place. No event says who is in a shared chat, what anybody wrote, or who a booking is for.

The lists below are frozen (a published version never reads a later register change).

    python3 contract/tools/build_v27.py          writes contract/event-payloads.v27.json and contract/command-policy-register.v27.json
    python3 contract/tools/build_v27.py --check  fails when either file is out of date (tests/test_contract_v27.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 27
U7 = {"$ref": "#/$defs/uuid7"}
WHEN = {"$ref": "#/$defs/timestamp_utc"}
MONEY = {"$ref": "#/$defs/money"}
CURRENCY = {"$ref": "#/$defs/currency"}
YES = {"type": "boolean"}
COUNT = {"type": "integer", "minimum": 0}
REF = {"type": "string", "pattern": "^[0-9a-f]{12,64}$", "description": "The record's own reference inside its service; it opens nothing by itself."}
# Frozen with version 27 from the registers of 2026-12-25 (tests/test_contract_v27.py compares them while they are the newest).
CARDS = ["product"]
EMULATORS = ["school.staff_phone"]
TRACKING_KINDS = ["gate_pass", "gate_permit", "gate_dispute", "gate_bill", "gate_topup", "gate_tag"]   # LynkGate in the cloud (lane M5, piece 7) follows these
DESKS = ["billing", "technical", "ads_report", "advertisers", "organisations", "motion", "trace", "guard", "sentry", "health", "developers", "complaints"]
ROUTED = ["skill", "wider_region", "any_country", "translation", "lead"]                 # added to the reasons of version 10
HANDED = ["outside_desk", "needs_skill", "needs_rights", "higher_help", "other_team", "not_solved", "shift_end", "helper_lost", "asked_for_person", "not_sure"]
SHARED_ABOUT = ["order", "booking", "trip", "repair", "school_trip", "bill"]


def ev(origins, blueprint, note, required, props):
    return {"origins": origins, "since": "v27", "blueprint": blueprint, "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


def one_of(values): return {"enum": list(values)}


SRV, DEV = ["server"], ["device", "server"]
SCH = "80 SCHOOL UPDATE"
CLASS = {"type": "string", "minLength": 1, "maxLength": 40, "description": "The school's own label of the class, never a person."}
EVENTS = {
    "BookingRescheduled": ev(SRV, "64 BOOKING UPDATE", "A booking moved to another time, after the new time was free: the new start and length, and who asked. Never who it is for.",
                             ["booking_id", "starts_at", "by"], {"booking_id": U7, "starts_at": WHEN, "minutes": {"type": "integer", "minimum": 1}, "by": one_of(["customer", "business"])}),
    # ---- LynkSchool: the staff phone works with no internet, so it writes these; the office's own are the cloud's
    "RegisterMarked": ev(DEV, SCH, "A class register was marked, for one learner or for the whole class. Never a name or a reason.",
                         ["class", "mark"], {"class": CLASS, "learner": U7, "mark": one_of(["present", "late", "absent", "excused"])}),
    "LearnerLeftEarly": ev(DEV, SCH, "A learner left before the end of the day with somebody who may fetch them. Never who, or why.", ["learner"], {"learner": U7}),
    "VisitorArrived": ev(DEV, SCH, "A visitor came in at the school's gate. Never who.", [], {}),
    "VisitorLeft": ev(DEV, SCH, "A visitor went out again. Never who.", [], {}),
    "RollCallStarted": ev(DEV, SCH, "An emergency roll call began: how many people are looked for.", ["people"], {"people": COUNT}),
    "RollCallTicked": ev(DEV, SCH, "Somebody was found: how many are still looked for. Never who.", ["left"], {"left": COUNT}),
    "RollCallEnded": ev(DEV, SCH, "The person in charge ended the roll call.", [], {}),
    "BusTripStarted": ev(DEV, SCH, "The school bus set out: to school or home.", ["way"], {"way": one_of(["to_school", "home"])}),
    "BusBoarded": ev(DEV, SCH, "A learner got on. Never where.", ["learner"], {"learner": U7}),
    "BusLeft": ev(DEV, SCH, "A learner got off at their own stop. Never where, or who met them.", ["learner"], {"learner": U7}),
    "BusTripEnded": ev(DEV, SCH, "The bus trip ended after every seat was checked.", [], {}),
    "MealServed": ev(DEV, SCH, "A learner had a meal. Never what they may not eat.", ["learner"], {"learner": U7}),
    "FeeInvoiced": ev(SRV, SCH, "A term's fees became one invoice for a family in LynkInv.", ["invoice_id", "amount", "currency"], {"invoice_id": U7, "amount": MONEY, "currency": CURRENCY}),
    "LessonAttended": ev(SRV, SCH, "A lesson's register was closed for LynkAttend: counts only.", ["class", "present", "absent"], {"class": CLASS, "present": COUNT, "absent": COUNT}),
    "ClassSynced": ev(SRV, SCH, "A class and its learners were put beside the same class in LynkAcademy: how many.", ["class", "learners"], {"class": CLASS, "learners": COUNT}),
    "MarkProposed": ev(SRV, SCH, "LynkAcademy proposed a mark; the class teacher decides. Never the mark or whose it is.", ["class", "proposal"], {"class": CLASS, "proposal": REF}),
    # ---- LynkChat
    "SharedChatOpened": ev(SRV, "125 CHAT UPDATE", "A chat shared by several people opened around one thing. Never who is in it or what it says.",
                           ["chat", "about"], {"chat": REF, "about": one_of(SHARED_ABOUT)}),
    "SharedChatEnded": ev(SRV, "125 CHAT UPDATE", "The matter a shared chat was about ended, so the chat ended with it.",
                          ["chat", "why"], {"chat": REF, "why": one_of(["matter_ended", "closed_by_opener", "everyone_left"])}),
    "ChatAgreementMade": ev(SRV, "125 CHAT UPDATE", "Both sides tapped yes on the same card of price, date and terms. The words stay in LynkChat; only their fingerprint is here. The amount is 0 when no price was agreed.",
                            ["conversation_id", "agreement", "terms_sha256", "amount", "currency"],
                            {"conversation_id": U7, "agreement": REF, "terms_sha256": {"type": "string", "pattern": "^[0-9a-f]{64}$"}, "amount": MONEY, "currency": CURRENCY, "until": WHEN}),
}


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def grow(prop, more): prop["enum"] = prop["enum"] + [x for x in more if x not in prop["enum"]]


def build():
    v = copy.deepcopy(load("event-payloads.v26.json"))
    v["$id"] = "lynkomni/event-payloads.v27"
    v["description"] = ("Contract version 27 (master blueprint sections 124, 125, 64 and 80): version 26, with why a conversation went where it went, a booking that moved, shared chats and agreements, "
                        "one chat card, one emulator id and six tracking kinds of LynkGate. Upcaster 26 to 27 only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
        prop = e["payload"].get("properties", {}).get("emulator")
        if isinstance(prop, dict) and "enum" in prop: grow(prop, EMULATORS)
    grow(v["events"]["ConversationCardSent"]["payload"]["properties"]["card"], CARDS)
    grow(v["events"]["TrackingStepMarked"]["payload"]["properties"]["kind"], TRACKING_KINDS)
    routed, handed = (v["events"][n]["payload"]["properties"] for n in ("ConversationRouted", "ConversationHandedOver"))
    for p in (routed, handed): grow(p["desk"], DESKS); p["shift_end"] = dict(YES)
    grow(routed["reason"], ROUTED); handed["reason"] = one_of(HANDED)
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 26")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        if "device" in e["origins"]:                                     # how it came in, as every event a device may write (version 21)
            e["payload"]["properties"].update(copy.deepcopy({k: v["events"]["BookingCheckedIn"]["payload"]["properties"][k] for k in ("came_in", "intake_id")}))
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v26.json"))
    reg["$id"] = "lynkomni/command-policy-register.v27"
    reg["description"] = "Command register version 27: version 26's commands plus recording what LynkSchool's staff phone writes with no internet."
    like = next(c for c in reg["commands"] if c["name"] == "RecordHardwareChanged")
    for name, e in EVENTS.items():
        if "device" in e["origins"]:
            c = {k: x for k, x in copy.deepcopy(like).items() if k != "v25"}
            reg["commands"].append({"name": f"Record{name}", "class": c["class"], "v27": True, **{k: x for k, x in c.items() if k not in ("name", "class", "emits")}, "emits": [name]})
    return {"event-payloads.v27.json": v, "command-policy-register.v27.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v27.py)")
        return 1
    print("contract v27 is current" if check else "wrote contract v27")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
