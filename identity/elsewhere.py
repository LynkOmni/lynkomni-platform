"""Continue with LynkOmni: a person signs in to another company's app with their LynkOmni account (build section 11; rules core/elsewhere.py and
catalog/sign-in-elsewhere.v1.json). LynkOmni is the provider here; identity/outside.py is the other way round.

Rules kept here: an app is looked at by LynkOmni before anyone outside its team signs in with it; nothing is shared before the person's yes to each fact
by name; each app knows a person by a number of its own; codes, tokens and secrets are kept only as digests; no event carries a fact, a code or the
app's number for the person; stopping an app, locking or closing the account ends every token at once and the app is told until it answers."""
import hashlib, hmac, json, secrets, time

from core import developers as D, elsewhere as E, secretbox
from core.secrethash import lookup_digest

DAY = 86400
def _now(n): return time.time() if n is None else n


class Refused(Exception):
    """An answer in the standard's own words. `back` is the address to send the browser to, only when that address is known to be the app's own."""
    def __init__(s, code, why, back=None): super().__init__(f"{code}: {why}"); s.code, s.why, s.back = code, why, back


class SignInElsewhere:
    def __init__(s, account):
        s.a, s.db, s.p = account, account.db, account.p
        s.db.executescript("""create table if not exists el_apps(app text primary key, redirects text, needs text, wants text, purpose text, kind text, secret text, sign_out text);
        create table if not exists el_asks(ask text primary key, app text, redirect text, facts text, state text, nonce text, challenge text, person text, at real, used int);
        create table if not exists el_codes(digest text primary key, app text, person text, redirect text, facts text, nonce text, challenge text, at real, signed_in real, used int);
        create table if not exists el_tokens(digest text primary key, code text, app text, person text, facts text, ends real);
        create table if not exists el_yes(app text, person text, facts text, locns text, at real, last real, primary key(app, person));
        create table if not exists el_keys(kid text primary key, sealed blob, since real);
        create table if not exists el_looks(app text, person text, mark text, yes int, note text, at real, primary key(app, person));
        create table if not exists el_wrong(app text, at real);
        create table if not exists el_out(id text primary key, app text, address text, sub text, tries int, next_at real, state text);
        create table if not exists el_salt(k text primary key, sealed blob);""")

    # ---- the app's side
    @property
    def dev(s): return s.p.developers
    def register(s, app, by, redirects, purpose, needs=("openid",), wants=(), kind="server", sign_out=None, token=None, now=None):
        """What the app's owner sets: the exact addresses, why it asks, the facts it cannot work without and those it would like. A server app gets a secret, shown once."""
        s.dev._need(app, by, "team"); s.dev._fresh(by, token, _now(now)); redirects = list(dict.fromkeys(redirects))
        if not 1 <= len(redirects) <= E.LIM["redirects"]: raise ValueError("redirects")
        for u in redirects:
            why = E.redirect_problem(u, test=True)
            if why: raise ValueError(why)
        if sign_out and (why := D.endpoint_problem(sign_out)): raise ValueError(why)
        if not 10 <= len((purpose or "").strip()) <= 200: raise ValueError("purpose")
        if kind not in ("server", "device"): raise ValueError("kind")
        needs = E.facts(" ".join({"openid", *needs})); wants = [f for f in E.facts(" ".join({"openid", *wants})) if f not in needs]
        secret = "lks_" + secrets.token_urlsafe(32) if kind == "server" else None
        s.db.execute("insert or replace into el_apps values(?,?,?,?,?,?,?,?)", (app, json.dumps(redirects), json.dumps(needs), json.dumps(wants), purpose.strip(), kind, secret and lookup_digest(secret), sign_out)); s.db.commit()
        s.dev._fact("dev.sign_in.set", now, app_id=app, facts=needs + wants); return {"client_id": app, "client_secret": secret}
    def _reg(s, app):
        r = s.db.execute("select redirects,needs,wants,purpose,kind,secret,sign_out from el_apps where app=?", (app,)).fetchone()
        return dict(redirects=json.loads(r[0]), needs=json.loads(r[1]), wants=json.loads(r[2]), purpose=r[3], kind=r[4], secret=r[5], sign_out=r[6]) if r else None
    def make_app(s, person, name, now=None):
        """An app that only signs people in: it reads nothing of any business."""
        return s.dev.create_app(person, name, [], now=now, sign_in_only=True)
    def _mark(s, app):
        r = s._reg(app); return hashlib.sha256(json.dumps([s.dev._app(app)["name"], *(r[k] for k in ("redirects", "needs", "wants", "purpose", "kind", "sign_out"))]).encode()).hexdigest()
    def look(s, app, person, yes, note="", now=None):
        """A person at LynkOmni looks at exactly what is registered: who owns it, the addresses, the reason and the facts. An email address takes two different people."""
        if not s.dev.hub.staff(person) or s.dev.role(app, person): raise PermissionError("only a reviewer at LynkOmni who is not on the app's team")
        r = s._reg(app)
        if not r: raise KeyError("there is no such app")
        if not yes and not note.strip(): raise ValueError("say why")
        if yes and not s.dev.hub._known(s.dev._app(app)["owner"]): raise PermissionError("the owner's identity check comes first")
        mark = s._mark(app); s.db.execute("insert or replace into el_looks values(?,?,?,?,?,?)", (app, person, mark, int(bool(yes)), note[:300], _now(now))); s.db.commit()
        s.dev._fact("dev.sign_in.looked", now, app_id=app, yes=bool(yes)); return s.looked(app)
    def looked(s, app):
        """Is what is registered now still what was looked at? A changed address, reason or fact is looked at again."""
        r = s._reg(app); rows = s.db.execute("select yes from el_looks where app=? and mark=?", (app, s._mark(app))).fetchall() if r else []
        return bool(rows) and all(y for (y,) in rows) and len(rows) >= (2 if "email" in r["needs"] + r["wants"] else 1)
    def _open(s, app, person):
        """May this person sign in with this app: an app that runs and was looked at, or the person is on its team."""
        return s.dev._app(app)["state"] == "on" and (bool(s.dev.role(app, person)) or s.looked(app))

    # ---- the person's side
    def ask(s, client_id, redirect_uri, scope, state, code_challenge, response_type="code", code_challenge_method="S256", nonce=None, now=None):
        """The app sends the browser here. A wrong app or address is told to the person on LynkOmni's own page and never sends the browser anywhere."""
        r, t = s._reg(client_id), _now(now)
        if not r: raise Refused("invalid_client", "LynkOmni does not know this app")
        if redirect_uri not in r["redirects"]: raise Refused("invalid_request", "this address is not one the app registered")
        def no(code, why): return Refused(code, why, E.back(redirect_uri, error=code, state=state))
        if response_type != "code": raise no("unsupported_response_type", "only a code is given")
        if not state or len(state) > 500: raise no("invalid_request", "send a state, so nobody can slip in another answer")
        if code_challenge_method != "S256" or not isinstance(code_challenge, str) or len(code_challenge) != 43: raise no("invalid_request", "send a code_challenge made with S256")
        try: facts = E.facts(scope)
        except ValueError as e: raise no("invalid_scope", f"LynkOmni never gives this here: {e}")
        if set(facts) - set(r["needs"] + r["wants"]): raise no("invalid_scope", "the app did not register this fact")
        i = secrets.token_urlsafe(24); s.db.execute("insert into el_asks values(?,?,?,?,?,?,?,null,?,0)", (i, client_id, redirect_uri, json.dumps(facts), state, nonce, code_challenge, t)); s.db.commit(); return i
    def _asked(s, ask, now):
        r = s.db.execute("select app,redirect,facts,state,nonce,challenge,at,used from el_asks where ask=?", (ask,)).fetchone()
        if not r or r[7] or _now(now) >= r[6] + E.LIM["ask_s"]: raise Refused("access_denied", "this request is over: start again in the app")
        return dict(app=r[0], redirect=r[1], facts=json.loads(r[2]), state=r[3], nonce=r[4], challenge=r[5])
    def shown(s, person, ask, now=None):
        """The page the person sees: who asks, why, each fact with what would be given, which ones are needed, and what they said before."""
        q = s._asked(ask, now); r = s._reg(q["app"])
        if not s._open(q["app"], person): raise Refused("access_denied", "LynkOmni has not looked at this app yet, so only its own team can use it")
        if q["redirect"].startswith("http://") and not s.dev.role(q["app"], person): raise Refused("access_denied", "this address is only for the app's own team")
        had = s._yes(q["app"], person, now); v = s._values(person, q["facts"], now)
        return {"app": s.dev._app(q["app"])["name"], "purpose": r["purpose"], "team_only": not s.looked(q["app"]), "goes_to": E.urlsplit(q["redirect"]).hostname,
                "facts": [{"fact": f, "needed": f in r["needs"], "value": v.get(E.FACTS[f]["claims"][0]), "agreed": f in had} for f in q["facts"] if f != "openid"], "agreed_before": bool(had) and set(q["facts"]) <= set(had)}
    def _yes(s, app, person, now=None):
        r = s.db.execute("select facts,locns from el_yes where app=? and person=?", (app, person)).fetchone()
        return json.loads(r[0]) if r and any(c["locns"] == r[1] for c in s.a.consents(person, now)) else []
    def answer(s, person, session, ask, yes, facts=(), now=None):
        """The person's yes or no, from their own signed-in session. A yes gives a code that works once; the browser goes back to the app's address."""
        t = _now(now); q = s._asked(ask, now); s.shown(person, ask, now)
        row = s.db.execute("select started,revoked,person from acct_sessions where token=?", (session or "",)).fetchone()
        if not row or row[1] or row[2] != person: raise PermissionError("sign in to LynkOmni first")
        if s.db.execute("select 1 from prot_locks where person=? and unlocked_at is null", (person,)).fetchone(): raise PermissionError("everything is locked: unlock it first")
        if s.db.execute("update el_asks set used=1, person=? where ask=? and used=0", (person, ask)).rowcount != 1: raise Refused("access_denied", "this request is over: start again in the app")
        s.db.commit()
        if not yes: return E.back(q["redirect"], error="access_denied", state=q["state"])
        r = s._reg(q["app"]); given = [f for f in q["facts"] if f in r["needs"] or f in facts]; had = s._yes(q["app"], person, now)
        if set(given) - set(had) or not had:
            old = s.db.execute("select locns from el_yes where app=? and person=?", (q["app"], person)).fetchone()
            if old and had: s.a.withdraw_consent(person, old[0], "replaced", now)
            locns = s.a.grant_consent(person, "developer-app", f"app:{q['app']}", "sign_in", E.LIM["consent_days"], now)
            s.db.execute("insert or replace into el_yes values(?,?,?,?,?,?)", (q["app"], person, json.dumps(sorted(set(given) | set(had), key=list(E.FACTS).index)), locns, t, t))
        else: s.db.execute("update el_yes set last=? where app=? and person=?", (t, q["app"], person))
        code = secrets.token_urlsafe(32)
        s.db.execute("insert into el_codes values(?,?,?,?,?,?,?,?,?,0)", (lookup_digest(code), q["app"], person, q["redirect"], json.dumps(given), q["nonce"], q["challenge"], t, row[0])); s.db.commit()
        s.a.emit(person, "SignedInElsewhere", {"lynkid": s.a._lynkid(person), "app": q["app"]}, now); return E.back(q["redirect"], code=code, state=q["state"])

    # ---- tokens
    def _client(s, app, secret, t):
        """A server app proves itself with its secret; a wrong one is counted, and too many wait. An app on a person's device has none: PKCE protects it."""
        r = s._reg(app)
        if not r or s.dev._app(app)["state"] != "on": raise Refused("invalid_client", "LynkOmni does not know this app")
        if r["kind"] == "device": return r
        if s.db.execute("select count(*) from el_wrong where app=? and at>?", (app, t - E.LIM["wrong_window_s"])).fetchone()[0] >= E.LIM["wrong_secrets"]: raise Refused("slow_down", "too many wrong secrets: wait ten minutes")
        if not secret or not hmac.compare_digest(lookup_digest(secret), r["secret"]): s.db.execute("insert into el_wrong values(?,?)", (app, t)); s.db.commit(); raise Refused("invalid_client", "this is not the app's secret")
        return r
    def token(s, client_id, code, redirect_uri, code_verifier, client_secret=None, grant_type="authorization_code", now=None):
        """The app's server swaps the code for a signed answer. The same code twice means somebody copied it: everything it gave stops."""
        t = _now(now); s._client(client_id, client_secret, t)
        if grant_type != "authorization_code": raise Refused("unsupported_grant_type", "only a code can be swapped")
        d = lookup_digest(code or ""); r = s.db.execute("select app,person,redirect,facts,nonce,challenge,at,signed_in,used from el_codes where digest=?", (d,)).fetchone(); no = Refused("invalid_grant", "this code does not work: start again in the app")
        if not r or r[0] != client_id: raise no
        if s.db.execute("update el_codes set used=1 where digest=? and used=0", (d,)).rowcount != 1: s.db.execute("delete from el_tokens where code=?", (d,)); s.db.commit(); raise no
        s.db.commit(); app, person, facts = r[0], r[1], json.loads(r[3])
        if t >= r[6] + E.LIM["code_s"] or r[2] != redirect_uri or not E.verifier_ok(code_verifier, r[5]) or not set(facts) <= set(s._yes(app, person, now)): raise no
        access = "lka_" + secrets.token_urlsafe(32); s.db.execute("insert into el_tokens values(?,?,?,?,?,?)", (lookup_digest(access), d, app, person, json.dumps(facts), t + E.LIM["token_s"])); s.db.commit()
        claims = {"iss": E.ISSUER, "aud": app, "sub": s._sub(app, person), "iat": int(t), "exp": int(t) + E.LIM["id_token_s"], "auth_time": int(r[7]), **({"nonce": r[4]} if r[4] else {}), **s._values(person, facts, now)}
        return {"access_token": access, "token_type": "Bearer", "expires_in": E.LIM["token_s"], "scope": " ".join(facts), "id_token": E.sign(s._key(t), claims)}
    def userinfo(s, access, now=None):
        r = s.db.execute("select app,person,facts,ends from el_tokens where digest=?", (lookup_digest(access or ""),)).fetchone()
        if not r or r[3] <= _now(now) or not s._yes(r[0], r[1], now): raise Refused("invalid_token", "this token is over")
        return {"sub": s._sub(r[0], r[1]), **s._values(r[1], json.loads(r[2]), now)}
    def revoke(s, client_id, access, client_secret=None, now=None):
        s._client(client_id, client_secret, _now(now)); s.db.execute("delete from el_tokens where digest=? and app=?", (lookup_digest(access or ""), client_id)); s.db.commit()

    def _values(s, person, facts, now=None):
        """The facts as they are now, only the named ones."""
        username, lang = s.db.execute("select username,lang from acct_people where person=?", (person,)).fetchone(); out = {}
        if "name" in facts: out["name"] = (s.a.display_name(person, now) or {}).get("name") or username
        if "username" in facts: out["preferred_username"] = username
        if "email" in facts: ref = s.a.auth.db.execute("select email from identities where person=?", (person,)).fetchone()[0]; out.update(email=s.p.vault.get(ref), email_verified=True)
        if "language" in facts: out["locale"] = lang
        if "adult" in facts: out["adult"] = bool(s.db.execute("select 1 from acct_signup where person=? and age_checked is not null", (person,)).fetchone())
        return out
    def _sub(s, app, person):
        """The app's own number for this person: one for each company (the apps of one owner share it), and never the same for two."""
        r = s.db.execute("select sealed from el_salt where k='sub'").fetchone()
        if not r: s.db.execute("insert or ignore into el_salt values('sub',?)", (secretbox.seal(secrets.token_hex(32)),)); s.db.commit(); r = s.db.execute("select sealed from el_salt where k='sub'").fetchone()
        a = s.dev._app(app); return E.b64(hmac.new(bytes.fromhex(secretbox.unseal(r[0])), f"{a['own'] or a['owner']}|{person}".encode(), hashlib.sha256).digest())
    def _key(s, t):
        """The key that signs now. The next one is published a week ahead, so no app meets a key it has not seen."""
        rows = s.db.execute("select kid,sealed,since from el_keys order by since").fetchall()
        if not rows or t >= rows[-1][2] + (E.LIM["key_days"] - E.LIM["key_ahead_days"]) * DAY:
            k = E.new_key(); s.db.execute("insert into el_keys values(?,?,?)", (E.public(k)["kid"], secretbox.seal(k), t if not rows else max(t, rows[-1][2]) + E.LIM["key_ahead_days"] * DAY)); s.db.commit(); return s._key(t)
        return secretbox.unseal(next((r[1] for r in reversed(rows) if r[2] <= t), rows[0][1]))
    def keys(s, now=None):
        """What /keys shows: the keys whose answers can still be read, and the next one."""
        t = _now(now); s._key(t); rows = s.db.execute("select sealed,since from el_keys order by since").fetchall()
        return {"keys": [E.public(secretbox.unseal(k)) for i, (k, _) in enumerate(rows) if i + 1 == len(rows) or rows[i + 1][1] + DAY > t]}

    # ---- stopping
    def apps(s, person, now=None):
        """The person's own list: each app, what it gets, since when and when it was last used."""
        return [{"app": a, "name": s.dev._app(a)["name"], "facts": [f for f in json.loads(f_) if f != "openid"], "since": at, "last": last} for a, f_, at, last in s.db.execute("select app,facts,at,last from el_yes where person=? order by last desc", (person,)).fetchall() if s._yes(a, person, now)]
    def stop(s, person, app, by="self", now=None):
        r = s.db.execute("select locns from el_yes where app=? and person=?", (app, person)).fetchone()
        if not r: raise KeyError("there is no such app")
        s.a.withdraw_consent(person, r[0], by, now); s.db.execute("delete from el_yes where app=? and person=?", (app, person)); s._end(person, app, now)
    def end_all(s, person, now=None, stop=False):
        """Sign out everywhere, Lock everything and closing the account: every token ends and every app is told. Closing also takes back each yes."""
        for (a,) in s.db.execute("select app from el_yes where person=?", (person,)).fetchall(): s.stop(person, a, "account_closed", now) if stop else s._end(person, a, now)
    def _end(s, person, app, now):
        s.db.execute("delete from el_tokens where person=? and app=?", (person, app)); s.db.execute("update el_codes set used=1 where person=? and app=?", (person, app)); r = s._reg(app)
        if r and r["sign_out"]: s.db.execute("insert into el_out values(?,?,?,?,0,?,'queued')", (secrets.token_hex(12), app, r["sign_out"], s._sub(app, person), _now(now)))
        s.db.commit()
    def tell(s, now=None):
        """Apps that keep their own sign-in are told (OpenID Connect Back-Channel Logout), again after longer waits until they answer."""
        t, done = _now(now), 0
        for app, person in s.db.execute("select app,person from el_yes").fetchall():                       # a yes taken back on another page, or a year old
            if not s._yes(app, person, now): s.db.execute("delete from el_yes where app=? and person=?", (app, person)); s._end(person, app, now)
        for i, app, url, sub, tries in s.db.execute("select id,app,address,sub,tries from el_out where state='queued' and next_at<=?", (t,)).fetchall():
            tok = E.sign(s._key(t), {"iss": E.ISSUER, "aud": app, "sub": sub, "iat": int(t), "exp": int(t) + 120, "jti": i, "events": {"http://schemas.openid.net/event/backchannel-logout": {}}}, "logout+jwt")
            try: ok = not D.endpoint_problem(url, s.dev.web.addresses(E.urlsplit(url).hostname)) and s.dev.web.post(url, {"Content-Type": "application/x-www-form-urlencoded"}, "logout_token=" + tok, 10) in (200, 204)
            except Exception: ok = False
            waits = E.REG["sign_out_waits_s"]; more = tries + 1 < len(waits)
            s.db.execute("update el_out set state=?, tries=tries+1, next_at=? where id=?", ("confirmed" if ok else "queued" if more else "failed", t + (waits[tries + 1] if more else 0), i)); done += ok
        s.db.execute("delete from el_asks where at<?", (t - DAY,)); s.db.execute("delete from el_codes where at<?", (t - DAY,)); s.db.execute("delete from el_tokens where ends<?", (t,)); s.db.execute("delete from el_wrong where at<?", (t - DAY,)); s.db.commit(); return done
