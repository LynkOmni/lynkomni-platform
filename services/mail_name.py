"""A business's automatic emails (receipts, orders, invoices, bookings) in the business's own name.

LynkOmni writes the email (core/emails.py compose, own=True) and hands it over one sealed line to the business's own mail
(mail/src/named.ts), which sends it from the mailbox the business chose. A refusal, a silence or a business that isn't joined
means the email goes out from LynkOmni's own sender at once (services/emails.py for_business): no customer waits for a receipt.
The same email always has the same key, so one handed over twice goes out once. Nothing of an email is kept here."""
import json, time
from email.utils import getaddresses

from services.mail_stops import KEY_LEAST, seal

TRIES = 2


class MailNames:
    def __init__(s, post=None, now=time.time):
        """post(url, headers, body) gives (status, text) or raises: the way out to a business's mail."""
        s.post, s.now, s.lines, s.why = post, now, {}, {}

    def connect(s, business, key, url):
        """The key only this business's mail and LynkOmni know. It comes from the secret store and is never shown again."""
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        if not str(url).startswith("https://"):
            raise ValueError("a business's mail is reached over a locked line only")
        s.lines[business] = (key, url)

    def disconnect(s, business):
        s.lines.pop(business, None)

    def joined(s, business):
        return bool(s.post) and business in s.lines

    def send(s, business, kind, key, message, record=None):
        """True once the business's mail took it. Only the count of each reason is kept, never the email or who it was for."""
        secret, url = s.lines[business]
        (name, address), = getaddresses([message["To"]])
        text, page = message.get_body(("plain",)), message.get_body(("html",))
        body = json.dumps({"company": business, "key": f"{kind}.{key}", "kind": kind, "to": {"name": name, "address": address}, "subject": message["Subject"],
                           "text": text.get_content(), "html": page.get_content() if page else "", "about": record or "", "link": ""}, ensure_ascii=False)
        for _ in range(TRIES):
            at = str(int(s.now()))
            try:
                status, said = s.post(url, {"content-type": "application/json", "x-mail-time": at, "x-mail-seal": seal(secret, at, body)}, body)
                got = json.loads(said) if status == 200 else {}
            except (OSError, ValueError):
                got, status = {}, 0
            if status == 200 and got.get("sent") is True:
                return True
            why = got.get("no") if status == 200 else "away" if status == 0 or status >= 500 else "not_from_here"
            if why != "away":
                break
        why = why if why in ("off", "domain", "full", "address", "wrong", "away", "not_from_here") else "wrong"
        s.why[(business, why)] = s.why.get((business, why), 0) + 1
        return False
