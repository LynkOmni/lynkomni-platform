"""The email and calendar partner (enterprise step 11, CRM-03B; catalog/crm.v1.json deal_room; providers/registry.v1.json mail_calendar).

A person connects their own mailbox and their own calendar, each with its own consent on the provider's own page: nobody connects
another person's, and LynkOmni never sees the password and keeps only the provider's consent reference. Only the provider's
answer, written by the cloud, makes a connection live, and the person ends it at any time. The providers' own interfaces are free
(who_pays none). Connections stay "Coming to your country soon." until the application is approved; the deal room's notes, tasks
and planned meetings work everywhere meanwhile. The sandbox below and its TypeScript twin (ts/src/dealroomlive.ts
SandboxMailCalendar) are used until then.

Rules every adapter keeps: only an item's id, change number, subject, time and who took part are handed over, never the message
or an attachment; items are handed over only for a consent reference the cloud holds and only from the day of consent; the
sandbox answers "pending" and never claims a consent.
"""

SCOPES = ("calendar", "email")
FIELDS = ("uid", "seq", "subject", "at", "minutes", "people", "private", "cancelled")


class MailCalendar:
    def ask(self, request_id, scope):
        raise NotImplementedError

    def end(self, consent_ref):
        raise NotImplementedError

    def items(self, consent_ref, scope, since):
        raise NotImplementedError

    def put(self, consent_ref, event):
        raise NotImplementedError


class SandboxMailCalendar(MailCalendar):
    """SANDBOX: accepts a request and answers "pending"; hands over only the sample items a test put in, without their words."""
    def __init__(self):
        self.sample, self.calendars, self.ended = {}, {}, []

    def ask(self, request_id, scope):
        if not (isinstance(request_id, str) and request_id):
            return {"ok": False, "reason": "request_needed"}
        if scope not in SCOPES:
            return {"ok": False, "reason": "scope_unknown"}
        return {"ok": True, "request_id": request_id, "state": "pending", "status": "sandbox"}

    def end(self, consent_ref):
        self.ended.append(consent_ref)
        return {"ok": isinstance(consent_ref, str) and bool(consent_ref), "status": "sandbox"}

    def items(self, consent_ref, scope, since):
        return [{k: x[k] for k in FIELDS if k in x} for x in self.sample.get(consent_ref, []) if x["at"][:10] >= since]

    def put(self, consent_ref, event):
        kept = [e for e in self.calendars.get(consent_ref, []) if e["uid"] != event["uid"]]
        self.calendars[consent_ref] = kept + [dict(event)]
        return {"ok": True, "status": "sandbox"}
