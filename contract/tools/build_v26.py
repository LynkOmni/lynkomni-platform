#!/usr/bin/env python3
"""Builds contract version 26 from version 25 (CHECK, VOTE and GATE UPDATES, master blueprint sections 117, 78 and 90; 2026-12-25): what
LynkCheck writes down, four things LynkVote's voters do, one chat card and LynkGate's two staff screens.

Nothing older changes but one thing for privacy: BallotReplaced no longer has to name the ballot that was replaced, and the cloud leaves
it out from now on, so nobody who reads the events can learn whose ballot was replaced. An event already written still reads the same.
  LynkCheck   codes made, replaced and used again, signs to look at, checks asked, answered, stopped, withdrawn and disputed, partner fees,
              marks taken away, access reviews, sealed bids, registry changes, software helpers refused, yes or no questions, trust pages
  LynkVote    a vote passed on, a petition signed, contest votes paid, a problem at a polling place
No event says who a check is about, what a paper says, who voted, signed, paid or passed a vote on, or anyone's words.
CheckDetailUpdated and CheckCodesArrived stay in merchant/events.v1.json: one is on the person's own stream, the other is counts for LynkFlow.

The lists below are frozen (a published version never reads a later register change).

    python3 contract/tools/build_v26.py          writes contract/event-payloads.v26.json and contract/command-policy-register.v26.json
    python3 contract/tools/build_v26.py --check  fails when either file is out of date (tests/test_contract_v26.py runs it)
"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = 26
U7 = {"$ref": "#/$defs/uuid7"}
WHEN = {"$ref": "#/$defs/timestamp_utc"}
MONEY = {"$ref": "#/$defs/money"}
CURRENCY = {"$ref": "#/$defs/currency"}
COUNT = {"type": "integer", "minimum": 0}
YES = {"type": "boolean"}
REF = {"type": "string", "pattern": "^[0-9a-f]{12,64}$", "description": "The record's own reference inside its service; it opens nothing by itself."}
CHECK = {"type": "string", "pattern": "^LOVER-[0-9]{4}-[0-9]{4}-[0-9]{4}$", "description": "The check's public id (core/ids.py VER)."}
WORD = {"type": "string", "pattern": "^[a-z0-9_]{1,40}$"}
LABEL = {"type": "string", "minLength": 1, "maxLength": 40, "description": "The business's own label of its gate or till, never an address."}
COUNTRY = {"type": "string", "pattern": "^[A-Z]{2}$"}
# Frozen with version 26 from the registers of 2026-12-25 (tests/test_contract_v26.py compares them while they are the newest).
CARDS = ["vote_invitation"]
EMULATORS = ["gate.lane_booth", "gate.guard"]
CODES = ["receipt", "invoice", "quote", "credit_note", "statement", "payslip", "certificate", "result", "lease", "contract", "proof_of_exchange", "proof_of_attendance", "file", "ticket", "label"]
CODE_REASONS = ["corrected", "lost", "wrong", "withdrawn", "recalled", "other"]
STEPS = ["email_code", "phone_code", "identity", "over_age", "address", "right_to_work", "qualification", "reference", "background", "child_clearance", "vouched", "registry", "owners", "licence", "insurance", "tax_number", "bank_account", "screening"]
PAPERS = ["driving_licence", "insurance", "vehicle_papers", "permit", "work_permit", "child_clearance", "professional_licence", "food_hygiene", "tax_paper", "other"]
REGISTRY_NEWS = ["struck_off", "new_director", "owners_changed", "licence_ended", "name_changed"]
DETAILS = ["identity_paper", "address", "name"]
QUESTIONS = ["adult", "lives", "work", "qualified", "person"]
PROBLEMS = ["closed", "long_wait", "no_access", "materials", "not_on_roll", "pressure", "other"]


def ev(origins, blueprint, note, required, props):
    return {"origins": origins, "since": "v26", "blueprint": blueprint, "note": note,
            "payload": {"type": "object", "additionalProperties": False, "required": required, "properties": props}}


def one_of(values): return {"enum": list(values)}
def some_of(values): return {"type": "array", "items": one_of(values), "maxItems": len(values), "uniqueItems": True}


SRV = ["server"]
CK, VOTE = "117 CHECK UPDATE", "78 VOTE UPDATE"
EVENTS = {
    # ---- LynkCheck
    "CheckCodeIssued": ev(SRV, CK, "A check code was made for a document, a ticket, a file or a batch of labels. Never the code itself, a name or a figure.",
                          ["ref", "what"], {"ref": REF, "what": one_of(CODES), "items": COUNT}),
    "CheckCodeReplaced": ev(SRV, CK, "A paper was replaced or cancelled, or a batch recalled, and why.",
                            ["ref", "state", "reason"], {"ref": REF, "state": one_of(["replaced", "cancelled", "recalled"]), "reason": one_of(CODE_REASONS)}),
    "CheckCodeUsed": ev(SRV, CK, "A ticket or pass had been used before; the earlier use stands. Never who holds it.",
                        ["ref", "again", "where"], {"ref": REF, "again": YES, "where": LABEL}),
    "CheckFlagRaised": ev(SRV, CK, "A sign for a person to look at. Never an accusation, and it never acts by itself.",
                          ["ref", "sign"], {"ref": REF, "sign": one_of(["scanned_too_often"])}),
    "CheckRequested": ev(SRV, CK, "A check waits for the person's yes. Never who it is about.", ["check", "steps"], {"check": CHECK, "steps": some_of(STEPS)}),
    "CheckResultRecorded": ev(SRV, CK, "A check's answer: passed, not passed or please check. Please check never acts by itself.",
                              ["check", "result", "acts_alone"], {"check": CHECK, "result": one_of(["passed", "not_passed", "please_check"]), "acts_alone": YES}),
    "CheckFeeRecorded": ev(SRV, CK, "A partner did a paid step: its price, LynkOmni's share and who pays.",
                           ["check", "price", "share", "currency", "payer"], {"check": CHECK, "price": MONEY, "share": MONEY, "currency": CURRENCY, "payer": one_of(["business", "person"])}),
    "CheckStoppedByPerson": ev(SRV, CK, "The person did not start this check: it stopped at once and goes to the safety desk.", ["check"], {"check": CHECK}),
    "CheckConsentWithdrawn": ev(SRV, CK, "The person withdrew: sharing stopped, and the day the data goes (days since 1 January 1970).", ["check", "delete_day"], {"check": CHECK, "delete_day": COUNT}),
    "CheckDisputeOpened": ev(SRV, CK, "The person says a result is wrong; someone who did not decide it looks again.", ["check"], {"check": CHECK}),
    "CheckPartnerUnavailable": ev(SRV, CK, "A partner is down: its checks went to the next one or wait. Never the partner's name.", ["country", "since_day"], {"country": COUNTRY, "since_day": COUNT}),
    "CheckMarkRemoved": ev(SRV, CK, "A mark went on the day a paper it needs ended: the group and the kinds of paper, never whose.",
                           ["group", "kinds", "day"], {"group": WORD, "kinds": some_of(PAPERS), "day": COUNT}),
    "CheckAccessReviewed": ev(SRV, CK, "An access review round closed: counts only.", ["kept", "ended", "paused"], {"kept": COUNT, "ended": COUNT, "paused": COUNT}),
    "CheckTenderSet": ev(SRV, CK, "A tender with sealed bids opened for bids, and when it closes.", ["tender", "closes_at"], {"tender": REF, "closes_at": WHEN}),
    "CheckTenderOpened": ev(SRV, CK, "The bids were opened after closing time: how many counted.", ["tender", "bids"], {"tender": REF, "bids": COUNT}),
    "CheckRegistryChanged": ev(SRV, CK, "A registry partner says something changed at a business that is watched: which watch and what kind of change, never the business.",
                               ["watch", "what"], {"watch": REF, "what": one_of(REGISTRY_NEWS)}),
    "CheckDetailShared": ev(SRV, CK, "The person told this business that a detail a check used has changed; never the detail.", ["check", "detail"], {"check": CHECK, "detail": one_of(DETAILS)}),
    "CheckHelperRefused": ev(SRV, CK, "A software helper tried what it may not do; nothing happened.", ["helper", "why"], {"helper": REF, "why": one_of(["stopped", "ended", "not_allowed", "over_limit"])}),
    "CheckYesReceived": ev(SRV, CK, "Someone answered a business's yes or no question with a yes: which question, never who. A no is never told.", ["question"], {"question": one_of(QUESTIONS)}),
    "CheckTrustChanged": ev(SRV, CK, "A business chose which of its own passed checks its trust page shows: how many, never which.", ["shown"], {"shown": COUNT}),
    # ---- LynkVote
    "VoteDelegated": ev(SRV, VOTE, "A vote was passed on to someone who said yes, or taken back. Never who passed it, to whom, or the choice.",
                        ["vote_id", "what"], {"vote_id": U7, "what": one_of(["accepted", "taken_back"])}),
    "PetitionSigned": ev(SRV, VOTE, "Someone signed a petition or took their name off, or it reached its goal. Never who.",
                         ["petition", "what"], {"petition": REF, "what": one_of(["signed", "taken_off", "goal_reached"])}),
    "ContestVotesPaid": ev(SRV, VOTE, "The payment provider answered for paid votes in a contest: they count, the payment failed, or it came after the close and is owed back. Never who paid or for whom.",
                           ["vote_id", "purchase", "state", "votes", "amount", "currency"],
                           {"vote_id": U7, "purchase": REF, "state": one_of(["confirmed", "failed", "refund_due"]), "votes": COUNT, "amount": MONEY, "currency": CURRENCY}),
    "PollingProblemReported": ev(SRV, VOTE, "A problem at a polling place was reported: what kind. The words, the place and who told it stay with LynkVote.",
                                 ["vote_id", "report", "kind", "urgent"], {"vote_id": U7, "report": REF, "kind": one_of(PROBLEMS), "urgent": YES}),
}


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def grow(prop, more): prop["enum"] = prop["enum"] + [x for x in more if x not in prop["enum"]]


def build():
    v = copy.deepcopy(load("event-payloads.v25.json"))
    v["$id"] = "lynkomni/event-payloads.v26"
    v["description"] = ("Contract version 26 (master blueprint sections 117, 78 and 90): version 25, with LynkCheck's events, four events of LynkVote, one chat card and two emulator ids. "
                        "BallotReplaced need not name the replaced ballot. Upcaster 25 to 26 only raises the version.")
    for e in v["events"].values():
        e["schema_version"] = VERSION
        prop = e["payload"].get("properties", {}).get("emulator")
        if isinstance(prop, dict) and "enum" in prop: grow(prop, EMULATORS)
    grow(v["events"]["ConversationCardSent"]["payload"]["properties"]["card"], CARDS)
    v["events"]["BallotReplaced"]["payload"]["required"].remove("tracking_code")
    for name, e in EVENTS.items():
        if name in v["events"]:
            raise SystemExit(f"{name} already exists in version 25")
        e = copy.deepcopy(e)
        e["payload"]["properties"]["side"] = {"$ref": "#/$defs/side"}
        v["events"][name] = {"schema_version": VERSION, **e}
    reg = copy.deepcopy(load("command-policy-register.v25.json"))
    reg["$id"] = "lynkomni/command-policy-register.v26"
    reg["description"] = "Command register version 26: version 25's commands. Every new event is written by the cloud alone, so no command is added."
    return {"event-payloads.v26.json": v, "command-policy-register.v26.json": reg}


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
        print("out of date: " + ", ".join(stale) + " (run python3 contract/tools/build_v26.py)")
        return 1
    print("contract v26 is current" if check else "wrote contract v26")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
