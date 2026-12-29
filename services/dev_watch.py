"""LynkAPI for a developer's own server (build section 11; ts/src/devwatch.ts is the page's twin): a pass made from a key, which may do less and ends
by itself; the request log sent to the developer's own server or cloud; and who changed what in an app. Only the figures of catalog/developers.v1.json."""
import json, secrets, time, uuid

from core import developers as D
from core.secrethash import lookup_digest

DAY = 86400
W = D.REG["watch"]
PASS = W["pass"]


class DevWatch:
    def __init__(s, developers):
        s.d, s.db = developers, developers.db
        s.db.executescript("""create table if not exists dv_pass(digest text primary key, key_id text, scopes text, ends real);
        create table if not exists dv_did(app text, at real, by_ text, what text, how text, about text);
        create index if not exists dv_did_app on dv_did(app, at);
        create table if not exists dv_out(app text primary key, env text, url text, secrets text, state text, seq integer, upto integer, tries integer, first_at real, next_at real, failing_since real, last_code text, sent integer, at real);
        create table if not exists dv_out_now(app text primary key, id text, body text, last integer, n integer);""")

    # ---- a pass
    def make(s, key, body, address, t):
        """POST /v1/pass with the app's own key: the pass is shown once and kept only as a mark. It is never made from another pass."""
        try:
            k, _ = s.d.more.key_of(key, address, t); b = body if isinstance(body, dict) else {}
            if set(b) - {"scopes", "minutes"}: raise D.ApiError("wrong_fields")
            return 200, s.give(k, b.get("scopes"), b.get("minutes", PASS["usual"]), t)
        except D.ApiError as e: return e.status, e.body("req_" + secrets.token_hex(12))
    def give(s, key_id, scopes, minutes, t):
        held, ends = s.db.execute("select scopes,ends from dv_keys where key_id=?", (key_id,)).fetchone(); held = json.loads(held)
        if type(minutes) is not int or minutes not in PASS["minutes"]: raise D.ApiError("wrong_fields", detail=["minutes: " + ", ".join(map(str, PASS["minutes"]))])
        if scopes is None: want = held
        elif not isinstance(scopes, list) or not scopes or any(not isinstance(x, str) for x in scopes): raise D.ApiError("wrong_fields", detail=["scopes"])
        else: want = sorted(set(scopes))
        if not set(want) <= set(held): raise D.ApiError("scope_missing")
        s.db.execute("delete from dv_pass where ends<=?", (t - DAY,))             # one that ended a day ago is forgotten
        if s.db.execute("select count(*) from dv_pass where key_id=? and ends>?", (key_id, t)).fetchone()[0] >= PASS["per_key"]: raise D.ApiError("too_fast", retry_after=60)
        made, end = PASS["prefix"] + secrets.token_urlsafe(32), min(ends, t + minutes * 60)
        s.db.execute("insert into dv_pass values(?,?,?,?)", (lookup_digest(made), key_id, json.dumps(want), end)); s.db.commit()
        return {"pass": made, "scopes": want, "ends": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(end))}
    def make_for(s, key_id, by, scopes=None, minutes=PASS["usual"], token=None, now=None):
        """Made on the page, by who may make such a key; for a live key the person proves it is them."""
        r = s.db.execute("select app,env,stopped,ends from dv_keys where key_id=?", (key_id,)).fetchone(); t = s.d.now(now)
        if not r or r[2] or r[3] <= t or s.d.agents.is_agent(key_id): raise ValueError("this key no longer works: make a new one")
        s.d._need(r[0], by, "live" if r[1] == "live" else "keys")
        if r[1] == "live": s.d._fresh(by, token, t)
        return s.give(key_id, scopes, minutes, t)
    def held(s, given):
        """The key a pass was made from, what it may do and when it ends; None when there is no such pass."""
        r = s.db.execute("select key_id,scopes,ends from dv_pass where digest=?", (lookup_digest(given),)).fetchone() if D.PASS_FORM.match(given or "") else None
        return (r[0], json.loads(r[1]), r[2]) if r else None
    def end(s, given): s.db.execute("delete from dv_pass where digest=?", (lookup_digest(given),)); s.db.commit()

    # ---- who changed what
    def did(s, app, by, what, how, about="", now=None): s.db.execute("insert into dv_did values(?,?,?,?,?,?)", (app, s.d.now(now), by, what, how, str(about)[:200])); s.db.commit()
    def changes(s, app, by, what="", who="", now=None, limit=200):
        """The newest first, for the app's own team."""
        s.d._need(app, by, "read"); t = s.d.now(now)
        return [dict(zip(("at", "by", "what", "how", "about"), r)) for r in s.db.execute("select at,by_,what,how,about from dv_did where app=? and at>? and (?='' or what=?) and (?='' or by_=?) order by at desc, rowid desc limit ?", (app, t - W["changes"]["keep_days"] * DAY, what, what, who, who, max(1, min(limit, 500))))]

    # ---- the request log at the developer's own place
    def set_out(s, app, by, env, url, now=None):
        """One address for each app. It starts with the next request, never with older ones, and its secret is shown once."""
        s.d._need(app, by, "keys"); cloud = D.destination(url)
        if env not in D.REG["environments"]: raise ValueError("test or live")
        if cloud and env == "live" and not s.d.clouds.signed: raise ValueError("cloud_soon")
        bad = None if cloud else D.endpoint_problem(url) or D.endpoint_problem(url, s.d.web.addresses(D.urlsplit(url).hostname))
        if bad: raise ValueError(bad)
        had, secret, t = s._out(app), "lkwh_" + secrets.token_urlsafe(32), s.d.now(now); last = s.db.execute("select max(rowid) from dv_log").fetchone()[0] or 0
        s.db.execute("delete from dv_out_now where app=?", (app,)); s.db.execute("insert or replace into dv_out values(?,?,?,?,'on',0,?,0,null,?,null,null,0,?)", (app, env, url, json.dumps([[s.d._keep(secret), None]]), last, t, t)); s.db.commit()
        s.did(app, by, "log", "changed" if had else "made", url, now); s.d._fact("dev.log.address", now, app_id=app, on=True); return secret
    def stop_out(s, app, by, now=None):
        s.d._need(app, by, "keys"); o = s._out(app)
        if not o: raise KeyError("the log is not sent anywhere")
        s.db.execute("delete from dv_out where app=?", (app,)); s.db.execute("delete from dv_out_now where app=?", (app,)); s.db.commit(); s.did(app, by, "log", "deleted", o["url"], now); s.d._fact("dev.log.address", now, app_id=app, on=False)
    def again(s, app, by, now=None):
        """Switched on again after it stopped: what waited goes on from where it was."""
        s.d._need(app, by, "keys"); o = s._out(app)
        if not o: raise KeyError("the log is not sent anywhere")
        s.db.execute("update dv_out set state='on', tries=0, failing_since=null, first_at=null, next_at=? where app=?", (s.d.now(now), app)); s.db.commit(); s.did(app, by, "log", "on", o["url"], now)
    def out(s, app, by): s.d._need(app, by, "read"); o = s._out(app); return {k: o[k] for k in ("env", "url", "state", "sent", "tries", "last_code", "next_at")} if o else None
    def _out(s, app):
        r = s.db.execute("select app,env,url,secrets,state,seq,upto,tries,first_at,next_at,failing_since,last_code,sent from dv_out where app=?", (app,)).fetchone()
        return dict(zip(("app", "env", "url", "secrets", "state", "seq", "upto", "tries", "first_at", "next_at", "failing_since", "last_code", "sent"), r)) if r else None
    def _batch(s, o):
        """What is sent next. The same batch, with the same number, is sent again until it is taken, so nothing is lost and a double is known."""
        r = s.db.execute("select id,body,last,n from dv_out_now where app=?", (o["app"],)).fetchone()
        if r: return r
        l = s.db.execute("select rowid,request_id,at,method,scope,status,code,ms,key_id,business,place,address from dv_log where app=? and env=? and rowid>? order by rowid limit ?", (o["app"], o["env"], o["upto"], W["log"]["most"])).fetchall()
        if not l: return None
        iso = lambda x: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(x))
        body = json.dumps({"type": "requests", "app": o["app"], "live": o["env"] == "live", "sequence": o["seq"] + 1, "requests": [
            {"request_id": q, "at": iso(at), "method": m, "permission": sc, "status": st, "reason": c, "ms": ms, "key_id": k, "business": b or None, "place": p, "address": ad} for _, q, at, m, sc, st, c, ms, k, b, p, ad in l]}, separators=(",", ":"))
        r = ("lb_" + uuid.uuid4().hex, body, l[-1][0], len(l)); s.db.execute("insert into dv_out_now values(?,?,?,?,?)", (o["app"], *r)); return r
    def send(s, t):
        """Sends what is due, in order. A place that does not answer is tried again like a notice and stopped after the same days."""
        H, sent = D.REG["webhooks"], 0
        for (app,) in s.db.execute("select app from dv_out where state='on' and next_at<=?", (t,)).fetchall():
            if s.d._app(app)["state"] == "removed": continue
            for _ in range(W["log"]["batches"]):
                o = s._out(app); b = s._batch(o)
                if not b: break
                got = s.d._post({"hook": "log_" + app, "url": o["url"], "secrets": json.loads(o["secrets"])}, b[0], b[1], t)
                if type(got) is int and 200 <= got < 300:
                    sent += b[3]; s.db.execute("update dv_out set seq=seq+1, upto=?, tries=0, first_at=null, failing_since=null, last_code=?, sent=sent+? where app=?", (b[2], str(got), b[3], app)); s.db.execute("delete from dv_out_now where app=?", (app,)); continue
                first, since = o["first_at"] or t, o["failing_since"] or t; nxt = D.next_try(first, o["tries"] + 1); stop = nxt is None or t - since >= H["give_up_hours"] * 3600
                s.db.execute("update dv_out set tries=tries+1, first_at=?, failing_since=?, last_code=?, next_at=?, state=? where app=?", (first, since, str(got), max(nxt or t, t + 1), "stopped" if stop else "on", app))
                if stop: s.d._tell(s.d._app(app), "dev_endpoint_stopped", "log", {"last": str(got)})
                break
        s.db.commit(); return sent
    def tidy(s, t):
        s.db.execute("delete from dv_pass where ends<=?", (t - DAY,)); s.db.execute("delete from dv_did where at<=?", (t - W["changes"]["keep_days"] * DAY,))
        s.db.execute("update dv_out set upto=min(upto,(select coalesce(max(rowid),0) from dv_log))")          # an emptied log counts from the start again
        for q in ("dv_out", "dv_out_now"): s.db.execute(f"delete from {q} where app in (select app from dv_apps where state='removed')")
