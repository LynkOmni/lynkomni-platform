"""LynkAPI's front door as a developer sees it (build section 11; ts/src/devsafe.ts is the page's twin): the addresses an app never answers, what is
not safe yet about its live keys, and how many requests are left today. It tells, and it blocks only what the app's owner asked for."""
import json

from core import developers as D

DAY = 86400


class DevSafe:
    def __init__(s, developers): s.d, s.db = developers, developers.db; s.db.execute("create table if not exists dv_blocked(app text, network text, primary key(app,network))")
    def blocked(s, app): return [r[0] for r in s.db.execute("select network from dv_blocked where app=? order by rowid", (app,))]
    def is_blocked(s, app, address): l = s.blocked(app); return bool(l and address) and D.network_ok(l, address)
    def block(s, app, by, networks, now=None):
        s.d._need(app, by, "live"); l = list(dict.fromkeys(n.strip() for n in networks if n.strip()))
        if not l: raise ValueError("write at least one address")
        for n in l: D.network_ok([n], "192.0.2.1")                       # a wrong address is refused here
        if len(set(s.blocked(app)) | set(l)) > D.REG["networks"]["blocked"]: raise ValueError(f"an app blocks at most {D.REG['networks']['blocked']} addresses")
        s.db.executemany("insert or ignore into dv_blocked values(?,?)", [(app, n) for n in l]); s.db.commit(); s.d.watch.did(app, by, "blocked", "made", ", ".join(l), now); s.d._fact("dev.networks.changed", now, app_id=app, net="blocked"); return s.blocked(app)
    def unblock(s, app, by, network, now=None):
        s.d._need(app, by, "live")
        if not s.db.execute("delete from dv_blocked where app=? and network=?", (app, network)).rowcount: raise KeyError("this address is not blocked")
        s.db.commit(); s.d.watch.did(app, by, "blocked", "deleted", network, now); s.d._fact("dev.networks.changed", now, app_id=app, net="blocked"); return s.blocked(app)
    def look(s, app, by, now=None):
        """The live keys that work and are open to every address, not used for long, or used from many addresses in one day."""
        s.d._need(app, by, "read"); t, S, out = s.d.now(now), D.REG["health"]["safe"], []
        for kid, nets, at, used in s.db.execute("select key_id,networks,at,last_used from dv_keys where app=? and env='live' and stopped is null and ends>? order by at,rowid", (app, t)).fetchall():
            if s.d.agents.is_agent(kid): continue
            n = s.db.execute("select count(distinct address) from dv_log where key_id=? and at>? and status<400 and address is not null", (kid, t - DAY)).fetchone()[0]
            if n >= S["addresses"]: out.append({"key": kid, "risk": "many", "n": n})
            if not s.d.desk.places(kid, json.loads(nets)): out.append({"key": kid, "risk": "networks", "n": 0})
            if t - (used or at) > S["idle_days"] * DAY: out.append({"key": kid, "risk": "idle", "n": S["idle_days"]})
        return out
    def left(s, a, t):
        """What a live answer says about today: the day's requests, how many are left and the seconds until they start again. A plan without a limit says nothing."""
        who = a["own"] or a["owner"]; fam = None if a["own"] else s.d.p.billing.entitlement(who, "lynkdev"); limit = fam.get("api_calls_per_day") if fam else None
        if limit is None: return {}
        n = (s.db.execute("select n from dv_day where owner=? and day=?", (who, s.d.day(t))).fetchone() or (0,))[0]
        return {"RateLimit-Limit": str(limit), "RateLimit-Remaining": str(max(0, limit - n)), "RateLimit-Reset": str(int((int(t) // DAY + 1) * DAY - t))}
