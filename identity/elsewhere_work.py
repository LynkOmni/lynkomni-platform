"""Continue with LynkOmni for organisations (build section 11; rules core/elsewhere_work.py and catalog/sign-in-elsewhere.v1.json "work"; identity/elsewhere.py
calls this one as `work`; which apps an owner allows is identity/elsewhere_more.py).

Here: the owner's own rules for every work sign-in; telling a work app who joined, changed and left, within the minute; and older work apps that only know SAML.
Kept as before: secrets only sealed or as digests, no event with a name, an address or an app's number for a person."""
import hashlib, json, secrets
from urllib.parse import parse_qs, quote, urlsplit

from core import developers as D, elsewhere as E, elsewhere_work as W, secretbox
from core.secrethash import lookup_digest
from identity.elsewhere_more import _now

WAITS = E.REG["sign_out_waits_s"]


class Work:
    def __init__(s, e):
        s.e, s.a, s.db = e, e.a, e.db
        s.db.executescript("""create table if not exists el_org_rules(org text primary key, doc text, by text, at real);
        create table if not exists el_join(org text, app text, address text, secret blob, ending int, at real, primary key(org, app));
        create table if not exists el_joined(org text, app text, person text, remote text, mark text, state text, tries int, next_at real, primary key(org, app, person));
        create table if not exists el_saml(app text primary key, entity text unique);
        create table if not exists el_saml_asks(ask text primary key, app text, req text, acs text, relay text, verifier text);
        create table if not exists el_saml_keys(cert text primary key, sealed blob, since real);
        create table if not exists el_saml_seen(app text, req text, at real, primary key(app, req));""")
    @property
    def dev(s): return s.e.dev
    def _owner(s, org, by):
        if s.a.idp.role_of(by, org) != "owner": raise PermissionError("only the organisation's owner")
    def _fresh(s, by, token, now):
        if not s.a.ways.step_up_valid(token, "work_apps", now=now, person=by): raise PermissionError("prove it is you again: password, passkey or 2FA")
    def _log(s, org, app, by, what, now): s.db.execute("insert into el_orglog values(?,?,?,?,?)", (org, app, by, what, _now(now)))

    # ---- the owner's rules
    def set_rules(s, org, by, token=None, now=None, **r):
        """For every work app at once, from the next sign-in on. A shorter time also ends longer ones already running."""
        s._owner(org, by); s._fresh(by, token, _now(now)); doc = W.rules(**r)
        s.db.execute("insert or replace into el_org_rules values(?,?,?,?)", (org, json.dumps(doc), by, _now(now))); s._log(org, None, by, "rules", now); s.db.commit(); return doc
    def rules(s, org):
        r = s.db.execute("select doc from el_org_rules where org=?", (org,)).fetchone(); return json.loads(r[0]) if r else W.rules()
    def check(s, person, org, country, now):
        """Refuses a sign-in the owner's rules do not allow, and gives how fresh the person's own proof must be, in seconds."""
        r = s.rules(org); why = W.refuses(r, country, bool(s.a.protect.held_until(person, now)))
        if why: raise PermissionError({"known_device": "your organisation allows only devices your account already knows", "countries": "your organisation does not allow signing in from here"}[why])
        return None if r["again_min"] is None else r["again_min"] * 60
    def ends(s, who, signed_in):
        """When a work session is over by the owner's rule, or None."""
        org = s.e._split(who)[1]; h = s.rules(org)["hours"] if org else None; return signed_in + h * 3600 if h else None

    # ---- who joined, changed and left
    def connect(s, org, by, app, address, secret, token=None, now=None):
        """The owner gives the address and the secret from the work app's own settings. From then on the app is kept in step with the people the owner allowed there."""
        s._owner(org, by); s._fresh(by, token, _now(now)); address = (address or "").rstrip("/")
        if not s.db.execute("select 1 from el_org where org=? and app=?", (org, app)).fetchone(): raise ValueError("allow the app first")
        if why := D.endpoint_problem(address): raise ValueError(why)
        if not 8 <= len(secret or "") <= 4000: raise ValueError("the secret from the app's settings")
        s.db.execute("insert or replace into el_join values(?,?,?,?,0,?)", (org, app, address, secretbox.seal(secret), _now(now))); s._log(org, app, by, "people_on", now); s.db.commit()
    def disconnect(s, org, by, app, now=None):
        """Everyone's access there is closed first; only then is the connection forgotten."""
        s._owner(org, by); s.db.execute("update el_join set ending=1 where org=? and app=?", (org, app)); s.db.execute("update el_joined set tries=0,next_at=0,state='queued' where org=? and app=? and state='failed'", (org, app)); s._log(org, app, by, "people_off", now); s.db.commit()
    def _wanted(s, org, app, ending):
        if ending or s.dev._app(app)["state"] != "on" or s.e.plus.paused(app): return {}
        r = s.db.execute("select roles,people from el_org where org=? and app=?", (org, app)).fetchone()
        if not r: return {}
        only = json.loads(r[1]) if r[1] else None; out = {}
        for p, role in s.db.execute("select person,role from members where org=? and status='active'", (org,)).fetchall():
            u = s.db.execute("select username from acct_people where person=?", (p,)).fetchone()
            if u and (role == "owner" or only is None or role in only): out[p] = W.person(s.e._sub(app, s.e._who(p, org)), (s.a.display_name(p) or {}).get("name") or u[0], role if r[0] else None)
        return out
    def _tell(s, method, url, secret, body):
        web = s.dev.web
        if D.endpoint_problem(url, web.addresses(urlsplit(url).hostname)): return 0, {}
        try: code, got = web.send(method, url, {"Authorization": f"Bearer {secret}", "Content-Type": "application/scim+json", "Accept": "application/scim+json"}, json.dumps(body, ensure_ascii=False), 10); return code, json.loads(got or "{}")
        except Exception: return 0, {}
    def step(s, t):
        """Once a minute: the difference between who should be there and who the app was told of. Leavers go first."""
        done = 0
        for org, app, address, sealed, ending in s.db.execute("select org,app,address,secret,ending from el_join").fetchall():
            want = s._wanted(org, app, ending); had = {p: (rid, m, st, n, nx) for p, rid, m, st, n, nx in s.db.execute("select person,remote,mark,state,tries,next_at from el_joined where org=? and app=?", (org, app)).fetchall()}; secret = secretbox.unseal(sealed)
            for p in sorted(set(want) | set(had), key=lambda p: (p in want, p)):
                doc = want.get(p); mark = json.dumps(doc, sort_keys=True, ensure_ascii=False) if doc else "off"; rid, m, st, n, nx = had.get(p, (None, None, None, 0, 0)); seal = E.b64(hashlib.sha256(mark.encode()).digest())
                if m == seal and (st == "confirmed" or st == "failed" or nx > t): continue
                if m != seal: n = 0
                if not doc and not rid: s.db.execute("delete from el_joined where org=? and app=? and person=?", (org, app, p)); continue
                code, got = s._tell("POST", f"{address}/Users", secret, doc) if not rid else s._tell("PATCH", f"{address}/Users/{quote(rid, safe='')}", secret, W.change(doc or {"active": False}))
                ok = code in (200, 201, 204) and bool(rid or got.get("id")) or (not doc and code == 404); rid = rid or (str(got.get("id"))[:200] if ok else None); more = n + 1 < len(WAITS)
                s.db.execute("insert or replace into el_joined values(?,?,?,?,?,?,?,?)", (org, app, p, rid, seal, "confirmed" if ok else "queued" if more else "failed", n + 1, t + (WAITS[n + 1] if more and not ok else 0))); done += ok
            if ending and not s.db.execute("select 1 from el_joined where org=? and app=? and (mark<>? or state<>'confirmed')", (org, app, E.b64(hashlib.sha256(b"off").digest()))).fetchone():
                s.db.execute("delete from el_joined where org=? and app=?", (org, app)); s.db.execute("delete from el_join where org=? and app=?", (org, app))
            s.db.commit()
        s.db.execute("delete from el_saml_seen where at<?", (t - 86400,)); s.db.execute("delete from el_saml_asks where ask not in (select ask from el_asks)"); s.db.commit(); return done
    def in_step(s, org, by):
        """For the owner: for each connected app, how many people it was told of, how many wait and how many it did not answer for."""
        s._owner(org, by); out = {}
        for app, ending in s.db.execute("select app,ending from el_join where org=?", (org,)).fetchall():
            c = dict(s.db.execute("select state,count(*) from el_joined where org=? and app=? group by state", (org, app)).fetchall()); out[app] = {"confirmed": c.get("confirmed", 0), "queued": c.get("queued", 0), "failed": c.get("failed", 0), "ending": bool(ending)}
        return out

    # ---- older work apps that only know SAML
    def entity(s, app): r = s.db.execute("select entity from el_saml where app=?", (app,)).fetchone(); return r and r[0]
    def register_saml(s, app, by, entity, acs, purpose, needs=("openid", "name"), wants=(), token=None, now=None, company=None):
        """An older app is looked at like every other one. Only for organisations; its answers go only to the one address it names here."""
        entity = (entity or "").strip()
        if not 4 <= len(entity) <= 1000 or any(c.isspace() for c in entity): raise ValueError("the app's own SAML name")
        other = s.db.execute("select app from el_saml where entity=?", (entity,)).fetchone()
        if other and other[0] != app: raise ValueError("another app already uses this SAML name")
        s.e.register(app, by, [acs], purpose, needs, wants, "device", None, token, now, company=company, work="work"); s.db.execute("insert or replace into el_saml values(?,?)", (app, entity)); s.db.commit()
    def ask_saml(s, request, relay=None, now=None):
        """The browser arrives with an older app's request. A wrong name or address stays on LynkOmni's own page."""
        no = s.e.plus._refuse; t = _now(now)
        try: q = W.saml_request(request)
        except ValueError as x: raise no("invalid_request", str(x))
        r = s.db.execute("select app from el_saml where entity=?", (q["entity"],)).fetchone()
        if not r: raise no("invalid_client", "LynkOmni does not know this app")
        reg = s.e._reg(r[0]); acs = reg["redirects"][0]
        if q["acs"] not in (None, acs): raise no("invalid_request", "this address is not the one the app registered")
        if relay is not None and len(relay.encode()) > 500: raise no("invalid_request", "the RelayState is too long")
        if s.db.execute("insert or ignore into el_saml_seen values(?,?,?)", (r[0], q["id"], t)).rowcount != 1: raise no("invalid_request", "this request was used before: start again in the app")
        v = secrets.token_urlsafe(48); ask = s.e.ask(r[0], acs, " ".join(reg["needs"] + reg["wants"]), "saml", E.challenge(v), now=now, prompt="login" if q["again"] else None)
        s.db.execute("insert into el_saml_asks values(?,?,?,?,?,?)", (ask, r[0], q["id"], acs, relay, v)); s.db.commit(); return ask
    def answer_saml(s, person, session, ask, yes, facts=(), now=None, token=None, org=None, country=None):
        """The same yes as everywhere; the answer is a form the browser sends to the app's own address."""
        t = _now(now); q = s.db.execute("select app,req,acs,relay,verifier from el_saml_asks where ask=?", (ask,)).fetchone()
        if not q: raise s.e.plus._refuse("access_denied", "this request is over: start again in the app")
        app, req, acs, relay, v = q; url = s.e.answer(person, session, ask, yes, facts, now, token, org, country=country); ids = ["_" + secrets.token_hex(20) for _ in range(2)]
        if yes:
            r = s.e.token(app, parse_qs(urlsplit(url).query)["code"][0], acs, v, now=now); s.db.execute("delete from el_tokens where digest=?", (lookup_digest(r["access_token"]),)); key, cert = s._key(t); xml = W.saml_yes(key, cert, ids, s.entity(app), acs, req, json.loads(E.unb64(r["id_token"].split(".")[1])), t)
        else: xml = W.saml_no(ids[0], acs, req, t)
        s.db.execute("delete from el_saml_asks where ask=?", (ask,)); s.db.commit(); return {"to": acs, "form": {"SAMLResponse": W.b64(xml.encode()), **({"RelayState": relay} if relay is not None else {})}}
    def _key(s, t):
        r = s.db.execute("select sealed,cert from el_saml_keys order by since desc limit 1").fetchone()
        if not r: s.new_certificate(t); return s._key(t)
        return secretbox.unseal(r[0]), r[1]
    def new_certificate(s, t, first=None, second=None):
        """The first one is made by itself. A change is made by two people at LynkOmni, and older apps read the new certificate before the old one is taken away."""
        if s.db.execute("select 1 from el_saml_keys").fetchone(): s.e.plus._staff(first, second)
        key, cert = W.saml_key(); s.db.execute("insert into el_saml_keys values(?,?,?)", (cert, secretbox.seal(key), t)); s.db.commit()
    def metadata(s, now=None): s._key(_now(now)); return W.saml_metadata([c for (c,) in s.db.execute("select cert from el_saml_keys order by since desc limit 2").fetchall()])
