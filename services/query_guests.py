"""An agency's clients and their own people (improvement 69). The agency makes a code and sends it itself; the person signs in to LynkOmni, sees who
invites and for which client, and accepts. From then on that person sees that client's websites only, until the agency ends it.

The code is shown once and kept only as a digest; no event and no log line carries it."""
import secrets

from core.secrethash import lookup_digest
from services import query as Q
from services.query_keep import Refused

R = Q.REG["guests"]


class QueryGuests:
    TABLES = ("qy_guest", "qy_invite")

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""create table if not exists qy_guest(owner text, person text, client text, name text, since integer, primary key(owner, person));
        create table if not exists qy_invite(digest text primary key, owner text, client text, by_who text, ends integer);""")

    def _own(s, owner, client):
        r = s.db.execute("select name from qy_client where owner=? and id=?", (owner, client)).fetchone()
        if not r: raise Refused("not_found")
        return r[0]

    # ---- changes from a device (through query_keep.apply)
    def _client_send(s, owner, d, at, now):
        if type(d["on"]) is not bool: raise Refused("not_complete")
        s._own(owner, d["id"]); s.db.execute("update qy_client set send=? where owner=? and id=?", (int(d["on"]), owner, d["id"])); return d["id"]

    def _client_out(s, owner, d, at, now):
        s._own(owner, d["id"])
        if s.db.execute("select 1 from qy_site where owner=? and client=?", (owner, d["id"])).fetchone(): raise Refused("has_sites")
        for t, c in (("qy_client", "id"), ("qy_guest", "client"), ("qy_invite", "client")): s.db.execute(f"delete from {t} where owner=? and {c}=?", (owner, d["id"]))
        return d["id"]

    def _guest_out(s, owner, d, at, now):
        if not s.db.execute("delete from qy_guest where owner=? and client=? and name=?", (owner, d["id"], d["who"])).rowcount: raise Refused("not_found")
        return d["id"]

    # ---- inviting
    def invite(s, owner, role, by, client, now=None):
        if role not in Q.REG["roles"]["clients"]: raise PermissionError("not_allowed")
        t = Q._now(now); s._own(owner, client); s.db.execute("delete from qy_invite where ends<=?", (t,))
        n = sum(s.db.execute(f"select count(*) from {x} where owner=? and client=?", (owner, client)).fetchone()[0] for x in s.TABLES)
        if n >= R["most"]: raise ValueError("too_many")
        code = secrets.token_urlsafe(32); s.db.execute("insert into qy_invite values(?,?,?,?,?)", (lookup_digest(code), owner, client, by, t + R["days"] * Q.DAY)); s.db.commit()
        return code

    def look(s, code, now=None):
        """Who invites and for which client, before anybody accepts; None once the code has ended or was used."""
        r = s.db.execute("select owner, client from qy_invite where digest=? and ends>?", (lookup_digest(code), Q._now(now))).fetchone() if isinstance(code, str) else None
        return {"owner": r[0], "client": s._own(*r)} if r else None

    def accept(s, code, person, name, now=None):
        """The business this person now sees, or None. A person belongs to one client of a business; a new invitation moves them."""
        x = s.look(code, now)
        if not x: return None
        client = s.db.execute("select client from qy_invite where digest=?", (lookup_digest(code),)).fetchone()[0]
        if not s.db.execute("delete from qy_invite where digest=?", (lookup_digest(code),)).rowcount: return None
        s.db.execute("insert or replace into qy_guest values(?,?,?,?,?)", (x["owner"], person, client, name, Q._now(now)))
        s.db.execute("insert into qy_log(owner, at, who, what, about) values(?,?,?,'guest',?)", (x["owner"], Q._now(now), name, client)); s.db.commit()
        return x["owner"]

    # ---- reading
    def client_of(s, owner, person): return (s.db.execute("select client from qy_guest where owner=? and person=?", (owner, person)).fetchone() or (None,))[0]

    def people(s, owner, client): return [n for n, in s.db.execute("select name from qy_guest where owner=? and client=? order by name", (owner, client))]

    def where(s, person): return [o for o, in s.db.execute("select owner from qy_guest where person=? order by owner", (person,))]

    def left(s, person): s.db.execute("delete from qy_guest where person=?", (person,)); s.db.commit()
