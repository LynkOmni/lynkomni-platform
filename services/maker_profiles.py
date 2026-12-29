"""Device profiles from makers and developers in the cloud (DRIVER UPDATE D32 and D57; build section 11), on core/maker_profiles.py. A profile
belongs to an app of LynkDev; its self-test runs again here, a person at LynkOmni who is not on the app's team looks at it, and only then is
it signed and given to LynkDriver. Every use is counted once for a business and a model, and shown only from the register's number up. The
real signing key lives in secure hardware (the ledger's later items); until then the mark is the content check."""
import json, time, uuid
from core import hardware as H, maker_profiles as K


def _now(n): return time.time() if n is None else n


class MakerProfiles:
    def __init__(s, dev):
        s.dev, s.db = dev, dev.db
        s.db.executescript("""
        create table if not exists mk_profiles(id text primary key, app text, draft text, tested text, state text, why text, live text, at real);
        create table if not exists mk_uses(id text, business text, at real, primary key(id, business));""")
    def _row(s, id_):
        r = s.db.execute("select id,app,draft,tested,state,why,live from mk_profiles where id=?", (id_,)).fetchone()
        if not r: raise KeyError("no such profile")
        return {"id": r[0], "app": r[1], "draft": json.loads(r[2]), "tested": r[3], "state": r[4], "why": r[5], "live": json.loads(r[6]) if r[6] else None}
    def _set(s, id_, **kv):
        for k, v in kv.items(): s.db.execute(f"update mk_profiles set {k}=? where id=?", (v, id_))
        s.db.commit()
    def _taken(s, but): return [json.loads(d) for i, d in s.db.execute("select id,coalesce(live,draft) from mk_profiles where live is not null or state='sent'").fetchall() if i != but]

    # ---- the maker or developer
    def save(s, app, by, profile, id_=None, now=None):
        """A draft; saving a change keeps what is already live until the new one is looked at."""
        s.dev._need(app, by, "build")
        if id_ is None:
            if s.db.execute("select count(*) from mk_profiles where app=?", (app,)).fetchone()[0] >= K.M["per_app"]: raise ValueError("many")
            id_ = "mk_" + uuid.uuid4().hex[:12]; s.db.execute("insert into mk_profiles values(?,?,?,?,?,?,?,?)", (id_, app, json.dumps(profile, ensure_ascii=False), "", "draft", "", None, _now(now))); s.db.commit(); return id_
        r = s._row(id_)
        if r["app"] != app: raise PermissionError("this profile belongs to another app")
        if r["state"] == "paused": raise PermissionError("this model was called back")
        s._set(id_, draft=json.dumps(profile, ensure_ascii=False), tested="", state="draft"); return id_
    def self_test(s, id_, by):
        r = s._row(id_); s.dev._need(r["app"], by, "build"); out = K.self_test(r["draft"], s._taken(id_)); s._set(id_, tested=K.mark(r["draft"]) if K.passed(out) else ""); return out
    def send(s, id_, by, now=None):
        r = s._row(id_); s.dev._need(r["app"], by, "team")
        if r["state"] not in ("draft", "returned"): raise ValueError("there is nothing new to look at")
        if not r["tested"] or r["tested"] != K.mark(r["draft"]) or not K.passed(K.self_test(r["draft"], s._taken(id_))): raise ValueError("the self-test comes first")
        s._set(id_, state="sent", why=""); s.dev._fact("driver.profile.sent", now, profile=id_, app_id=r["app"], kind=r["draft"]["kind"])

    # ---- LynkOmni's people
    def waiting(s, person):
        s.dev.hub._person(person); return [s._row(i) for (i,) in s.db.execute("select id from mk_profiles where state='sent' order by at").fetchall()]
    def look(s, id_, person, ok, note="", now=None):
        r = s._row(id_); s.dev.hub._person(person, r["app"])
        if r["state"] != "sent": raise ValueError("this profile is not waiting for a check")
        if not ok:
            if not note.strip(): raise ValueError("say what has to change")
            s._set(id_, state="returned", why=note.strip()[:500], tested="")
        else:
            st = K.settings(r["draft"]); s._set(id_, state="listed", live=json.dumps({**r["draft"], "settings": st, "signature": H.signature(st)}, ensure_ascii=False))
        s.dev._fact("driver.profile.looked", now, profile=id_, ok=bool(ok)); return "listed" if ok else "returned"
    def pause(s, id_, person, why, now=None):
        """The maker calls the model back, or it proved unsafe (D67): no business gets it from now on, and its devices work in plain mode."""
        s.dev.hub._person(person)
        if not why.strip(): raise ValueError("say why")
        s._row(id_); s._set(id_, state="paused", why=why.strip()[:500]); s.dev._fact("driver.profile.paused", now, profile=id_)

    # ---- LynkDriver on every device
    def for_model(s, business, maker, model, now=None):
        """The signed profile of a model, or None (the device then works in plain mode)."""
        for i, live in s.db.execute("select id,live from mk_profiles where live is not null and state!='paused'").fetchall():
            x = json.loads(live)
            if K.name(x) == K.name({"maker": maker, "model": model}):
                s.db.execute("insert or ignore into mk_uses values(?,?,?)", (i, business, _now(now))); s.db.commit(); return {"settings": x["settings"], "signature": x["signature"]}
        return None
    def used(s, id_, by):
        r = s._row(id_); s.dev._need(r["app"], by, "read"); n = s.db.execute("select count(*) from mk_uses where id=?", (id_,)).fetchone()[0]; return n if n >= K.M["show_from"] else None
    def works_with(s):
        """The open list Works with LynkOmni: every checked model, never paid for, by maker and model."""
        return sorted(({k: json.loads(x)[k] for k in ("maker", "model", "kind", "ways", "standard")} for (x,) in s.db.execute("select live from mk_profiles where live is not null and state!='paused'").fetchall()), key=K.name)
