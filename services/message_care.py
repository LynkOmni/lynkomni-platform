"""What keeps LynkOmni's messages arriving (CONNECT UPDATE 71.7; build section 13). Four automations of catalog/automations.v1.json:

- message-orchestrator: a service asks once (ask) and the one message engine chooses the way: the person's own settings and the way they really use
  first, then the cheapest, in their language, in quiet hours only what may break them, and never twice for the same thing;
- bounce-handling: an address that does not exist, or keeps refusing, gets no more emails; the person is asked in the app to put it right;
- unsubscribe-within-a-day: who asks to stop is off the news at once, and the record of their consent stays as proof;
- dmarc-reading: the mail providers' daily reports, as totals for each sending domain; staff hear once when something is wrong and once when it is over.

An address is never in an event, a log or a list here: only its lookup digest is kept. Limits live in catalog/emails.v1.json reports."""
import gzip, io, json, time, uuid, zipfile
import xml.etree.ElementTree as ET

from core import emails as E
from core.secrethash import lookup_digest
from services.messages import check_content

R, DAY, COMPANY = E.REG["reports"], 86400, "lynkomni"
HARD, LOW = "no_such_address", ("low", "bad")


class MailReports:
    """What the email delivery partner and the mail providers' own report desks must offer."""
    def daily(self):
        """The aggregate reports that arrived since the last time, as they came: plain, gzip or zip files."""
        raise NotImplementedError
    def reputation(self, domain):
        """high, medium, low or bad; None while the provider has too little to say."""
        raise NotImplementedError


class SandboxMailReports(MailReports):
    """SANDBOX: hands out what a test puts in."""
    def __init__(self): self.files, self.said = [], {}
    def daily(self): f, self.files = self.files, []; return f
    def reputation(self, domain): return self.said.get(domain)


def unpack(data):
    """The report's text from a plain, gzip or zip file, by its bytes. A file that opens to more than the limit, or that is no report, is refused."""
    top = R["max_kb"] * 1024
    try:
        if data[:2] == b"\x1f\x8b": out = gzip.GzipFile(fileobj=io.BytesIO(data)).read(top + 1)
        elif data[:4] == b"PK\x03\x04":
            z = zipfile.ZipFile(io.BytesIO(data)); names = [n for n in z.namelist() if n.lower().endswith(".xml")]
            if len(names) != 1: raise ValueError("a report file holds one report")
            out = z.open(names[0]).read(top + 1)
        else: out = data[:top + 1]
    except (OSError, EOFError, zipfile.BadZipFile): raise ValueError("this file is damaged") from None
    if len(out) > top: raise ValueError("this file is too big for a report")
    return out


def read_report(data):
    """One aggregate report (the open DMARC format): who wrote it, its own number, the domain, its days and the totals. Whole numbers only."""
    text = unpack(data)
    if b"<!DOCTYPE" in text or b"<!ENTITY" in text: raise ValueError("a report never declares its own words")          # such files can make a reader load or grow without end
    try: root = ET.fromstring(text)
    except ET.ParseError: raise ValueError("this is no report") from None
    for x in root.iter(): x.tag = x.tag.rsplit("}", 1)[-1]
    at = lambda path: (root.findtext(path) or "").strip()
    who, number, domain, end = at("report_metadata/org_name"), at("report_metadata/report_id"), at("policy_published/domain").lower(), at("report_metadata/date_range/end")
    if root.tag != "feedback" or not (who and number and domain) or not (end.isascii() and end.isdigit()): raise ValueError("this is no report")
    out = {"from": who, "number": number, "domain": domain, "until": int(end), "messages": 0, "passed": 0, "failing_senders": 0}; bad = set()
    for r in root.iter("record"):
        n = (r.findtext("row/count") or "").strip()
        if not (n.isascii() and n.isdigit()): raise ValueError("a count is a whole number")
        ok = "pass" in ((r.findtext("row/policy_evaluated/dkim") or "").strip().lower(), (r.findtext("row/policy_evaluated/spf") or "").strip().lower())
        out["messages"] += int(n); out["passed"] += int(n) if ok else 0
        if not ok: bad.add((r.findtext("row/source_ip") or "").strip())
    return {**out, "failing_senders": len(bad)}


