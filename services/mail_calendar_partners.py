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
import base64
import datetime
import email.utils
import hashlib
import secrets
import urllib.parse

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


AHEAD_DAYS, PAGES, WAIT_MINUTES = 92, 20, 15                    # meetings to come; pages at most for one look; how long a consent page stays good


def _utc(text):
    """'2027-01-12T09:30Z' from a provider's time, or from the day alone; None when it is neither."""
    try:
        t = datetime.datetime.fromisoformat(text.replace("Z", "+00:00")[:26] if "." in text else text.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return None
    t = t.replace(tzinfo=datetime.timezone.utc) if t.tzinfo is None else t.astimezone(datetime.timezone.utc)
    return t.strftime("%Y-%m-%dT%H:%MZ")


def _minutes(start, end):
    a, b = (datetime.datetime.strptime(x, "%Y-%m-%dT%H:%MZ") for x in (start, end)); return max(0, int((b - a).total_seconds()) // 60)


class ConnectedMailCalendar(MailCalendar):
    """What the two connectors share (providers/connectors.v1.json google_mail_calendar, microsoft_mail_calendar): off until the application is
    approved. Each person gives their own consent on the provider's own page, for one scope at a time; their lasting key goes straight into
    the secret store (`keys`) and is in no answer, record or log. The provider is asked only for the fields in FIELDS, never for a message's
    words, a description or an attachment. Nobody is ever invited: an entry LynkOmni puts in a calendar has no guests."""
    connector = ""

    def __init__(self, connection, keys, back, now=lambda: datetime.datetime.now(datetime.timezone.utc), put_in=None):
        """put_in: which of the provider's entries are LynkOmni's own, by consent; the cloud keeps it, so they never come back as new ones."""
        self.c, self.keys, self.back, self.now, self.asked, self.short, self.put_in = connection, keys, back, now, {}, {}, {} if put_in is None else put_in

    @staticmethod
    def _place(ref):
        return f"mail_calendar/consent/{ref}"

    def ask(self, request_id, scope):
        first = SandboxMailCalendar().ask(request_id, scope)
        if not first["ok"]:
            return first
        state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(48); a = self.c.m["auth"]
        self.asked[state] = {"request": request_id, "scope": scope, "verifier": verifier, "until": self.now() + datetime.timedelta(minutes=WAIT_MINUTES)}
        q = {"client_id": self.c._extra()["client_id"], "redirect_uri": self.back, "response_type": "code", "scope": a["scopes"][scope], "state": state, "code_challenge_method": "S256",
             "code_challenge": base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode(), **a.get("page_adds", {})}
        return {"ok": True, "request_id": request_id, "state": "pending", "page": a["page"] + "?" + urllib.parse.urlencode(q)}

    def came_back(self, state, code):
        """The person is back from the provider's page: their consent for the cloud to write, or None. Each state is good once and for a short time."""
        a = self.asked.pop(state or "", None)
        if not a or not code or a["until"] < self.now():
            return None
        r = self.c.run("token", code=code, back=self.back, verifier=a["verifier"]); got = r.get("answer") or {}
        if r["state"] != "sent" or not got.get("refresh_token") or not self._allowed(a["scope"], got.get("scope", "")):
            return None
        ref = f"mc-{secrets.token_hex(12)}"; self.keys.put(self._place(ref), got["refresh_token"]); self._keep(ref, got)
        return {"request_id": a["request"], "ref": ref, "scope": a["scope"]}

    def _allowed(self, scope, given):
        """The person may untick what was asked for: then nothing is connected."""
        need = [x for x in self.c.m["auth"]["scopes"][scope].split() if x != "offline_access"]; have = {x.rsplit("graph.microsoft.com/", 1)[-1].lower() for x in given.split()}
        return all(x.lower() in have for x in need)

    def _keep(self, ref, got):
        self.short[ref] = (got["access_token"], self.now() + datetime.timedelta(seconds=int(got.get("expires_in") or 300) - 60))
        if got.get("refresh_token"):
            self.keys.put(self._place(ref), got["refresh_token"])                       # some providers change the lasting key at every use

    def _key(self, ref):
        if not self.keys.has(self._place(ref)):
            return None
        have = self.short.get(ref)
        if have and have[1] > self.now():
            return have[0]
        r = self.c.run("renew", refresh_token=self.keys.get(self._place(ref)))
        if r["state"] != "sent" or not (r.get("answer") or {}).get("access_token"):
            return None                                                                 # ended at the provider, or no answer: nothing is read
        self._keep(ref, r["answer"]); return self.short[ref][0]

    def end(self, consent_ref):
        if not self.keys.has(self._place(consent_ref)):
            return {"ok": False, "reason": "consent_needed"}
        if "end" in self.c.m["ops"] and self.c.run("end", key=consent_ref, refresh_token=self.keys.get(self._place(consent_ref)))["state"] != "sent":
            return {"ok": False, "reason": "partner_down"}
        self.keys.drop(self._place(consent_ref)); self.short.pop(consent_ref, None); self.put_in.pop(consent_ref, None)
        return {"ok": True, "ended_at_provider": "end" in self.c.m["ops"]}               # where it is not, the person is told where to end it there too

    def items(self, consent_ref, scope, since):
        """The items from that day on, or None when the provider did not answer in full: then nothing counts as read."""
        key = self._key(consent_ref)
        if scope not in SCOPES or not key:
            return None
        until = (self.now().date() + datetime.timedelta(days=AHEAD_DAYS)).isoformat(); got = (self._events if scope == "calendar" else self._mails)(consent_ref, key, since, until)
        if got is None:
            return None
        ours = {v: k for k, v in self.put_in.get(consent_ref, {}).items()}; out = {}
        for own, x in got:
            if not x["uid"] or not x["at"] or x["at"][:10] < since:
                continue
            x["uid"] = ours.get(own, x["uid"]); x["people"] = sorted({p.strip().lower() for p in x["people"] if p and "@" in p})
            if x["private"]:
                x["subject"] = ""                                                       # a private entry's words stay with the person
            if x["uid"] not in out or x["seq"] > out[x["uid"]]["seq"]:
                out[x["uid"]] = {k: x[k] for k in FIELDS if k in x}
        return sorted(out.values(), key=lambda x: (x["at"], x["uid"]))

    def put(self, consent_ref, event):
        key = self._key(consent_ref); at = _utc(event["at"] if "T" in event["at"] else event["at"] + "T09:00Z")
        if not key or not at:
            return {"ok": False, "reason": "consent_needed" if not key else "time_needed"}
        have = self.put_in.setdefault(consent_ref, {}); eid = have.get(event["uid"]); start = datetime.datetime.strptime(at, "%Y-%m-%dT%H:%MZ"); end = start + datetime.timedelta(minutes=event.get("minutes") or 30)
        if event.get("cancelled"):
            if not eid:
                return {"ok": True}
            r = self.c.run("drop", key=event["uid"], access_token=key, event_id=urllib.parse.quote(eid, safe=""))
            if r["state"] != "sent" and r["http"] not in (404, 410):                     # already gone there is gone
                return {"ok": False, "reason": "partner_down"}
            del have[event["uid"]]; return {"ok": True}
        what = {"key": f"{consent_ref}:{event['uid']}", "access_token": key, "title": event["title"], "start": start.strftime(self.TIME), "end": end.strftime(self.TIME)}
        want = urllib.parse.quote(eid, safe="") if eid else self._new_id(what["key"]); r = self.c.run("change" if eid else "add", event_id=want, **what)
        if r["state"] != "sent" and r["http"] == 409 and not eid:                        # the first try went through and its answer was lost
            r = self.c.run("change", event_id=want, **what); r["ref"] = r["ref"] or want
        if r["state"] != "sent" or not r["ref"]:
            return {"ok": False, "reason": "partner_down"}
        have[event["uid"]] = eid or r["ref"]; return {"ok": True}

    @staticmethod
    def _new_id(key):
        return hashlib.sha256(key.encode()).hexdigest()


class GoogleMailCalendar(ConnectedMailCalendar):
    connector, TIME = "google_mail_calendar", "%Y-%m-%dT%H:%M:%SZ"

    def _events(self, ref, key, since, until):
        out, page = [], ""
        for _ in range(PAGES):
            r = self.c.run("events", key=ref, access_token=key, since=since, until=until, page=urllib.parse.quote(page, safe=""))
            if r["state"] != "sent":
                return None
            for e in r["answer"].get("items") or []:
                t = [_utc((e.get(k) or {}).get("dateTime") or (e.get(k) or {}).get("date")) for k in ("start", "end")]; one = (e.get("originalStartTime") or {})
                uid = (e.get("iCalUID") or "") + (f"@{_utc(one.get('dateTime') or one.get('date'))}" if e.get("recurringEventId") else "")      # each day of a repeating meeting is its own
                out.append((e.get("id"), {"uid": uid, "seq": int(e.get("sequence") or 0), "subject": e.get("summary") or "", "at": t[0], "minutes": _minutes(*t) if all(t) else 0,
                                          "people": [p.get("email") for p in [e.get("organizer") or {}, *(e.get("attendees") or [])]], "private": e.get("visibility") in ("private", "confidential"), "cancelled": e.get("status") == "cancelled"}))
            page = r["answer"].get("nextPageToken") or ""
            if not page:
                return out
        return None

    def _mails(self, ref, key, since, until):
        """Newest first until the day of consent; this permission cannot search, so it stops at the first older message."""
        out, page = [], ""
        for _ in range(PAGES):
            r = self.c.run("mails", key=ref, access_token=key, page=urllib.parse.quote(page, safe=""))
            if r["state"] != "sent":
                return None
            for m in r["answer"].get("messages") or []:
                g = self.c.run("mail", key=ref, access_token=key, id=m["id"])
                if g["state"] != "sent":
                    if g["http"] == 404:
                        continue                                                        # deleted meanwhile
                    return None
                x = g["answer"]; at = datetime.datetime.fromtimestamp(int(x["internalDate"]) / 1000, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
                if at[:10] < since:
                    return out
                h = {}
                for y in (x.get("payload") or {}).get("headers") or []:
                    h.setdefault(y["name"].lower(), []).append(y["value"])
                if set(x.get("labelIds") or []) & {"DRAFT", "SPAM", "TRASH"}:
                    continue
                out.append((x["id"], {"uid": (h.get("message-id") or [""])[0].strip("<> "), "seq": 0, "subject": (h.get("subject") or [""])[0], "at": at, "private": False,
                                      "people": [a for _, a in email.utils.getaddresses(h.get("from", []) + h.get("to", []) + h.get("cc", []))]}))
            page = r["answer"].get("nextPageToken") or ""
            if not page:
                return out
        return None


class MicrosoftMailCalendar(ConnectedMailCalendar):
    connector, TIME = "microsoft_mail_calendar", "%Y-%m-%dT%H:%M:%S"

    def _all(self, op, ref, key, **when):
        out = []
        for _ in range(PAGES):
            r = self.c.run(op, key=ref, access_token=key, skip=len(out), **when)
            if r["state"] != "sent" or r["answer"] is None:
                return None
            out += r["answer"]
            if len(r["answer"]) < 100:
                return out
        return None

    @staticmethod
    def _who(*groups):
        return [(p.get("emailAddress") or {}).get("address") for g in groups for p in (g if isinstance(g, list) else [g or {}])]

    def _events(self, ref, key, since, until):
        got = self._all("events", ref, key, since=since, until=until)
        if got is None:
            return None
        out = []
        for e in got:
            t = [_utc((e.get(k) or {}).get("dateTime")) for k in ("start", "end")]; seq = _utc(e.get("lastModifiedDateTime"))
            out.append((e.get("id"), {"uid": e.get("iCalUId") or "", "seq": int(seq.translate(str.maketrans("", "", "-T:Z"))) if seq else 0, "subject": e.get("subject") or "", "at": t[0], "minutes": _minutes(*t) if all(t) else 0,
                                      "people": self._who(e.get("organizer"), e.get("attendees") or []), "private": (e.get("sensitivity") or "normal") != "normal", "cancelled": bool(e.get("isCancelled"))}))
        return out

    def _mails(self, ref, key, since, until):
        got = self._all("mails", ref, key, since=since)
        return None if got is None else [(m.get("internetMessageId"), {"uid": (m.get("internetMessageId") or "").strip("<> "), "seq": 0, "subject": m.get("subject") or "", "at": _utc(m.get("receivedDateTime")), "private": False,
                                          "people": self._who(m.get("from"), m.get("toRecipients") or [], m.get("ccRecipients") or [])}) for m in got if not m.get("isDraft")]
