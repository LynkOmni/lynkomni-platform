"""Changing a name at a shop or agent point, for someone whose phone has no apps (REAL NAME UPDATE, blueprint 103.9; build section 9; rules in
catalog/ways-in.v1.json name_help). Their own phone gives a one-time code. The staff member types the code, sees only what
everyone sees, and types the new name as on the ID document. The person reads it on their own phone and says yes with their PIN; only then
does anything happen, and a legal name still waits for the licensed partner's ID check. The code is kept only scrambled, a name that waits
for a yes only in the vault, and the log keeps who helped, where, when and how it ended, never a name."""
import secrets
import time
import uuid

from core import ways_in as W
from core import queue_tickets as Q
from core.secrethash import code_hash, code_matches

R = W.NAME_HELP
SPOT = 2                                       # the first characters of a code only say where to look; the rest is kept scrambled


def _now(n): return time.time() if n is None else n


class NameHelp:
    """States of one help: coded, open (a staff member holds it), asked (the person must say yes), then done, sent (the partner checks), refused or over."""
    def __init__(s, platform):
        s.p, s.wrong = platform, {}
        s.db.execute("create table if not exists acct_name_help(id text primary key, person text, spot text, code text, made real, state text, business text, staff text, kind text, ref text, asked real, ended real, quiet integer)")
    @property
    def db(s): return s.p.account.db

    def _row(s, id_):
        r = s.db.execute("select id,person,code,made,state,business,staff,kind,ref,asked,quiet from acct_name_help where id=?", (id_,)).fetchone()
        return dict(zip(("id", "person", "code", "made", "state", "business", "staff", "kind", "ref", "asked", "quiet"), r)) if r else None
    def _live(s, person, t):
        """The person's help that still counts; one whose time is over ends here."""
        r = s.db.execute("select id from acct_name_help where person=? and ended is null order by made desc, rowid desc limit 1", (person,)).fetchone()
        h = r and s._row(r[0])
        if not h: return None
        if t > (h["asked"] + R["answer_minutes"] * 60 if h["state"] == "asked" else h["made"] + R["code_minutes"] * 60): s._end(h, "over", t); return None
        return h
    def _end(s, h, state, t):
        """How it ended. A name nobody said yes to does not stay."""
        s.db.execute("update acct_name_help set state=?, ended=?, code='' where id=?", (state, t, h["id"]))
        if h["ref"] and state != "sent": s.p.vault.drop(h["ref"]); s.db.execute("update acct_name_help set ref=null where id=?", (h["id"],))
        s.db.commit()

    # ---- the person's own phone
    def code(s, person, now=None, quiet=False):
        """A new code for this person; the one before it stops working. After a duress PIN the code looks the same and opens nothing."""
        t, old = _now(now), s._live(person, _now(now))
        if old: s._end(old, "over", t)
        c = Q.code(secrets.randbelow(Q.CAPACITY))
        s.db.execute("insert into acct_name_help(id,person,spot,code,made,state,quiet) values(?,?,?,?,?,'coded',?)", (uuid.uuid4().hex, person, c[:SPOT], code_hash(c), t, int(quiet))); s.db.commit()
        return c
    def asked(s, person, now=None):
        """What waits for this person's yes: {"id", "kind", "name", "where"}, or None."""
        h = s._live(person, _now(now))
        if not h or h["state"] != "asked": return None
        b = s.p.business.db.execute("select name from biz where lynkoid=?", (h["business"],)).fetchone()
        return {"id": h["id"], "kind": h["kind"], "name": s.p.vault.get(h["ref"]), "where": b[0]}
    def answer(s, person, id_, yes, pin="", now=None, duress=False):
        """The person's word, with their PIN for a yes. A display name changes at once; a legal name goes to the partner's ID check."""
        t, h = _now(now), s._live(person, _now(now))
        if not h or h["id"] != id_ or h["state"] != "asked": raise ValueError("nothing waits for an answer")
        if duress: s._end(h, "refused", t); return "refused"
        if not yes: s._end(h, "refused", t); return "refused"
        s.p.account.idp.sign_in_pin(person, pin, "ussd", now)                                       # the account itself checks the PIN and counts a wrong one
        name = s.p.vault.get(h["ref"])
        try:
            if h["kind"] == "shown": s.p.account.set_display_name(person, name, now=now); s._end(h, "done", t); return "done"
            s.p.account.ask_legal_name_change(person, name, h["ref"], now); s._end(h, "sent", t); return "sent"
        except (PermissionError, ValueError): s._end(h, "refused", t); raise

    # ---- the staff member, signed in with their own PIN at a shop or agent point
    def open(s, business, staff, code, now=None, online=True):
        """The code opens one help for one staff member: {"id", "shown", "username"}. Wrong codes make the business wait."""
        t = _now(now)
        if not online: raise PermissionError("changing a name needs the internet")
        if s.p.business.type(business) not in R["where"]: raise PermissionError("names are changed only at a shop or agent point")
        if not any(m["internal"] == business for m in s.p.account.memberships(staff)): raise PermissionError("only this business's own staff")
        late = [x for x in s.wrong.get(business, []) if x > t - R["wait_minutes"] * 60]
        if len(late) >= R["wrong_codes"]: raise PermissionError("too many wrong codes: wait")
        c = "".join(str(code or "").split()).upper(); h = None
        for (person,) in s.db.execute("select person from acct_name_help where spot=? and state='coded' and ended is null and quiet=0", (c[:SPOT],)).fetchall():
            x = s._live(person, t)
            if x and x["state"] == "coded" and code_matches(c, x["code"]): h = x; break
        if not h:
            s.wrong[business] = late + [t]; raise ValueError("no such code")
        if h["person"] == staff: raise PermissionError("nobody changes their own name here")
        s.db.execute("update acct_name_help set state='open', code='', business=?, staff=? where id=?", (business, staff, h["id"])); s.db.commit()
        seen = s.p.account.shown_as(h["person"], now)
        return {"id": h["id"], "shown": seen["name"], "username": seen["username"]}
    def _mine(s, id_, staff, t):
        h = s._row(id_); h = h and s._live(h["person"], t)
        if not h or h["id"] != id_ or h["staff"] != staff: raise ValueError("this help is over")
        return h
    def propose(s, id_, staff, kind, name, now=None, online=True):
        """The new name, typed from the ID document or as the person says it. It waits for the person's yes; typing it again replaces it."""
        t = _now(now)
        if not online: raise PermissionError("changing a name needs the internet")
        h = s._mine(id_, staff, t)
        if kind not in R["kinds"]: raise ValueError("a display name or a legal name")
        why = W.legal_name_problem(name) if kind == "legal" else W.display_name_problem(name)
        if why: raise ValueError(f"name: {why}")
        if h["ref"]: s.p.vault.drop(h["ref"])
        ref = s.p.vault.put(h["person"], "name_asked", W.display_name_tidy(name))
        s.db.execute("update acct_name_help set state='asked', kind=?, ref=?, asked=? where id=?", (kind, ref, t, id_)); s.db.commit()
        return {"state": "asked"}
    def state(s, id_, staff, now=None):
        """What the staff member sees after asking: asked, done, sent, refused or over. Never a name."""
        h = s._row(id_)
        if not h or h["staff"] != staff: raise ValueError("no such help")
        s._live(h["person"], _now(now)); return s._row(id_)["state"]

    def helped(s, person):
        """The person's own list: who helped, where, when and how it ended."""
        return [{"business": r[0], "kind": r[1], "state": r[2], "at": r[3]} for r in s.db.execute("select business,kind,state,made from acct_name_help where person=? and business is not null order by made desc", (person,))]
