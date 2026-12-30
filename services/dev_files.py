"""An app's settings file and batch files in the cloud (build section 11), on core/dev_files.py.

The settings file is previewed as steps; applying it needs the mark of those very steps, so what the person saw is what happens, or nothing
does. A batch file is checked whole, then every line goes once through the same front door as any request, with the key that sent it, at the
plan's speed; a line that is refused says why and the others go on. The fields of a line are forgotten when it is done."""
import json, secrets, time
from core import dev_files as F, developers as D
from core.secrethash import lookup_digest
from services.hub_copy import is_copy


class SettingsFile:
    def __init__(s, dev): s.dev = dev
    def now(s, app):
        a, db = s.dev._app(app), s.dev.db
        return {"permissions": sorted(a["scopes"]), "team": dict(sorted((p, r) for p, r in db.execute("select person,role from dv_team where app=?", (app,)) if p != a["owner"])),
                "places": [r[0] for r in db.execute("select name,place from dv_places where app=? order by at, rowid", (app,)) if not is_copy(r[1])],
                "notices": [{"for": e, "to": u, "events": json.loads(v), "on": st == "on"} for e, u, v, st in db.execute("select env,url,events,state from dv_hooks where app=? and state!='removed' order by at, rowid", (app,))],
                "monthly_limit_cents": (db.execute("select cap_cents from dv_limits where owner=?", (a["owner"],)).fetchone() or (None,))[0]}
    def write(s, app, by):
        a = s.dev._need(app, by, "read"); return F.write(a["name"], s.now(app))
    def preview(s, app, by, text, remove=False):
        a = s.dev._need(app, by, "build"); doc, bad = F.read(text, a["name"])
        if bad: return {"steps": [], "left": [], "problems": bad, "mark": None}
        p = F.plan(doc, s.now(app), remove)
        if any(x["what"] == "notice" and x["do"] == "add" and x["to"]["for"] == "live" and D.destination(x["name"]) for x in p["steps"]) and not s.dev.clouds.signed: p["problems"].append(["notices", "cloud_soon"])
        return p
    def apply(s, app, by, text, mark, remove=False, now=None):
        """Every step that was shown, or none. The signing secret of a new address is given once, here."""
        p = s.preview(app, by, text, remove); d = s.dev
        if p["problems"]: raise ValueError("the file has problems: nothing was changed")
        if p["mark"] != mark: raise ValueError("the app changed since the steps were shown: look at them again")
        if F.owner_only(p["steps"]): d._need(app, by, "team")
        given, a = {}, d._app(app); hooks = lambda x, env: next(h[0] for h in d.db.execute("select hook from dv_hooks where app=? and state!='removed' and url=? and env=?", (app, x["name"], env)))
        for x in p["steps"]:
            w, n, to = x["what"], x["name"], x["to"]
            if w == "permission": d.ask_more(app, by, [n], now) if x["do"] == "add" else d.ask_less(app, by, [n], now)
            elif w == "person": d.set_role(app, by, n, to, now)
            elif w == "limit": d.set_cap(a["owner"], to)
            elif w == "place" and x["do"] == "add": d.places.make(app, by, n, to, now=now)
            elif w == "place": d.places.delete(next(p for (p,) in d.db.execute("select place from dv_places where app=? and name=?", (app, n)).fetchall() if not is_copy(p)), by, now)
            elif x["do"] == "remove": d.remove_endpoint(hooks(x, to), by, now)
            else:
                if x["do"] == "add": given[n] = (r := d.add_endpoint(app, by, to["for"], n, to["events"], now))["secret"]; hook = r["hook"]
                else: hook = hooks(x, to["for"]); d.set_events(hook, by, to["events"], now)
                if not to["on"] or x["do"] == "change": d.set_endpoint(hook, by, to["on"], now)
        d._fact("dev.settings.applied", now, app_id=app, steps=len(p["steps"])); return {"done": len(p["steps"]), "secrets": given}


