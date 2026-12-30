"""LynkQuery's one door for the screens (owner, 25 December 2026): a device sends what changed on it and what it asks for, and gets its page
back from the business's own records. ts/src/querylink.ts is the device's side.

The platform says who is asking; the body never does. A change and a request count once, however often a lost answer makes the device send
them again. A key is shown once and never kept in the answers."""
import hashlib
import json
import re

from services import query as Q
from services.query_screen import nothing_yet, screen

D = Q.REG["door"]
VISIT = re.compile(r"[a-z0-9]{16,40}\Z")
LOOKS = {"page_list", "reviews", "table", "pair"}                   # these only look: when their answer was lost, it is given again
SAID = {"plan_limit", "rests", "not_allowed", "not_yours", "not_found", "no_door", "too_few", "too_many", "fields", "no_consent", "closed", "wait", "again"}


class QueryDoor:
    def __init__(s, q):
        s.q, s.db = q, q.db
        s.db.execute("create table if not exists qy_asked(owner text, device text, id integer, state text, why text, primary key(owner, device, id))"); s.db.commit()

    def call(s, me, body, now=None):
        """me: owner, name, role, device, team [(name, role)] and client, all from the signed-in session. body: visit, site, changes, asks, have."""
        t = Q._now(now)
        if me.role not in Q.REG["roles"]["read"]: return {"state": "closed", "changes": [], "asks": [], "site": None, "version": None, "screen": None}
        if not isinstance(body, dict) or not isinstance(body.get("visit"), str) or not VISIT.match(body["visit"]): raise ValueError("visit")
        changes, asks = body.get("changes") or [], body.get("asks") or []
        if not all(isinstance(x, list) and all(isinstance(y, dict) and type(y.get(k)) is int and y[k] > 0 for y in x) for x, k in ((changes, "seq"), (asks, "id"))) or len(asks) > D["asks_most"]: raise ValueError("not_complete")
        rest = s.q.rest.at(me.owner, t)
        if rest and rest["position"] == "off": return {"state": "rest", "rest": rest, "changes": [], "asks": [], "site": None, "version": None, "screen": None}
        if rest: changes, asks = [], []                       # look only: everything can be seen, and the device keeps what waits
        device = f"{me.device}:{body['visit']}"
        did = s.q.keep.apply(me.owner, me.name, me.role, device, changes, t) if changes else []
        done = [s._ask(me, device, a, t) for a in sorted(asks, key=lambda a: a["id"])]
        site = s._site(me, body.get("site"))
        if site is None: return {"state": "closed", "changes": did, "asks": done, "site": None, "version": None, "screen": None}
        x = {**nothing_yet(s.q.tier(me.owner), me.name, me.team, t)} if not site else screen(s.q, me.owner, me.name, me.role, site, me.team, me.client, t)
        x["kept"]["role"] = me.role
        version = hashlib.sha256(json.dumps(x, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]
        return {**({"state": "rest", "rest": rest} if rest else {"state": "ok"}), "changes": did, "asks": done, "site": site, "version": version, "screen": None if body.get("have") == version else x}

    def _site(s, me, asked):
        """The website asked for when this person may see it, else the first one that person may; "" for a business that has none yet."""
        l = [a for a, k in s.db.execute("select site, client from qy_site where owner=? order by site", (me.owner,)) if me.role != "client" or (me.client is not None and k == me.client)]
        return asked if asked in l else l[0] if l else None if me.role == "client" else ""

    def _ask(s, me, device, a, t):
        old = s.db.execute("select state, why from qy_asked where owner=? and device=? and id=?", (me.owner, device, a["id"])).fetchone()
        if old and (old[0] != "accepted" or a.get("kind") not in LOOKS): return {"id": a["id"], "state": old[0], "why": old[1]}
        state, why, more = "accepted", None, {}
        try:
            kind, d = a["kind"], a["data"]; site = d["site"]
            if s._site(me, site) != site or not site: raise PermissionError("not_yours")
            if kind == "check": s.q.check.start(me.owner, me.role, site, t)
            elif kind == "outline": s.q.desk.outline(me.owner, me.role, site, d["word"], d["addresses"], t, d.get("country", ""))
            elif kind == "draft": s.q.write.draft(me.owner, me.role, site, d["plan"], t)
            elif kind == "log_key": more = {"key": s.q.logs.make_key(me.owner, me.role, me.name, site, t)}
            elif kind == "gate" and "lines" in d: s.q.gate.lines(me.owner, me.role, me.name, site, d["lines"], d["consent"], t)
            elif kind == "gate": s.q.gate.set(me.owner, me.role, me.name, site, d["name"], d["password"], d["folder"], d["consent"], t)
            elif kind == "everything": more = {"ticket": s.q.leave.ticket(me.owner, me.role, site, t)}
            elif kind == "invite": more = {"invite": {"client": d["client"], "code": s.q.guests.invite(me.owner, me.role, me.name, d["client"], t)}}
            elif kind == "show": more = {"show": s.q.show.make(me.owner, me.role, me.name, site, d, t)}
            elif kind == "pass": more = {"pass": s.q.share.make(me.owner, me.role, me.name, site, d, t)}
            elif kind == "again": more = {"again": s.q.check.again(me.owner, me.role, site, d["path"], t)}
            elif kind == "page_text": more = {"page_text": s.q.share.page_text(me.owner, me.role, site, d["path"], t)}
            elif kind == "page_list": more = {"list": s.q.see.page_list(me.owner, site)}
            elif kind == "table": more = {"table": s.q.see.table(me.owner, me.role, site, d["lines"], t)}
            elif kind == "pair": more = {"pair": s.q.see.pair(me.owner, me.role, site, d["mine"], d["other"])}
            elif kind == "reviews": more = {"reviews": s.q.shop.reviews(me.owner, me.role, site)}
            else: raise ValueError("not_known")
        except (PermissionError, LookupError, ValueError, TypeError, AttributeError) as e:
            s.db.rollback(); say = str(e.args[0]) if e.args else ""; state, why = "failed", say if say in SAID else "not_complete"
        s.db.execute("insert or replace into qy_asked values(?,?,?,?,?)", (me.owner, device, a["id"], state, why)); s.db.commit()
        return {"id": a["id"], "state": state, "why": why, **more}

    def tidy(s, now=None):
        """What a device was answered is only needed while it might ask again."""
        s.db.execute("delete from qy_asked where rowid in (select rowid from qy_asked order by rowid desc limit -1 offset ?)", (D["answers_kept"],)); s.db.commit()

    def forget(s, owner): s.db.execute("delete from qy_asked where owner=?", (owner,)); s.db.commit()
