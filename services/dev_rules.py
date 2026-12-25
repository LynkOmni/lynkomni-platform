"""An app's own automations in the cloud (build section 11; automation app-automations), on core/dev_rules.py. Each one works with one key of
the app and goes through the front door like any request, so it is limited, counted and written down the same way, and does its one thing
once for each event. A live one runs only for a business that said yes to that automation by name; the business sees it in its own history
and can switch it off there."""
import json, secrets, time
from core import dev_rules as U, developers as D, practice as P

DAY = 86400
def _now(n): return time.time() if n is None else n


class Rules:
    def __init__(s, dev):
        s.dev, s.db = dev, dev.db
        s.db.executescript("""
        create table if not exists dv_rules(rule text primary key, app text, key_id text, doc text, state text, by text, at real);
        create table if not exists dv_rule_yes(rule text, business text, by text, at real, primary key(rule, business));
        create table if not exists dv_rule_runs(run text primary key, rule text, business text, event text, record text, state text, tries integer, next_at real, code text, made text, at real, unique(rule, business, event));
        create index if not exists dv_rule_due on dv_rule_runs(state, next_at);""")
    def get(s, rule):
        r = s.db.execute("select rule,app,key_id,doc,state from dv_rules where rule=? and state!='removed'", (rule,)).fetchone()
        if not r: raise KeyError("no such automation")
        return {"rule": r[0], "app": r[1], "key_id": r[2], "state": r[4], **json.loads(r[3])}
    def of(s, app, state=None): return [s.get(x) for (x,) in s.db.execute("select rule from dv_rules where app=? and state!='removed' order by at, rowid", (app,)).fetchall() if state is None or s.get(x)["state"] == state]
    def _key(s, key_id): return s.db.execute("select app,env,scopes,stopped,ends,place from dv_keys where key_id=?", (key_id,)).fetchone()

    # ---- the developer
    def make(s, app, by, key_id, rule, now=None):
        a, t, k = s.dev._need(app, by, "build"), _now(now), s._key(key_id)
        if not k or k[0] != app or k[3] or k[4] <= t or s.dev.agents.is_agent(key_id): raise ValueError("gone")
        if k[1] == "test" and not k[5]: raise ValueError("rule_place")                 # a practice automation needs a practice place to live in
        have = s.of(app)
        if len(have) >= U.R["per_app"]: raise ValueError("many")
        doc = {x: rule.get(x) for x in ("name", "when", "do", "how", "fields")}; why = U.problem(doc, [x for x in json.loads(k[2]) if x in a["scopes"]], have)
        if why: raise ValueError(why)
        doc["name"] = doc["name"].strip(); rid = "ru_" + secrets.token_hex(6)
        s.db.execute("insert into dv_rules values(?,?,?,?,?,?,?)", (rid, app, key_id, json.dumps(doc), "on", by, t)); s.db.commit()
        s.dev._fact("dev.rule.made", now, app_id=app, rule=rid, when=doc["when"], do=doc["do"]); return rid
    def set_state(s, rule, by, state, now=None):
        r = s.get(rule); s.dev._need(r["app"], by, "build")
        if state not in ("on", "stopped", "removed"): raise ValueError("on, stopped or removed")
        s.db.execute("update dv_rules set state=? where rule=?", (state, rule))
        if state != "on": s.db.execute("update dv_rule_runs set state='failed', code='app_stopped' where rule=? and state='waiting'", (rule,))
        if state == "removed": s.db.execute("delete from dv_rule_yes where rule=?", (rule,))
        s.db.commit(); s.dev._fact("dev.rule.state", now, app_id=r["app"], rule=rule, state=state)
    def runs(s, rule, by, limit=100):
        r = s.get(rule); s.dev._need(r["app"], by, "read")
        return [dict(zip(("run", "business", "event", "record", "state", "tries", "code", "made", "at"), x)) for x in s.db.execute("select run,business,event,record,state,tries,code,made,at from dv_rule_runs where rule=? order by at desc, rowid desc limit ?", (rule, limit)).fetchall()]

    # ---- the business
    def offered(s, business):
        """What the owner sees: every live automation of the apps it is joined to, in full, with its own yes or no."""
        yes = {x for (x,) in s.db.execute("select rule from dv_rule_yes where business=?", (business,)).fetchall()}
        return [{"rule": r["rule"], "app": a["app"], "app_name": a["name"], "name": r["name"], "when": r["when"], "do": r["do"], "how": r["how"], "fields": r["fields"], "allowed": r["rule"] in yes}
                for a in s.dev.apps_of(business) for r in s.of(a["app"], "on") if (s._key(r["key_id"]) or (0, ""))[1] == "live"]
    def allow(s, business, rule, by, now=None):
        r = s.get(rule)
        if s._key(r["key_id"])[1] != "live": raise ValueError("only a live automation is allowed by a business")
        a = s.dev._app(r["app"])
        if a["own"] and a["own"] != business: raise PermissionError("this app belongs to another business")
        e = D.EVENTS[r["when"]]
        if not {D.full(e["api"], e["scope"]), r["do"]} <= s.dev.allowed(business, r["app"]): raise D.ApiError("no_consent")     # the permissions come first, each by its own name
        s.db.execute("insert or ignore into dv_rule_yes values(?,?,?,?)", (rule, business, by, _now(now))); s.db.commit()
        s.dev.c.store.append(business, "server", "consent.granted", {"party": f"app:{r['app']}", "lender": f"app:{r['app']}", "scopes": [f"automation:{rule}"]})
    def take_back(s, business, rule, now=None):
        r = s.get(rule); s.db.execute("delete from dv_rule_yes where rule=? and business=?", (rule, business))
        s.db.execute("update dv_rule_runs set state='failed', code='no_consent' where rule=? and business=? and state='waiting'", (rule, business)); s.db.commit()
        s.dev.c.store.append(business, "server", "consent.revoked", {"party": f"app:{r['app']}", "scopes": [f"automation:{rule}"]})

    # ---- running
    def heard(s, app, source, e, now, live):
        """Something happened: every automation of the app that starts from it is put in line once."""
        n = 0
        for r in s.of(app, "on"):
            k = s._key(r["key_id"])
            if r["when"] != e["type"] or not k or (k[1] == "live") != live or (not live and k[5] != source): continue
            if live and not s.db.execute("select 1 from dv_rule_yes where rule=? and business=?", (r["rule"], source)).fetchone(): continue
            day = now // DAY * DAY; most = s.db.execute("select count(*) from dv_rule_runs where rule=? and business=? and at>=?", (r["rule"], source, day)).fetchone()[0] >= U.R["runs_a_day"]
            n += s.db.execute("insert or ignore into dv_rule_runs values(?,?,?,?,?,?,?,?,?,?,?)", ("rr_" + secrets.token_hex(8), r["rule"], source, e["id"], str(e["payload"].get(D.EVENTS[e["type"]]["record"], ""))[:80], *(("failed", 0, None, "rule_day") if most else ("waiting", 0, now, None)), None, now)).rowcount
        return n
    def run(s, now=None, most=500):
        """What is due. For a real business the owner's own switch for app automations holds at this moment."""
        t, done = _now(now), 0
        for run, business, rule in s.db.execute("select run,business,rule from dv_rule_runs where state='waiting' and next_at<=? order by at, rowid limit ?", (t, most)).fetchall():
            if s.db.execute("select state from dv_rule_runs where run=?", (run,)).fetchone()[0] != "waiting": continue
            if s._key(s.get(rule)["key_id"])[1] == "live" and not s.dev.p.flow.is_on(business, "app-automations"):
                s.db.execute("update dv_rule_runs set state='failed', code='no_consent' where run=?", (run,)); s.db.commit()      # the business switched app automations off
            else: done += s.do(run, t)
        return done
    def do(s, run, t):
        rule, business, event, record, tries = s.db.execute("select rule,business,event,record,tries from dv_rule_runs where run=?", (run,)).fetchone(); r = s.get(rule); live = s._key(r["key_id"])[1] == "live"
        e = D.EVENTS[r["when"]]
        if live and D.full(e["api"], e["scope"]) not in s.dev.allowed(business, r["app"]): got = {"status": 403, "body": {"error": {"code": "no_consent"}}}
        else: got = s.dev.call(None, r["do"], business, "POST" if r["how"] == "make" else "PATCH", U.path_of(r, record), U.body(r["fields"], record, event), repeat_key=f"{rule}:{event}", now=t, door=r["key_id"])
        ok = got["status"] < 400; code = None if ok else got["body"]["error"]["code"]; wait = U.next_wait(tries + 1) if code in U.R["passing"] else None
        made = got["body"].get("id") if ok and isinstance(got["body"], dict) else None
        s.db.execute("update dv_rule_runs set state=?, tries=tries+1, next_at=?, code=?, made=? where run=?", ("done" if ok else "waiting" if wait else "failed", t + wait if wait else None, code, str(made)[:80] if made else None, run)); s.db.commit()
        return ok
    def day_of(s, business, day):
        """One business's day of app automations, by automation, for its own history: what ran and how often, never what was in it."""
        return [{"app": s.dev._app(a)["name"], "automation_name": json.loads(doc)["name"], "do": json.loads(doc)["do"], "done": ok, "failed": bad} for a, doc, ok, bad in s.db.execute(
            "select r.app,r.doc,sum(n.state='done'),sum(n.state='failed') from dv_rule_runs n join dv_rules r on r.rule=n.rule where n.business=? and n.at>=? and n.at<? group by r.rule order by r.at", (business, day * DAY, (day + 1) * DAY)).fetchall()]
    def seen_by(s, business, limit=50):
        """What the owner sees at any moment: each run, newest first, with the app and the automation behind it."""
        return [dict(zip(("app", "name", "record", "state", "code", "at"), (s.dev._app(a)["name"], json.loads(doc)["name"], *x))) for a, doc, *x in s.db.execute(
            "select r.app,r.doc,n.record,n.state,n.code,n.at from dv_rule_runs n join dv_rules r on r.rule=n.rule where n.business=? order by n.at desc, n.rowid desc limit ?", (business, limit)).fetchall()]
    def tidy(s, t): s.db.execute("delete from dv_rule_runs where state!='waiting' and at<?", (t - U.R["keep_days"] * DAY,))
