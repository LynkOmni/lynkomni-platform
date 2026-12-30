"""More of LynkDev's desk in the cloud (build section 11; the page's twin is ts/src/devmore.ts): alarms a developer sets, how fast answers come, the
app's own events, what needs attention over all apps, earlier versions of an app's settings, and an app handed to someone else. Nothing here
brings a key, a secret or a business's yes back."""
import json, re, secrets

from core import developers as D
from core.secrethash import lookup_digest

M, DAY = D.REG["more"], 86400
NAME = re.compile(r"(?!\.)(?!.*\.\.)[a-z0-9._]{3,30}(?<!\.)")


def within(ms, part):
    """The value that `part` of 100 of them stay within: one that was really measured, never a mean."""
    l = sorted(ms); return l[max(0, -(-len(l) * part // 100) - 1)] if l else None
def swift(ms): return {"half": within(ms, 50), "most": within(ms, 95), "n": len(ms)} if ms else None


class DevMore:
    def __init__(s, developers):
        s.d, s.db = developers, developers.db
        s.db.executescript("""create table if not exists dv_alarms(alarm text primary key, app text, what text, times integer, hours integer);
        create table if not exists dv_own(event text primary key, app text, env text, key_id text, name text, about text, at real);
        create table if not exists dv_past(app text, n integer, at real, by_ text, what text, primary key(app,n));
        create table if not exists dv_passing(app text primary key, to_ text, by_ text, until real);
        create table if not exists dv_try_ms(send text, at real, ms integer); create index if not exists dv_try_ms_of on dv_try_ms(send);""")
        s.quiet = False                                       # while a version is put back, only the end of it is kept

    # ---- alarms
    def set_alarm(s, app, by, what, times, hours):
        s.d._need(app, by, "build"); A = M["alarms"]
        if type(times) is not int or not 1 <= times <= A["most"] or hours not in A["hours"] or not (what in ("any", "notices") or what in D.REG["errors"]): raise ValueError("choose how many, a reason and 1 or 24 hours")
        if s.db.execute("select count(*) from dv_alarms where app=?", (app,)).fetchone()[0] >= A["per_app"]: raise ValueError(f"an app has at most {A['per_app']} alarms")
        i = "am" + secrets.token_hex(6); s.db.execute("insert into dv_alarms values(?,?,?,?,?)", (i, app, what, times, hours)); s.db.commit(); return i
    def drop_alarm(s, app, by, alarm):
        s.d._need(app, by, "build")
        if not s.db.execute("delete from dv_alarms where app=? and alarm=?", (app, alarm)).rowcount: raise KeyError("no such alarm")
        s.db.commit()
    def alarms(s, app, by): s.d._need(app, by, "read"); return [dict(zip(("alarm", "what", "times", "hours"), r)) for r in s.db.execute("select alarm,what,times,hours from dv_alarms where app=? order by rowid", (app,))]
    def ringing(s, app, t):
        """The alarms whose number is reached now, for the desk's Health."""
        out = {}
        for i, what, times, hours in s.db.execute("select alarm,what,times,hours from dv_alarms where app=?", (app,)).fetchall():
            since = t - hours * 3600
            if what == "notices": n = s.db.execute("select count(*) from dv_tries y join dv_sends z on z.send=y.send join dv_hooks h on h.hook=z.hook where h.app=? and y.at>? and y.said not glob '2[0-9][0-9]'", (app, since)).fetchone()[0]
            else: n = s.db.execute("select count(*) from dv_log where app=? and at>? and code is not null" + ("" if what == "any" else " and code=?"), (app, since, *([] if what == "any" else [what]))).fetchone()[0]
            if n >= times: out["own", i] = (what, n)
        return out

    # ---- how fast
    def speed(s, app, by, since, until=None, now=None):
        """How long LynkOmni took for the app's requests, and the developer's own server for its notices."""
        s.d._need(app, by, "read"); end = s.d.now(now) if until is None else until
        by_, rows = {}, s.db.execute("select method,scope,ms from dv_log where app=? and at>? and at<=? and ms is not null", (app, since, end)).fetchall()
        for m, sc, ms in rows: by_.setdefault((m, sc), []).append(ms)
        told = [r[0] for r in s.db.execute("select y.ms from dv_try_ms y join dv_sends z on z.send=y.send join dv_hooks h on h.hook=z.hook where h.app=? and y.at>? and y.at<=?", (app, since, end))]
        slow = sorted(({"method": m, "scope": sc, "at": swift(v)} for (m, sc), v in by_.items()), key=lambda x: (-x["at"]["most"], x["scope"]))[:M["swift"]["shown"]]
        return {"ours": swift([r[2] for r in rows]), "server": swift(told), "slow": slow}

    # ---- the app's own events
    def http_own(s, key, body, address, t):
        """POST /v1/app/events with the app's own key: gives the status and the answer. Nothing is counted against the day's requests."""
        try:
            i, env = s.key_of(key, address, t); app = s.db.execute("select app from dv_keys where key_id=?", (i,)).fetchone()[0]; b = body if isinstance(body, dict) else {}
            if set(b) - {"name", "about"}: raise D.ApiError("wrong_fields")
            return 200, {"id": s.write(app, env, i, b.get("name"), b.get("about", ""), t)}
        except D.ApiError as e: return e.status, e.body("req_" + secrets.token_hex(12))
    def key_of(s, key, address, t):
        """The app's own key on a request that names no permission: its id and whether it is live, or the reason it is refused."""
        r = s.db.execute("select key_id,app,env,networks,ends,stopped from dv_keys where digest=?", (lookup_digest(key),)).fetchone() if key and D.KEY_FORM.match(key) else None
        if not r or s.d.agents.is_agent(r[0]): raise D.ApiError("bad_key" if key else "no_key")
        a = s.d._app(r[1])
        if r[5]: raise D.ApiError("key_stopped")
        if r[4] <= t: raise D.ApiError("key_ended")
        if s.d.safe.is_blocked(a["app"], address): raise D.ApiError("address_blocked")
        if not D.network_ok(s.d.desk.places(r[0], json.loads(r[3])), address): raise D.ApiError("wrong_network")
        if a["state"] != "on": raise D.ApiError("app_stopped")
        s.d._speed(a, r[0], r[2], t); return r[0], r[2]
    def write(s, app, env, key_id, name, about, t):
        O = M["own"]
        if not isinstance(name, str) or not re.fullmatch(O["name"].strip("^$"), name) or not isinstance(about, str) or about and not re.fullmatch(O["about"].strip("^$"), about): raise D.ApiError("wrong_fields")
        if s.db.execute("select count(*) from dv_own where app=? and at>?", (app, t - DAY)).fetchone()[0] >= O["per_day"]: raise D.ApiError("too_fast")
        i = "oe" + secrets.token_hex(8); s.db.execute("insert into dv_own values(?,?,?,?,?,?,?)", (i, app, env, key_id, name, about, t)); s.db.commit(); return i
    def own(s, app, by, about="", now=None, limit=100):
        s.d._need(app, by, "read"); t = s.d.now(now)
        return [dict(zip(("event", "env", "name", "about", "at"), r)) for r in s.db.execute("select event,env,name,about,at from dv_own where app=? and at>? and (?='' or about=?) order by at desc, rowid desc limit ?", (app, t - D.REG["logs"]["keep_days"] * DAY, about, about, max(1, min(limit, 500))))]

    # ---- all apps together
    def needs(s, person, now=None):
        """What needs the developer in every app they are on, the newest first."""
        out = [{"app": app, "name": name, **x} for app, name in s.db.execute("select a.app,a.name from dv_apps a join dv_team t on t.app=a.app where t.person=? and a.state!='removed'", (person,)).fetchall() for x in s.d.desk.health(app, person, now) if x["ended"] is None]
        return sorted(out, key=lambda x: (-x["at"], x["name"]))

    # ---- earlier versions
    def settings(s, app):
        a = s.d._app(app); return {"name": a["name"], "scopes": sorted(a["scopes"]), "hooks": [{"id": h, "events": sorted(json.loads(e)), "note": s.d.desk.note(h), "on": "off" if st == "off" else "on"} for h, e, st in s.db.execute("select hook,events,state from dv_hooks where app=? and state!='removed' order by rowid", (app,)).fetchall()]}
    def remember(s, app, by, now=None):
        """Keeps the settings when they changed since the last version."""
        if s.quiet: return None
        what = json.dumps(s.settings(app), ensure_ascii=False); r = s.db.execute("select n,what from dv_past where app=? order by n desc limit 1", (app,)).fetchone()
        if r and r[1] == what: return r[0]
        n = (r[0] if r else 0) + 1; s.db.execute("insert into dv_past values(?,?,?,?,?)", (app, n, s.d.now(now), by, what)); s.db.execute("delete from dv_past where app=? and n<=?", (app, n - M["versions"]["kept"])); s.db.commit(); return n
    def past(s, app, by): s.d._need(app, by, "read"); return [{"n": n, "at": at, "by": b, "what": json.loads(w)} for n, at, b, w in s.db.execute("select n,at,by_,what from dv_past where app=? order by n desc", (app,))]
    def put_back(s, app, by, n, now=None):
        """An earlier version again. A permission that returns is only asked for: no business and no key gets it by itself; a deleted address stays deleted."""
        s.d._need(app, by, "team"); r = s.db.execute("select what from dv_past where app=? and n=?", (app, n)).fetchone()
        if not r: raise KeyError("no such version")
        w, has = json.loads(r[0]), set(s.d._app(app)["scopes"]); s.remember(app, by, now); s.quiet = True
        try: s._back(app, by, w, has, now)
        finally: s.quiet = False
        return s.remember(app, by, now)
    def _back(s, app, by, w, has, now):
        more, less = set(w["scopes"]) - has, has - set(w["scopes"])
        if more: s.d.ask_more(app, by, sorted(more), now)
        if less: s.d.ask_less(app, by, sorted(less), now)
        s.d.desk.rename(app, by, w["name"]); can = set(w["scopes"])
        for o in w["hooks"]:
            h = s.db.execute("select state from dv_hooks where hook=? and app=? and state!='removed'", (o["id"], app)).fetchone()
            if not h: continue
            ev = [e for e in o["events"] if D.full(D.EVENTS[e]["api"], D.EVENTS[e]["scope"]) in can]
            if ev: s.d.set_events(o["id"], by, ev, now)
            s.d.desk.note_endpoint(o["id"], by, o["note"])
            if h[0] != "stopped" and (h[0] == "off") != (o["on"] == "off"): s.d.set_endpoint(o["id"], by, o["on"] == "on", now)

    # ---- handed to someone else
    def offer(s, app, by, to, token=None, now=None):
        s.d._need(app, by, "team"); t = s.d.now(now)
        if not NAME.fullmatch(to or ""): raise ValueError("this is not a username")
        if to == by: raise ValueError("this person already owns the app")
        s.d._fresh(by, token, t); s.db.execute("insert or replace into dv_passing values(?,?,?,?)", (app, to, by, t + M["hand_over"]["days"] * DAY)); s.db.commit(); s.d._fact("dev.app.offered", now, app_id=app); s.d.watch.did(app, by, "app", "changed", f"@{to}", now)
        s.d.c.store.append(to, "server", "AlertSent", {"kind": "dev_app_offered", "ref": app, "detail": {"app": s.d._app(app)["name"], "days": M["hand_over"]["days"]}, "by_automation": "lynkdev"})
    def passing(s, app, now=None): r = s.db.execute("select to_,by_,until from dv_passing where app=? and until>?", (app, s.d.now(now))).fetchone(); return dict(zip(("to", "by", "until"), r)) if r else None
    def end_offer(s, app, by, now=None):
        p = s.passing(app, now)
        if not p: raise KeyError("nothing is being handed over")
        if p["to"] != by: s.d._need(app, by, "team")
        s.db.execute("delete from dv_passing where app=?", (app,)); s.db.commit()
    def accept(s, app, by, token=None, now=None):
        """The other person says yes and is the owner. The one before stays a developer, live keys end within the days given, and every business the app works for is told."""
        p, t = s.passing(app, now), s.d.now(now)
        if not p: raise KeyError("nothing is being handed over")
        if p["to"] != by: raise PermissionError("this app was not offered to this person")
        if s.db.execute("select own from dv_apps where app=?", (app,)).fetchone()[0]: raise ValueError("a business's own app stays with the business")
        s.d._fresh(by, token, t)
        if s.db.execute("select 1 from sqlite_master where name='hb_apps'").fetchone() and s.db.execute("select 1 from hb_apps where app=?", (app,)).fetchone() and not s.d.hub._known(by): s.d.p.account.request_identity_check(by, "app_owner", now); raise PermissionError("identity_first")
        s.db.execute("update dv_apps set owner=? where app=?", (by, app)); s.db.execute("delete from dv_team where app=? and (person in (?,?) or role='owner')", (app, by, p["by"]))
        s.db.execute("insert into dv_team values(?,?,?)", (app, by, "owner")); s.db.execute("insert into dv_team values(?,?,?)", (app, p["by"], "developer"))
        s.db.execute("update dv_keys set ends=min(ends,?) where app=? and env='live' and stopped is null", (t + M["hand_over"]["keys_end_days"] * DAY, app)); s.db.execute("delete from dv_passing where app=?", (app,)); s.db.commit()
        s.d._fact("dev.app.handed", now, app_id=app); s.d.watch.did(app, by, "team", "changed", f"@{by} owner", now); name = s.d._app(app)["name"]
        for (b,) in s.db.execute("select distinct business from dv_allowed where app=?", (app,)).fetchall(): s.d.c.store.append(b, "server", "AlertSent", {"kind": "dev_app_handed", "ref": app, "detail": {"app": name}, "by_automation": "lynkdev"})
    def tidy(s, t):
        s.db.execute("delete from dv_own where at<?", (t - D.REG["logs"]["keep_days"] * DAY,)); s.db.execute("delete from dv_passing where until<=?", (t,)); s.db.execute("delete from dv_try_ms where send not in (select send from dv_sends)")
        for q in ("dv_alarms", "dv_past"): s.db.execute(f"delete from {q} where app in (select app from dv_apps where state='removed')")
        s.db.commit()