def judge(domain, messages, passed, last, now, reputation=None):
    """What is wrong with a sending domain; an empty list when nothing is."""
    out = []
    if messages >= R["min_messages"] and (messages - passed) * 10000 > R["fail_max_bp"] * messages: out.append("mail_proof")
    if last is not None and now - last > R["silent_days"] * DAY: out.append("mail_silent")
    if reputation in LOW: out.append("mail_reputation")
    return out


class MessageCare:
    def __init__(s, p, reports=None):
        s.p, s.db, s.reports = p, p.c.store.db, reports or SandboxMailReports()
        s.db.executescript("""create table if not exists mc_stopped(address text primary key, why text, at real);
        create table if not exists mc_soft(address text, at real);
        create table if not exists mc_asks(id text primary key, what text, data text);
        create table if not exists mc_reports(source text, number text, domain text, until real, messages integer, passed integer, senders integer, primary key(source, number));
        create table if not exists mc_wrong(domain text, what text, since real, primary key(domain, what));""")
    def _event(s, subject, type_, what, data, now):
        """The facts wait here; the event carries only their number, never an address or a person."""
        i = uuid.uuid4().hex; s.db.execute("insert into mc_asks values(?,?,?)", (i, what, json.dumps(data))); s.db.commit()
        s.p.c.store.append(subject, "server", type_, {"ref": i}, id_=i)
        return s.p.flow.on_event(subject, {"id": i, "type": type_, "payload": {"ref": i}}, now=now)
    def _take(s, i, what):
        r = s.db.execute("select data from mc_asks where id=? and what=?", (i, what)).fetchone()
        if r is None: return None
        s.db.execute("delete from mc_asks where id=?", (i,)); s.db.commit(); return json.loads(r[0])

    # ---- one door for every service's message
    def ask(s, kind, person, about, business=None, lang="en", country=None, record=None, facts=None, consent=False, now=None):
        """A service says what happened and to whom; how it reaches them is never the service's choice. about is the event it is about."""
        s.p.notifier.kind(kind); check_content(facts)
        if business and s.p.flow.is_test(business): return {"state": "not_sent", "reason": "test_copy"}
        r = s._event(person, "NotificationRequested", "message", {"kind": kind, "person": person, "about": about, "business": business, "lang": lang, "country": country, "record": record, "facts": facts, "consent": consent is True}, time.time() if now is None else now)
        return {k: v for k, v in r[0].items() if k not in ("automation", "level")} if r else {"state": "not_sent"}
    def deliver(s, i, now):
        a = s._take(i, "message")
        if a is None: return None
        ways = tuple(c for c in ("bell", "push", "email", "text") if c != "email" or s.db.execute("select 1 from wi_bounced where person=?", (a["person"],)).fetchone() is None)
        r = s.p.notice_care.notify(a["kind"], a["person"], a["about"], now, facts=a["facts"], record=a["record"], lang=a["lang"], country=a["country"], business=a["business"], consent=a["consent"], contacts=ways)   # the person's own choices first (NOTICE)
        return {"state": r["state"], "channels": r.get("channels", []), **({"reason": r["reason"]} if r.get("reason") else {})}

    # ---- emails that come back
    def bounced(s, address, why, person=None, now=None):
        """From the delivery partner's report. HARD stops the address at once; anything else (a full mailbox, a busy server) only when it keeps happening."""
        now = time.time() if now is None else now; d = lookup_digest(address.strip().lower())
        if s.db.execute("select 1 from mc_stopped where address=?", (d,)).fetchone(): return False
        if why != HARD:
            s.db.execute("delete from mc_soft where at<?", (now - R["soft_days"] * DAY,)); s.db.execute("insert into mc_soft values(?,?)", (d, now)); s.db.commit()
            if s.db.execute("select count(*) from mc_soft where address=?", (d,)).fetchone()[0] < R["soft_limit"]: return False
        return bool(s._event(f"mail:{d[:16]}", "EmailBounced", "bounce", {"address": d, "why": why, "person": person, "news": address.strip().lower()}, now))
    def stop(s, i, now):
        a = s._take(i, "bounce")
        if a is None: return None
        s.db.execute("insert or ignore into mc_stopped values(?,?,?)", (a["address"], a["why"], now)); s.db.execute("delete from mc_soft where address=?", (a["address"],))
        s.db.execute("update newsletter set state='bounced' where email=? and state in ('pending','confirmed')", (a["news"],)); s.db.commit()
        if a["person"]: s.p.account.ways.email_bounced(a["person"], now)          # the account checkup's first item asks for a working way
        return {"stopped": 1, "asked_in_app": bool(a["person"])}
    def stopped(s, address): return s.db.execute("select 1 from mc_stopped where address=?", (lookup_digest(address.strip().lower()),)).fetchone() is not None
    def works(s, address, person=None):
        """Its owner confirmed it again with a code: emails start again."""
        s.db.execute("delete from mc_stopped where address=?", (lookup_digest(address.strip().lower()),)); s.db.execute("delete from mc_soft where address=?", (lookup_digest(address.strip().lower()),)); s.db.commit()
        if person: s.p.account.ways.email_works(person)

    # ---- leaving LynkOmni's news
    def leave(s, address, how, now=None):
        """By the button in the email, by a reply, or by marking it as unwanted. The one who asks is never told whether the address was on the list."""
        if how not in ("button", "reply", "unwanted"): raise ValueError("how it was asked is button, reply or unwanted")
        s._event(f"mail:{lookup_digest(address.strip().lower())[:16]}", "UnsubscribeRequested", "leave", {"address": address.strip().lower(), "how": how}, time.time() if now is None else now); return {"status": "unsubscribed"}
    def remove(s, i, now):
        a = s._take(i, "leave")
        if a is None: return None
        r = s.db.execute("select consent_id from newsletter where email=? and state in ('pending','confirmed')", (a["address"],)).fetchone()
        if r is None: return None
        s.db.execute("update newsletter set state='unsubscribed' where email=?", (a["address"],)); s.db.commit(); return {"removed": 1, "consent": r[0], "how": a["how"]}

    # ---- the mail providers' reports
    def read(s, now):
        """Yesterday's reports. A report counts once; one that cannot be read is counted as unread, never guessed."""
        unread = 0
        for f in s.reports.daily():
            try: r = read_report(f)
            except ValueError: unread += 1; continue
            if r["domain"] in E.REG["proof"]["domains"]: s.db.execute("insert or ignore into mc_reports values(?,?,?,?,?,?,?)", (r["from"], r["number"], r["domain"], r["until"], r["messages"], r["passed"], r["failing_senders"]))
        s.db.commit(); out = []
        for d in E.REG["proof"]["domains"]:
            week = "from mc_reports where domain=? and until>? and until<=?"; n, ok = s.db.execute(f"select coalesce(sum(messages),0), coalesce(sum(passed),0) {week}", (d, now - 7 * DAY, now)).fetchone()
            last = s.db.execute("select max(until) from mc_reports where domain=?", (d,)).fetchone()[0]; wrong = set(judge(d, n, ok, last, now, s.reports.reputation(d)))
            had = {r[0] for r in s.db.execute("select what from mc_wrong where domain=?", (d,))}
            for what, over in [(w, False) for w in sorted(wrong - had)] + [(w, True) for w in sorted(had - wrong)]:
                s.db.execute("delete from mc_wrong where domain=? and what=?" if over else "insert into mc_wrong values(?,?,?)", (d, what) if over else (d, what, now))
                out.append({"domain": d, "what": what, "over": over, "messages": n, "passed": ok})
        s.db.commit()
        for x in out: s.p.c.store.append(COMPANY, "server", "control.alert", {"what": "over" if x["over"] else "told", "kind": x["what"], "id": x["domain"], "now": {"good": x["passed"], "all": x["messages"]}, "before": None})
        return {"alerts": out, "unread": unread} if out or unread else None


def register(flow, p):
    c = p.message_care
    flow.handle("message-orchestrator", lambda f, m, pl, now: c.deliver(pl["ref"], now))
    flow.handle("bounce-handling", lambda f, m, pl, now: c.stop(pl["ref"], now))
    flow.handle("unsubscribe-within-a-day", lambda f, m, pl, now: c.remove(pl["ref"], now))
    flow.handle("dmarc-reading", lambda f, m, pl, now: c.read(now) if m == COMPANY else None)
