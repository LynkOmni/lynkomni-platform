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
        s.db.executescript("""create table if not exists el_apps(app text primary key, redirects text, needs text, wants text, purpose text, kind text, secret text, sign_out text, stay int, pushed int, company text, work text);
        create table if not exists el_asks(ask text primary key, app text, redirect text, facts text, state text, nonce text, challenge text, person text, at real, used int, stay int);
        create table if not exists el_pushed(uri text primary key, app text, asked text, at real);
        create table if not exists el_proofs(jti text primary key, at real);
        create table if not exists el_stay(digest text primary key, family text, code text, app text, person text, facts text, key text, at real, signed_in real, used int);
        create table if not exists el_tired(person text, app text, at real);
        create table if not exists el_codes(digest text primary key, app text, person text, redirect text, facts text, nonce text, challenge text, at real, signed_in real, used int, stay int);
        create table if not exists el_tokens(digest text primary key, code text, app text, person text, facts text, ends real, key text);
        create table if not exists el_yes(app text, person text, facts text, locns text, at real, last real, reminded real, keep int, primary key(app, person));
        create table if not exists el_deletes(id text primary key, app text, person text, name text, at real, answered real);
        create table if not exists el_pictures(ref text primary key, app text, person text);
        create table if not exists el_keys(kid text primary key, sealed blob, since real);
        create table if not exists el_looks(app text, person text, mark text, yes int, note text, at real, primary key(app, person));
        create table if not exists el_wrong(app text, at real);
        create table if not exists el_out(id text primary key, app text, address text, sub text, tries int, next_at real, state text, del text);
        create table if not exists el_reports(id text primary key, app text, why text, words text, at real, state text);
        create table if not exists el_salt(k text primary key, sealed blob);
        create table if not exists el_fresh(ask text primary key, max_age int);
        create table if not exists el_alg(app text primary key, alg text);
        create table if not exists el_rsa(kid text primary key, sealed blob, since real);""")
        from identity.elsewhere_more import More
        from identity.elsewhere_build import Build
        from identity.elsewhere_work import Work
        from identity.elsewhere_cards import Cards
        from identity.elsewhere_phone import Phone
        from identity.elsewhere_window import Window
        from identity.elsewhere_web import Web
        s.phone = Phone(s)    # saying yes from a button phone, by menu
        s.window = Window(s)  # the browser's own sign-in window: closed until the security review
        s.cards = Cards(s)    # memberships, tickets and certificates a person shows elsewhere: closed until then too
        s.web = Web(s)        # the addresses other companies' apps call, in the standards' own words
        s.work = Work(s)      # an organisation's own rules, who joined and left, and older apps
        s.build = Build(s)    # practice, what is still to do, changes that wait, a second look and leaving
        s.plus = More(s)      # other screens, danger signals, Hide my email, the apps an organisation allows and the stop button

    # ---- the app's side
    @property
    def dev(s): return s.p.developers
    def register(s, app, by, redirects, purpose, needs=("openid",), wants=(), kind="server", sign_out=None, token=None, now=None, stay=False, pushed_only=False, company=None, work="person"):
        """What the app's owner sets: the exact addresses, why it asks, the facts it cannot work without and those it would like. A server app gets a secret, shown once."""
        s.dev._need(app, by, "team"); s.dev._fresh(by, token, _now(now)); d = s._settings(app, redirects, purpose, needs, wants, kind, sign_out, stay, pushed_only, company, work)
        secret = "lks_" + secrets.token_urlsafe(32) if kind == "server" else None
        s.db.execute("insert or replace into el_apps values(?,?,?,?,?,?,?,?,?,?,?,?)", (app, json.dumps(d["redirects"]), json.dumps(d["needs"]), json.dumps(d["wants"]), d["purpose"], kind, secret and lookup_digest(secret), sign_out, int(d["stay"]), int(d["pushed"]), d["company"], work)); s.db.execute("delete from el_next where app=?", (app,)); s.db.commit()
        s.dev._fact("dev.sign_in.set", now, app_id=app, facts=d["needs"] + d["wants"]); return {"client_id": app, "client_secret": secret}
    def _settings(s, app, redirects, purpose, needs, wants, kind, sign_out, stay, pushed_only, company, work):
        """The settings as they are kept, or ValueError with what is wrong."""
        redirects = list(dict.fromkeys(redirects))
        if not 1 <= len(redirects) <= E.LIM["redirects"]: raise ValueError("redirects")
        for u in redirects:
            why = E.redirect_problem(u, test=True)
            if why: raise ValueError(why)
        if sign_out and (why := D.endpoint_problem(sign_out)): raise ValueError(why)
        if not 10 <= len((purpose or "").strip()) <= 200: raise ValueError("purpose")
        if kind not in ("server", "device"): raise ValueError("kind")
        if work not in E.REG["work"]["choices"]: raise ValueError("work")
        company = (company or s.dev._app(app)["name"]).strip()
        if not 1 <= len(company) <= 80: raise ValueError("company")
        needs = E.facts(" ".join({"openid", *needs})); wants = [f for f in E.facts(" ".join({"openid", *wants})) if f not in needs]
        return dict(redirects=redirects, needs=needs, wants=wants, purpose=purpose.strip(), sign_out=sign_out, stay=bool(stay), pushed=bool(pushed_only), company=company, work=work)
    def _reg(s, app):
        r = s.db.execute("select redirects,needs,wants,purpose,kind,secret,sign_out,stay,pushed,company,work from el_apps where app=?", (app,)).fetchone()
        return dict(redirects=json.loads(r[0]), needs=json.loads(r[1]), wants=json.loads(r[2]), purpose=r[3], kind=r[4], secret=r[5], sign_out=r[6], stay=bool(r[7]), pushed=bool(r[8]), company=r[9], work=r[10]) if r else None
    def set_alg(s, app, by, alg, token=None, now=None):
        """An app whose library only knows the older RS256 may have its answers signed that way."""
        s.dev._need(app, by, "team"); s.dev._fresh(by, token, _now(now))
        if alg not in (E.REG["algs"]["default"], E.REG["algs"]["older"]): raise ValueError("alg")
        s.db.execute("insert or replace into el_alg values(?,?)", (app, alg)); s.db.commit()
    def make_app(s, person, name, now=None):
        """An app that only signs people in: it reads nothing of any business."""
        return s.dev.create_app(person, name, [], now=now, sign_in_only=True)
    def _mark(s, app):
        r = s._reg(app); return hashlib.sha256(json.dumps([s.dev._app(app)["name"], *(r[k] for k in ("redirects", "needs", "wants", "purpose", "kind", "sign_out", "stay", "company", "work")), *([s.work.entity(app)] if s.work.entity(app) else [])]).encode()).hexdigest()
    def look(s, app, person, yes, note="", now=None):
        """A person at LynkOmni looks at exactly what is registered: who owns it, the addresses, the reason and the facts. An email address takes two different people."""
        if not s.dev.hub.staff(person) or s.dev.role(app, person): raise PermissionError("only a reviewer at LynkOmni who is not on the app's team")
        r = s._reg(app)
        if not r: raise KeyError("there is no such app")
        if not yes and not note.strip(): raise ValueError("say why")
        if not s.build.may_look(app, person): raise PermissionError("someone else looks after a no")
        if yes and s.plus.alike(app): raise PermissionError("its name is too close to another app or to LynkOmni")
        if yes and not s.plus.proved(app, _now(now)): raise PermissionError("its web addresses are not proved yet")
        if yes and not s.dev.hub._known(s.dev._app(app)["owner"]): raise PermissionError("the owner's identity check comes first")
        mark = s._mark(app); s.db.execute("insert or replace into el_looks values(?,?,?,?,?,?)", (app, person, mark, int(bool(yes)), note[:300], _now(now))); s.db.commit()
        s.dev._fact("dev.sign_in.looked", now, app_id=app, yes=bool(yes)); return s.looked(app)
    def looked(s, app):
        """Is what is registered now still what was looked at? A changed address, reason or fact is looked at again."""
        r = s._reg(app); rows = s.db.execute("select yes from el_looks where app=? and mark=?", (app, s._mark(app))).fetchall() if r else []
        return bool(rows) and s.plus.still_proved(app) and all(y for (y,) in rows) and len(rows) >= E.looks_needed(r["needs"] + r["wants"])
    def _open(s, app, person):
        """May this person sign in with this app: an app that runs and was looked at, or the person is on its team."""
        return s.dev._app(app)["state"] == "on" and not s.plus.paused(app) and (bool(s.dev.role(app, person)) or s.looked(app)) and (not s.build.leaves(app) or s.db.execute("select 1 from el_yes where app=? and (person=? or person like ? escape '!')", (app, *s._mine(person)[1])).fetchone() is not None)

    # ---- the person's side
    def push(s, client_id, client_secret=None, now=None, **asked):
        """The app sends its request from its own server first (RFC 9126), so nobody can change it in the address bar. It gets an address that works once, for a minute."""
        t = _now(now); s._client(client_id, client_secret, t)
        if set(asked) - {"redirect_uri", "scope", "state", "code_challenge", "response_type", "code_challenge_method", "nonce", "max_age", "prompt"}: raise Refused("invalid_request", "this request has something unknown in it")
        s._again_ok(asked.get("max_age"), asked.get("prompt")); s._look(client_id, **{k: v for k, v in asked.items() if k not in ("max_age", "prompt")}); uri = "urn:ietf:params:oauth:request_uri:" + secrets.token_urlsafe(32)
        s.db.execute("insert into el_pushed values(?,?,?,?)", (lookup_digest(uri), client_id, json.dumps(asked), t)); s.db.commit(); return {"request_uri": uri, "expires_in": E.LIM["pushed_s"]}
    def ask_pushed(s, client_id, request_uri, now=None):
        d = lookup_digest(request_uri or ""); r = s.db.execute("select app,asked,at from el_pushed where uri=?", (d,)).fetchone()
        s.db.execute("delete from el_pushed where uri=?", (d,)); s.db.commit()
        if not r or r[0] != client_id or _now(now) >= r[2] + E.LIM["pushed_s"]: raise Refused("invalid_request_uri", "this request is over: start again in the app")
        return s.ask(client_id, **json.loads(r[1]), now=now, pushed=True)
    def ask(s, client_id, redirect_uri, scope, state, code_challenge, response_type="code", code_challenge_method="S256", nonce=None, now=None, pushed=False, max_age=None, prompt=None):
        """The app sends the browser here. A wrong app or address is told to the person on LynkOmni's own page and never sends the browser anywhere."""
        r, facts = s._look(client_id, redirect_uri, scope, state, code_challenge, response_type, code_challenge_method, nonce); t = _now(now)
        fresh = s._again_ok(max_age, prompt)
        if (r["pushed"] or s.plus.high(client_id)) and not pushed: raise Refused("invalid_request", "this app sends its requests from its own server first")
        i = secrets.token_urlsafe(24); s.db.execute("insert into el_asks values(?,?,?,?,?,?,?,null,?,0,?)", (i, client_id, redirect_uri, json.dumps(facts), state, nonce, code_challenge, t, int(E.STAY in scope.split())))
        if fresh is not None: s.db.execute("insert into el_fresh values(?,?)", (i, fresh))
        s.db.commit(); s.plus.count(client_id, "started", t); return i
    def _look(s, client_id, redirect_uri=None, scope=None, state=None, code_challenge=None, response_type="code", code_challenge_method="S256", nonce=None, reg=None):
        """Everything a request must be, looked at before anything is kept."""
        r = reg or s._reg(client_id)
        if not r: raise Refused("invalid_client", "LynkOmni does not know this app")
        if redirect_uri not in r["redirects"]: raise Refused("invalid_request", "this address is not one the app registered")
        def no(code, why): return Refused(code, why, E.back(redirect_uri, error=code, state=state))
        if not response_type: raise no("invalid_request", "send response_type=code")
        if response_type != "code": raise no("unsupported_response_type", "only a code is given")
        if not state or len(state) > 500: raise no("invalid_request", "send a state, so nobody can slip in another answer")
        if nonce is not None and len(nonce) > 500: raise no("invalid_request", "the nonce is too long")
        if code_challenge_method != "S256" or not isinstance(code_challenge, str) or len(code_challenge) != 43: raise no("invalid_request", "send a code_challenge made with S256")
        try: facts = E.facts(E.widen(scope, r["needs"] + r["wants"]))
        except ValueError as e: raise no("invalid_scope", f"LynkOmni never gives this here: {e}")
        if set(facts) - set(r["needs"] + r["wants"]) or (E.STAY in (scope or "").split() and not r["stay"]): raise no("invalid_scope", "the app did not register this")
        return r, facts
    def _again_ok(s, max_age, prompt):
        try: return E.again(max_age, prompt)
        except ValueError as x: raise Refused("login_required" if prompt == "none" else "invalid_request", str(x))
    def _asked(s, ask, now):
        r = s.db.execute("select app,redirect,facts,state,nonce,challenge,at,used,stay from el_asks where ask=?", (ask,)).fetchone()
        if r and s.plus.paused(r[0]): raise Refused("temporarily_unavailable", "LynkOmni has paused sign-in with this app")
        if not r or r[7] or _now(now) >= r[6] + E.LIM["ask_s"]: raise Refused("access_denied", "this request is over: start again in the app")
        return dict(app=r[0], redirect=r[1], facts=json.loads(r[2]), state=r[3], nonce=r[4], challenge=r[5], stay=bool(r[8]))
    @staticmethod
    def _who(person, org=None): return f"{person}|{org}" if org else person
    @staticmethod
    def _split(who): p, _, o = who.partition("|"); return p, o or None
    def _mine(s, person): return "(person=? or person like ? escape '!')", (person, person.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "|%")
    def workspaces(s, person, app): return [{"id": m["internal"], "name": m["name"]} for m in s.a.memberships(person) if s.plus.may_work(app, person, m["internal"])]
    def shown(s, person, ask, now=None, org=None, agent="", dest=""):
        """The page the person sees: who asks, why, each fact with what would be given, which ones are needed, and what they said before."""
        if E.inside_app(agent, dest): raise Refused("access_denied", "open this page in the person's own browser: another app's window could read what is typed")
        q = s._asked(ask, now); r = s._reg(q["app"])
        if not s._open(q["app"], person): raise Refused("access_denied", "LynkOmni has not looked at this app yet, so only its own team can use it")
        if q["redirect"].startswith("http://") and not s.dev.role(q["app"], person): raise Refused("access_denied", "this address is only for the app's own team")
        s._tired(person, q["app"], ask, now)
        who = s._who(person, org); had = s._yes(q["app"], who, now); v = s._values(who, q["facts"], now, q["app"])
        return {"app": s.dev._app(q["app"])["name"], "company": r["company"], "work": r["work"], "workspaces": s.workspaces(person, q["app"]) if r["work"] != "person" else [], "purpose": r["purpose"], "team_only": not s.looked(q["app"]), "goes_to": E.urlsplit(q["redirect"]).hostname,
                "facts": [{"fact": f, "needed": f in r["needs"], "value": v.get(E.open_facts()[f]["claims"][0]), "agreed": f in had} for f in q["facts"] if f != "openid"], "stays": q["stay"], "check_again": s.db.execute("select 1 from el_fresh where ask=?", (ask,)).fetchone() is not None, "hide_email": s.plus.hides(q["app"], who), "agreed_before": bool(had) and set(q["facts"]) <= set(had)}
    def _tired(s, person, app, ask, now):
        """Nobody is worn down into a yes: after ten requests in an hour that were not finished, asking stops for the rest of the hour, whoever sends them."""
        t = _now(now); since = t - E.LIM["asks_window_s"]
        if s.db.execute("select 1 from el_tired where person=? and at>?", (person, since)).fetchone(): raise Refused("access_denied", "you were asked too often: asking is paused for an hour")
        s.db.execute("update el_asks set person=? where ask=? and person is null", (person, ask)); s.db.commit()
        n = s.db.execute("select count(*) from el_asks where person=? and at>? and used<>2 and ask<>?", (person, since, ask)).fetchone()[0]
        if n >= E.LIM["asks"]:
            s.db.execute("insert into el_tired values(?,?,?)", (person, app, t)); s.db.commit(); s.a.emit(person, "ElsewhereAskedTooOften", {"lynkid": s.a._lynkid(person), "app": app}, now); raise Refused("access_denied", "you were asked too often: asking is paused for an hour")
    def _yes(s, app, who, now=None):
        """What the person (or the person for one business) agreed to and still agrees to. Someone who left the business has no yes there."""
        person, org = s._split(who); r = s.db.execute("select facts,locns from el_yes where app=? and person=?", (app, who)).fetchone()
        if org and not s.plus.may_work(app, person, org): return []
        return json.loads(r[0]) if r and any(c["locns"] == r[1] for c in s.a.consents(person, now)) else []
    def _ready(s, person, session, yes, now, token=None, max_age=None):
        """Signed in here, nothing locked, and a fresh check on a new device or when the app asks to check again. Gives (when they last proved it is them,)."""
        row = s.db.execute("select started,revoked,person from acct_sessions where token=?", (session or "",)).fetchone()
        if not row or row[1] or row[2] != person: raise PermissionError("sign in to LynkOmni first")
        if s.db.execute("select 1 from prot_locks where person=? and unlocked_at is null", (person,)).fetchone(): raise PermissionError("everything is locked: unlock it first")
        good = s.a.ways.step_up_valid(token, "elsewhere_sign_in", now=now, person=person)
        if yes and s.a.protect.held_until(person, now) and not good: raise PermissionError("this device is new: prove it is you first")
        if yes and max_age is not None and not good and _now(now) - row[0] >= max_age: raise PermissionError("the app asks to check again: prove it is you first")
        return (_now(now) if good else row[0],)
    def _agree(s, person, app, asked, facts, t, now, org=None, hide=None):
        """What the person said yes to, kept with their consent; gives who signs in and the facts given now."""
        who = s._who(person, org); given = [f for f in asked if f in s._reg(app)["needs"] or f in facts]; had = s._yes(app, who, now); first = not s.db.execute("select 1 from el_yes where app=? and person=?", (app, who)).fetchone()
        if set(given) - set(had) or not had:
            old = s.db.execute("select locns from el_yes where app=? and person=?", (app, who)).fetchone()
            if old and had: s.a.withdraw_consent(person, old[0], "replaced", now)
            locns = s.a.grant_consent(person, "developer-app", f"app:{app}", "sign_in", E.LIM["consent_days"], now)
            s.db.execute("insert or replace into el_yes values(?,?,?,?,coalesce((select at from el_yes where app=? and person=?),?),?,null,0)", (app, who, json.dumps(sorted(set(given) | set(had), key=list(E.open_facts()).index)), locns, app, who, t, t))
        else: s.db.execute("update el_yes set last=?, reminded=null where app=? and person=?", (t, app, who))
        if hide is not None: s.plus.hide(who, app, hide)
        s.db.commit(); s.a.emit(person, "SignedInElsewhere", {"lynkid": s.a._lynkid(person), "app": app, "first": first}, now); return who, given
    def answer(s, person, session, ask, yes, facts=(), now=None, token=None, org=None, hide=None, country=None):
        """The person's yes or no, from their own signed-in session. A yes gives a code that works once; the browser goes back to the app's address."""
        t = _now(now); q = s._asked(ask, now); s.shown(person, ask, now, org); reg = s._reg(q["app"])
        if org and (reg["work"] == "person" or not s.plus.may_work(q["app"], person, org)): raise PermissionError("choose one of your own workspaces whose owner allowed this app")
        if yes and not org and reg["work"] == "work": raise PermissionError("this app is for businesses: choose which one signs in")
        f = s.db.execute("select max_age from el_fresh where ask=?", (ask,)).fetchone(); own = s.work.check(person, org, country, now) if yes and org else None; row = s._ready(person, session, yes, now, token, min((x for x in (own, f and f[0]) if x is not None), default=None))
        if s.db.execute("update el_asks set used=1, person=? where ask=? and used=0", (person, ask)).rowcount != 1: raise Refused("access_denied", "this request is over: start again in the app")
        s.db.commit()
        s.plus.count(q["app"], "yes" if yes else "no", t)
        if not yes: return E.back(q["redirect"], error="access_denied", state=q["state"])
        who, given = s._agree(person, q["app"], q["facts"], facts, t, now, org, hide)
        code = secrets.token_urlsafe(32)
        s.db.execute("insert into el_codes values(?,?,?,?,?,?,?,?,?,0,?)", (lookup_digest(code), q["app"], who, q["redirect"], json.dumps(given), q["nonce"], q["challenge"], t, row[0], int(q["stay"]))); s.db.execute("update el_asks set used=2 where ask=?", (ask,)); s.db.commit()
        return E.back(q["redirect"], code=code, state=q["state"])

    # ---- tokens
    def _client(s, app, secret, t):
        """A server app proves itself with its secret; a wrong one is counted, and too many wait. An app on a person's device has none: PKCE protects it."""
        r = s._reg(app)
        if not r or s.dev._app(app)["state"] != "on": raise Refused("invalid_client", "LynkOmni does not know this app")
        if s.plus.paused(app): raise Refused("temporarily_unavailable", "LynkOmni has paused sign-in with this app")
        if s.plus.high(app): s.plus.own_key(app, secret, t); return r
        if r["kind"] == "device": return r
        if s.db.execute("select count(*) from el_wrong where app=? and at>?", (app, t - E.LIM["wrong_window_s"])).fetchone()[0] >= E.LIM["wrong_secrets"]: raise Refused("slow_down", "too many wrong secrets: wait ten minutes")
        if not secret or not (hmac.compare_digest(lookup_digest(secret), r["secret"]) or s.plus.old_secret(app, secret, t)): s.db.execute("insert into el_wrong values(?,?)", (app, t)); s.db.commit(); raise Refused("invalid_client", "this is not the app's secret")
        return r
    def _proof(s, proof, method, path, t, access=None):
        """The fingerprint of the app's own key, or None when no proof came. A proof works once, for this request only."""
        if proof is None: return None
        got = E.proof_of(proof, method, E.ISSUER + path, t, access)
        if not got or s.db.execute("insert or ignore into el_proofs values(?,?)", (lookup_digest("|".join(got)), t)).rowcount != 1: raise Refused("invalid_dpop_proof", "the proof of the app's key is wrong or was used before")
        s.db.commit(); return got[0]
    def token(s, client_id, code=None, redirect_uri=None, code_verifier=None, client_secret=None, grant_type="authorization_code", now=None, refresh_token=None, dpop=None):
        """The app's server swaps the code for a signed answer. The same code twice means somebody copied it: everything it gave stops."""
        t = _now(now); reg = s._client(client_id, client_secret, t); key = s._proof(dpop, "POST", "/token", t)
        if s.plus.high(client_id) and not key: raise Refused("invalid_dpop_proof", "this app proves its own key with every request")
        if grant_type == "refresh_token": return s._again(client_id, reg, refresh_token, key, t, now)
        if grant_type != "authorization_code": raise Refused("unsupported_grant_type", "only a code or a refresh token can be swapped")
        d = lookup_digest(code or ""); r = s.db.execute("select app,person,redirect,facts,nonce,challenge,at,signed_in,used,stay from el_codes where digest=?", (d,)).fetchone(); no = Refused("invalid_grant", "this code does not work: start again in the app")
        if not r or r[0] != client_id: raise no
        if s.db.execute("update el_codes set used=1 where digest=? and used=0", (d,)).rowcount != 1: s.db.execute("delete from el_tokens where code=?", (d,)); s.db.execute("delete from el_stay where code=?", (d,)); s.db.commit(); raise no
        s.db.commit(); app, person, facts = r[0], r[1], json.loads(r[3])
        if t >= r[6] + E.LIM["code_s"] or r[2] != redirect_uri or not E.verifier_ok(code_verifier, r[5]) or not set(facts) <= set(s._yes(app, person, now)): raise no
        return s._give(app, person, facts, key, d, r[7], t, now, nonce=r[4], family=secrets.token_hex(8) if r[9] else None)
    def _give(s, app, person, facts, key, code, signed_in, t, now, nonce=None, family=None):
        over = s.work.ends(person, signed_in)
        if over and t >= over: raise Refused("invalid_grant", "the organisation's time for one sign-in is over: sign in again")
        access = "lka_" + secrets.token_urlsafe(32); s.db.execute("insert into el_tokens values(?,?,?,?,?,?,?)", (lookup_digest(access), code, app, person, json.dumps(facts), min(t + E.LIM["token_s"], over or t + E.LIM["token_s"]), key)); out = {}
        if family: out["refresh_token"] = "lkr_" + secrets.token_urlsafe(32); s.db.execute("insert into el_stay values(?,?,?,?,?,?,?,?,?,0)", (lookup_digest(out["refresh_token"]), family, code, app, person, json.dumps(facts), key, t, signed_in))
        s.db.commit(); claims = {"iss": E.ISSUER, "aud": app, "sub": s._sub(app, person), "iat": int(t), "exp": int(t) + E.LIM["id_token_s"], "auth_time": int(signed_in), **({"nonce": nonce} if nonce else {}), **({"session_expires_at": int(over)} if over else {}), **s._values(person, facts, now, app)}
        return {"access_token": access, "token_type": "DPoP" if key else "Bearer", "expires_in": E.LIM["token_s"], "scope": " ".join([*facts, *([E.STAY] if family else [])]), "id_token": s._sign(app, claims, t), **out}
    def _sign(s, app, claims, t):
        r = s.db.execute("select alg from el_alg where app=?", (app,)).fetchone(); return E.sign_rsa(s._key(t, "el_rsa"), claims) if r and r[0] == "RS256" else E.sign(s._key(t), claims)
    def silent(s, client_id, person, session, now=None, org=None, **asked):
        """prompt=none: an answer without a page, only for someone signed in who let this app keep them signed in and is asked nothing new. Else the standard's own refusal."""
        t = _now(now); r, facts = s._look(client_id, **asked); url, state = asked["redirect_uri"], asked["state"]; who = person and s._who(person, org)
        def no(code): return E.back(url, error=code, state=state)
        if r["pushed"] or s.plus.high(client_id): return no("interaction_required")
        try: at = s._ready(person, session, True, now)[0]
        except PermissionError: return no("login_required")
        if not s._open(client_id, person) or not s.db.execute("select 1 from el_stay where app=? and person=? and used=0 and at>?", (client_id, who, t - E.LIM["stay_days"] * DAY)).fetchone() or not set(facts) <= set(s._yes(client_id, who, now)): return no("consent_required")
        code = secrets.token_urlsafe(32); s.db.execute("insert into el_codes values(?,?,?,?,?,?,?,?,?,0,0)", (lookup_digest(code), client_id, who, url, json.dumps(facts), asked.get("nonce"), asked["code_challenge"], t, at)); s.db.execute("update el_yes set last=?, reminded=null where app=? and person=?", (t, client_id, who)); s.db.commit()
        return E.back(url, code=code, state=state)
    def _again(s, app, reg, refresh, key, t, now):
        """A refresh key works once and gives the next one. One used twice was copied: the whole family ends, the app's person included, and the app is told."""
        d = lookup_digest(refresh or ""); r = s.db.execute("select family,code,app,person,facts,key,at,signed_in,used from el_stay where digest=?", (d,)).fetchone(); no = Refused("invalid_grant", "this key is over: the person signs in again")
        if not r or r[2] != app: raise no
        if r[5] and r[5] != key: raise Refused("invalid_dpop_proof", "this key belongs to another device")
        if s.db.execute("update el_stay set used=1 where digest=? and used=0", (d,)).rowcount != 1: s._end(r[3], app, now); raise no
        s.db.commit(); facts = json.loads(r[4])
        if t >= r[6] + E.LIM["stay_days"] * DAY or not reg["stay"] or not set(facts) <= set(s._yes(app, r[3], now)): raise no
        s.db.execute("update el_yes set last=?, reminded=null where app=? and person=?", (t, app, r[3])); return s._give(app, r[3], facts, r[5], r[1], r[7], t, now, family=r[0])
    def userinfo(s, access, now=None, dpop=None):
        t = _now(now); r = s.db.execute("select app,person,facts,ends,key from el_tokens where digest=?", (lookup_digest(access or ""),)).fetchone()
        if not r or r[3] <= t or not s._yes(r[0], r[1], now) or s.plus.paused(r[0]): raise Refused("invalid_token", "this token is over")
        if r[4] and s._proof(dpop, "GET", "/userinfo", t, access) != r[4]: raise Refused("invalid_token", "this token works only with the app's own key")
        return {"sub": s._sub(r[0], r[1]), **s._values(r[1], json.loads(r[2]), now, r[0])}
    def revoke(s, client_id, value, client_secret=None, now=None):
        """The app gives a key back. A refresh key takes its whole family and their tokens with it."""
        s._client(client_id, client_secret, _now(now)); d = lookup_digest(value or ""); s.db.execute("delete from el_tokens where digest=? and app=?", (d, client_id)); r = s.db.execute("select family,code from el_stay where digest=? and app=?", (d, client_id)).fetchone()
        if r: s.db.execute("delete from el_stay where family=?", (r[0],)); s.db.execute("delete from el_tokens where code=?", (r[1],))
        s.db.commit()

    def _values(s, who, facts, now=None, app=None):
        """The facts as they are now, only the named ones; for a business, its name and handle too."""
        person, org = s._split(who)
        username, lang = s.db.execute("select username,lang from acct_people where person=?", (person,)).fetchone(); out = {}
        if "name" in facts: out["name"] = (s.a.display_name(person, now) or {}).get("name") or username
        if "username" in facts: out["preferred_username"] = username
        if "email" in facts: ref = s.a.auth.db.execute("select email from identities where person=?", (person,)).fetchone()[0]; out.update(email=s.plus.shown_email(app, who) or s.p.vault.get(ref), email_verified=True)
        if "language" in facts: out["locale"] = lang
        if "country" in facts: r = s.db.execute("select country from acct_signup where person=?", (person,)).fetchone(); out["country"] = r[0] if r and r[0] else None
        if "picture" in facts and s.p.images.shown(person, "avatar", viewer="contacts"): ref = s._picture_ref(app, who); out["picture"] = f"{E.ISSUER}/picture/{ref}"
        if org: r = s.db.execute("select name from orgs where internal=?", (org,)).fetchone(); h = s.db.execute("select username from biz where lynkoid=?", (s.p.ids.public_for("OID", org),)).fetchone(); out.update(org_name=r[0] if r else None, org_username=h[0] if h else None, **s.plus.role(app, person, org))
        if "adult" in facts: out["adult"] = bool(s.db.execute("select 1 from acct_signup where person=? and age_checked is not null", (person,)).fetchone())
        for f in facts:
            if f in E.REG["proofs"] and s.proof(person, f): out[f] = True
        return out
    def proof(s, person, fact):
        """Did a licensed partner check this, in a country open for it? Read from LynkCheck; only yes is ever told."""
        r = s.db.execute("select country from acct_signup where person=?", (person,)).fetchone()
        return bool(r) and r[0] in E.REG["proofs"]["open_in"] and any(c["kind"] in E.REG["proofs"][fact]["from"] and c["result"] == "passed" for c in s.p.checks.of_person(person))
    def _picture_ref(s, app, who):
        """An address of its own for the picture, made new for each yes: it never carries the app's number for the person."""
        r = s.db.execute("select ref from el_pictures where app=? and person=?", (app, who)).fetchone()
        if not r: r = (secrets.token_urlsafe(24),); s.db.execute("insert into el_pictures values(?,?,?)", (r[0], app, who)); s.db.commit()
        return r[0]
    def picture(s, ref, now=None):
        """The picture's id behind an address, only while the person's yes still includes it and they still show it."""
        r = s.db.execute("select app,person from el_pictures where ref=?", (ref or "",)).fetchone()
        if not r or "picture" not in s._yes(r[0], r[1], now): return None
        return next(iter(s.p.images.shown(s._split(r[1])[0], "avatar", viewer="contacts")), None)
    def _sub(s, app, who):
        """The app's own number for this person: one for each company (the apps of one owner share it), and never the same for two."""
        a = s.dev._app(app); return s._sub_of(a["own"] or a["owner"], who)
    def _sub_of(s, company, who):
        r = s.db.execute("select sealed from el_salt where k='sub'").fetchone()
        if not r: s.db.execute("insert or ignore into el_salt values('sub',?)", (secretbox.seal(secrets.token_hex(32)),)); s.db.commit(); r = s.db.execute("select sealed from el_salt where k='sub'").fetchone()
        return E.b64(hmac.new(bytes.fromhex(secretbox.unseal(r[0])), f"{company}|{who}".encode(), hashlib.sha256).digest())
    def _key(s, t, table="el_keys"):
        """The key that signs now. The next one is published a week ahead, so no app meets a key it has not seen. The older RS256 keys keep the same plan."""
        make, name = (E.new_key, E.public) if table != "el_rsa" else (E.new_rsa, E.public_rsa); rows = s.db.execute(f"select kid,sealed,since from {table} order by since").fetchall()
        if not rows or t >= rows[-1][2] + (E.LIM["key_days"] - E.LIM["key_ahead_days"]) * DAY:
            k = make(); s.db.execute(f"insert into {table} values(?,?,?)", (name(k)["kid"], secretbox.seal(k), t if not rows else max(t, rows[-1][2]) + E.LIM["key_ahead_days"] * DAY)); s.db.commit(); return s._key(t, table)
        return secretbox.unseal(next((r[1] for r in reversed(rows) if r[2] <= t), rows[0][1]))
    def keys(s, now=None):
        """What /keys shows: the keys whose answers can still be read, and the next one of each kind."""
        t, out = _now(now), []
        for table, name in (("el_keys", E.public), ("el_rsa", E.public_rsa)):
            s._key(t, table); rows = s.db.execute(f"select sealed,since from {table} order by since").fetchall(); out += [name(secretbox.unseal(k)) for i, (k, _) in enumerate(rows) if i + 1 == len(rows) or rows[i + 1][1] + DAY > t]
        return {"keys": out}

    # ---- stopping
    def apps(s, person, now=None):
        """The person's own list: each app, what it gets, for which workspace, since when and when it was last used; and what stopped apps said about deleting."""
        w, x = s._mine(person); t = _now(now); U = E.REG["unused"]
        return [{"app": a, "name": s.dev._app(a)["name"], "company": (s._reg(a) or {}).get("company"), "org": s._split(who)[1], "facts": [f for f in json.loads(f_) if f != "openid"], "since": at, "last": last, "unused": t >= last + U["remind_days"] * DAY and not keep, "ends": None if keep else last + U["end_days"] * DAY, "leaves": s.build.leaves(a)}
                for a, who, f_, at, last, keep in s.db.execute(f"select app,person,facts,at,last,keep from el_yes where {w} order by last desc", x).fetchall() if s._yes(a, who, now)]
    def stop(s, person, app, by="self", now=None, org=None):
        """Taken back: access ends at once, and the app is asked to delete what it got."""
        who = s._who(person, org); r = s.db.execute("select locns from el_yes where app=? and person=?", (app, who)).fetchone()
        if not r: raise KeyError("there is no such app")
        s.a.withdraw_consent(person, r[0], by, now); s._gone(app, who, now, "account-purged" if by == "account_closed" else "sharing-stopped")
    def _gone(s, app, who, now, why="sharing-stopped"):
        s.db.execute("delete from el_yes where app=? and person=?", (app, who)); s.db.execute("delete from el_pictures where app=? and person=?", (app, who)); i = secrets.token_hex(12); s.db.execute("insert into el_deletes values(?,?,?,?,?,null)", (i, app, who, s.dev._app(app)["name"], _now(now))); s._end(who, app, now, i, why)
    def deleted(s, client_id, delete_id, client_secret=None, now=None):
        """The app says the person's data is gone."""
        t = _now(now); s._client(client_id, client_secret, t)
        if s.db.execute("update el_deletes set answered=coalesce(answered,?) where id=? and app=?", (t, delete_id, client_id)).rowcount != 1: raise KeyError("there is no such request")
        s.db.commit()
    def stopped(s, person, now=None):
        """What became of the data at apps the person stopped: asked, deleted, or no answer in 30 days."""
        w, x = s._mine(person); t = _now(now)
        return [{"name": n, "at": at, "state": "deleted" if ans else "no_answer" if t >= at + E.REG["deletes"]["answer_days"] * DAY else "asked"} for n, at, ans in s.db.execute(f"select name,at,answered from el_deletes where {w} order by at desc", x).fetchall()]
    def sign_out_there(s, person, app, now=None, org=None):
        """Only signed out: the yes stays, so the next sign-in asks nothing new."""
        who = s._who(person, org)
        if not s.db.execute("select 1 from el_yes where app=? and person=?", (app, who)).fetchone(): raise KeyError("there is no such app")
        s._end(who, app, now)
    def keep(s, person, app, now=None, org=None):
        """An app the person wants to keep though they do not use it: it does not end by itself, and their yes starts again for a year."""
        who = s._who(person, org); r = s.db.execute("select locns from el_yes where app=? and person=?", (app, who)).fetchone()
        if not r or not s._yes(app, who, now): raise KeyError("there is no such app")
        s.a.withdraw_consent(person, r[0], "replaced", now); s.db.execute("update el_yes set keep=1, locns=? where app=? and person=?", (s.a.grant_consent(person, "developer-app", f"app:{app}", "sign_in", E.LIM["consent_days"], now), app, who)); s.db.commit()
    def report(s, person, app, why, words="", now=None):
        """Report this app: LynkOmni's people look; the app is never told who."""
        from core import hub as U
        if why not in U.H["reports"]: raise ValueError("choose a reason")
        s.dev._app(app); i = "rp_" + secrets.token_hex(6); s.db.execute("insert into el_reports values(?,?,?,?,?,'open')", (i, app, why, words[:1000], _now(now))); s.db.commit(); s.dev._fact("dev.sign_in.reported", now, app_id=app, why=why); return i
    def end_all(s, person, now=None, stop=False):
        """Sign out everywhere, Lock everything and closing the account: every token ends and every app is told. Closing also takes back each yes."""
        w, x = s._mine(person)
        for a, who in s.db.execute(f"select app,person from el_yes where {w}", x).fetchall(): s.stop(person, a, "account_closed", now, s._split(who)[1]) if stop else s._end(who, a, now)
    def _end(s, who, app, now, delete=None, why="session-revoked"):
        """Every token ends, whether or not the app can be told; then it is told, with the request to delete when the person took their yes back."""
        s.db.execute("delete from el_tokens where person=? and app=?", (who, app)); s.db.execute("delete from el_stay where person=? and app=?", (who, app)); s.db.execute("update el_codes set used=1 where person=? and app=?", (who, app)); r = s._reg(app)
        if r and r["sign_out"]: s.db.execute("insert into el_out values(?,?,?,?,0,?,'queued',?)", (secrets.token_hex(12), app, r["sign_out"], s._sub(app, who), _now(now), delete))
        s.plus.signal(app, who, why, now, delete)
        s.db.commit()
    def unused(s, person, now):
        """Six months without use: told once. A year: access ends. An app the person chose to keep stays."""
        t, U, out, (w, x) = _now(now), E.REG["unused"], [], s._mine(person)
        for app, who, last, reminded in s.db.execute(f"select app,person,last,reminded from el_yes where {w} and keep=0", x).fetchall():
            if t >= last + U["end_days"] * DAY: s.stop(person, app, "unused", now, s._split(who)[1]); out.append((app, "ended"))
            elif t >= last + U["remind_days"] * DAY and not reminded:
                s.db.execute("update el_yes set reminded=? where app=? and person=?", (t, app, who)); s.db.commit(); s.a.emit(person, "ElsewhereUnused", {"lynkid": s.a._lynkid(person), "app": app, "ends_at": int(last + U["end_days"] * DAY)}, now); out.append((app, "reminded"))
        return out
    def tell(s, now=None):
        """Apps that keep their own sign-in are told (OpenID Connect Back-Channel Logout), again after longer waits until they answer."""
        t, done = _now(now), 0
        for app, person in s.db.execute("select app,person from el_yes").fetchall():                       # a yes taken back on another page, or a year old
            if not s._yes(app, person, now): s._gone(app, person, now)
        for i, app, url, sub, tries, gone in s.db.execute("select id,app,address,sub,tries,del from el_out where state='queued' and next_at<=?", (t,)).fetchall():
            tok = E.sign(s._key(t), {"iss": E.ISSUER, "aud": app, "sub": sub, "iat": int(t), "exp": int(t) + 120, "jti": i, "events": {"http://schemas.openid.net/event/backchannel-logout": {}}, **({"delete_request": gone} if gone else {})}, "logout+jwt")
            try: ok = not D.endpoint_problem(url, s.dev.web.addresses(E.urlsplit(url).hostname)) and s.dev.web.post(url, {"Content-Type": "application/x-www-form-urlencoded"}, "logout_token=" + tok, 10) in (200, 204)
            except Exception: ok = False
            waits = E.REG["sign_out_waits_s"]; more = tries + 1 < len(waits)
            s.db.execute("update el_out set state=?, tries=tries+1, next_at=? where id=?", ("confirmed" if ok else "queued" if more else "failed", t + (waits[tries + 1] if more else 0), i)); done += ok
        s.db.execute("delete from el_asks where at<?", (t - DAY,)); s.db.execute("delete from el_codes where at<?", (t - DAY,)); s.db.execute("delete from el_tokens where ends<?", (t,)); s.db.execute("delete from el_wrong where at<?", (t - DAY,))
        for table, age in (("el_pushed", 600), ("el_proofs", 600), ("el_tired", DAY), ("el_stay", (E.LIM["stay_days"] + 1) * DAY)): s.db.execute(f"delete from {table} where at<?", (t - age,))
        s.db.commit(); return done + s.plus.tick(t)
