"""Newsletter: double opt-in, explicit consent, minimal data, one-click unsubscribe. Nothing is pre-ticked and nobody is subscribed until they confirm.
The mailer is a separate adapter: this module returns the message to send and never claims it was delivered."""
import re, time
from core.capability import Capabilities
TOPICS = {"product", "merchant", "developer", "company", "blog"}
OFTEN, PAUSES = ("every_issue", "weekly", "monthly"), (30, 90)
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")

class Newsletter:
    CONSENT_VERSION = "newsletter-v1"
    def __init__(s, p):
        s.p, s.db = p, p.c.store.db
        s.caps = Capabilities(s.db)
        s.db.executescript("""create table if not exists newsletter(email text primary key, language text, country text, topics text, state text, consent_id text, consent_version text, created real, confirmed real, last_try real);""")
    def subscribe(s, email, language, country, topics, consent, honeypot="", now=None):
        now = now or time.time(); generic = {"status": "check_your_email"}      # the answer never reveals whether an address is already subscribed
        if honeypot: return generic                                              # a bot filled the hidden field: store nothing
        if not consent: raise ValueError("consent is required and cannot be pre-ticked")
        if not _EMAIL.match(email or "") or not set(topics) <= TOPICS: raise ValueError("invalid email or topic")
        email = email.strip().lower(); row = s.db.execute("select state, last_try from newsletter where email=?", (email,)).fetchone()
        if row and row[1] and now - row[1] < 3600: return generic                # at most one confirmation email per hour per address
        consent_id = s.p.ids.assign("CNS", "nl:" + email)
        s.db.execute("insert or replace into newsletter values(?,?,?,?,?,?,?,?,?,?)", (email, language, country, ",".join(sorted(topics)), "confirmed" if row and row[0] == "confirmed" else "pending", consent_id, s.CONSENT_VERSION, now, None, now)); s.db.commit()
        if row and row[0] == "confirmed": return generic
        return {**generic, "mail": {"to": email, "language": language, "confirm_token": s.caps.issue("newsletter_confirm", email, "confirm", ttl=48 * 3600, now=now)}}
    def confirm(s, token, now=None):
        email = s.caps.verify(token, "newsletter_confirm", "confirm", now=now)["subject"]
        s.db.execute("update newsletter set state='confirmed', confirmed=? where email=?", (now or time.time(), email)); s.db.commit(); return {"status": "subscribed"}
    def unsubscribe_token(s, email, now=None): return s.caps.issue("newsletter_unsubscribe", email, "unsubscribe", ttl=3650 * 86400, single_use=False, now=now)
    def unsubscribe(s, token, now=None):
        email = s.caps.verify(token, "newsletter_unsubscribe", "unsubscribe", now=now, consume=False)["subject"]
        s.db.execute("update newsletter set state='unsubscribed' where email=?", (email,)); s.db.commit(); return {"status": "unsubscribed"}   # one click, no login
    def state(s, email): r = s.db.execute("select state from newsletter where email=?", (email.lower(),)).fetchone(); return r[0] if r else None
    def delete(s, email): s._more(); s.db.execute("delete from newsletter where email=?", (email.lower(),)); s.db.execute("delete from newsletter_choice where email=?", (email.lower(),)); s.db.commit()   # the consent record id stays, the address does not

    # ---- the reader's own choices, behind the private link in every letter (ts/src/letterpage.ts): no sign-in, and the answer never holds the address
    def _mine(s, token, now): return s.caps.verify(token, "newsletter_choices", "choose", now=now, consume=False)["subject"]
    def choices_token(s, email, now=None): return s.caps.issue("newsletter_choices", email.lower(), "choose", ttl=3650 * 86400, single_use=False, now=now)
    def _more(s): s.db.execute("create table if not exists newsletter_choice(email text primary key, often text, paused_until real)")
    def choices(s, token, now=None):
        now = now or time.time(); email = s._mine(token, now); s._more()
        r = s.db.execute("select language, topics, state from newsletter where email=?", (email,)).fetchone(); c = s.db.execute("select often, paused_until from newsletter_choice where email=?", (email,)).fetchone() or ("every_issue", None)
        return {"state": r[2] if r else "left", "language": r[0] if r else "", "topics": sorted(x for x in (r[1] if r else "").split(",") if x), "often": c[0], "paused_until": c[1] if c[1] and c[1] > now else None}
    def choose(s, token, topics=None, often=None, language=None, pause_days=None, now=None):
        """Changes only what is given; pause_days 0 ends a pause. Somebody who left chooses nothing here: they join again."""
        now = now or time.time(); email = s._mine(token, now); was = s.choices(token, now)
        if was["state"] != "confirmed": raise ValueError("this reader is not on the list")
        if topics is not None and (not topics or not set(topics) <= TOPICS): raise ValueError("choose at least one of the lists")
        if often is not None and often not in OFTEN: raise ValueError("choose how often")
        if pause_days not in (None, 0, *PAUSES): raise ValueError("choose one of the pauses")
        s.db.execute("update newsletter set topics=?, language=? where email=?", (",".join(sorted(was["topics"] if topics is None else set(topics))), language or was["language"], email))
        s.db.execute("insert or replace into newsletter_choice values(?,?,?)", (email, often or was["often"], was["paused_until"] if pause_days is None else now + pause_days * 86400 if pause_days else None)); s.db.commit(); return s.choices(token, now)
    def may_send(s, email, topic, now=None):
        """Whether this reader's own choices let a letter of this list go now; how often is counted by the sending engine."""
        now = now or time.time(); s._more(); r = s.db.execute("select topics, state from newsletter where email=?", (email.lower(),)).fetchone(); c = s.db.execute("select paused_until from newsletter_choice where email=?", (email.lower(),)).fetchone()
        return bool(r and r[1] == "confirmed" and topic in r[0].split(",") and not (c and c[0] and c[0] > now))
