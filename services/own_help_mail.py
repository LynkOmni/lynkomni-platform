"""Email as a way into a business's own help desk (SUPPORT, ways in, on every plan): an email becomes a ticket, an answer to it joins the same ticket, and what the
business writes goes back to the customer by email in the business's own look. The rules of one email are core/mail_in.py.

Rules kept here: a customer who writes by email needs no account; their address lives only in the vault and goes when their last ticket is blanked or they ask to be
forgotten; the same email twice is one message; an automatic email is set aside for the desk to look at and never answered, so two machines never write to each
other; a sender the delivery partner could not prove gets no automatic confirmation, never joins an older ticket, and is marked for the helper; an answer that could not be
sent is tried again every minute, and nothing a helper wrote is ever left out."""
import datetime as dt
import hashlib
import json
import time

from core.own_help import no_signs
from core import mail_in as I
from core.secrethash import lookup_digest
from services.emails import EmailDesk
from services.message_desk import PATTERNS

R, PATTERN, LINES = I.R, PATTERNS["email_in_help"], 5
minute = lambda t: int(t // 60)


class OwnHelpMail:
    def __init__(s, k):
        s.k, s.p, s.db, s.door, s.stopped = k, k.p, k.db, None, None
        s.db.execute("create table if not exists own_help_mail(customer text primary key, business text, ref text)")
        s.db.execute("create table if not exists own_help_mail_in(business text, mark text, who text, at int, primary key(business, mark))")
        s.db.execute("create table if not exists own_help_aside(id integer primary key autoincrement, business text, ref text, why text, at int)")

    # ---- the addresses
    def address(s, business, brand="main"):
        """The address customers write to, or forward the business's own support address to; None until the business has its handle."""
        h = s.p.own_look._handle(business)
        if not h or s.k.of(business) is None: return None
        a = PATTERN.replace("{username}", h); return a if brand == "main" else a.replace("@", f"-{brand}@")
    def _at(s, to):
        b = I.box(to, PATTERN)
        if not b: return None
        r = s.p.business.db.execute("select lynkoid from biz where username=?", (b[0],)).fetchone()
        if not r or s.k.of(r[0]) is None: return None
        L = s.p.own_look.of(r[0]); return r[0], b[1] if b[1] == "main" or (L and b[1] in L.now) else "main"

    # ---- arriving
    def _who(s, business, addr): return "mail-" + lookup_digest(f"{business}|{addr}")[:24]
    def _aside(s, business, mail, why, now):
        s._drop(business, [i for (i,) in s.db.execute("select id from own_help_aside where business=? order by id desc limit -1 offset ?", (business, R["aside_max"] - 1)).fetchall()])
        keep = {k: str(mail.get(k) or "")[:R["letters"]] for k in ("from", "name", "subject", "text", "id")} | {"proven": mail.get("proven") is True, "to": str(mail.get("to") or "")}
        n = s.db.execute("insert into own_help_aside(business,ref,why,at) values(?,'',?,?)", (business, why, int(now))).lastrowid
        s.db.execute("update own_help_aside set ref=? where id=?", (s.p.vault.put(f"own_help_aside:{n}", "note", json.dumps(keep, ensure_ascii=False)), n)); s.db.commit()
        return {"state": "aside", "why": why, "id": n}
    def _drop(s, business, ids):
        """What was set aside goes with its words."""
        for i in ids: s.p.vault.delete_subject(f"own_help_aside:{i}"); s.db.execute("delete from own_help_aside where id=? and business=?", (i, business))
        s.db.commit()
    def arrive(s, mail, now=None):
        """One email from the delivery partner. mail["files"]: [(name, bytes)]. Returns {"state": opened, joined, aside, again or nobody}."""
        now = time.time() if now is None else now; at = s._at(mail.get("to"))
        if not at: return {"state": "nobody"}
        business, brand = at; mark = hashlib.sha256(json.dumps([str(mail.get(k) or "") for k in (("id",) if mail.get("id") else ("from", "subject", "text"))]).encode()).hexdigest()
        if s.db.execute("select 1 from own_help_mail_in where business=? and mark=?", (business, mark)).fetchone(): return {"state": "again"}
        addr = I.address(mail.get("from")); who = s._who(business, addr) if addr else ""; lately = s.db.execute("select count(*) from own_help_mail_in where business=? and who=? and at>?", (business, who, int(now) - 3600)).fetchone()[0]
        s.db.execute("insert into own_help_mail_in values(?,?,?,?)", (business, mark, who, int(now))); s.db.execute("delete from own_help_mail_in where at<?", (int(now) - R["days"] * 86400,)); s.db.commit()
        why = I.automatic(mail) or ("too_many" if lately >= R["an_hour"] else None)
        if why == "ours": return {"state": "nobody"}
        if why is None and not I.question(mail): why = "empty"
        return s._aside(business, mail, why, now) if why else s._take(business, brand, mail, addr, who, mark, now)
    @staticmethod
    def addressed(x): return I.address(x) if isinstance(x, str) else ""
    def keep(s, business, addr):
        """The customer behind an address: the address stays in the vault, the desk only has their mark."""
        who = s._who(business, addr)
        if not s.db.execute("select 1 from own_help_mail where customer=?", (who,)).fetchone(): s.db.execute("insert into own_help_mail values(?,?,?)", (who, business, s.p.vault.put(f"own_help_mail:{who}", "email", addr))); s.db.commit()
        return who
    def _take(s, business, brand, mail, addr, who, mark, now):
        d, sure = s.k._desk(business), mail.get("proven") is True
        s.keep(business, addr)
        ref = I.ticket_of(mail); old = next((t for t in d.tickets if t["ref"] == ref and t["customer"] == who), None) if ref and sure else None; origin = f"mail:{mark}"
        if old: r, state, words = None, "joined", I.own_words(mail.get("text")) or I.question(mail); r = s.k.write(business, who, old["id"], words, origin=origin, now=now)
        else: r, state = s.k.ask(business, who, " ".join(str(mail.get("name") or "").split())[:80], I.question(mail), s._lang(d, mail), how="email", brand=brand, origin=origin, now=now), "opened"
        t = s._mark(d.find(r["id"]), sure)
        out = s._files(business, t, who, list(mail.get("files") or []), mark, now); s.k._keep(business, "email_in", t["ref"], now); s.post(business, now); return {"state": state, "ticket": t["ref"], **({"files": out} if out else {})}
    @staticmethod
    def _mark(t, sure):
        """A ticket that is answered by email knows what its customer was told; a new one after a closed one starts again."""
        if t["customer"].startswith("mail-"): t.setdefault("mail", {"sure": sure, "got": False, "upto": 0, "solved": None})
        return t
    def _lang(s, d, mail):
        """The language the email says it is in, when LynkOmni has it; otherwise the desk's own first language."""
        from services.translation import languages
        said = next((str(v) for k, v in (mail.get("headers") or {}).items() if str(k).lower() == "content-language"), "").split(",")[0].strip(); all_ = languages()
        return next((x for x in (said, said.split("-")[0]) if x and x in all_), d.people[0]["langs"][0])
    def _files(s, business, t, who, files, mark, now):
        """Each file joins the ticket and passes the same check as any other; more than the most is said to the helper, never dropped in silence."""
        out = []
        for i, (name, data) in enumerate(files[:R["files"]]):
            f = f"mail-{hashlib.sha256(f'{t['ref']}|{mark}|{i}'.encode()).hexdigest()[:32]}"
            if not data: out.append("empty"); continue
            r = s.k.send_file(business, who, t["id"], f, str(name or "file")[:120], len(data), hashlib.sha256(data).hexdigest(), now=now); out.append(s.p.attachments.put_all(f, {"id": who, "side": "person"}, data) if r["ok"] and r.get("state") == "uploading" else r.get("state") or r.get("why"))
        return out + ["too_many"] * max(0, len(files) - R["files"])

    # ---- what was set aside
    def aside(s, business, by, now=None):
        """The emails no ticket was made of, newest first, for whoever sets the desk up: an automatic answer, a newsletter, or the code another mail service sends."""
        s.k._inside(business, by, now)
        if not s.k._desk(business).may(by, "set_up"): raise PermissionError("only a person who sets the desk up sees these")
        return [{"id": i, "why": w, "at": a, **{k: v for k, v in json.loads(s.p.vault.get(r)).items() if k in ("from", "name", "subject", "text")}} for i, r, w, a in s.db.execute("select id,ref,why,at from own_help_aside where business=? order by id desc", (business,))]
    def make_ticket(s, business, by, id_, now=None):
        """A person says that it is a customer after all."""
        s.aside(business, by, now); now = time.time() if now is None else now; r = s.db.execute("select ref from own_help_aside where id=? and business=?", (id_, business)).fetchone(); mail = json.loads(s.p.vault.get(r[0])) if r else None; addr = I.address(mail["from"]) if mail else None
        if not addr or not I.question(mail): return {"state": "nobody"}
        s._drop(business, [id_]); at = s._at(mail["to"]) or (business, "main"); return s._take(business, at[1], mail, addr, s._who(business, addr), hashlib.sha256(f"aside|{id_}".encode()).hexdigest(), now)

    # ---- going back
    def for_writer(s, business, by, ticket, now=None):
        """An email a colleague sent on becomes the ticket of the person who wrote it. A person at the desk decides it, never the email alone, and the writer is
        marked as not proven, because nobody proved who they are."""
        now = time.time() if now is None else now; s.k._inside(business, by, now); d = s.k._desk(business); t, found = d.sees(by, ticket), d.sent_on(by, ticket)
        if not found: return {"ok": False, "why": "not_found"}
        r = d.for_writer(by, ticket, s._who(business, found["address"]), found["name"], int(now // 60))
        if r["ok"]: s.keep(business, found["address"]); t["mail"].update(got=True, upto=0, solved=None); s.k._keep(business, "ticket_for_writer", t["ref"], now)      # got: no letter goes to somebody who wrote to a colleague, until the helper answers
        return r
    def returned(s, address, now=None):
        """The delivery partner says that an email did not arrive: every open ticket this address has says so to its helper."""
        a, n, now = I.address(address), 0, time.time() if now is None else now
        for b in s.k.businesses() if a else ():
            d, who = s.k.of(b), s._who(b, a); mine = [t for t in d.tickets if t["customer"] == who and "mail" in t and t["answered"] is not None and t["step"] != "solved"]
            for t in mine: d.mail_back(t["id"], int(now // 60)); n += 1
            if mine: s.k._keep(b, "email_returned", mine[-1]["ref"], now)
        return n
    def reply(s, ref, business, text, event):
        """An answer that came to the ticket's own reply address (services/message_desk.py). False when it is no ticket of a help desk."""
        at = s.k.of_ticket(ref)
        if not at or at[0] != business: return False
        words = I.own_words(text)
        r = s.k.write(business, at[1]["customer"], at[1]["id"], words, origin=f"mail:{event}" if event else None) if words else {"ok": False}
        if r["ok"]: t = s._mark(s.k.of(business).find(r["id"]), True); s.k._keep(business, "email_in", t["ref"]); s.post(business, time.time())
        return True
    def _door_open(s): return (s.door or getattr(s.p.notifier.sender, "door", None)) is not None
    def _out(s, t, m):
        """The helper's files that passed their check and did not go yet, as many as one email carries: (their numbers, [(name, bytes)])."""
        ids, files, left = [], [], R["out_mb"] * 1048576
        for x in t["messages"]:
            f = x.get("file")
            if not f or x["from"] != "helper" or f["state"] not in ("safe", "warned") or f["id"] in m.get("files", ()) or len(files) >= R["files"]: continue
            try: got = s.p.attachments.open(f["id"], {"id": t["customer"], "side": "person"}, download=True)
            except (KeyError, PermissionError): ids.append(f["id"]); continue                                                     # taken back or no longer shared: it never goes
            if len(got["data"]) > left: break
            left -= len(got["data"]); ids.append(f["id"]); files.append((got["name"], got["data"]))
        return ids, files
    def _send(s, business, t, kind, lines, now, files=()):
        ref = s.db.execute("select ref from own_help_mail where customer=?", (t["customer"],)).fetchone(); door = s.door or getattr(s.p.notifier.sender, "door", None)
        if not ref or door is None: return False
        s.k.about[(t["customer"], kind)] = (business, t["id"]); more = s.k.letter(t["customer"], kind, t["lang"]); more.pop("link", None)        # their page needs an account; they answer this email instead
        them = {"to": s.p.vault.get(ref[0]), **more, "lines": [*more.get("lines", []), *lines], "files": files}; desk = EmailDesk(door, lambda _: them, today=lambda: dt.datetime.fromtimestamp(now, dt.timezone.utc).date(), stopped=s.stopped)
        return desk.send(t["customer"], kind, t["lang"]) == "sent"
    def post(s, business, now=None):
        """Everything the customers of email tickets have not been told yet, in order. What does not go stays for the next minute."""
        now = time.time() if now is None else now; d, sent = s.k.of(business), 0
        for t in d.tickets if d else ():
            m = t.get("mail")
            if not m or not t["customer"].startswith("mail-"): continue
            new = [(i, no_signs(s.k.in_theirs(t, x, business))) for i, x in enumerate(t["messages"]) if i >= m["upto"] and x["from"] in ("helper", "assistant") and not x["origin"].startswith("merged:") and "file" not in x and x["text"]]; was = dict(m)
            ids, files = s._out(t, m) if s._door_open() else ([], [])
            if ids and not files: m["files"] = [*m.get("files", []), *ids]
            if new or files:
                said = [" ".join(y.split()) for _, x in new for y in x.split("\n") if y.strip()]; said = [*said[:LINES - 1], " ".join(said[LINES - 1:])] if len(said) > LINES else said
                if s._send(business, t, "own_help_answered", said, now, files): m.update(got=True, upto=new[-1][0] + 1 if new else m["upto"], files=[*m.get("files", []), *ids])
            elif not m["got"] and (not m["sure"] or s._send(business, t, "own_help_received", [], now)): m["got"] = True
            if t["step"] == "solved" and m["solved"] != t["solved"] and not [1 for i, _ in new if i >= m["upto"]] and s._send(business, t, "own_help_solved", [], now): m["solved"] = t["solved"]
            if m != was: sent += 1; s.k._keep(business, "email_out", t["ref"], now)
        return sent
    def tidy(s, business):
        """An address goes with the last ticket that needs it; what was set aside goes after the days of the register."""
        have = {t["customer"] for t in s.k.of(business).tickets}
        for (c,) in s.db.execute("select customer from own_help_mail where business=?", (business,)).fetchall():
            if c not in have: s.p.vault.delete_subject(f"own_help_mail:{c}"); s.db.execute("delete from own_help_mail where customer=?", (c,))
        s.db.commit(); s._drop(business, [i for (i,) in s.db.execute("select id from own_help_aside where business=? and at<?", (business, int(s.k.clock()) - R["days"] * 86400)).fetchall()])
    def forget(s, email):
        """A person who only ever wrote by email asks every business's desk to forget them."""
        a = I.address(email); return sum(s.k.forget(s._who(b, a)) for b in s.k.businesses()) if a else 0
