"""LynkDev's desk in the cloud (build section 11; the page is ts/src/devdesk.ts): a key's name, note, networks and permissions changed without a new key,
what a key never used, requests found and grouped, and one notice sent again with every try of it. The rules of who may do what stay in
services/developers.py; what a request held is never kept, only the names of its fields."""
import json

from core import developers as D

DAY = 86400


class DevDesk:
    def __init__(s, developers):
        s.d, s.db = developers, developers.db
        s.db.executescript("create table if not exists dv_notes(about text primary key, note text);")

    def _note(s, about, note):
        if note is not None: s.db.execute("insert into dv_notes values(?,?) on conflict(about) do update set note=excluded.note", (about, note.strip()[:200]))
    def note(s, about): r = s.db.execute("select note from dv_notes where about=?", (about,)).fetchone(); return r[0] if r else ""

    # ---- keys
    def edit_key(s, key_id, by, name=None, note=None, scopes=None, networks=None, token=None, now=None):
        """More permissions or more networks for a live key ask the person to prove it is them; taking away never does."""
        r = s.db.execute("select app,env,scopes,networks,name,stopped,ends from dv_keys where key_id=?", (key_id,)).fetchone(); t = s.d.now(now)
        if not r or r[5] or r[6] <= t: raise ValueError("this key no longer works: make a new one")
        a = s.d._need(r[0], by, "live" if r[1] == "live" else "keys"); had, nets = set(json.loads(r[2])), json.loads(r[3])
        want = D.check_scopes(scopes) if scopes is not None else sorted(had)
        if not set(want) <= set(a["scopes"]): raise D.ApiError("scope_missing")
        new = list(networks) if networks is not None else nets
        for n in new: D.network_ok([n], "192.0.2.1")
        if r[1] == "live" and (set(want) - had or nets and (not new or set(new) - set(nets))): s.d._fresh(by, token, t)
        s.db.execute("update dv_keys set name=?, scopes=?, networks=? where key_id=?", ((name if name is not None else r[4]).strip()[:50], json.dumps(sorted(want)), json.dumps(new), key_id)); s._note(key_id, note); s.db.commit()
        if set(want) != had or new != nets: s.d._fact("dev.key.changed", now, app_id=r[0], key_id=key_id, scopes=sorted(want))

    def never_used(s, key_id, by):
        """The permissions a key holds and never used while requests are kept; nothing for a key that has not worked yet."""
        r = s.db.execute("select app,scopes from dv_keys where key_id=?", (key_id,)).fetchone()
        if not r: raise KeyError("no such key")
        s.d._need(r[0], by, "read"); did = {x[0] for x in s.db.execute("select distinct scope from dv_log where key_id=? and status<400", (key_id,))}
        return [x for x in json.loads(r[1]) if x not in did] if did else []

    # ---- requests
    def _where(s, app, by, t, hours, only):
        s.d._need(app, by, "read"); keep = D.REG["logs"]["keep_days"] * 24; q, v = ["app=?", "at>?"], [app, t - min(hours or keep, keep) * 3600]
        for k, x in only.items():
            if x is None or x == "": continue
            if k == "bad": q.append("status>=400" if x else "status<400")
            elif k == "about": q.append("(request_id=? or record=?)"); v += [x, x]
            elif k == "business": q.append("coalesce(place,business)=?"); v.append(x)
            elif k in ("method", "scope", "code", "key_id", "address"): q.append(f"{k}=?"); v.append(x)
            else: raise ValueError("unknown filter")
        return " and ".join(q), v
    def seek(s, app, by, hours=None, now=None, limit=50, **only):
        """Requests that fit every part chosen, the newest first: bad, method, scope, code, key_id, business, address, about (a request's or a record's number)."""
        w, v = s._where(app, by, s.d.now(now), hours, only); names = ("request_id", "env", "key_id", "business", "scope", "method", "path", "status", "code", "ms", "at", "place", "record", "address", "sent")
        return [dict(zip(names, (*r[:-1], json.loads(r[-1]))), fix=D.REG["errors"][r[8]][2] if r[8] in D.REG["errors"] else None) for r in s.db.execute(f"select {','.join(names)} from dv_log where {w} order by at desc, rowid desc limit ?", (*v, max(1, min(limit, 500)))).fetchall()]
    def groups(s, app, by, hours=168, now=None):
        """Failed requests of one kind together: the same reason, method and permission; the most common first."""
        w, v = s._where(app, by, s.d.now(now), hours, {"bad": True})
        return [{"code": c, "method": m, "scope": x, "times": n, "last": at, "fix": (D.REG["errors"].get(c) or [0, "", ""])[2]} for c, m, x, n, at in s.db.execute(f"select code,method,scope,count(*) n,max(at) from dv_log where {w} and code is not null group by code,method,scope order by n desc, code||'|'||method||'|'||scope", v).fetchall()]

    # ---- server addresses
    def note_endpoint(s, hook, by, note): s.d._need(s.d._hook(hook)["app"], by, "build"); s._note(hook, note[:100]); s.db.commit()
    def tries(s, send, by):
        r = s.db.execute("select hook from dv_sends where send=?", (send,)).fetchone()
        if not r: raise KeyError("no such notice")
        s.d._need(s.d._hook(r[0])["app"], by, "read"); return [{"at": at, "said": x} for at, x in s.db.execute("select at,said from dv_tries where send=? order by rowid", (send,))]
    def send_again(s, send, by, now=None):
        """One notice again, also one that arrived: the same number, so the app knows it has seen it."""
        r = s.db.execute("select hook,type,business,first_at from dv_sends where send=?", (send,)).fetchone(); t = s.d.now(now)
        if not r: raise KeyError("no such notice")
        h = s.d._hook(r[0]); a = s.d._need(h["app"], by, "build"); e = D.EVENTS[r[1]]
        if h["state"] != "on": raise ValueError("switch the endpoint on first")
        if t - r[3] > D.REG["webhooks"]["resend_days"] * DAY: raise ValueError("this notice is too old to send again")
        if D.full(e["api"], e["scope"]) not in (s.d.allowed(r[2], h["app"]) if h["env"] == "live" else a["scopes"]): raise D.ApiError("no_consent")
        s.db.execute("update dv_sends set state='queued', tries=0, first_at=?, next_at=? where send=?", (t, t, send)); s.db.commit()
