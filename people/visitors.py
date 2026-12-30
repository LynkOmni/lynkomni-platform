"""Visitors who are invited before the day (LynkAttend, build section 13; rules core/visitors.py and catalog/visitors.v1.json). The cloud side: invitations and
a manager's yes, the business's paper and its versions, the managers' names to check, the code at the kiosk, and forgetting it all in time. A name and
a signature live only in the vault, a code only scrambled; an event carries neither."""
import datetime as dt, json, secrets, time, uuid
from people import common
from zoneinfo import ZoneInfo

from core import visitors as V
from core.secrethash import lookup_digest

DAY = 86400


class Visits:
    def __init__(s, platform):
        s.p, s.db, s.vault, s.cloud = platform, platform.c.store.db, platform.vault, platform.cloud
        s.db.executescript("""create table if not exists vp_visits(id text primary key, merchant text, place text, host text, name_ref text, code text, first text, last text, doc text);
        create unique index if not exists vp_codes on vp_visits(place, code);
        create table if not exists vp_papers(merchant text, n integer, title text, body text, mark text, by text, at real, primary key(merchant, n));
        create table if not exists vp_list(id text primary key, merchant text, name_ref text, reason_ref text, added text, by text);
        create table if not exists vp_tries(device text primary key, wrong integer, until real);
        create table if not exists vp_arrivals(visitor text primary key, visit text, hold integer);""")
        platform.c.store.observers.append(s._heard)
    # ---- small parts
    def _when(s, m, place, now):
        r = s.db.execute("select country, tz from at_places where place_id=? and merchant=?", (place, m)).fetchone()
        if not r: raise KeyError("there is no such place")
        x = dt.datetime.fromtimestamp(time.time() if now is None else now, ZoneInfo(common.zone_of(r[0], r[1]))); return x.date().isoformat(), x.hour * 60 + x.minute
    def _get(s, m, i):
        r = s.db.execute("select doc, place, host, name_ref from vp_visits where id=? and merchant=?", (i, m)).fetchone()
        if not r: raise KeyError("there is no such visit")
        return {**json.loads(r[0]), "id": i, "place": r[1], "host": r[2], "name_ref": r[3]}
    def _put(s, m, v): s.db.execute("update vp_visits set doc=? where id=? and merchant=?", (json.dumps({k: x for k, x in v.items() if k not in ("id", "place", "host", "name_ref")}), v["id"], m)); s.db.commit()
    def _said(s, m, v, state, now): s.cloud.signal(m, "VisitPlanned", {"visit_id": v["id"], "state": state, "host_id": v["host"]}, now)
    def _code(s, place):
        while True:
            c = "".join(secrets.choice("0123456789") for _ in range(V.R["code_digits"])); d = lookup_digest(f"{place}:{c}")
            if not s.db.execute("select 1 from vp_visits where place=? and code=?", (place, d)).fetchone(): return c, d
    def _boss(s, m, who): return s.p.attendance._is_manager(m, who)
    def _staff(s, m, who): return s._boss(m, who) or s.db.execute("select 1 from at_members where member_id=? and merchant=? and deleted is null", (who, m)).fetchone() is not None

    # ---- before the day
    def invite(s, m, by, place, names, host, first, last, start, end, paper=False, now=None):
        """One visit for each name. Returns each visit's id with its code, shown this once: the person who invites passes it on."""
        today, _ = s._when(m, place, now); names = [n.strip() for n in names if n.strip()]; why = V.problems({"names": names, "host": host, "from": first, "until": last, "start": start, "end": end}, today)
        if why: raise ValueError(",".join(why))
        if not s._staff(m, by) or not s.db.execute("select 1 from at_members where member_id=? and merchant=? and deleted is null", (host, m)).fetchone(): raise PermissionError("someone on staff invites, for someone on staff")
        if paper and not s.paper(m): raise ValueError("paper")
        out = []
        for n in names:
            i = uuid.uuid4().hex; c, d = s._code(place); doc = {"from": first, "until": last, "start": start, "end": end, "paper": bool(paper), "by": by, "approved": by if s._boss(m, by) else None, "refused": False, "cancelled": False, "log": [], "signed": None}
            s.db.execute("insert into vp_visits values(?,?,?,?,?,?,?,?,?)", (i, m, place, host, s.vault.put(i, "full_name", n), d, first, last, json.dumps(doc))); s.db.commit()
            s._said(m, {"id": i, "host": host}, "expected" if doc["approved"] else "waiting", now); out.append({"id": i, "code": c})
        return out
    def decide(s, m, i, by, yes, now=None):
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        v = s._get(m, i)
        if V.state(v, s._when(m, v["place"], now)[0]) != "waiting": raise ValueError("this visit does not wait for a yes")
        v["approved" if yes else "refused"] = by if yes else True; s._put(m, v); s._said(m, v, "expected" if yes else "refused", now)
    def cancel(s, m, i, by, now=None):
        v = s._get(m, i)
        if not s._boss(m, by) and by not in (v["by"], v["host"]): raise PermissionError("the host, who invited or a manager cancels a visit")
        if V.state(v, s._when(m, v["place"], now)[0]) not in ("waiting", "expected"): raise ValueError("this visit cannot be cancelled any more")
        v["cancelled"] = True; s._put(m, v); s._said(m, v, "cancelled", now)
    def new_code(s, m, i, by):
        """A lost code: the old one stops at once."""
        v = s._get(m, i)
        if not s._boss(m, by) and by not in (v["by"], v["host"]): raise PermissionError("the host, who invited or a manager makes a new code")
        c, d = s._code(v["place"]); s.db.execute("update vp_visits set code=? where id=?", (d, i)); s.db.commit(); return c
    # ---- the paper and the names to check
    def paper(s, m):
        r = s.db.execute("select n, title, body, mark from vp_papers where merchant=? order by n desc limit 1", (m,)).fetchone(); return dict(zip(("version", "title", "text", "mark"), r)) if r else None
    def set_paper(s, m, by, title, text, now=None):
        """A change makes a new version; what was signed stays the version that was signed."""
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        title, text, was = title.strip(), text.strip(), s.paper(m)
        if not 1 <= len(title) <= V.R["paper"]["title_max"] or not 1 <= len(text) <= V.R["paper"]["text_max"]: raise ValueError("paper")
        mark = V.paper_mark(title, text)
        if was and was["mark"] == mark: return was["version"]
        n = (was["version"] if was else 0) + 1; s.db.execute("insert into vp_papers values(?,?,?,?,?,?,?)", (m, n, title, text, mark, by, time.time() if now is None else now)); s.db.commit(); return n
    def names(s, m, by):
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        return [{"id": i, "name": s.vault.get(n), "reason": s.vault.get(r), "added": a} for i, n, r, a in s.db.execute("select id, name_ref, reason_ref, added from vp_list where merchant=? order by added, id", (m,))]
    def check_name(s, m, by, name, reason, today):
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        if not V.plain_name(name) or len(name) > V.R["name_max"] or not 1 <= len(reason.strip()) <= V.R["reason_max"]: raise ValueError("a name and a reason")
        i = uuid.uuid4().hex; s.db.execute("insert into vp_list values(?,?,?,?,?,?)", (i, m, s.vault.put(i, "full_name", name.strip()), s.vault.put(i, "reason", reason.strip()), today, by)); s.db.commit(); return i
    def forget_name(s, m, by, i):
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        if s.db.execute("delete from vp_list where id=? and merchant=?", (i, m)).rowcount: s.vault.delete_subject(i)
        s.db.commit()

    # ---- at the kiosk
    def _listed(s, m, name, today): return V.on_list(name, [{"name": s.vault.get(n), "added": a} for n, a in s.db.execute("select name_ref, added from vp_list where merchant=? order by added, id", (m,))], today) is not None
    def enter(s, m, place, device, code, now=None):
        """A code at the kiosk. A wrong one and one that opens nothing now say the same, so nobody learns who is expected."""
        t = time.time() if now is None else now; wrong, until = s.db.execute("select wrong, until from vp_tries where device=?", (device,)).fetchone() or (0, 0)
        if t < until: return {"say": "pause"}
        r = s.db.execute("select id from vp_visits where place=? and merchant=? and code=?", (place, m, lookup_digest(f"{place}:{code}"))).fetchone()
        if not r:
            wrong += 1; stop = wrong >= V.R["wrong_tries"]; s.db.execute("insert or replace into vp_tries values(?,?,?)", (device, 0 if stop else wrong, t + V.R["pause_seconds"] if stop else 0)); s.db.commit(); return {"say": "pause" if stop else "ask"}
        s.db.execute("delete from vp_tries where device=?", (device,)); s.db.commit(); v = s._get(m, r[0]); today, minute = s._when(m, place, t); say = V.door(v, today, minute)
        if say in ("early", "other_day"): return {"say": say, "from": v["from"], "start": v["start"]}
        if say != "ok": return {"say": say}
        p = s.paper(m); return {"say": "ok", "visit": v["id"], "name": s.vault.get(v["name_ref"]), "paper": p if V.steps(v, p, "official", False) == "paper" else None}
    def sign(s, m, i, name, mark, now=None):
        """The visitor signs the version they read, by typing their name; a paper that changed meanwhile is read again."""
        v, p = s._get(m, i), s.paper(m)
        if not p or p["mark"] != mark: raise ValueError("the paper changed: read it again")
        if not 1 <= len(name.strip()) <= V.R["name_max"]: raise ValueError("type your full name")
        v["signed"] = {"mark": mark, "version": p["version"], "at": time.time() if now is None else now, "name_ref": s.vault.put(i, "signed_as", name.strip())}; s._put(m, v); s.cloud.signal(m, "VisitorPaperSigned", {"visit_id": i, "mark": mark}, now)
    def arrive(s, m, i, visitor_id, document, now=None):
        """The kiosk says they are in and writes VisitorSignedIn itself, under visitor_id. True: they wait for a manager first."""
        v = s._get(m, i); today, minute = s._when(m, v["place"], now); name = s.vault.get(v["name_ref"])
        if V.door(v, today, minute) != "ok": raise ValueError("this visit is not open now")
        step = V.steps(v, s.paper(m), document, s._listed(m, name, today))
        if step in ("paper", "document"): raise ValueError(step)
        v["log"].append({"in": time.time() if now is None else now, "out": None, "visitor": visitor_id}); s._put(m, v); s.db.execute("insert into vp_arrivals values(?,?,?)", (visitor_id, i, int(step == "manager"))); s.db.commit(); s._hold(visitor_id); s.p.attendance.visitor_details(m, visitor_id, name); return step == "manager"
    def held(s, visitor):
        """LynkAttend asks this when the sign-in reaches the cloud: such a visitor waits for a manager's yes, like one without an ID document."""
        return s.db.execute("select hold from vp_arrivals where visitor=?", (visitor,)).fetchone() == (1,)
    def _hold(s, visitor):
        """The sign-in was here before the answer of the kiosk: the visitor waits after all."""
        if s.held(visitor): s.db.execute("update at_visitors set state='waiting_for_manager' where visitor_id=? and state='inside' and allowed_by is null", (visitor,)); s.db.commit()
    def _heard(s, m, type_, payload, ts):
        if type_ not in ("VisitorSignedOut", "VisitorDecision"): return
        r = s.db.execute("select visit from vp_arrivals where visitor=?", (payload["visitor_id"],)).fetchone()
        if not r or type_ == "VisitorDecision" and payload["decision"] == "allow": return
        v = s._get(m, r[0])
        for x in v["log"]:
            if x["visitor"] == payload["visitor_id"] and x["out"] is None: x["out"] = time.time()
        s._put(m, v)

    # ---- the day and forgetting
    def expected(s, m, place, now=None):
        """The day's list for the desk, with names: only for the business's own staff screens."""
        today, _ = s._when(m, place, now); out = []
        for (i,) in s.db.execute("select id from vp_visits where merchant=? and place=? and last>=? order by first, rowid", (m, place, today)).fetchall():
            v = s._get(m, i); out.append({"id": i, "name": s.vault.get(v["name_ref"]), "host": v["host"], "from": v["from"], "until": v["until"], "start": v["start"], "end": v["end"], "state": V.state(v, today), "signed": (v["signed"] or {}).get("version")})
        return out
    def forget(s, now=None, incidents=()):
        """Visits, signatures and codes go kept_days after the last day; a name to check after list_kept_days."""
        t = dt.date.fromtimestamp(time.time() if now is None else now); old = (t - dt.timedelta(days=V.R["kept_days"])).isoformat(); n = 0
        for (i,) in s.db.execute("select id from vp_visits where last<?", (old,)).fetchall():
            if i in incidents: continue
            s.vault.delete_subject(i); s.db.execute("delete from vp_visits where id=?", (i,)); s.db.execute("delete from vp_arrivals where visit=?", (i,)); n += 1
        for (i,) in s.db.execute("select id from vp_list where added<?", ((t - dt.timedelta(days=V.R["list_kept_days"])).isoformat(),)).fetchall(): s.vault.delete_subject(i); s.db.execute("delete from vp_list where id=?", (i,)); n += 1
        s.db.commit(); return n


def register(flow, p):
    def clock(kind, subjects, now):
        if kind == "daily": p.visits.forget(now)
        return []
    flow.on_tick.append(clock)
