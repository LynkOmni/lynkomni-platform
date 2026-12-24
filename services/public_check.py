"""Report a fake (CHECK UPDATE, build section 5; catalog/automations.v1.json check-report-fake): what a visitor or a signed-in person
reports from lynkomni.com/verify becomes a safety report (LORPT-) for the safety desk.

What the person wrote is kept only in the PII vault; the report holds the vault reference and the text's fingerprint, never the words.
Who reported is seen by safety and security staff only and is never told to anyone else. A signed-in person also gets a LynkSupport
case, where a person answers them; a visitor without an account gets the report number. A report never acts by itself: nobody and
nothing is blocked, hidden or accused because of it."""
import hashlib

WHAT = ("message", "link", "document", "product", "person")
MAX_WHERE = 500


class FakeReports:
    def __init__(s, platform): s.p = platform

    def report(s, what, where, person=None):
        """{"report", "case"}. Raises ValueError when the kind is unknown or nothing was said about where it was seen."""
        where = " ".join((where or "").split())
        if what not in WHAT: raise ValueError("choose what is fake")
        if not where: raise ValueError("say where it was seen")
        where = where[:MAX_WHERE]
        ref = s.p.vault.put(person or "visitor", "fake_report", where)
        rid = s.p.safety.report(person, f"fake_{what}", {"where_ref": ref, "where_sha256": hashlib.sha256(where.encode("utf-8")).hexdigest()})
        return {"report": rid, "case": s.p.support.open_case(person, "report_fake") if person else None}


def register(flow, platform):
    def report_fake_run(f, subject, payload, now):
        r = platform.fake_reports.report(payload.get("what"), payload.get("where"), payload.get("person"))
        return {**r, "why": "someone reported a fake; the safety desk reads it, and nothing happens to anyone by itself"}
    flow.handle("check-report-fake", report_fake_run)
