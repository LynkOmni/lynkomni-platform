"""Continue with LynkOmni, the developer's half (build section 11; rules core/elsewhere.py and catalog/sign-in-elsewhere.v1.json; identity/elsewhere.py
calls this one as `build`).

Here: a practice place with made-up people whose answers are signed with a key of its own, so they never open anything real; what is still to do
before everyone can sign in; a change to an app that people already use, which waits beside the running one until it was looked at; a second look by
somebody else after a no; and leaving with notice. Kept as before: codes only as digests, no event with a fact, an address or a person's number."""
import hashlib, hmac, json, secrets

from core import developers as D, elsewhere as E, secretbox
from core.secrethash import lookup_digest
from identity.elsewhere_more import _now

DAY = 86400
P = E.REG["practice"]


class Build:
    def __init__(s, e):
        s.e, s.db = e, e.db
        s.db.executescript("""create table if not exists el_next(app text primary key, doc text, by text, at real);
        create table if not exists el_next_looks(app text, by text, mark text, yes int, note text, at real, primary key(app, by, mark));
        create table if not exists el_appeals(app text, mark text, refused_by text, words text, at real, primary key(app, mark));
        create table if not exists el_leaving(app text primary key, day real, told int);
        create table if not exists el_pr_apps(app text primary key, secret text, tried real);
        create table if not exists el_pr_codes(digest text primary key, app text, redirect text, who text, facts text, nonce text, challenge text, at real, used int);
        create table if not exists el_pr_tokens(digest text primary key, app text, who text, facts text, until real);""")

    @property
    def dev(s): return s.e.dev

    # ---- a change to an app that people already use
    def next(s, app):
        r = s.db.execute("select doc from el_next where app=?", (app,)).fetchone(); return json.loads(r[0]) if r else None
    def _mark(s, app): return hashlib.sha256(s.db.execute("select doc from el_next where app=?", (app,)).fetchone()[0].encode()).hexdigest()
    def change(s, app, by, token=None, now=None, **new):
        """New settings for an app that is open: nobody using it notices, until LynkOmni has looked. The running secret stays."""
        s.dev._need(app, by, "team"); s.dev._fresh(by, token, _now(now)); old = s.e._reg(app)
        if not old or not s.e.looked(app): raise ValueError("an app that is not open yet is simply set again")
        had = dict(redirects=old["redirects"], needs=old["needs"], wants=old["wants"], purpose=old["purpose"], sign_out=old["sign_out"], stay=old["stay"], pushed_only=old["pushed"], company=old["company"], work=old["work"])
        if set(new) - set(had): raise ValueError("this cannot be changed here")
        doc = s.e._settings(app, kind=old["kind"], **{**had, **new}); s.db.execute("insert or replace into el_next values(?,?,?,?)", (app, json.dumps(doc, sort_keys=True), by, _now(now)))
        for h in s.e.plus._hosts(doc): s.db.execute("insert or ignore into el_sites values(?,?,?,null)", (app, h, secrets.token_hex(16)))
        s.db.commit(); return s.e.plus.prove(app, by, s.e.plus._hosts(doc))
    def forget(s, app, by): s.dev._need(app, by, "team"); s.db.execute("delete from el_next where app=?", (app,)); s.db.commit()
    def look_next(s, app, person, yes, note="", now=None):
        """The same look as for a new app. With enough yeses the change goes live by itself; people are asked again only for a fact they never allowed."""
        t = _now(now)
        if not s.dev.hub.staff(person) or s.dev.role(app, person): raise PermissionError("only a reviewer at LynkOmni who is not on the app's team")
        doc = s.next(app)
        if not doc: raise KeyError("there is no change waiting")
        if not yes and not note.strip(): raise ValueError("say why")
        s.e.plus.proved(app, t); good = dict(s.db.execute("select host,good from el_sites where app=?", (app,)).fetchall())
        if yes and not all(good.get(h) for h in s.e.plus._hosts(doc)): raise PermissionError("its web addresses are not proved yet")
        mark = s._mark(app); s.db.execute("insert or replace into el_next_looks values(?,?,?,?,?,?)", (app, person, mark, int(bool(yes)), note[:300], t))
        looks = s.db.execute("select by,yes from el_next_looks where app=? and mark=?", (app, mark)).fetchall(); live = all(y for _, y in looks) and len(looks) >= E.looks_needed(doc["needs"] + doc["wants"])
        if live:
            s.db.execute("update el_apps set redirects=?,needs=?,wants=?,purpose=?,sign_out=?,stay=?,pushed=?,company=?,work=? where app=?", (json.dumps(doc["redirects"]), json.dumps(doc["needs"]), json.dumps(doc["wants"]), doc["purpose"], doc["sign_out"], int(doc["stay"]), int(doc["pushed"]), doc["company"], doc["work"], app))
            m = s.e._mark(app); s.db.executemany("insert or replace into el_looks values(?,?,?,1,'',?)", [(app, b, m, t) for b, _ in looks]); s.db.execute("delete from el_next where app=?", (app,))
        s.db.commit(); s.dev._fact("dev.sign_in.looked", now, app_id=app, yes=bool(yes)); return live

    # ---- where it stands
    def state(s, app, by, now=None):
        """Where the look stands, in words the team can use: never who looked. A no carries its reason and may be asked about once more."""
        s.dev._need(app, by, "read"); r = s.e._reg(app)
        if not r: return {"state": "not_set"}
        rows = s.db.execute("select yes,note from el_looks where app=? and mark=?", (app, s.e._mark(app))).fetchall(); no = next((n for y, n in rows if not y), None); need = E.looks_needed(r["needs"] + r["wants"])
        out = {"state": "paused" if s.e.plus.paused(app) else "no" if no is not None else "open" if s.e.looked(app) else "waiting", "looks": sum(y for y, _ in rows), "needs": need, "days": E.LIM["look_days"]}
        if no is not None: out |= {"why": no, "again": not s.db.execute("select 1 from el_appeals where app=? and mark=?", (app, s.e._mark(app))).fetchone()}
        if s.next(app): n = s.db.execute("select yes,note from el_next_looks where app=? and mark=?", (app, s._mark(app))).fetchall(); out["change"] = {"looks": sum(y for y, _ in n), "why": next((w for y, w in n if not y), None)}
        l = s.db.execute("select day from el_leaving where app=?", (app,)).fetchone(); return out | ({"leaves": l[0]} if l else {})
    def ask_again(s, app, by, words, now=None):
        """After a no: another person looks at the same settings, once. Whoever said no does not look again."""
        s.dev._need(app, by, "team"); m = s.e._mark(app); r = s.db.execute("select person from el_looks where app=? and mark=? and yes=0", (app, m)).fetchone()
        if not r: raise ValueError("there is no answer to ask about")
        if not 10 <= len((words or "").strip()) <= 1000: raise ValueError("say in 10 to 1,000 characters what was missed")
        if s.db.execute("insert or ignore into el_appeals values(?,?,?,?,?)", (app, m, r[0], words.strip(), _now(now))).rowcount != 1: raise ValueError("this was asked once already: change the settings instead")
        s.db.execute("delete from el_looks where app=? and mark=? and yes=0", (app, m)); s.db.commit(); s.dev._fact("dev.sign_in.asked_again", now, app_id=app)
    def may_look(s, app, person): return s.db.execute("select 1 from el_appeals where app=? and mark=? and refused_by=?", (app, s.e._mark(app), person)).fetchone() is None
    def check(s, app, by, now=None):
        """What is still to do before everyone can sign in, looked up now."""
        s.dev._need(app, by, "read"); r = s.e._reg(app); t = _now(now); m = s.e.plus
        if not r: return E.check({})
        tried = s.db.execute("select tried from el_pr_apps where app=?", (app,)).fetchone()
        return E.check({"live": bool(m._hosts(r)), "proved": bool(m._hosts(r)) and m.proved(app, t), "tried": bool(tried and tried[0]), "out": bool(r["sign_out"]), "owner": s.dev.hub._known(s.dev._app(app)["owner"]), "name": not m.alike(app)})

    # ---- the practice place
    def practice_secret(s, app, by, now=None):
        """A secret of its own for practice, shown once. A new one replaces it at once."""
        s.dev._need(app, by, "team"); new = "lkp_" + secrets.token_urlsafe(32); s.db.execute("insert into el_pr_apps values(?,?,null) on conflict(app) do update set secret=excluded.secret", (app, lookup_digest(new))); s.db.commit(); return new
    def _setup(s, app):
        r = s.e._reg(app); n = s.next(app)
        return {**r, **n} if r and n else r
    def practise(s, client_id, who, redirect_uri, scope, state, code_challenge, response_type="code", code_challenge_method="S256", nonce=None, now=None):
        """A sign-in by a made-up person at /practice/authorize, checked like a real one. The browser goes straight back with the answer that person gives."""
        r, facts = s.e._look(client_id, redirect_uri, scope, state, code_challenge, response_type, code_challenge_method, nonce, reg=s._setup(client_id)); t = _now(now)
        if who not in P["people"]: raise s.e.plus._refuse("invalid_request", "choose one of the sample people")
        day = s.db.execute("select count(*) from el_pr_codes where app=? and at>?", (client_id, t - DAY)).fetchone()[0]
        if day >= E.LIM["practice_day"]: raise s.e.plus._refuse("slow_down", "enough practice for today")
        if P["people"][who]["does"] == "no": return E.back(redirect_uri, iss=P["issuer"], error="access_denied", state=state)
        code = secrets.token_urlsafe(32); s.db.execute("insert into el_pr_codes values(?,?,?,?,?,?,?,?,0)", (lookup_digest(code), client_id, redirect_uri, who, json.dumps(facts), nonce, code_challenge, t)); s.db.commit(); return E.back(redirect_uri, iss=P["issuer"], code=code, state=state)
    def _key(s):
        r = s.db.execute("select sealed from el_salt where k='practice'").fetchone()
        if not r: s.db.execute("insert or ignore into el_salt values('practice',?)", (secretbox.seal(E.new_key()),)); s.db.commit(); return s._key()
        return secretbox.unseal(r[0])
    def keys(s): return {"keys": [E.public(s._key())]}
    def token(s, client_id, code, redirect_uri, code_verifier, client_secret=None, now=None):
        t = _now(now); a = s.db.execute("select secret from el_pr_apps where app=?", (client_id,)).fetchone(); r = s.e._reg(client_id); no = s.e.plus._refuse
        if not r or r["kind"] == "server" and not (a and client_secret and hmac.compare_digest(a[0], lookup_digest(client_secret))): raise no("invalid_client", "this is not the app's practice secret")
        c = s.db.execute("select app,redirect,who,facts,nonce,challenge,at,used from el_pr_codes where digest=?", (lookup_digest(code or ""),)).fetchone()
        if not c or c[0] != client_id or c[7] or t >= c[6] + E.LIM["code_s"]: raise no("invalid_grant", "this code is unknown, used or over")
        if c[1] != redirect_uri: raise no("invalid_grant", "this is not the address the code was sent to")
        if not E.verifier_ok(code_verifier, c[5]): raise no("invalid_grant", "the code_verifier does not fit")
        s.db.execute("update el_pr_codes set used=1 where digest=?", (lookup_digest(code),)); access = "lkt_" + secrets.token_urlsafe(32); facts = json.loads(c[3])
        s.db.execute("insert into el_pr_tokens values(?,?,?,?,?)", (lookup_digest(access), client_id, c[2], c[3], t + E.LIM["token_s"])); s.db.execute("insert into el_pr_apps values(?,'',?) on conflict(app) do update set tried=excluded.tried", (client_id, t)); s.db.commit()
        claims = {"iss": P["issuer"], "aud": client_id, "iat": int(t), "exp": int(t) + E.LIM["id_token_s"], "auth_time": int(c[6]), **({"nonce": c[4]} if c[4] else {}), **E.sample(c[2], facts)}
        return {"access_token": access, "token_type": "Bearer", "expires_in": E.LIM["token_s"], "scope": " ".join(facts), "id_token": E.sign(s._key(), claims)}
    def userinfo(s, access, now=None):
        r = s.db.execute("select who,facts,until from el_pr_tokens where digest=?", (lookup_digest(access or ""),)).fetchone()
        if not r or _now(now) >= r[2]: raise s.e.plus._refuse("invalid_token", "this practice key is unknown or over")
        return E.sample(r[0], json.loads(r[1]))
    def happen(s, app, by, who, now=None):
        """What the sample person does later, sent to the app's own address as the real thing would be. True when the app answered."""
        s.dev._need(app, by, "team"); t = _now(now); kind = {"stops": "sharing-stopped", "locks": "session-revoked"}.get(P["people"][who]["does"]); r = s.db.execute("select address from el_signals where app=?", (app,)).fetchone()
        if not kind: raise ValueError("this sample person does nothing later")
        if not r or not r[0]: raise ValueError("there is no address to tell")
        if D.endpoint_problem(r[0], s.dev.web.addresses(E.urlsplit(r[0]).hostname)): return False
        gone = {"delete_request": "sample"} if kind == "sharing-stopped" else {}
        body = E.sign(s._key(), {"iss": P["issuer"], "aud": app, "iat": int(t), "jti": secrets.token_hex(12), "sub_id": {"format": "iss_sub", "iss": P["issuer"], "sub": E.sample(who, ["openid"])["sub"]}, "events": {E.REG["signals"][kind]: {"event_timestamp": int(t), **gone}}}, "secevent+jwt")
        try: return s.dev.web.post(r[0], {"Content-Type": "application/secevent+jwt", "Accept": "application/json"}, body, 10) in (200, 202, 204)
        except Exception: return False

    # ---- leaving
    def leave(s, app, by, day, token=None, now=None):
        """The company stops using LynkOmni on a day at least 30 days ahead. Each person is told now, and sees it in their list, to add another way in there first."""
        t = _now(now); s.dev._need(app, by, "team"); s.dev._fresh(by, token, t)
        if day < t + E.LIM["leave_days"] * DAY: raise ValueError("people get at least 30 days")
        s.db.execute("insert or replace into el_leaving values(?,?,0)", (app, day)); s.db.commit(); s.dev._fact("dev.sign_in.leaving", now, app_id=app); return s._told(t)
    def stay(s, app, by): s.dev._need(app, by, "team"); s.db.execute("delete from el_leaving where app=?", (app,)); s.db.commit()
    def leaves(s, app): r = s.db.execute("select day from el_leaving where app=?", (app,)).fetchone(); return r and r[0]
    def _told(s, t):
        n = 0
        for app, day in s.db.execute("select app,day from el_leaving where told=0").fetchall():
            people = {s.e._split(w)[0] for (w,) in s.db.execute("select person from el_yes where app=?", (app,)).fetchall()}
            for p in people: s.e.a.emit(p, "ElsewhereLeaving", {"lynkid": s.e.a._lynkid(p), "app": app, "ends_at": int(day)}, t); n += 1
            s.db.execute("update el_leaving set told=1 where app=?", (app,))
        s.db.commit(); return n
    def tick(s, t):
        """On the day, access ends for everyone. No request to delete: the accounts there stay the people's own."""
        s._told(t)
        for (app,) in s.db.execute("select app from el_leaving where day<=?", (t,)).fetchall():
            for (who,) in s.db.execute("select person from el_yes where app=?", (app,)).fetchall():
                p, _ = s.e._split(who); r = s.db.execute("select locns from el_yes where app=? and person=?", (app, who)).fetchone(); s.e.a.withdraw_consent(p, r[0], "app_left", t)
                s.db.execute("delete from el_yes where app=? and person=?", (app, who)); s.db.execute("delete from el_pictures where app=? and person=?", (app, who)); s.e._end(who, app, t)
            s.db.execute("delete from el_looks where app=?", (app,)); s.db.execute("delete from el_leaving where app=?", (app,))
        s.db.execute("delete from el_pr_codes where at<?", (t - DAY,)); s.db.execute("delete from el_pr_tokens where until<?", (t,)); s.db.commit()
