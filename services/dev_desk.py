"""LynkDev's desk in the cloud (build section 11; the page is ts/src/devdesk.ts): a key's name, note, networks and permissions changed without a new key,
what a key never used, requests found and grouped, and one notice sent again with every try of it. The rules of who may do what stay in
services/developers.py; what a request held is never kept, only the names of its fields."""
import json, secrets

from core import developers as D

DAY = 86400


def wider(old, new):
    """Whether the new places reach further than the old ones: an empty list is everywhere."""
    return bool(old) and (not new or bool(set(new) - set(old)))


class DevDesk:
    def __init__(s, developers):
        s.d, s.db = developers, developers.db
        s.db.executescript("""create table if not exists dv_notes(about text primary key, note text);
        create table if not exists dv_nets(net text primary key, app text, name text, networks text);
        create table if not exists dv_net_of(key_id text primary key, net text);
        create table if not exists dv_first(app text primary key, net text);
        create table if not exists dv_alerts(alert integer primary key, app text, kind text, about text, code text, n integer, at real, ended real);""")

    def _note(s, about, note):
        if note is not None: s.db.execute("insert into dv_notes values(?,?) on conflict(about) do update set note=excluded.note", (about, note.strip()[:200]))
    def note(s, about): r = s.db.execute("select note from dv_notes where about=?", (about,)).fetchone(); return r[0] if r else ""

    # ---- keys
    def edit_key(s, key_id, by, name=None, note=None, scopes=None, networks=None, net="same", token=None, now=None):
        """More permissions or more networks for a live key ask the person to prove it is them; taking away never does."""
        r = s.db.execute("select app,env,scopes,networks,name,stopped,ends from dv_keys where key_id=?", (key_id,)).fetchone(); t = s.d.now(now)
        if not r or r[5] or r[6] <= t: raise ValueError("this key no longer works: make a new one")
        a = s.d._need(r[0], by, "live" if r[1] == "live" else "keys"); had, nets = set(json.loads(r[2])), json.loads(r[3])
        want = D.check_scopes(scopes) if scopes is not None else sorted(had)
        if not set(want) <= set(a["scopes"]): raise D.ApiError("scope_missing")
        new = list(networks) if networks is not None else nets
        for n in new: D.network_ok([n], "192.0.2.1")
        was = s.net_of(key_id); net = was if net == "same" else net; before, after = s.places(key_id, nets), list(new) + (s.net(r[0], net) if net else [])
        if r[1] == "live" and (set(want) - had or wider(before, after)): s.d._fresh(by, token, t)
        s.use(key_id, net)
        s.db.execute("update dv_keys set name=?, scopes=?, networks=? where key_id=?", ((name if name is not None else r[4]).strip()[:50], json.dumps(sorted(want)), json.dumps(new), key_id)); s._note(key_id, note); s.db.commit()
        if set(want) != had or new != nets or net != was: s.d._fact("dev.key.changed", now, app_id=r[0], key_id=key_id, scopes=sorted(want)); s.d.watch.did(r[0], by, "keys", "changed", (name if name is not None else r[4]).strip()[:50] or key_id, now)

    def never_used(s, key_id, by):
        """The permissions a key holds and never used while requests are kept; nothing for a key that has not worked yet."""
        r = s.db.execute("select app,scopes from dv_keys where key_id=?", (key_id,)).fetchone()
        if not r: raise KeyError("no such key")
        s.d._need(r[0], by, "read"); did = {x[0] for x in s.db.execute("select distinct scope from dv_log where key_id=? and status<400", (key_id,))}
        return [x for x in json.loads(r[1]) if x not in did] if did else []

    # ---- networks used by several keys
    def net(s, app, net):
        r = s.db.execute("select networks from dv_nets where net=? and app=?", (net, app)).fetchone()
        if not r: raise KeyError("no such list")
        return json.loads(r[0])
    def net_of(s, key_id): r = s.db.execute("select net from dv_net_of where key_id=?", (key_id,)).fetchone(); return r[0] if r else None
    def use(s, key_id, net):
        s.db.execute("delete from dv_net_of where key_id=?", (key_id,))
        if net: s.db.execute("insert into dv_net_of values(?,?)", (key_id, net))
        s.db.commit()
    def carry(s, old, new): s._note(new, s.note(old) or None); s.db.commit()
    def places(s, key_id, own):
        """Every address a key may be used from: its own and those of its list; empty means everywhere."""
        r = s.db.execute("select networks from dv_nets n join dv_net_of k on k.net=n.net where k.key_id=?", (key_id,)).fetchone(); return sorted(set(own) | set(json.loads(r[0]))) if r else own
    def first(s, app): r = s.db.execute("select net from dv_first where app=?", (app,)).fetchone(); return r[0] if r else None
    def set_first(s, app, by, net):
        s.d._need(app, by, "live"); s.db.execute("delete from dv_first where app=?", (app,))
        if net: s.net(app, net); s.db.execute("insert into dv_first values(?,?)", (app, net))
        s.db.commit()
    def _users(s, net, t, env=None): return s.db.execute("select count(*) from dv_net_of n join dv_keys k on k.key_id=n.key_id where n.net=? and k.stopped is null and k.ends>?" + (" and k.env=?" if env else ""), (net, t, *([env] if env else []))).fetchone()[0]
    def set_net(s, app, by, name, networks, net=None, token=None, now=None):
        """Makes a named list or changes one; when a live key would then work from more places, the person proves it is them."""
        s.d._need(app, by, "live"); had = net; t, name, new = s.d.now(now), name.strip(), list(dict.fromkeys(networks)); rule = D.REG["networks"]
        if not 1 <= len(name) <= 50 or s.db.execute("select 1 from dv_nets where app=? and lower(name)=lower(?) and net is not ?", (app, name, net)).fetchone(): raise ValueError("give it a name of its own, 1 to 50 characters")
        if not 1 <= len(new) <= rule["addresses"]: raise ValueError(f"1 to {rule['addresses']} addresses")
        for n in new: D.network_ok([n], "192.0.2.1")
        if net:
            if wider(s.net(app, net), new) and s._users(net, t, "live"): s.d._fresh(by, token, t)
            s.db.execute("update dv_nets set name=?, networks=? where net=?", (name, json.dumps(new), net))
        else:
            if s.db.execute("select count(*) from dv_nets where app=?", (app,)).fetchone()[0] >= rule["per_app"]: raise ValueError(f"an app has at most {rule['per_app']} lists")
            net = "net" + secrets.token_hex(6); s.db.execute("insert into dv_nets values(?,?,?,?)", (net, app, name, json.dumps(new)))
        s.db.commit(); s.d._fact("dev.networks.changed", now, app_id=app, net=net); s.d.watch.did(app, by, "nets", "changed" if had else "made", f"{name}: {', '.join(new)}", now); return net
    def drop_net(s, app, by, net, now=None):
        """A list a working key uses stays: without it the key would work from everywhere."""
        s.d._need(app, by, "live"); s.net(app, net)
        if s._users(net, s.d.now(now)) or s.first(app) == net: raise ValueError("a key still uses this list: change the key first")
        s.d.watch.did(app, by, "nets", "deleted", s.db.execute("select name from dv_nets where net=?", (net,)).fetchone()[0], now); s.db.execute("delete from dv_nets where net=?", (net,)); s.db.execute("delete from dv_net_of where net=?", (net,)); s.db.commit()
    def lists(s, app, by): s.d._need(app, by, "read"); f = s.first(app); return [{"net": n, "name": x, "networks": json.loads(w), "first": n == f} for n, x, w in s.db.execute("select net,name,networks from dv_nets where app=? order by lower(name)", (app,))]

    # ---- the app itself
    def rename(s, app, by, name):
        s.d._need(app, by, "team"); name = name.strip()
        if not 1 <= len(name) <= 50: raise ValueError("a name of 1 to 50 characters")
        s.db.execute("update dv_apps set name=? where app=?", (name, app)); s.db.commit(); s.d.more.remember(app, by); s.d.watch.did(app, by, "app", "changed", name)
    def delete_app(s, app, by, token=None, now=None):
        """Its keys, addresses and lists end and every business's permission goes; what happened stays written down. An app people sign in with gives them notice first."""
        s.d._need(app, by, "team"); t = s.d.now(now)
        if s.db.execute("select 1 from sqlite_master where name='el_apps'").fetchone() and s.db.execute("select 1 from el_apps where app=?", (app,)).fetchone(): raise ValueError("people sign in with this app: stop using Continue with LynkOmni first")
        if s.db.execute("select 1 from dv_keys where app=? and env='live' and stopped is null and ends>?", (app, t)).fetchone(): s.d._fresh(by, token, t)
        s.db.execute("update dv_keys set stopped=coalesce(stopped,?) where app=?", (t, app)); s.db.execute("delete from dv_allowed where app=?", (app,)); s.db.execute("update dv_hooks set state='removed' where app=?", (app,)); s.db.execute("delete from dv_nets where app=?", (app,)); s.db.execute("delete from dv_first where app=?", (app,))
        s.db.execute("update dv_apps set state='removed' where app=?", (app,)); s.db.commit(); s.d._fact("dev.app.removed", now, app_id=app)

    # ---- what needs the developer
    def health(s, app, by, now=None):
        """Looks for what needs the developer now, keeps when it began and closes what is over. It tells; it never acts."""
        a, t, H, now_ = s.d._need(app, by, "read"), s.d.now(now), D.REG["health"], {}
        total, bad = s.db.execute("select count(*), coalesce(sum(code is not null and code not in ('wrong_network','address_blocked')),0) from dv_log where app=? and at>?", (app, t - H["hours"] * 3600)).fetchone()
        top = next((g for g in s.groups(app, by, H["hours"], now) if g["code"] not in ("wrong_network", "address_blocked")), None)
        if top and total >= H["least"] and bad * 100 >= total * H["percent"]: now_["failing", ""] = (top["code"], bad)
        for k, env, ends in s.db.execute("select key_id,env,ends from dv_keys where app=? and stopped is null and ends>?", (app, t)).fetchall():
            n = s.db.execute("select count(*) from dv_log where key_id=? and at>? and code='wrong_network'", (k, t - H["hours"] * 3600)).fetchone()[0]
            if n: now_["blocked", k] = ("wrong_network", n)
            if env == "live" and ends - t < H["ending_days"] * DAY: now_["ending", k] = ("", 0)
        for h, state in s.db.execute("select hook,state from dv_hooks where app=? and (state='stopped' or state='on' and failing_since is not null)", (app,)).fetchall():
            now_["address", h] = ("endpoint_stopped" if state == "stopped" else "", s.db.execute("select count(*) from dv_sends where hook=? and state<>'confirmed'", (h,)).fetchone()[0])
        u = s.d.usage(a["owner"], s.d.day(t)[:7]); used = u["days"].get(s.d.day(t), 0)
        if u["per_day"] and used * 100 >= u["per_day"] * D.REG["alerts_percent"][0]: now_["limit", ""] = ("", used)
        now_.update(s.d.more.ringing(app, t))
        for i, kind, about in s.db.execute("select alert,kind,about from dv_alerts where app=? and ended is null", (app,)).fetchall():
            y = now_.pop((kind, about), None); s.db.execute("update dv_alerts set code=?, n=? where alert=?", (*y, i)) if y else s.db.execute("update dv_alerts set ended=? where alert=?", (t, i))
        for (kind, about), (code, n) in sorted(now_.items()): s.db.execute("insert into dv_alerts(app,kind,about,code,n,at) values(?,?,?,?,?,?)", (app, kind, about, code, n, t))
        s.db.commit(); return [dict(zip(("kind", "about", "code", "n", "at", "ended"), r)) for r in s.db.execute("select kind,about,code,n,at,ended from dv_alerts where app=? and (ended is null or ended>?) order by ended is not null, at desc, alert", (app, t - H["keep_days"] * DAY))]
    def tidy(s, t): s.db.execute("delete from dv_alerts where ended<=?", (t - D.REG["health"]["keep_days"] * DAY,)); s.db.execute("delete from dv_net_of where key_id in (select key_id from dv_keys where stopped is not null)"); s.db.commit()
    def ready(s, app, by, now=None):
        """What to have done before real businesses use the app, each worked out from what is there."""
        s.d._need(app, by, "read"); t = s.d.now(now); live = s.db.execute("select key_id,networks from dv_keys where app=? and env='live' and stopped is null and ends>?", (app, t)).fetchall(); one = lambda q: bool(s.db.execute(q, (app,)).fetchone())
        return {"tried": one("select 1 from dv_log where app=? and env='test' and status<400"), "key": bool(live), "networks": bool(live) and all(s.places(k, json.loads(n)) for k, n in live), "notices": one("select 1 from dv_hooks where app=? and env='live' and state='on'"), "team": s.db.execute("select count(*) from dv_team where app=?", (app,)).fetchone()[0] > 1}
    def events(s, app, by, type=None, state=None, about=None, limit=50):
        """The notices of every address of the app together, the newest first."""
        s.d._need(app, by, "read"); q, v = ["h.app=?"], [app]
        for k, x in (("s.type", type), ("s.state", state)):
            if x: q.append(f"{k}=?"); v.append(x)
        l = [dict(zip(("send", "url", "type", "state", "tries", "at", "body"), r)) for r in s.db.execute(f"select s.send,h.url,s.type,s.state,s.tries,s.first_at,s.body from dv_sends s join dv_hooks h on h.hook=s.hook where {' and '.join(q)} order by s.first_at desc, s.rowid desc", v)]
        for x in l: x["record"] = json.loads(x.pop("body"))["record"]["id"]
        return [x for x in l if not about or x["record"] == about][:max(1, min(limit, 200))]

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
    def note_endpoint(s, hook, by, note): s.d._need(s.d._hook(hook)["app"], by, "build"); s._note(hook, note[:100]); s.db.commit(); s.d.more.remember(s.d._hook(hook)["app"], by)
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
