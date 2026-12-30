"""What LynkOmni reads from a business's own mail: the emails with a customer, for that customer's page in LynkCRM.

Two yeses are needed. The business switches the link "mail-crm-page" on (catalog/connections.v1.json), and each mailbox says yes on
its own: a person for their own mailbox, whoever runs the mail for a shared one (mail/src/sold.ts). Then the mail answers over one
sealed line (mail/src/api.ts, /api/side/ask) with the subject, the time and which way each email went, from the day of that yes on.
Never a word of an email, a file, or one that is marked internal or secret. Nothing is kept here: it is asked for each time the page
is opened, so an email that is deleted there is gone here at once."""
import datetime, json, time

from services.mail_calendar_partners import SCOPES, MailCalendar
from services.mail_stops import KEY_LEAST, seal

LINK, ADDRESSES_MOST, ROWS_MOST = "mail-crm-page", 20, 50


class MailSeen:
    def __init__(s, p, post=None, now=time.time):
        """post(url, headers, body) gives (status, text) or raises: the way to a business's mail."""
        s.p, s.post, s.now, s.lines, s.said, s.tell = p, post, now, {}, {}, []

    def connect(s, business, key, url):
        """The key only this business's mail and LynkOmni know. It comes from the secret store and is never shown again."""
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        if not str(url).startswith("https://"):
            raise ValueError("a business's mail is reached over a locked line only")
        s.lines[business] = (key, url)

    def disconnect(s, business):
        s.lines.pop(business, None)

    def _ask(s, business, question):
        """One sealed question to the business's own mail; None when it doesn't answer properly."""
        key, url = s.lines[business]
        body, at = json.dumps({"company": business, **question}, ensure_ascii=False), str(int(s.now()))
        try:
            status, said = s.post(url, {"content-type": "application/json", "x-mail-time": at, "x-mail-seal": seal(key, at, body)}, body)
            got = json.loads(said) if status == 200 else None
        except (OSError, ValueError):
            return None
        return got if isinstance(got, dict) else None

    # ---- a person's own mailbox and calendar for the deals they work on (catalog/crm.v1.json deal_room) -----------------------------
    def for_person(s, business, address):
        """The email and calendar provider of a person whose mailbox is the business's own mail, or None when that isn't joined."""
        return OwnMail(s, business, address) if s.post and business in s.lines else None

    def heard(s, business, request, ref, yes):
        """The person said yes or no in their mail, or ended it: only this, over the sealed line, makes a connection live (LiveDealRoom.answer)."""
        s.said[(business, request)] = {"ref": ref, "granted": yes}
        for tell in s.tell:
            tell(business, request, ref, yes)

    def emails(s, business, record):
        """{"on", "away", "rows"}: on says whether anything is shared at all; away that the mail didn't answer, so nobody takes it for "no emails"."""
        off = {"on": False, "away": False, "rows": []}
        if not s.post or business not in s.lines or not s.p.shared.link_on(business, LINK):
            return off
        r = s.p.crm.recs.get(record)
        if not r or r["merchant"] != business:
            raise KeyError("no such customer")
        addresses = [a for a in [s.p.mail_stops._address(business, record)] if a]
        if not addresses:
            return {**off, "on": True}
        got = s._ask(business, {"ask": "page", "addresses": addresses[:ADDRESSES_MOST]})
        if got is None or type(got.get("on")) is not bool or not isinstance(got.get("rows"), list):
            return {"on": True, "away": True, "rows": []}
        return {"on": got["on"], "away": False, "rows": [x for x in map(s._row, got["rows"][:ROWS_MOST]) if x]}

    @staticmethod
    def _row(x):
        if not isinstance(x, dict) or not all(isinstance(x.get(k), str) for k in ("key", "box", "subject")) or type(x.get("at")) is not int or type(x.get("mine")) is not bool:
            return None
        return {"id": x["key"][:200], "box": x["box"][:320], "at": x["at"] // 1000, "mine": x["mine"], "subject": " ".join(x["subject"].split())[:300]}


class OwnMail(MailCalendar):
    """The deal room's door (services/mail_calendar_partners.py) to a person's mailbox in the business's own mail (mail/src/doors.ts).

    It answers "pending" until the person says yes in their mail; from then on it hands over the subject, the time and who outside took
    part, dated from the yes. Nobody can ask for a mailbox and be told whether it exists: no answer and no mailbox look the same."""
    def __init__(s, seen, business, address):
        s.seen, s.business, s.address = seen, business, address

    def ask(s, request_id, scope):
        if not (isinstance(request_id, str) and request_id):
            return {"ok": False, "reason": "request_needed"}
        if scope not in SCOPES:
            return {"ok": False, "reason": "scope_unknown"}
        got = s.seen._ask(s.business, {"ask": "join", "request": request_id, "scope": scope, "person": s.address})
        return {"ok": True, "request_id": request_id, "state": "pending"} if got and got.get("ok") is True else {"ok": False, "reason": "not_joined"}

    def end(s, consent_ref):
        got = s.seen._ask(s.business, {"ask": "end", "ref": consent_ref})
        return {"ok": bool(got and got.get("ok") is True)}

    def items(s, consent_ref, scope, since):
        first = int(datetime.datetime.fromisoformat(since + "T00:00:00+00:00").timestamp()) * 1000
        got = s.seen._ask(s.business, {"ask": "read", "ref": consent_ref, "since": first})
        return [x for x in map(s._item, (got or {}).get("rows") or []) if x] if got and got.get("on") is True else []

    @staticmethod
    def _item(x):
        if not isinstance(x, dict) or not isinstance(x.get("uid"), str) or not x["uid"] or not isinstance(x.get("subject"), str) or not all(type(x.get(k)) is int for k in ("seq", "at", "minutes")) or not isinstance(x.get("people"), list):
            return None
        at = datetime.datetime.fromtimestamp(x["at"] // 1000, datetime.timezone.utc)
        return {"uid": x["uid"][:300], "seq": x["seq"], "subject": " ".join(x["subject"].split())[:300], "at": at.strftime("%Y-%m-%dT%H:%MZ"), "minutes": x["minutes"],
                "people": [p for p in x["people"] if isinstance(p, str)][:50], "private": False, "cancelled": x.get("cancelled") is True}

    def put(s, consent_ref, event):
        at = event["at"]                                                     # a day (a task) or a time in UTC (a meeting), as the deal room writes them
        when = datetime.datetime.fromisoformat((at + "T00:00:00" if len(at) == 10 else at.rstrip("Z")) + "+00:00")
        got = s.seen._ask(s.business, {"ask": "put", "ref": consent_ref, "event": {"uid": event["uid"], "title": event["title"], "at": int(when.timestamp()) * 1000, "minutes": event["minutes"], "cancelled": bool(event.get("cancelled"))}})
        return {"ok": bool(got and got.get("ok") is True)}
