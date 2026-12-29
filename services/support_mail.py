"""LynkOmni's own support by email (SUPPORT, every way in makes the same ticket): an email to one of LynkOmni's support addresses opens a ticket for its desk, an answer
joins the same ticket, and what the helper writes goes back by email. Arriving emails keep the same rules as a business's help desk (services/own_help_mail.py).

Rules kept here: whoever writes by email is not signed in, so nothing about an account is said or changed, and the first answer says the same to everybody, whether the
address has an account or not; nobody's account is ever looked up from an email; an account holder is told that an answer waits, never a word of it."""
import datetime as dt
import hashlib
import json
import os
import time

from core import emails as E, mail_in as I, support_route as SR
from services.emails import EmailDesk
from services.message_desk import PATTERNS
from services.own_help_mail import LINES, R, OwnHelpMail
from services.support_phone import LynkOmniDesk

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "contacts.v1.json"), encoding="utf-8") as _f:
    BOXES = {a["address"]: a["opens"] for a in json.load(_f)["inbound"] if a.get("opens")}
HERE, OUT_MB = "_support", SR.REG["automations"]["email"]["out_mb"]


class SupportMail(OwnHelpMail):
    def __init__(s, p):
        s.p, s.db, s.door, s.stopped, s.about, s.desk = p, p.c.store.db, None, None, {}, LynkOmniDesk(p)
        s.db.execute("create table if not exists support_mail(conv text primary key, addr text, sure int, got int, upto int, solved int)"); s.db.execute("create table if not exists support_mail_files(aid text primary key, conv text)")

    # ---- arriving: the shared arrive() asks these
    def address(s, business=HERE, brand="main"): return next(a for a, t in BOXES.items() if t == "general")
    def _at(s, to): t = BOXES.get(I.address(to)); return (HERE, t) if t else None
    def _case(s, ref):
        r = s.db.execute("select conv from convs where case_id=? order by created desc", (ref,)).fetchone(); return s.p.support.get(r[0]) if r else None
    def _take(s, business, topic, mail, addr, who, mark, now):
        sure = mail.get("proven") is True; ref = I.ticket_of(mail); c = s._case(ref) if ref and sure else None
        if c and c["customer"] == who: conv, state = s._join(c, I.own_words(mail.get("text")) or I.question(mail), f"mail:{mark}", now), "joined"
        else: conv, state = s._open(who, topic if topic in BOXES.values() else "general", s._lang(None, mail), I.question(mail), addr, sure, f"mail:{mark}", now), "opened"
        out = [f["state"] for f in s.p.attachments.by_email(conv, addr, list(mail.get("files") or [])[:R["files"]], mark)] + ["too_many"] * max(0, len(mail.get("files") or []) - R["files"])
        s.post(now=now); return {"state": state, "ticket": s.p.support.get(conv)["case_id"], **({"files": out} if out else {})}
    def _lang(s, d, mail): return super()._lang(_English, mail)
    def _open(s, who, topic, lang, words, addr, sure, key, now):
        s.desk.ask(who, topic, "", words, lang, None, key, now, signed_in=False); conv = s.db.execute("select conv from support_phone where key=?", (key,)).fetchone()[0]
        s.db.execute("insert into support_mail values(?,?,?,0,0,0)", (conv, s.p.vault.put(f"support_mail:{conv}", "email", addr), int(sure))); s.db.commit(); return conv
    def _join(s, c, words, key, now):
        """An answer joins its ticket and opens a solved one again; after it is closed a new ticket opens for the same person."""
        if c["state"] != "closed":
            s.desk._put(c["conv"], "person", words, now, key)
            if c["state"] in ("pending_customer", "resolved"): s.p.support._state(c["conv"], "in_progress"); s.db.execute("update support_mail set solved=0 where conv=?", (c["conv"],)); s.db.commit()
            return c["conv"]
        old = s.db.execute("select addr,sure from support_mail where conv=?", (c["conv"],)).fetchone()
        if old: conv = s._open(c["customer"], c["category"], c["language"], words, s.p.vault.get(old[0]), old[1], key, now)
        else: s.desk.ask(c["customer"], c["category"], "", words, c["language"], None, key, now, signed_in=False); conv = s.db.execute("select conv from support_phone where key=?", (key,)).fetchone()[0]
        s.p.support._log(conv, "system", "follows", {"case": c["case_id"]}); return conv
    def reply(s, ref, business, text, event):
        """An answer that came to the ticket's own reply address. False when there is no such ticket of LynkOmni's support."""
        c, words = s._case(ref), I.own_words(text)
        if not c: return False
        if words: s._join(c, words, f"mail:{event or hashlib.sha256(f'{ref}|{text}'.encode()).hexdigest()}", time.time() if s.clock is None else s.clock())
        return True
    clock = None

    # ---- what was set aside: only for a lead of LynkOmni's support
    def aside(s, business, by, now=None):
        a = s.p.support._agent(by)
        if not a or a[0] != "support_lead": raise PermissionError("only a lead of LynkOmni's support sees these")
        return [{"id": i, "why": w, "at": at, **{k: v for k, v in json.loads(s.p.vault.get(r)).items() if k in ("from", "name", "subject", "text")}} for i, r, w, at in s.db.execute("select id,ref,why,at from own_help_aside where business=? order by id desc", (HERE,))]

    def open_for(s, by, email, text, lang="en", now=None):
        """A helper writes a question down for somebody who asked in person; the answer goes to their email address. General help only."""
        if not s.p.support._agent(by): raise PermissionError("only LynkOmni's own support writes a question down")
        addr = I.address(email); now = time.time() if now is None else now
        if not addr: return {"state": "nobody"}
        if not str(text or "").strip(): return {"state": "empty"}
        key = f"for:{by}:{hashlib.sha256(f'{addr}|{text}|{int(now)}'.encode()).hexdigest()}"; had = s.db.execute("select conv from support_phone where key=?", (key,)).fetchone()
        if had: return {"state": "opened", "ticket": s.p.support.get(had[0])["case_id"]}                                  # pressed twice: the same ticket
        conv = s._open(s._who(HERE, addr), "general", s._lang(None, {"headers": {"Content-Language": lang}}), str(text).strip()[:R["letters"]], addr, True, key, now)
        s.p.support._log(conv, by, "written_down", {}); s.post(now=now); return {"state": "opened", "ticket": s.p.support.get(conv)["case_id"]}

    # ---- going back
    def letter(s, person, kind, lang):
        """What the email that tells an account holder adds: the ticket's number and its reply address, so that an answer by email joins it. Never a word of it."""
        c = s._case(s.about.get((person, kind))); return {"record": c["case_id"], "reply_to": s._back(c)} if c and c["customer"] == person else {}
    def _back(s, c): return s.p.message_desk.reply_address(HERE, c["case_id"], time.time() if s.clock is None else s.clock())
    def tell(s, conv, now=None):
        """The helper wrote. By email to someone who wrote by email, with the words; to an account holder only that an answer waits."""
        c = s.p.support.get(conv); now = time.time() if now is None else now
        if s.db.execute("select 1 from support_mail where conv=?", (conv,)).fetchone(): return s.post(conv, now)
        n = sum(w["who"] == "person" for w in s.desk.words(conv)); s.about[(c["customer"], "support_answered")] = c["case_id"]
        return s.p.notifier.notify("support_answered", c["customer"], f"support_answered:{c['case_id']}:{n}", now, record=c["case_id"], lang=c["language"])
    def file_checked(s, conv, aid, state):
        """The helper's own file goes to someone who wrote by email once its check is done; one an email cannot carry is said in the ticket's log."""
        if state not in ("safe", "warned") or not s.db.execute("select 1 from support_mail where conv=? and addr!=''", (conv,)).fetchone(): return
        f = s.p.attachments.files.get(aid); c = s.p.support.get(conv)
        if f["by"] in (c["customer"],) or str(f["by"]).startswith("email:"): return
        if f["size"] > OUT_MB * 1048576: s.p.support._log(conv, "system", "file_too_big_for_email", {"file": aid}); return
        s.db.execute("insert or ignore into support_mail_files values(?,?)", (aid, conv)); s.db.commit(); s.post(conv)
    def _files_out(s, c):
        """(their numbers, [(name, bytes)]) of the files that wait for this ticket, as many as one email carries."""
        ids, files, left = [], [], OUT_MB * 1048576
        for (aid,) in s.db.execute("select aid from support_mail_files where conv=? order by rowid limit ?", (c["conv"], R["files"])).fetchall():
            try: got = s.p.attachments.open(aid, {"id": c["customer"], "side": "person"}, download=True)
            except (KeyError, PermissionError): ids.append(aid); continue
            if len(got["data"]) > left: break
            left -= len(got["data"]); ids.append(aid); files.append((got["name"], got["data"]))
        return ids, files
    def _send(s, c, addr, kind, lines, now, files=()):
        door = s.door or getattr(s.p.notifier.sender, "door", None)
        if door is None: return False
        them = {"to": s.p.vault.get(addr), "record": c["case_id"], "reply_to": s._back(c), "lines": lines, "files": files}
        return EmailDesk(door, lambda _: them, today=lambda: dt.datetime.fromtimestamp(now, dt.timezone.utc).date(), stopped=s.stopped).send(c["customer"], kind, c["language"]) == "sent"
    def post(s, conv=None, now=None):
        """Everything people who wrote by email have not been told yet, in order; what does not go stays for the next minute."""
        now = time.time() if now is None else now; sent = 0
        for cv, addr, sure, got, upto, solved in s.db.execute("select conv,addr,sure,got,upto,solved from support_mail where addr!=''" + (" and conv=?" if conv else ""), (conv,) if conv else ()).fetchall():
            c, was = s.p.support.get(cv), (got, upto, solved)
            new = [(n, s.p.vault.get(r)) for n, r in s.db.execute("select n,ref from support_phone where conv=? and who!='person' and n>? order by n", (cv, upto))]
            ids, files = s._files_out(c)
            if new or files:
                said = [" ".join(y.split()) for _, x in new for y in x.split("\n") if y.strip()]; said = [*said[:LINES - 1], " ".join(said[LINES - 1:])] if len(said) > LINES else said
                if s._send(c, addr, "support_answered", said, now, files): got, upto = 1, new[-1][0] if new else upto; s.db.executemany("delete from support_mail_files where aid=?", [(i,) for i in ids])
            elif not got and (not sure or s._send(c, addr, "support_request_received", [E.words(c["language"])["em_support_sign_in"]], now)): got = 1
            if c["state"] == "resolved" and not solved and not [1 for n, _ in new if n > upto] and s._send(c, addr, "support_solved", [], now): solved = 1
            if (got, upto, solved) != was: sent += 1; s.db.execute("update support_mail set got=?,upto=?,solved=? where conv=?", (got, upto, solved, cv)); s.db.commit()
        return sent
    def tidy(s, business=HERE, now=None):
        """The address goes when its ticket is closed and everything was said; what was set aside goes after the days of the register."""
        now = time.time() if now is None else now
        for (cv,) in s.db.execute("select m.conv from support_mail m join convs c on c.conv=m.conv where c.state='closed' and m.addr!=''").fetchall(): s._blank(cv)
        s._drop(HERE, [i for (i,) in s.db.execute("select id from own_help_aside where business=? and at<?", (HERE, int(now) - R["days"] * 86400)).fetchall()])
    def _blank(s, conv): s.p.vault.delete_subject(f"support_mail:{conv}"); s.db.execute("update support_mail set addr='' where conv=?", (conv,)); s.db.commit()
    def forget(s, email):
        """Someone who only ever wrote by email asks to be forgotten: their address, their words and who they were go; the ticket's number and steps stay."""
        a = I.address(email); who = s._who(HERE, a) if a else None; all_ = [cv for (cv,) in s.db.execute("select conv from convs where customer=?", (who,)).fetchall()]
        for cv in all_: s._blank(cv); s.p.vault.delete_subject(cv); s.db.execute("delete from support_phone where conv=?", (cv,)); s.db.execute("update convs set customer='forgotten', account=null where conv=?", (cv,)); s.db.execute("update cases set requester='forgotten' where requester=?", (who,)); s.db.execute("update support_phone_of set person='forgotten' where conv=?", (cv,))
        s.db.commit(); return len(all_)


class _English:
    """An email that does not say its language, or says one LynkOmni does not have, is answered in English."""
    people = ({"langs": ["en"]},)


def arrives(p, mail, now=None):
    """The one door for the delivery partner: every email that comes in, by the address it was sent to. An automatic answer never joins a ticket and never opens a solved one again."""
    now = time.time() if now is None else now; to = I.address(mail.get("to")) or ""; head, tail = PATTERNS["reply"].split("{token}")
    if not (to.startswith(head) and to.endswith(tail)): return (p.support_mail if to in BOXES else p.own_help.mail).arrive({**mail, "to": to}, now)
    if I.automatic(mail): return {"state": "nobody"}
    raw = str(mail["to"]); at = raw.lower().rfind(head)                                          # the token keeps its capitals
    return p.message_desk.reply_email(raw[at + len(head):raw.lower().rfind(tail)], mail.get("text") or "", now, mail.get("files") or (), I.address(mail.get("from")) or "", mail.get("id"))


def register(flow, p):
    """Each minute: what did not go is tried again, and what is no longer needed goes."""
    def clock(kind, subjects, now):
        if kind == "minutely": p.support_mail.post(now=now); p.support_mail.tidy(now=now)
        return []
    flow.on_tick.append(clock)