class Batches:
    def __init__(s, dev):
        s.dev = dev
        s.dev.db.executescript("""
        create table if not exists dv_jobs(job text primary key, app text, key_id text, business text, state text, at real);
        create table if not exists dv_job_lines(job text, n integer, ref text, scope text, method text, path text, fields text, status integer, answer text, primary key(job, n));""")
    def start(s, key, business, text, now=None):
        """Checks the whole file. With a wrong line nothing is kept and nothing runs; the answer names each problem by its line."""
        t, db = time.time() if now is None else now, s.dev.db
        k = db.execute("select key_id,app,scopes,ends,stopped from dv_keys where digest=?", (lookup_digest(key or ""),)).fetchone() if D.KEY_FORM.match(key or "") else None
        if not k or k[4] or k[3] <= t: raise D.ApiError("bad_key")
        if s.dev.agents.is_agent(k[0]): raise D.ApiError("agent_only")
        rows, bad = F.lines(text); bad += [[r["line"], "scope_missing"] for r in rows if r["scope"] not in json.loads(k[2])]
        if bad: return {"job": None, "problems": sorted(bad)[:F.B["problems_shown"]], "wrong": len(bad)}
        if db.execute("select count(*) from dv_jobs where app=? and state='waiting'", (k[1],)).fetchone()[0] >= F.B["waiting_at_once"]: raise ValueError(f"at most {F.B['waiting_at_once']} files wait at once")
        job = "job_" + secrets.token_hex(8); db.execute("insert into dv_jobs values(?,?,?,?,?,?)", (job, k[1], k[0], business, "waiting", t))
        db.executemany("insert into dv_job_lines values(?,?,?,?,?,?,?,?,?)", [(job, r["line"], r["ref"], r["scope"], r["method"], r["path"], json.dumps(r["fields"], ensure_ascii=False) if r["fields"] is not None else None, None, None) for r in rows]); db.commit()
        s.dev._fact("dev.batch.started", now, app_id=k[1], job=job, lines=len(rows)); return {"job": job, "problems": [], "wrong": 0, "lines": len(rows)}
    def run(s, now=None, most=500):
        """What the clock does: the next lines of each waiting file, until the plan's speed or the day's calls say wait. Nothing is sent twice."""
        t, db, n = time.time() if now is None else now, s.dev.db, 0
        for job, kid, business in db.execute("select job,key_id,business from dv_jobs where state='waiting' order by at, rowid", ()).fetchall():
            for line, scope, method, path, fields in db.execute("select n,scope,method,path,fields from dv_job_lines where job=? and status is null order by n limit ?", (job, most)).fetchall():
                r = s.dev.call(None, scope, business, method, path, json.loads(fields) if fields else None, f"{job}-{line}" if method != "GET" else None, now=t, door=kid)
                code = r["body"].get("error", {}).get("code") if isinstance(r["body"], dict) and r["status"] >= 400 else None
                if code in ("too_fast", "day_used_up"): break
                db.execute("update dv_job_lines set status=?, answer=?, fields=null where job=? and n=?", (r["status"], json.dumps(r["body"], ensure_ascii=False), job, line)); n += 1
            if not db.execute("select 1 from dv_job_lines where job=? and status is null", (job,)).fetchone(): db.execute("update dv_jobs set state='done' where job=?", (job,))
            db.commit()
        return n
    def _job(s, job, by, what):
        r = s.dev.db.execute("select app,state from dv_jobs where job=?", (job,)).fetchone()
        if not r: raise KeyError("no such file")
        s.dev._need(r[0], by, what); return r
    def stop(s, job, by, now=None):
        """What was not sent yet is dropped; what was done stays done and says so."""
        r = s._job(job, by, "build")
        if r[1] == "waiting": s.dev.db.execute("update dv_jobs set state='stopped' where job=?", (job,)); s.dev.db.execute("update dv_job_lines set fields=null where job=?", (job,)); s.dev.db.commit(); s.dev._fact("dev.batch.stopped", now, app_id=r[0], job=job)
    def of(s, job, by):
        r = s._job(job, by, "read"); c = s.dev.db.execute("select count(*), coalesce(sum(status<400),0), coalesce(sum(status>=400),0) from dv_job_lines where job=?", (job,)).fetchone()
        return {"state": r[1], "lines": c[0], "done": c[1], "refused": c[2], "waiting": c[0] - c[1] - c[2]}
    def results(s, job, by):
        """One line for each request, in the file's order, with its own ref, its status and its answer."""
        s._job(job, by, "read")
        return "".join(json.dumps({"ref": ref, "status": st, "answer": json.loads(a) if a else None}, ensure_ascii=False) + "\n" for ref, st, a in s.dev.db.execute("select ref,status,answer from dv_job_lines where job=? order by n", (job,)))
    def tidy(s, t):
        for (j,) in s.dev.db.execute("select job from dv_jobs where at<?", (t - F.B["keep_days"] * 86400,)).fetchall():
            s.dev.db.execute("delete from dv_job_lines where job=?", (j,)); s.dev.db.execute("delete from dv_jobs where job=?", (j,))
