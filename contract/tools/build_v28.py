#!/usr/bin/env python3
"""Builds contract version 28 from version 27 (BOOKING, CCTV, EXCHANGE and CHAT UPDATES, master blueprint sections 64, 89, 65 and 125;
2026-12-25): what LynkBooking's travel, stays and trips, LynkCCTV, LynkExchange and the rest of LynkChat's cloud write down.

Nothing older changes: every new thing is a new event, and two lists grow (thirteen emulators, three tracking kinds).
  LynkBooking    travel orders and tickets, changes, stays and their bill, a trip that changed or was settled, and luggage (staff may mark it offline)
  LynkCCTV       what the site's own recorder writes with no internet, and what the cloud keeps, loses, deletes and shares
  LynkExchange   receivers, approvals, held rates, instructions and a refund that is owed; the six events of versions 9 and 15 stay as they are
  LynkChat       links, guests, held answers, the month's use, agreements before both said yes, offers and senders
No event carries a name, a contact, anyone's words, a picture, a plate, a face, a key, bank details, a seat map, an address or a position.

The lists below are frozen (a published version never reads a later register change).

    python3 contract/tools/build_v28.py          writes contract/event-payloads.v28.json and contract/command-policy-register.v28.json
    python3 contract/tools/build_v28.py --check  fails when either file is out of date (tests/test_contract_v28.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 28
U7 = {"$ref": "#/$defs/uuid7"}
WHEN = {"$ref": "#/$defs/timestamp_utc"}
WHEN_OR_NOT = {"anyOf": [WHEN, {"type": "null"}]}
MONEY = {"$ref": "#/$defs/money"}
CURRENCY = {"$ref": "#/$defs/currency"}
COUNT = {"type": "integer", "minimum": 0}
FROM1 = {"type": "integer", "minimum": 1}
KEY = {"type": "string", "pattern": "^[A-Za-z0-9_-]{1,64}$", "description": "The service's own reference of a site, a device, a trip or a record; never a name, an address or a plate, and it opens nothing by itself."}
KEY_OR_NOT = {"anyOf": [KEY, {"type": "null"}]}
SHA = {"type": "string", "pattern": "^[0-9a-f]{64}$"}
SOFT = {"type": "string", "pattern": "^[0-9A-Za-z.+-]{1,32}$", "description": "A software version."}
MONTH = {"type": "string", "pattern": "^[0-9]{4}-(0[1-9]|1[0-2])$"}
# Frozen with version 28 from the registers of 2026-12-25 (tests/test_contract_v28.py compares them while they are the newest).
EMULATORS = ["property.care_phone", "check.desk", "check.scanner", "check.inspector", "check.kiosk", "check.board",
             "cctv.control_room", "cctv.wall", "cctv.viewer", "cctv.guard", "cctv.recorder", "cctv.camera", "cctv.monitoring_desk"]
TRACKING_KINDS = ["home_repair", "pre_order", "card_request"]
CAMERA_PLACES = ["public", "staff", "private"]
CAMERA_STATES = ["ok", "offline", "covered", "moved", "blurred", "not_recording"]
ALARMS = ["intrusion", "line", "loiter", "left", "crowd", "motion", "covered", "moved", "offline", "panic", "duress", "smoke", "fall", "sensor"]
LEVELS = ["urgent", "check", "care"]
OUTCOMES = ["real", "false", "test"]
MODES = ["open", "closed", "away"]
REQUESTS, REQUEST_STATES = ["see", "remove"], ["asked", "done", "refused"]
FLAGS = ["much_bigger", "many_quickly"]
LINK_PLACES = ["window", "receipt", "parcel", "menu", "vehicle", "website", "stand"]


def ev(origins, blueprint, note, required, props):
    return {"origins": origins, "since": "v28", "blueprint": blueprint, "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


def one_of(values): return {"enum": list(values)}


SRV, DEV = ["server"], ["device", "server"]
SIGNED = {"type": "integer", "description": "Whole minor units; below nothing when the trip cost more than it brought."}
EVENTS = {
    "TravelOrderPlaced": ev(SRV, "64 BOOKING UPDATE", "The travel supplier accepted the order. It is not yet a ticket.",
        ["booking_id", "kind", "total", "currency"], {"booking_id": U7, "kind": one_of(["flight", "stay", "car", "rail"]), "total": MONEY, "currency": CURRENCY}),
    "TravelTicketed": ev(SRV, "64 BOOKING UPDATE", "The supplier's own ticket or reference arrived. Only now it is booked. Never the reference itself.",
        ["booking_id"], {"booking_id": U7}),
    "TravelOrderFailed": ev(SRV, "64 BOOKING UPDATE", "Paid and not delivered: the money is owed back.",
        ["booking_id", "reason"], {"booking_id": U7, "reason": one_of(["declined", "price_changed", "sold_out", "supplier_down"])}),
    "TravelChanged": ev(SRV, "64 BOOKING UPDATE", "The airline or the supplier changed something.",
        ["booking_id", "change"], {"booking_id": U7, "change": one_of(["time", "cancelled", "route"]), "starts_at": WHEN}),
    "StayEnded": ev(SRV, "64 BOOKING UPDATE", "A stay ended, at its end or other than planned.",
        ["booking_id", "nights", "reason"], {"booking_id": U7, "nights": COUNT, "reason": one_of(["left_early", "moved", "host_cancelled", "end"])}),
    "StayBillItemAdded": ev(SRV, "64 BOOKING UPDATE", "One line on a guest's bill.",
        ["booking_id", "item", "amount", "currency"], {"booking_id": U7, "item": one_of(["room", "food", "service", "tax", "damage"]), "amount": MONEY, "currency": CURRENCY}),
    "TripChanged": ev(SRV, "64 BOOKING UPDATE", "An operator changed a trip. People is a count only.",
        ["trip_ref", "change", "people"], {"trip_ref": KEY, "change": one_of(["vehicle", "stop_closed", "late", "cancelled"]), "people": COUNT, "late_min": COUNT}),
    "TripPassengerMoved": ev(SRV, "64 BOOKING UPDATE", "Somebody got another trip because of the operator, and what the operator adds. Never who.",
        ["booking_id", "trip_ref", "on_top", "currency"], {"booking_id": U7, "trip_ref": KEY, "on_top": MONEY, "currency": CURRENCY}),
    "TripSettled": ev(SRV, "64 BOOKING UPDATE", "The money of one trip at the end of the day.",
        ["trip_ref", "income", "commission", "costs", "owner_gets", "currency"], {"trip_ref": KEY, "income": MONEY, "commission": MONEY, "costs": MONEY, "owner_gets": SIGNED, "currency": CURRENCY}),
    "TripLuggageMoved": ev(DEV, "64 BOOKING UPDATE", "One step of a piece of luggage; staff on the bus may write it with no internet.",
        ["booking_id", "tag", "step"], {"booking_id": U7, "tag": KEY, "step": one_of(["taken", "loaded", "moved", "unloaded", "given"])}),
    "CameraAdded": ev(DEV, "89 CCTV AND GATE UPDATE", "A camera joined a site, and what kind of place it looks at. Never a toilet or a changing room, never its address or key.",
        ["site_id", "camera_id", "place", "standard"], {"site_id": KEY, "camera_id": KEY, "place": one_of(CAMERA_PLACES), "standard": KEY}),
    "CameraHealthChanged": ev(DEV, "89 CCTV AND GATE UPDATE", "A camera's health changed.",
        ["site_id", "camera_id", "state"], {"site_id": KEY, "camera_id": KEY, "state": one_of(CAMERA_STATES)}),
    "CameraAlarmRaised": ev(DEV, "89 CCTV AND GATE UPDATE", "Something to look at, for a person to decide. Never an accusation, a picture or who.",
        ["alarm_id", "site_id", "camera_id", "kind", "level"], {"alarm_id": KEY, "site_id": KEY, "camera_id": KEY_OR_NOT, "kind": one_of(ALARMS), "level": one_of(LEVELS)}),
    "CameraAlarmStepped": ev(DEV, "89 CCTV AND GATE UPDATE", "Somebody is going, is there, or passed it on. Never who.",
        ["alarm_id", "step"], {"alarm_id": KEY, "step": one_of(["going", "there", "passed"])}),
    "CameraAlarmClosed": ev(DEV, "89 CCTV AND GATE UPDATE", "A person closed the alarm and said what it was.",
        ["alarm_id", "outcome"], {"alarm_id": KEY, "outcome": one_of(OUTCOMES)}),
    "CameraSiteModeSet": ev(DEV, "89 CCTV AND GATE UPDATE", "A site was set to open, closed or away.",
        ["site_id", "mode"], {"site_id": KEY, "mode": one_of(MODES)}),
    "VideoPiecePacked": ev(DEV, "89 CCTV AND GATE UPDATE", "A piece of video was sealed for evidence; only its fingerprint is here.",
        ["pack_id", "site_id", "camera_ids", "start", "end", "print"], {"pack_id": KEY, "site_id": KEY, "camera_ids": {"type": "array", "minItems": 1, "items": KEY}, "start": WHEN, "end": WHEN, "print": SHA}),
    "RecorderSoftwareChanged": ev(DEV, "89 CCTV AND GATE UPDATE", "A recorder's or a camera's software changed, or went back.",
        ["site_id", "unit_id", "from", "to", "result"], {"site_id": KEY, "unit_id": KEY, "from": SOFT, "to": SOFT, "result": one_of(["done", "back"])}),
    "VideoKeptSafe": ev(SRV, "89 CCTV AND GATE UPDATE", "A sealed copy of a piece of video is kept in the cloud.",
        ["site_id", "camera_id", "start", "end", "digest"], {"site_id": KEY, "camera_id": KEY, "start": WHEN, "end": WHEN, "digest": SHA}),
    "VideoCopyLost": ev(SRV, "89 CCTV AND GATE UPDATE", "One copy was lost; how many are left.",
        ["site_id", "camera_id", "start", "end", "left"], {"site_id": KEY, "camera_id": KEY, "start": WHEN, "end": WHEN, "left": COUNT}),
    "VideoDeleted": ev(SRV, "89 CCTV AND GATE UPDATE", "Video was deleted; its fingerprint stays, so deleting in time is never mistaken for tampering.",
        ["site_id", "camera_id", "start", "end", "digest", "why"], {"site_id": KEY, "camera_id": KEY, "start": WHEN, "end": WHEN, "digest": SHA, "why": one_of(["time", "full", "asked"])}),
    "VideoShareChanged": ev(SRV, "89 CCTV AND GATE UPDATE", "A shared piece of video was opened, stopped or ended. Never by whom.",
        ["share_id", "pack_id", "state"], {"share_id": KEY, "pack_id": KEY, "state": one_of(["opened", "stopped", "ended"])}),
    "VideoRequestStepped": ev(SRV, "89 CCTV AND GATE UPDATE", "A person's own request about video of them moved on. Never who.",
        ["request_id", "site_id", "kind", "state", "due"], {"request_id": KEY, "site_id": KEY, "kind": one_of(REQUESTS), "state": one_of(REQUEST_STATES), "due": WHEN}),
    "MonitoringShareChanged": ev(SRV, "89 CCTV AND GATE UPDATE", "A business let a monitoring company see chosen cameras, or ended it.",
        ["site_id", "company_id", "camera_ids", "until", "state"], {"site_id": KEY, "company_id": KEY, "camera_ids": {"type": "array", "items": KEY}, "until": WHEN_OR_NOT, "state": one_of(["on", "off"])}),
    "ExchangePayeeStepped": ev(SRV, "65 EXCHANGE UPDATE", "A receiver was added, changed or stopped, and from when money may go there. Never a name or bank details.",
        ["payee_id", "step", "usable_from"], {"payee_id": KEY, "step": one_of(["added", "changed", "stopped"]), "usable_from": WHEN_OR_NOT}),
    "ExchangeApprovalGiven": ev(SRV, "65 EXCHANGE UPDATE", "One approval step of an order.",
        ["order_id", "approval", "step"], {"order_id": U7, "approval": one_of(["approved", "refused"]), "step": FROM1}),
    "ExchangeOrderHeld": ev(SRV, "65 EXCHANGE UPDATE", "The partner is checking an order, or carries on with it.",
        ["order_id", "state"], {"order_id": U7, "state": one_of(["checking", "paid"])}),
    "ExchangeRefundDue": ev(SRV, "65 EXCHANGE UPDATE", "Paid but not delivered: the whole amount is owed back.",
        ["order_id", "amount", "currency"], {"order_id": U7, "amount": MONEY, "currency": CURRENCY}),
    "ExchangeOrderFlagged": ev(SRV, "65 EXCHANGE UPDATE", "Passed to the partner to look at, who alone decides. Never an accusation.",
        ["order_id", "kind"], {"order_id": U7, "kind": one_of(FLAGS)}),
    "ExchangeRateHeld": ev(SRV, "65 EXCHANGE UPDATE", "A rate is held for an amount until a time.",
        ["hold_id", "amount", "currency", "to_currency", "until"], {"hold_id": KEY, "amount": MONEY, "currency": CURRENCY, "to_currency": CURRENCY, "until": WHEN}),
    "ExchangeRateHoldEnded": ev(SRV, "65 EXCHANGE UPDATE", "A held rate was used or ran out.",
        ["hold_id", "how"], {"hold_id": KEY, "how": one_of(["used", "over"])}),
    "ExchangeInstructionStepped": ev(SRV, "65 EXCHANGE UPDATE", "A standing instruction was asked for, is live, or ended.",
        ["instruction_id", "step"], {"instruction_id": KEY, "step": one_of(["asked", "live", "ended"])}),
    "ExchangeAskStepped": ev(SRV, "65 EXCHANGE UPDATE", "A request to be paid from abroad was made or ended.",
        ["ask_id", "step"], {"ask_id": KEY, "step": one_of(["made", "ended"])}),
    "ExchangePauseSet": ev(SRV, "65 EXCHANGE UPDATE", "Somebody paused their own exchanges for some days; nobody ends it early.",
        ["pause_id", "days"], {"pause_id": KEY, "days": FROM1}),
    "ExchangeStatementChecked": ev(SRV, "65 EXCHANGE UPDATE", "A partner's statement was compared with the orders: counts only.",
        ["statement_id", "matched", "open"], {"statement_id": KEY, "matched": COUNT, "open": COUNT}),
    "ChatLinkAdded": ev(SRV, "125 CHAT UPDATE", "A business made a link or code people start a chat from.",
        ["link", "place"], {"link": KEY, "place": one_of(LINK_PLACES)}),
    "ChatLinkSwitched": ev(SRV, "125 CHAT UPDATE", "A chat link was switched on or off.",
        ["link", "on"], {"link": KEY, "on": {"type": "boolean"}}),
    "GuestChatOpened": ev(SRV, "125 CHAT UPDATE", "Somebody without an account started a chat from a link. Never who.",
        ["conversation_id", "link", "language"], {"conversation_id": U7, "link": KEY, "language": {"type": "string", "pattern": "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$"}}),
    "OfflineAnswerHeld": ev(SRV, "125 CHAT UPDATE", "An answer written offline waits for its writer, because the customer was answered meanwhile. Never its words.",
        ["conversation_id", "answer", "reason"], {"conversation_id": U7, "answer": KEY, "reason": one_of(["answered_meanwhile"])}),
    "HeldAnswerSettled": ev(SRV, "125 CHAT UPDATE", "The writer sent the held answer anyway or dropped it.",
        ["conversation_id", "answer", "how"], {"conversation_id": U7, "answer": KEY, "how": one_of(["sent", "dropped"])}),
    "ChatUseReached": ev(SRV, "125 CHAT UPDATE", "The month's conversations reached 80 of 100, or the limit. Nothing is cut off.",
        ["month", "at"], {"month": MONTH, "at": one_of(["80", "limit"])}),
    "ChatUseAdded": ev(SRV, "125 CHAT UPDATE", "The owner said yes to more conversations this month; US cents.",
        ["month", "cents"], {"month": MONTH, "cents": COUNT}),
    "AgreementProposed": ev(SRV, "125 CHAT UPDATE", "One side proposed a price, a date and terms. The words stay in LynkChat; only their fingerprint is here.",
        ["agreement", "version", "terms_sha256", "amount", "currency"], {"agreement": KEY, "version": FROM1, "terms_sha256": SHA, "amount": MONEY, "currency": CURRENCY}),
    "AgreementCountered": ev(SRV, "125 CHAT UPDATE", "The other side answered with other terms. The words stay in LynkChat; only their fingerprint is here.",
        ["agreement", "version", "terms_sha256", "amount", "currency"], {"agreement": KEY, "version": FROM1, "terms_sha256": SHA, "amount": MONEY, "currency": CURRENCY}),
    "AgreementSettled": ev(SRV, "125 CHAT UPDATE", "How a proposal ended.",
        ["agreement", "version", "how"], {"agreement": KEY, "version": FROM1, "how": one_of(["agreed", "refused", "ended"])}),
    "ChatOfferSent": ev(SRV, "125 CHAT UPDATE", "News or an offer went to people who said yes: how many, never who.",
        ["offer", "sent"], {"offer": KEY, "sent": COUNT}),
    "SenderHeld": ev(SRV, "125 CHAT UPDATE", "A business may not write to new people until LynkOmni has looked. Never who reported it.",
        ["sender", "reason"], {"sender": KEY, "reason": one_of(["reports"])}),
    "SenderDecided": ev(SRV, "125 CHAT UPDATE", "A person at LynkOmni decided about a held sender.",
        ["sender", "decision"], {"sender": KEY, "decision": one_of(["ok", "limited"])}),
    "SenderAppealHeard": ev(SRV, "125 CHAT UPDATE", "Somebody else at LynkOmni heard the appeal.",
        ["sender", "decision"], {"sender": KEY, "decision": one_of(["ok", "limited"])}),
}


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def grow(prop, more): prop["enum"] = prop["enum"] + [x for x in more if x not in prop["enum"]]


def build():
    v = copy.deepcopy(load("event-payloads.v27.json"))
    v["$id"] = "lynkomni/event-payloads.v28"
    v["description"] = ("Contract version 28 (master blueprint sections 64, 65, 89 and 125): version 27, with LynkBooking's travel, stays and trips, LynkCCTV, more of LynkExchange and LynkChat, "
                        "thirteen emulator ids and three tracking kinds. Upcaster 27 to 28 only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
        prop = e["payload"].get("properties", {}).get("emulator")
        if isinstance(prop, dict) and "enum" in prop: grow(prop, EMULATORS)
    grow(v["events"]["TrackingStepMarked"]["payload"]["properties"]["kind"], TRACKING_KINDS)
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 27")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        if "device" in e["origins"]:                                     # how it came in, as every event a device may write (version 21)
            e["payload"]["properties"].update(copy.deepcopy({k: v["events"]["BookingCheckedIn"]["payload"]["properties"][k] for k in ("came_in", "intake_id")}))
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v27.json"))
    reg["$id"] = "lynkomni/command-policy-register.v28"
    reg["description"] = "Command register version 28: version 27's commands plus recording what LynkCCTV's recorder and a bus's staff write with no internet."
    like = next(c for c in reg["commands"] if c["name"] == "RecordHardwareChanged")
    for name, e in EVENTS.items():
        if "device" in e["origins"]:
            c = {k: x for k, x in copy.deepcopy(like).items() if k != "v25"}
            reg["commands"].append({"name": f"Record{name}", "class": c["class"], "v28": True, **{k: x for k, x in c.items() if k not in ("name", "class", "emits")}, "emits": [name]})
    return {"event-payloads.v28.json": v, "command-policy-register.v28.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v28.py)")
        return 1
    print("contract v28 is current" if check else "wrote contract v28")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
