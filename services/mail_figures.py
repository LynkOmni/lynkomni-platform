"""LynkStat, LynkGrow and a business's own mail.

LynkStat shows how much came, left and still waits: three numbers for the whole business, asked over the sealed line, never a mailbox, a
person or an address. When the mail doesn't answer, or isn't joined, there is no number, never a zero.

One email to many (mail/src/merge.ts) counts in LynkGrow's limits: nobody gets more offers of a business in a week than catalog/campaigns.v1.json
allows, whichever service sent them. The mail asks before each part leaves; the others are counted at that moment, once for each email. What
is kept is a digest of the address and the times of the last week."""
import json, os, threading

from services.improvements import Table

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "campaigns.v1.json"), encoding="utf-8") as _f:
    CAPS = json.load(_f)["caps"]
STAT, GROW, FRESH_S, ADDRESSES_MOST = "stat-mail-figures", "grow-mail-merge", 900, 1000
NAMES = {"came": "emails_in", "left": "emails_out", "waiting": "emails_waiting"}


class MailFigures:
    def __init__(s, p):
        s.p, s.had, s.lock = p, {}, threading.RLock()
        s.sent = Table(p.c.store.db, "mail_offers")

    # ---- LynkStat
    def figures(s, business, days=30):
        """{"emails_in", "emails_out", "emails_waiting"}, each only when it is known."""
        seen, now = s.p.mail_seen, s.p.mail_work.now()
        if business not in seen.lines or not seen.post or not s.p.shared.link_on(business, STAT):
            return {}
        old = s.had.get((business, days))
        if not old or not 0 <= now - old[0] < FRESH_S:
            got = seen._ask(business, {"ask": "sums", "days": days})
            if got is None:
                return {}
            s.had[(business, days)] = old = (now, {NAMES[k]: got[k] for k in NAMES if type(got.get(k)) is int and got[k] >= 0})
        return dict(old[1])

    # ---- LynkGrow's limit for each person
    def _slot(s, business, address):
        return f"{business}|{s.p.mail_stops._d(address)}"

    def count(s, business, address):
        """How many offers this address had from the business in the last week, by email to many."""
        cut = s.p.mail_work.now() - CAPS["days"] * 86400
        return sum(1 for t in (s.sent.get(s._slot(business, address)) or {}).values() if t > cut)

    def room(s, business, q):
        """Who among these has had enough this week. With a key, one for each email to many, the others are counted: once for that email, however
        often it is asked, because its parts leave on several days and an answer can get lost."""
        l, key = q.get("addresses"), q.get("key")
        if not isinstance(l, list) or not len(l) <= ADDRESSES_MOST or not all(isinstance(a, str) and "@" in a and len(a) <= 320 for a in l) or key is not None and not (isinstance(key, str) and 0 < len(key) <= 100):
            raise ValueError("this question can't be read")
        if not s.p.shared.link_on(business, GROW):
            return {"full": []}
        with s.lock:
            now, most, full = s.p.mail_work.now(), CAPS["per_channel"]["email"], []
            cut = now - CAPS["days"] * 86400
            for a in l:
                slot = s._slot(business, a)
                had = {k: t for k, t in (s.sent.get(slot) or {}).items() if t > cut}
                if key in had:
                    continue
                if len(had) >= most:
                    full.append(a)
                elif key:
                    s.sent.put(slot, {**had, key: now})
            return {"full": full}
