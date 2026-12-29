"""LynkCheck in the cloud (CHECK UPDATE, owner 23 December 2026; master blueprint section 117): the one check engine's cloud
side, on core/checks.py and catalog/checks.v1.json.

This first piece is the catch-up: the checks already built in LynkAttend, LynkQueue, LynkSurvey, sign-up and the phone owner
check answer through the engine, and their "Please check" flags arrive in one list. Nothing changes for their users, their
prices stay as they are, and nothing here is billed (a check inside another service's own plan is never billed twice).
The rest of LynkCheck (flows, cases, the review desk, check codes, papers, inspections, My checks, the public page) is built
in its sections (build table 117.16).

Rules kept here: a flag is never an accusation and never acts by itself; the list shows a record and its reason, never a
name, a number, a face or an ID number; it reads each service through that service's own function, never its storage."""
from core import checks as CK


class Checks:
    def __init__(s, platform):
        s.p = platform

    def ask(s, kind, native):
        """What the engine says of a service's own outcome: the result and whether anything may act on it by itself."""
        return CK.outcome(kind, native)

    def please_check(s, merchant, now=None):
        """Every "Please check" of one business in one list, each with its service, its record and its reason. Only owners and
        managers are shown it (each service's own pages keep their own role checks); nothing in it decides anything."""
        out = []
        for row in s.p.attendance.please_check(merchant):
            out.append({"service": "lynkattend", "kind": "attend.check_in", "record": row["record_id"], "reasons": list(row["flags"]), "check": row["check"]})
        for row in s.p.queue.please_check(merchant, now):
            out.append({"service": "lynkqueue", "kind": "queue.staff_pattern", "record": row["staff"], "reasons": [row["sign"]], "check": row["check"]})
        for row in s.p.survey.please_check(merchant):
            out.append({"service": "lynksurvey", "kind": "survey.answer", "record": row["answer_id"], "reasons": [row["reason"]] if row["reason"] else [], "check": row["check"]})
        for row in s.p.vehicle_checks.please_check(merchant):
            out.append({"service": "lynkmotion_land", "kind": "motion.vehicle_register", "record": row["lover"], "reasons": [row["reason"]], "check": row["check"]})
        for row in s.p.professionals.please_check(merchant):
            out.append({"service": "lynkassist", "kind": "assist.professional_licence", "record": row["lover"], "reasons": [row["reason"]], "check": row["check"]})
        for row in s.p.check_codes.please_check(merchant):
            out.append({"service": "lynkcheck", "kind": "thing.label", "record": row["code"], "reasons": [row["sign"]], "check": row["check"]})
        for row in s.p.check_cases.please_check(merchant):
            out.append({"service": "lynkcheck", "kind": "case.review", "record": row["check_id"], "reasons": [row["sign"]], "check": row["check"]})
        for row in s.p.betting.please_check(merchant):
            out.append({"service": "lynkbet", "kind": "ticket.bet", "record": row["ticket"], "reasons": [row["sign"]], "check": row["check"]})
        for n in s.p.check_papers.copies(merchant, "owner"):
            out.append({"service": "lynkcheck", "kind": "person.works_here", "record": n, "reasons": ["badge_copied"], "check": "please_check"})
        for row in out:
            if CK.acts_alone(row["check"]): raise RuntimeError("a flag never acts by itself")
        return out

    def counts(s, merchant, now=None):
        """How many flags wait, by service: counts only, for the owner's summary."""
        got = {}
        for row in s.please_check(merchant, now):
            got[row["service"]] = got.get(row["service"], 0) + 1
        return got

    def of_person(s, person):
        """A person's own checks as the engine reads them (the groundwork of My checks): identity checks and the last phone
        owner check, each with its verification record and result; never a document, a name or a number."""
        mine = [{"kind": "account.identity", "lover": c["lover"], "why": c["purpose"], "result": c["result"]} for c in s.p.account.checks_of(person)]
        last = s.p.account.owner.last(person)
        if last:
            r = s.p.account.owner.check_result(last["lover"])
            mine.append({"kind": "account.phone_owner", "lover": r["lover"], "why": r["activity"], "result": r["result"]})
        return mine
