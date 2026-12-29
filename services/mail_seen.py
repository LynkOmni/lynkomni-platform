"""What LynkOmni reads from a business's own mail: the emails with a customer, for that customer's page in LynkCRM.

Two yeses are needed. The business switches the link "mail-crm-page" on (catalog/connections.v1.json), and each mailbox says yes on
its own: a person for their own mailbox, whoever runs the mail for a shared one (mail/src/sold.ts). Then the mail answers over one
sealed line (mail/src/api.ts, /api/side/ask) with the subject, the time and which way each email went, from the day of that yes on.
Never a word of an email, a file, or one that is marked internal or secret. Nothing is kept here: it is asked for each time the page
is opened, so an email that is deleted there is gone here at once."""
import json, time

from services.mail_stops import KEY_LEAST, seal

LINK, ADDRESSES_MOST, ROWS_MOST = "mail-crm-page", 20, 50


class MailSeen:
    def __init__(s, p, post=None, now=time.time):
        """post(url, headers, body) gives (status, text) or raises: the way to a business's mail."""
        s.p, s.post, s.now, s.lines = p, post, now, {}

    def connect(s, business, key, url):
        """The key only this business's mail and LynkOmni know. It comes from the secret store and is never shown again."""
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        if not str(url).startswith("https://"):
            raise ValueError("a business's mail is reached over a locked line only")
        s.lines[business] = (key, url)

    def disconnect(s, business):
        s.lines.pop(business, None)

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
        key, url = s.lines[business]
        body, at = json.dumps({"company": business, "ask": "page", "addresses": addresses[:ADDRESSES_MOST]}, ensure_ascii=False), str(int(s.now()))
        try:
            status, said = s.post(url, {"content-type": "application/json", "x-mail-time": at, "x-mail-seal": seal(key, at, body)}, body)
            got = json.loads(said) if status == 200 else None
            if not isinstance(got, dict) or type(got.get("on")) is not bool or not isinstance(got.get("rows"), list):
                raise ValueError("not an answer")
        except (OSError, ValueError):
            return {"on": True, "away": True, "rows": []}
        return {"on": got["on"], "away": False, "rows": [x for x in map(s._row, got["rows"][:ROWS_MOST]) if x]}

    @staticmethod
    def _row(x):
        if not isinstance(x, dict) or not all(isinstance(x.get(k), str) for k in ("key", "box", "subject")) or type(x.get("at")) is not int or type(x.get("mine")) is not bool:
            return None
        return {"id": x["key"][:200], "box": x["box"][:320], "at": x["at"] // 1000, "mine": x["mine"], "subject": " ".join(x["subject"].split())[:300]}
