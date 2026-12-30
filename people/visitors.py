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
        create table if not exists vp_papers(merchant text, kind text, n integer, title text, body text, mark text, by text, at real, primary key(merchant, kind, n));
        create table if not exists vp_settings(merchant text primary key, doc text);
        create table if not exists vp_parcels(id text primary key, merchant text, place text, person text, from_ref text, at real, by text, to_ref text, given real, given_by text);
        create table if not exists vp_fixes(id integer primary key, merchant text, visitor text, host text, name_ref text, out_at real, why text, by text, at real);
        create table if not exists vp_list(id text primary key, merchant text, name_ref text, reason_ref text, added text, by text);
        create table if not exists vp_tries(device text primary key, wrong integer, until real);
        create table if not exists vp_arrivals(visitor text primary key, visit text, hold integer, people integer, answers_ref text);""")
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
    def invite(s, m, by, place, names, host, first, last, start, end, paper=False, now=None, kind="guest", group="", hosts=(), tell=(), every=0, answers=None):
        """One visit for each name. Returns each visit's id with its code, shown this once: the person who invites passes it on. hosts are visited too, tell
        are only told; answers are what the person who invites already knows, so the kiosk asks only the rest."""
        today, _ = s._when(m, place, now); names = [n.strip() for n in names if n.strip()]; hosts = [x for x in dict.fromkeys(hosts) if x != host]; tell = [x for x in dict.fromkeys(tell) if x != host and x not in hosts]
        why = V.problems({"names": names, "host": host, "from": first, "until": last, "start": start, "end": end, "every": every, "group": group.strip(), "hosts": hosts, "tell": tell}, today)
        k = s.kind(m, kind); answers = {q["id"]: answers[q["id"]].strip() for q in (k or {"questions": []})["questions"] if (answers or {}).get(q["id"], "").strip()}
        if not k: why.append("kind")
        elif set(V.unanswered({**k, "questions": [q for q in k["questions"] if q["id"] in answers]}, answers)): why.append("answers")
        if why: raise ValueError(",".join(why))
        if not s._staff(m, by) or not all(s.db.execute("select 1 from at_members where member_id=? and merchant=? and deleted is null", (x, m)).fetchone() for x in (host, *hosts, *tell)): raise PermissionError("someone on staff invites, for someone on staff")
        if paper and not s.paper(m, kind): raise ValueError("paper")
        out = []
        for n in names:
            i = uuid.uuid4().hex; c, d = s._code(place); doc = {"from": first, "until": last, "start": start, "end": end, "paper": bool(paper), "kind": kind, "group_ref": s.vault.put(i, "group", group.strip()) if group.strip() else None, "hosts": hosts, "tell": tell, "every": every, "answers_ref": s.vault.put(i, "answers", json.dumps(answers)) if answers else None, "by": by, "approved": by if s._boss(m, by) else None, "refused": False, "cancelled": False, "log": [], "signed": None}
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
    def paper(s, m, kind=""):
        """The paper of this kind of visitor, or the place's general one."""
        for k in dict.fromkeys((kind, "")):
            r = s.db.execute("select n, title, body, mark from vp_papers where merchant=? and kind=? order by n desc limit 1", (m, k)).fetchone()
            if r and r[2]: return dict(zip(("version", "title", "text", "mark"), r))
        return None
    def set_paper(s, m, by, title, text, now=None, kind=""):
        """A change makes a new version; what was signed stays the version that was signed. A kind's own paper is taken away with empty words."""
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        title, text = title.strip(), text.strip(); was = s.db.execute("select n, mark from vp_papers where merchant=? and kind=? order by n desc limit 1", (m, kind)).fetchone(); gone = bool(kind) and not title and not text
        if kind and not s.kind(m, kind): raise ValueError("kind")
        if not gone and (not 1 <= len(title) <= V.R["paper"]["title_max"] or not 1 <= len(text) <= V.R["paper"]["text_max"]): raise ValueError("paper")
        mark = V.paper_mark(title, text)
        if was and was[1] == mark: return was[0]
        n = (was[0] if was else 0) + 1; s.db.execute("insert into vp_papers values(?,?,?,?,?,?,?,?)", (m, kind, n, title, text, mark, by, time.time() if now is None else now)); s.db.commit(); return n
    # ---- the place's own settings: kinds of visitor, the entrance, the badge
    def settings(s, m):
        r = s.db.execute("select doc from vp_settings where merchant=?", (m,)).fetchone()
        return json.loads(r[0]) if r else {"walk_in": False, "fallback": "", "welcome": "", "bye": "", "badge_on": False, "badge": list(V.R["badge"]["first"]), "kinds": [{"id": k, "name": "", "manager": False, "questions": []} for k in V.R["kinds"]["given"]]}
    def kind(s, m, i): return next((k for k in s.settings(m)["kinds"] if k["id"] == i), None)
    def set_settings(s, m, by, new):
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        doc = {k: new[k] for k in ("walk_in", "fallback", "welcome", "bye", "badge_on", "badge", "kinds")}; why = V.setting_problems(doc, [r[0] for r in s.db.execute("select member_id from at_members where merchant=? and deleted is null", (m,))])
        if why: raise ValueError(",".join(why))
        s.db.execute("insert or replace into vp_settings values(?,?)", (m, json.dumps(doc))); s.db.commit()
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
        if say == "inside": return {"say": say, "visit": v["id"]}
        return s._next(m, v) if say == "ok" else {"say": say}
    def _known(s, v): return json.loads(s.vault.get(v["answers_ref"])) if v.get("answers_ref") else {}
    def _next(s, m, v):
        """What the kiosk asks now: the paper that is not signed yet, and only the questions nobody has answered before the visit."""
        p, known, k = s.paper(m, v["kind"]), s._known(v), s.kind(m, v["kind"]) or {"questions": []}
        return {"say": "ok", "visit": v["id"], "name": s.vault.get(v["name_ref"]), "paper": p if V.steps(v, p, "official", False) == "paper" else None, "questions": [q for q in k["questions"] if q["id"] not in known]}
    def walk_in(s, m, place, name, host_typed, kind="guest", now=None):
        """A visitor without an invitation. The answer never says whether the name of the host was found; a manager is always asked first."""
        c = s.settings(m); today, _ = s._when(m, place, now); k = s.kind(m, kind)
        if not c["walk_in"]: raise PermissionError("the place has not switched this on")
        if not k or not 1 <= len(name.strip()) <= V.R["name_max"] or not host_typed.strip(): raise ValueError("a name, whom they visit and a kind")
        staff = [{"id": i, "name": s.p.attendance.name(i) or ""} for (i,) in s.db.execute("select member_id from at_members where merchant=? and deleted is null", (m,)).fetchall()]; host = V.find_host(host_typed, staff) or c["fallback"]
        i = uuid.uuid4().hex; code, d = s._code(place); doc = {"from": today, "until": today, "start": 0, "end": 1439, "paper": s.paper(m, kind) is not None, "kind": kind, "group_ref": None, "hosts": [], "tell": [], "every": 0, "answers_ref": None, "walk": True, "by": "kiosk", "approved": "kiosk", "refused": False, "cancelled": False, "log": [], "signed": None}
        s.db.execute("insert into vp_visits values(?,?,?,?,?,?,?,?,?)", (i, m, place, host, s.vault.put(i, "full_name", name.strip()), d, today, today, json.dumps(doc))); s.db.commit(); return {**s._next(m, s._get(m, i)), "code": code}
    def leave(s, m, i, now=None):
        """At the kiosk with their own code: which sign-in the kiosk writes VisitorSignedOut for."""
        v = s._get(m, i); x = v["log"][-1] if v["log"] else None
        if not x or x["out"] is not None: raise ValueError("this visitor is not inside")
        return x["visitor"]
    def sign(s, m, i, name, mark, now=None):
        """The visitor signs the version they read, by typing their name; a paper that changed meanwhile is read again."""
        v = s._get(m, i); p = s.paper(m, v["kind"])
        if not p or p["mark"] != mark: raise ValueError("the paper changed: read it again")
        if not 1 <= len(name.strip()) <= V.R["name_max"]: raise ValueError("type your full name")
        v["signed"] = {"mark": mark, "version": p["version"], "at": time.time() if now is None else now, "name_ref": s.vault.put(i, "signed_as", name.strip())}; s._put(m, v); s.cloud.signal(m, "VisitorPaperSigned", {"visit_id": i, "mark": mark}, now)
    def arrive(s, m, i, visitor_id, document, now=None, people=0, answers=None):
        """The kiosk says they are in and writes VisitorSignedIn itself, under visitor_id. True: they wait for a manager first."""
        v = s._get(m, i); today, minute = s._when(m, v["place"], now); name = s.vault.get(v["name_ref"])
        if V.door(v, today, minute) != "ok": raise ValueError("this visit is not open now")
        k = s.kind(m, v["kind"]); said = {**{q["id"]: str((answers or {}).get(q["id"], "")).strip() for q in (k or {"questions": []})["questions"]}, **s._known(v)}; step = V.steps(v, s.paper(m, v["kind"]), document, s._listed(m, name, today), k, said)
        if step in ("paper", "questions", "document"): raise ValueError(step)
        if type(people) is not int or not 0 <= people <= V.R["with_max"]: raise ValueError("people")
        v["log"].append({"in": time.time() if now is None else now, "out": None, "visitor": visitor_id}); s._put(m, v); s.db.execute("insert into vp_arrivals values(?,?,?,?,?)", (visitor_id, i, int(step == "manager"), people, s.vault.put(i, f"answers_{visitor_id}", json.dumps(said)) if any(said.values()) else None)); s.db.commit(); s._hold(visitor_id); s.p.attendance.visitor_details(m, visitor_id, name); return step == "manager"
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

    def also(s, visitor):
        """Who is told beside the host: the others who are visited and those the person who invited named."""
        r = s.db.execute("select v.doc from vp_arrivals a join vp_visits v on v.id=a.visit where a.visitor=?", (visitor,)).fetchone(); d = json.loads(r[0]) if r else {}; return [*d.get("hosts", ()), *d.get("tell", ())]
    def people_with(s, visitor):
        """How many came with this visitor: counted in the fire list."""
        r = s.db.execute("select people from vp_arrivals where visitor=?", (visitor,)).fetchone(); return r[0] or 0 if r else 0

    # ---- the list of visitors, a correction, deleting when asked
    def _row(s, m, visitor):
        r = s.db.execute("select visitor_id, place, host, name_ref, state, in_at, out_at from at_visitors where visitor_id=? and merchant=?", (visitor, m)).fetchone()
        if not r: raise KeyError("there is no such visitor")
        return dict(zip(("id", "place", "host", "name_ref", "state", "in", "out"), r))
    def _name(s, r):
        a = s.db.execute("select v.name_ref from vp_arrivals x join vp_visits v on v.id=x.visit where x.visitor=?", (r["id"],)).fetchone(); return s.vault.get(r["name_ref"] or (a[0] if a else None)) or ""
    def entries(s, m, by, place, words="", day="", state="", now=None):
        """The visitors of a place, newest first. Staff see names, hosts and times; the answers are for managers only."""
        if not s._staff(m, by): raise PermissionError("only the business's own staff")
        boss, out, c = s._boss(m, by), [], s.db.execute("select country, tz from at_places where place_id=? and merchant=?", (place, m)).fetchone(); tz = ZoneInfo(common.zone_of(c[0], c[1]))
        for (i,) in s.db.execute("select visitor_id from at_visitors where merchant=? and place=? order by in_at desc, rowid desc", (m, place)).fetchall():
            r = s._row(m, i); x = {"id": i, "name": s._name(r), "host": r["host"], "day": dt.datetime.fromtimestamp(r["in"], tz).date().isoformat(), "in": r["in"], "out": r["out"], "state": r["state"], "people": s.people_with(i)}
            if not V.match(x, words, day, state): continue
            a = s.db.execute("select answers_ref from vp_arrivals where visitor=?", (i,)).fetchone(); x["answers"] = json.loads(s.vault.get(a[0]) or "{}") if boss and a and a[0] else {}
            x["was"] = [{"host": h, "name": s.vault.get(n) or "", "out": o, "why": w, "by": b, "at": t} for h, n, o, w, b, t in s.db.execute("select host, name_ref, out_at, why, by, at from vp_fixes where visitor=? order by id", (i,))]; out.append(x)
        return out
    def fix(s, m, by, visitor, change, now=None):
        """A wrong line corrected with a reason; the old line stays beside it."""
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        t = time.time() if now is None else now; r = s._row(m, visitor); name = s._name(r); why = V.fix_problems({"name": name, "host": r["host"], "in": r["in"], "out": r["out"]}, change, t)
        if "host" in change and not s.db.execute("select 1 from at_members where member_id=? and merchant=? and deleted is null", (change["host"], m)).fetchone(): why.append("host")
        if change.get("out") is not None and r["state"] == "inside": why.append("out")
        if why: raise ValueError(",".join(why))
        s.db.execute("insert into vp_fixes(merchant, visitor, host, name_ref, out_at, why, by, at) values(?,?,?,?,?,?,?,?)", (m, visitor, r["host"], s.vault.put(visitor, f"was_{uuid.uuid4().hex}", name), r["out"], change["why"].strip(), by, t))
        s.db.execute("update at_visitors set host=?, name_ref=?, out_at=? where visitor_id=?", (change.get("host", r["host"]), s.vault.put(visitor, f"now_{uuid.uuid4().hex}", change.get("name", name).strip()), change.get("out") or r["out"], visitor)); s.db.commit()
    def forget_visitor(s, m, by, visitor):
        """A visitor asks to be deleted: name, answers, signature and invitation go at once; that somebody came stays, never who."""
        if not s._boss(m, by): raise PermissionError("only_the_manager")
        r = s._row(m, visitor)
        if r["state"] in ("inside", "waiting_for_manager"): raise ValueError("this visitor is still here")
        a = s.db.execute("select visit from vp_arrivals where visitor=?", (visitor,)).fetchone(); s.vault.delete_subject(visitor); s.db.execute("update at_visitors set name_ref=null, id_ref=null where visitor_id=?", (visitor,)); s.db.execute("delete from vp_fixes where visitor=?", (visitor,))
        if a: s.vault.delete_subject(a[0]); s.db.execute("delete from vp_visits where id=?", (a[0],)); s.db.execute("update vp_arrivals set answers_ref=null where visit=?", (a[0],))
        s.db.commit()
    def overdue(s, m, place, now=None):
        """Who is still signed in although their day or the hours of their visit are over: the desk signs them out with one button."""
        today, minute = s._when(m, place, now); tz = ZoneInfo(common.zone_of(*s.db.execute("select country, tz from at_places where place_id=? and merchant=?", (place, m)).fetchone())); out = []
        for i, at in s.db.execute("select visitor_id, in_at from at_visitors where merchant=? and place=? and state='inside'", (m, place)).fetchall():
            a = s.db.execute("select v.doc from vp_arrivals x join vp_visits v on v.id=x.visit where x.visitor=?", (i,)).fetchone()
            if dt.datetime.fromtimestamp(at, tz).date().isoformat() < today or a and minute > json.loads(a[0])["end"]: out.append(i)
        return out

    # ---- parcels at the desk
    def parcel(s, m, by, place, person, sender="", now=None):
        if not s._staff(m, by) or not s.db.execute("select 1 from at_members where member_id=? and merchant=? and deleted is null", (person, m)).fetchone(): raise PermissionError("staff take a parcel, for someone on staff")
        s._when(m, place, now)
        if len(sender.strip()) > V.R["parcel"]["from_max"] or s.db.execute("select count(*) from vp_parcels where merchant=? and place=? and given is null", (m, place)).fetchone()[0] >= V.R["parcel"]["open_max"]: raise ValueError("parcel")
        i = uuid.uuid4().hex; s.db.execute("insert into vp_parcels values(?,?,?,?,?,?,?,null,null,null)", (i, m, place, person, s.vault.put(i, "sender", sender.strip()) if sender.strip() else None, time.time() if now is None else now, by)); s.db.commit(); return i
    def give_parcel(s, m, by, i, to, now=None):
        """Handed over once, to a name; no photo and no signature picture."""
        if not s._staff(m, by): raise PermissionError("only the business's own staff")
        if not 1 <= len(to.strip()) <= V.R["name_max"]: raise ValueError("to")
        if not s.db.execute("update vp_parcels set to_ref=?, given=?, given_by=? where id=? and merchant=? and given is null", (s.vault.put(i, "given_to", to.strip()), time.time() if now is None else now, by, i, m)).rowcount: raise ValueError("this parcel does not wait here")
        s.db.commit()
    def parcels(s, m, by, place):
        if not s._staff(m, by): raise PermissionError("only the business's own staff")
        return [{"id": i, "person": p, "from": s.vault.get(f) or "" if f else "", "at": a, "to": s.vault.get(t) if t else None, "given": g} for i, p, f, a, t, g in s.db.execute("select id, person, from_ref, at, to_ref, given from vp_parcels where merchant=? and place=? order by given is not null, at", (m, place))]

    # ---- the day and forgetting
    def expected(s, m, place, now=None):
        """The day's list for the desk, with names: only for the business's own staff screens."""
        today, _ = s._when(m, place, now); out = []
        for (i,) in s.db.execute("select id from vp_visits where merchant=? and place=? and last>=? order by first, rowid", (m, place, today)).fetchall():
            v = s._get(m, i)
            if v.get("walk") and not v["log"]: continue                       # they walked away from the kiosk
            out.append({"id": i, "name": s.vault.get(v["name_ref"]), "host": v["host"], "from": v["from"], "until": v["until"], "start": v["start"], "end": v["end"], "state": V.state(v, today), "signed": (v["signed"] or {}).get("version"), "kind": v["kind"], "group": s.vault.get(v["group_ref"]) if v["group_ref"] else "", "hosts": v["hosts"], "next": V.next_day(v, today)})
        return out
    def forget(s, now=None, incidents=()):
        """Visits, signatures and codes go kept_days after the last day; a name to check after list_kept_days."""
        t = dt.date.fromtimestamp(time.time() if now is None else now); old = (t - dt.timedelta(days=V.R["kept_days"])).isoformat(); n = 0
        for (i,) in s.db.execute("select id from vp_visits where last<?", (old,)).fetchall():
            if i in incidents: continue
            s.vault.delete_subject(i); s.db.execute("delete from vp_visits where id=?", (i,)); s.db.execute("delete from vp_arrivals where visit=?", (i,)); n += 1
        for i, d in s.db.execute("select id, doc from vp_visits where last<?", (t.isoformat(),)).fetchall():
            if json.loads(d).get("walk") and not json.loads(d)["log"]: s.vault.delete_subject(i); s.db.execute("delete from vp_visits where id=?", (i,)); n += 1
        for (i,) in s.db.execute("select id from vp_list where added<?", ((t - dt.timedelta(days=V.R["list_kept_days"])).isoformat(),)).fetchall(): s.vault.delete_subject(i); s.db.execute("delete from vp_list where id=?", (i,)); n += 1
        for (i,) in s.db.execute("select id from vp_parcels where given<?", (dt.datetime.combine(t - dt.timedelta(days=V.R["parcel"]["kept_days"]), dt.time()).timestamp(),)).fetchall(): s.vault.delete_subject(i); s.db.execute("delete from vp_parcels where id=?", (i,)); n += 1
        s.db.commit(); return n


def register(flow, p):
    def clock(kind, subjects, now):
        if kind == "daily": p.visits.forget(now)
        return []
    flow.on_tick.append(clock)
