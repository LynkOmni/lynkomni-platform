"""The browser's own sign-in window for Continue with LynkOmni (FedCM, point 22; build section 11; catalog/sign-in-elsewhere.v1.json "window").

Closed: every address answers "not found" until the outside security review has agreed the second cookie and `open` is set in the register. The locked
sign-in cookie never changes. Kept here: the window's cookie opens nothing but this short list; the browser alone sees the list, and only its own request
(Sec-Fetch-Dest: webidentity) is answered; an app gets a code only for a person who already said yes to it and is asked nothing new; everyone else is
sent to LynkOmni's own page; the app hears nothing about a person who did not choose."""
import json, secrets

from core import elsewhere as E, storage
from core.secrethash import lookup_digest
from identity.elsewhere_more import _now

W = E.REG["window"]


def cookie(value):
    """The window's own cookie, only while the register is open."""
    if not W["open"]: raise PermissionError("closed until the security review")
    c = f"{W['cookie']}={value}; Max-Age={W['hours'] * 3600}; Secure; HttpOnly; Path=/; SameSite=None"
    if W["cookie"] == storage.COOKIE["name"] or len(c.encode()) > 200: raise ValueError("a short cookie of its own")
    return c


class Window:
    def __init__(s, e):
        s.e, s.a, s.db = e, e.a, e.db
        s.db.executescript("""create table if not exists el_window(digest text primary key, person text, session text, at real);""")
    def begin(s, person, session, now=None):
        """After an ordinary sign-in: a value for the window's cookie, tied to that session and worth nothing anywhere else."""
        s.e._ready(person, session, False, now); v = secrets.token_urlsafe(24); c = cookie(v); s.db.execute("insert into el_window values(?,?,?,?)", (lookup_digest(v), person, session, _now(now))); s.db.commit(); return v, c
    def _who(s, value, now):
        r = s.db.execute("select person,session,at from el_window where digest=?", (lookup_digest(value or ""),)).fetchone()
        if not r or _now(now) >= r[2] + W["hours"] * 3600: return None
        try: s.e._ready(r[0], r[1], False, now)
        except PermissionError: return None
        return r[0], r[1]
    def _browser(s, headers):
        if not W["open"]: raise LookupError("closed")
        if headers.get("sec-fetch-dest") != "webidentity": raise PermissionError("only the browser's own window asks here")
    @staticmethod
    def _origin(url): u = E.urlsplit(url); return f"{u.scheme}://{u.netloc}"
    def _app(s, headers, client_id):
        r = s.e._reg(client_id or "")
        if not r or headers.get("origin") not in {s._origin(u) for u in r["redirects"]}: raise PermissionError("this page is not the app's own")
        return r

    def root(s):
        """https://lynkomni.com/.well-known/web-identity: which LynkOmni page speaks for this name."""
        if not W["open"]: raise LookupError("closed")
        return {"provider_urls": [f"{E.ISSUER}/window/config.json"]}
    def config(s):
        if not W["open"]: raise LookupError("closed")
        return {"accounts_endpoint": "/window/accounts", "client_metadata_endpoint": "/window/app", "id_assertion_endpoint": "/window/answer", "disconnect_endpoint": "/window/stop", "login_url": "/sign-in"}
    def accounts(s, headers, value, now=None):
        """For the browser itself: the person's display name and username, and the apps they already said yes to. No email address, and no app hears it."""
        s._browser(headers); w = s._who(value, now)
        if not w: raise PermissionError("nobody is signed in")
        v = s.e._values(w[0], ["name", "username"], now); known = [a for (a,) in s.db.execute("select app from el_yes where person=?", (w[0],)).fetchall() if s.e._yes(a, w[0], now)]
        return {"accounts": [{"id": s._own(w[0]), "name": v["name"], "username": v["preferred_username"], "approved_clients": known}]}
    def _own(s, person): return s.e._sub_of("lynkomni|window", person)
    def app(s, client_id):
        if not W["open"]: raise LookupError("closed")
        return {"privacy_policy_url": "https://lynkomni.com/legal/privacy", "terms_of_service_url": "https://lynkomni.com/legal/terms"}
    def answer(s, headers, value, form, now=None):
        """The person chose their account in the browser's window. A code when they already said yes to all of this; else the address of LynkOmni's own page."""
        s._browser(headers); t = _now(now); app = form.get("client_id"); r = s._app(headers, app); w = s._who(value, now)
        if not w or form.get("account_id") != s._own(w[0]): raise PermissionError("nobody is signed in")
        try: q = json.loads(form.get("params") or "{}"); asked = {k: q[k] for k in ("redirect_uri", "scope", "state", "code_challenge")}
        except (KeyError, TypeError, ValueError): raise ValueError("send redirect_uri, scope, state and code_challenge in params") from None
        if s._origin(asked["redirect_uri"]) != headers["origin"]: raise PermissionError("this page is not the app's own")
        _, facts = s.e._look(app, **asked, nonce=form.get("nonce"))
        if r["pushed"] or s.e.plus.high(app) or not s.e._open(app, w[0]) or not set(facts) <= set(s.e._yes(app, w[0], now)) or s.a.protect.held_until(w[0], now) or E.STAY in asked["scope"].split():
            return {"continue_on": f"{E.ISSUER}/authorize?" + E.urlencode({"client_id": app, "response_type": "code", "code_challenge_method": "S256", **asked, **({"nonce": form["nonce"]} if form.get("nonce") else {})})}
        at = s.db.execute("select started from acct_sessions where token=?", (w[1],)).fetchone()[0]; code = secrets.token_urlsafe(32)
        s.db.execute("insert into el_codes values(?,?,?,?,?,?,?,?,?,0,0)", (lookup_digest(code), app, w[0], asked["redirect_uri"], json.dumps(facts), form.get("nonce"), asked["code_challenge"], t, at)); s.db.execute("update el_yes set last=?, reminded=null where app=? and person=?", (t, app, w[0])); s.db.commit()
        s.e.plus.count(app, "yes", t); return {"token": json.dumps({"code": code, "state": asked["state"], "iss": E.ISSUER})}
    def stop(s, headers, value, form, now=None):
        s._browser(headers); s._app(headers, form.get("client_id")); w = s._who(value, now)
        if not w: raise PermissionError("nobody is signed in")
        s.e.stop(w[0], form["client_id"], now=now); return {"account_id": s._own(w[0])}
