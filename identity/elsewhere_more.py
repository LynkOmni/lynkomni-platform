"""Continue with LynkOmni, the second half (build section 11; rules core/elsewhere.py and catalog/sign-in-elsewhere.v1.json; the first half is
identity/elsewhere.py, which owns the yes, the codes and the tokens and calls this one as `plus`).

Here: signing in on a TV, kiosk or car with the phone in hand; danger told to the apps at once; Hide my email; an app nobody uses any more; reports and
the stop button; work accounts an organisation allows; an app's proved addresses, its look-alikes, a second secret for a day and its own key.
Kept as in the first half: codes only as digests, no event with a fact, an address or an app's number for a person."""
import hmac, json, os, secrets, time

from core import developers as D, elsewhere as E, person_chats as PC, queue_tickets as Q, secretbox
from core.secrethash import lookup_digest

DAY = 86400
RECORD = "_lynkomni-app"
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "contacts.v1.json"), encoding="utf-8") as _f: RELAY = next(p["address"] for p in json.load(_f)["patterns"] if p["id"] == "hidden_email").replace("{token}", "")
def _now(n): return time.time() if n is None else n


class More:
    def __init__(s, e):
        s.e, s.a, s.db, s.p = e, e.a, e.db, e.p
        s.db.executescript("""create table if not exists el_devices(digest text primary key, code text, app text, facts text, stay int, screen text, number text, choices text, at real, polled real, state text, person text, given text, signed_in real, jkt text);
        create table if not exists el_guess(person text, at real);
        create table if not exists el_signals(app text primary key, address text);
        create table if not exists el_told(id text primary key, app text, person text, address text, sub text, kind text, at real, tries int, next_at real, state text, deleted real);
        create table if not exists el_hide(own text, person text, digest text unique, sealed blob, live int, primary key(own, person));
        create table if not exists el_reports(id text primary key, app text, person text, reason text, at real, closed int);
        create table if not exists el_paused(app text primary key, by text, why text, at real);
        create table if not exists el_day(app text, day text, kind text, n int, primary key(app, day, kind));
        create table if not exists el_work(app text, person text, org text, primary key(app, person));
        create table if not exists el_org(org text, app text, by text, at real, roles int, people text, primary key(org, app));
        create table if not exists el_orglog(org text, app text, by text, what text, at real);
        create table if not exists el_sites(app text, host text, token text, good real, primary key(app, host));
        create table if not exists el_old(app text primary key, digest text, until real);
        create table if not exists el_own_key(app text primary key, jwk text);""")

    def _refuse(s, code, why):
        from identity.elsewhere import Refused
        return Refused(code, why)
    def _staff(s, *people):
        if len(set(people)) != len(people) or not all(s.e.dev.hub.staff(p) for p in people): raise PermissionError("only staff at LynkOmni, each one a different person")
    def _company(s, app): a = s.e.dev._app(app); return a["own"] or a["owner"]

    # ---- another screen: a TV, a kiosk, a console, a car (OAuth device flow, RFC 8628)
    def device_start(s, client_id, client_secret=None, scope="openid", screen="", now=None):
        """The screen asks. It gets a code and a QR for the person, a two-digit number to show, and its own long code to ask with."""
        t = _now(now); r = s.e._client(client_id, client_secret, t)
        if s.high(client_id): raise s._refuse("unauthorized_client", "an app at the high level signs people in on their own device only")
        try: facts = E.facts(scope)
        except ValueError as x: raise s._refuse("invalid_scope", f"LynkOmni never gives this here: {x}")
        stay = E.STAY in scope.split()
        if set(facts) - set(r["needs"] + r["wants"]) or (stay and not r["stay"]): raise s._refuse("invalid_scope", "the app did not register this")
        if "work" in facts: raise s._refuse("invalid_scope", "a work account signs in on the person's own device")
        long = secrets.token_urlsafe(32); code = "".join(secrets.choice(Q.ALPHABET) for _ in range(E.REG["device"]["length"])); picks = set()
        while len(picks) < E.REG["device"]["choices"]: picks.add(str(10 + secrets.randbelow(90)))
        picks = sorted(picks); number = secrets.choice(picks)
        s.db.execute("insert into el_devices values(?,?,?,?,?,?,?,?,?,0,'waiting',null,null,null,null)", (lookup_digest(long), lookup_digest(code), client_id, json.dumps(facts), int(stay), (screen or "").strip()[:60], number, json.dumps(picks), t)); s.db.commit(); s.count(client_id, "started", t)
        shown = f"{code[:4]}-{code[4:]}"; at = E.ISSUER + "/code"
        return {"device_code": long, "user_code": shown, "number": number, "verification_uri": at, "verification_uri_complete": f"{at}?code={shown}", "expires_in": E.LIM["device_s"], "interval": E.LIM["device_every_s"]}
    def _device(s, person, code, t):
        """The request behind a typed or scanned code. Guessing is counted for each person; the code alone never signs anyone in."""
        if s.db.execute("select count(*) from el_guess where person=? and at>?", (person, t - E.LIM["asks_window_s"])).fetchone()[0] >= E.LIM["wrong_codes"]: raise s._refuse("slow_down", "too many wrong codes: wait an hour")
        clean = "".join(ch for ch in (code or "").upper() if ch.isalnum())
        r = s.db.execute("select digest,app,facts,screen,number,choices,at,stay from el_devices where code=? and state='waiting'", (lookup_digest(clean),)).fetchone()
        if not r or t >= r[6] + E.LIM["device_s"]:
            s.db.execute("insert into el_guess values(?,?)", (person, t)); s.db.commit(); raise s._refuse("access_denied", "this code is over or was typed wrongly: look at the screen again")
        return dict(digest=r[0], app=r[1], facts=json.loads(r[2]), screen=r[3], number=r[4], choices=json.loads(r[5]), stay=bool(r[7]))
    def device_shown(s, person, code, now=None):
        """On the person's own phone: which app, on which screen, what it gets, and the numbers to choose from."""
        t = _now(now); q = s._device(person, code, t); r = s.e._reg(q["app"])
        if not s.e._open(q["app"], person): raise s._refuse("access_denied", "LynkOmni has not looked at this app yet, so only its own team can use it")
        v = s.e._values(person, q["facts"], now, q["app"]); had = s.e._yes(q["app"], person, now)
        return {"app": s.e.dev._app(q["app"])["name"], "purpose": r["purpose"], "screen": q["screen"], "numbers": q["choices"], "hide_email": s.hides(q["app"], person), "facts": [{"fact": f, "needed": f in r["needs"], "value": v.get(E.FACTS[f]["claims"][0]), "agreed": f in had} for f in q["facts"] if f != "openid"]}
    def device_answer(s, person, session, code, number, yes, facts=(), now=None, token=None, hide=None):
        """Yes only with the number that stands on the screen in front of the person. A wrong number ends the request: it may be a stranger's."""
        t = _now(now); q = s._device(person, code, t)
        if not s.e._open(q["app"], person): raise s._refuse("access_denied", "LynkOmni has not looked at this app yet, so only its own team can use it")
        row = s.e._ready(person, session, yes, now, token); good = yes and hmac.compare_digest(str(number), q["number"])
        if s.db.execute("update el_devices set state=?, person=? where digest=? and state='waiting'", ("busy" if good else "refused", person, q["digest"])).rowcount != 1: raise s._refuse("access_denied", "this request is over")
        s.db.commit(); s.count(q["app"], "yes" if good else "no", t)
        if not yes: return {"signed_in": False}
        if not good: raise s._refuse("access_denied", "that is not the number on the screen, so nothing was signed in")
        given = s.e._agree(person, q["app"], q["facts"], facts, t, now, hide)
        s.db.execute("update el_devices set state='yes', given=?, signed_in=? where digest=?", (json.dumps(given), row[0], q["digest"])); s.db.commit(); return {"signed_in": True, "screen": q["screen"]}
    def device_poll(s, client_id, device_code, client_secret=None, now=None, dpop=None):
        """The screen asks every few seconds. The answer is given once."""
        t = _now(now); s.e._client(client_id, client_secret, t); key = s.e._proof(dpop, "POST", "/token", t); d = lookup_digest(device_code or "")
        r = s.db.execute("select app,at,polled,state,person,given,signed_in,stay from el_devices where digest=?", (d,)).fetchone()
        if not r or r[0] != client_id or r[3] == "done": raise s._refuse("invalid_grant", "this code does not work: start again")
        if t >= r[1] + E.LIM["device_s"]: raise s._refuse("expired_token", "this code is over: start again")
        if r[3] == "refused": raise s._refuse("access_denied", "the person said no")
        s.db.execute("update el_devices set polled=? where digest=?", (t, d)); s.db.commit()
        if r[2] and t < r[2] + E.LIM["device_every_s"]: raise s._refuse("slow_down", "ask every five seconds")
        if r[3] != "yes": raise s._refuse("authorization_pending", "the person has not answered yet")
        if s.db.execute("update el_devices set state='done' where digest=? and state='yes'", (d,)).rowcount != 1: raise s._refuse("invalid_grant", "this code does not work: start again")
        s.db.commit(); facts = json.loads(r[5])
        if not set(facts) <= set(s.e._yes(client_id, r[4], now)): raise s._refuse("access_denied", "the person took their yes back")
        return s.e._give(client_id, r[4], facts, key, d, r[6], t, now, family=secrets.token_hex(8) if r[7] else None)

    # ---- danger told at once (OpenID Shared Signals, CAEP and RISC)
    def set_signals(s, app, by, address, token=None, now=None):
        """Where the app hears that a session must end. Beside the sign-out address, for apps that keep people signed in for long."""
        s.e.dev._need(app, by, "team"); s.e.dev._fresh(by, token, _now(now))
        if address and (why := D.endpoint_problem(address)): raise ValueError(why)
        s.db.execute("insert or replace into el_signals values(?,?)", (app, address or None)); s.db.commit()
    def signal(s, app, person, kind, now=None):
        r = s.db.execute("select address from el_signals where app=?", (app,)).fetchone()
        if r and r[0]: s.db.execute("insert into el_told values(?,?,?,?,?,?,?,0,?,'queued',null)", (secrets.token_hex(12), app, person if kind == "sharing-stopped" else None, r[0], s.e._sub(app, person), kind, _now(now), _now(now)))
    def changed(s, person, now=None):
        """A password was changed: every app the person uses is told, and nothing about it."""
        for (app,) in s.db.execute("select app from el_yes where person=?", (person,)).fetchall(): s.signal(app, person, "credential-change", now)
        s.db.commit()
    def _event(s, t, i, app, sub, kind, at):
        more = {"credential_type": "password", "change_type": "update"} if kind == "credential-change" else {}
        return E.sign(s.e._key(t), {"iss": E.ISSUER, "aud": app, "iat": int(t), "jti": i, "sub_id": {"format": "iss_sub", "iss": E.ISSUER, "sub": sub}, "events": {E.REG["signals"][kind]: {"event_timestamp": int(at), **more}}}, "secevent+jwt")
    def _send(s, t):
        done = 0; waits = E.REG["sign_out_waits_s"]; web = s.e.dev.web
        for i, app, url, sub, kind, at, tries in s.db.execute("select id,app,address,sub,kind,at,tries from el_told where state='queued' and next_at<=?", (t,)).fetchall():
            try: ok = not D.endpoint_problem(url, web.addresses(E.urlsplit(url).hostname)) and web.post(url, {"Content-Type": "application/secevent+jwt", "Accept": "application/json"}, s._event(t, i, app, sub, kind, at), 10) in (200, 202, 204)
            except Exception: ok = False
            more = tries + 1 < len(waits); s.db.execute("update el_told set state=?, tries=tries+1, next_at=? where id=?", ("confirmed" if ok else "queued" if more else "failed", t + (waits[tries + 1] if more else 0), i)); done += ok
        s.db.commit(); return done
    def deleted(s, client_id, sub, client_secret=None, now=None):
        """The app says it deleted what it held about a person who stopped it. The person sees the answer."""
        s.e._client(client_id, client_secret, _now(now)); n = s.db.execute("update el_told set deleted=? where app=? and sub=? and kind='sharing-stopped' and deleted is null", (_now(now), client_id, sub)).rowcount; s.db.commit(); return n > 0
    def stopped(s, person):
        """The person's stopped apps: was the app told, and did it say it deleted what it held."""
        return [{"name": s.e.dev._app(a)["name"], "at": at, "told": st, "deleted": bool(d)} for a, at, st, d in s.db.execute("select app,at,state,deleted from el_told where person=? order by at desc", (person,)).fetchall()]

    # ---- Hide my email: one private address for each company
    def hide(s, person, app, on, now=None):
        own = s._company(app); r = s.db.execute("select live from el_hide where own=? and person=?", (own, person)).fetchone()
        if not on: s.db.execute("delete from el_hide where own=? and person=?", (own, person)); s.db.commit(); return None
        if not r: a = "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(16)) + RELAY; s.db.execute("insert into el_hide values(?,?,?,?,1)", (own, person, lookup_digest(a), secretbox.seal(a))); s.db.commit()
        return s.shown_email(app, person)
    def _hidden(s, app, person): return s.db.execute("select sealed,live from el_hide where own=? and person=?", (s._company(app), person)).fetchone()
    def hides(s, app, person): return s._hidden(app, person) is not None
    def shown_email(s, app, person): r = s._hidden(app, person); return secretbox.unseal(r[0]) if r else None
    def mail(s, person, app, on):
        """The person's own switch: off means nothing more arrives from this company, and it is not told who switched it."""
        n = s.db.execute("update el_hide set live=? where own=? and person=?", (int(on), s._company(app), person)).rowcount; s.db.commit()
        if not n: raise KeyError("no private address for this app")
    def relay(s, to, sender):
        """Where a message to a private address goes: the vault reference of the person's own address, or None (it stops here). Only from the company's own proved domains."""
        r = s.db.execute("select own,person,live from el_hide where digest=?", (lookup_digest((to or "").strip().lower()),)).fetchone(); host = (sender or "").rpartition("@")[2].lower()
        if not r or not r[2] or not host: return None
        apps = [a for (a,) in s.db.execute("select app from el_apps").fetchall() if s._company(a) == r[0]]
        sites = {h for a in apps for (h,) in s.db.execute("select host from el_sites where app=? and good is not null", (a,)).fetchall()}
        if not any(host == h or host.endswith("." + h) for h in sites): return None
        return s.a.auth.db.execute("select email from identities where person=?", (r[1],)).fetchone()[0]

    # ---- work accounts: only what the organisation's owner allows
    def allow(s, org, by, app, on=True, roles=False, people=None, now=None):
        """The organisation's owner lets its people sign in to this app with their work account; for everyone, or only the roles named."""
        if s.a.idp.role_of(by, org) != "owner": raise PermissionError("only the organisation's owner allows a work app")
        if on: s.db.execute("insert or replace into el_org values(?,?,?,?,?,?)", (org, app, by, _now(now), int(bool(roles)), json.dumps(sorted(people)) if people else None))
        else: s.db.execute("delete from el_org where org=? and app=?", (org, app))
        s.db.execute("insert into el_orglog values(?,?,?,?,?)", (org, app, by, "allowed" if on else "stopped", _now(now))); s.db.commit(); s._leavers(_now(now), org)
    def _may_work(s, app, person, org):
        r = s.db.execute("select people from el_org where org=? and app=?", (org, app)).fetchone(); role = s.a.idp.role_of(person, org)
        return bool(r and role and (r[0] is None or role in json.loads(r[0])))
    def places(s, app, person):
        """The person's own workspaces that allow this app. The app never sees this list."""
        return [{"org": m["internal"], "name": m["name"]} for m in s.a.memberships(person) if s._may_work(app, person, m["internal"])]
    def works_as(s, app, person, before=""):
        r = s.db.execute("select org from el_work where app=? and person=?", (app, person)).fetchone(); return before + r[0] if r else ""
    def work_as(s, app, person, org, now=None):
        if not org or not s._may_work(app, person, org): raise PermissionError("this organisation has not allowed this app for you")
        if s.works_as(app, person) != org:
            if s.db.execute("select 1 from el_yes where app=? and person=?", (app, person)).fetchone(): s.e._end(person, app, now)
            s.db.execute("insert or replace into el_work values(?,?,?)", (app, person, org)); s.db.commit()
    def work_off(s, app, person): s.db.execute("delete from el_work where app=? and person=?", (app, person)); s.db.commit()
    def work_claims(s, app, person):
        org = s.works_as(app, person)
        if not org or not s._may_work(app, person, org): return {}
        m = next(m for m in s.a.memberships(person) if m["internal"] == org); roles = s.db.execute("select roles from el_org where org=? and app=?", (org, app)).fetchone()[0]
        return {"org": s.e._sub(app, "org:" + org), "org_name": m["name"], **({"org_role": m["role"]} if roles else {})}
    def _leavers(s, t, only=None):
        """Someone left, or the app is no longer allowed: their work sign-in ends the same minute."""
        n = 0
        for app, person, org in s.db.execute("select app,person,org from el_work").fetchall():
            if (only is None or org == only) and not s._may_work(app, person, org):
                if s.db.execute("select 1 from el_yes where app=? and person=?", (app, person)).fetchone(): s.e.stop(person, app, "work_ended", t)
                s.work_off(app, person); n += 1
        return n
    def report_for(s, org, by):
        """For the owner and the auditor: each app, who allowed it, and which roles and how many people use it now."""
        if s.a.idp.role_of(by, org) != "owner": raise PermissionError("only the organisation's owner sees this")
        out = []
        for app, who, at, people in s.db.execute("select app,by,at,people from el_org where org=? order by at", (org,)).fetchall():
            users = [p for (p,) in s.db.execute("select person from el_work where org=? and app=?", (org, app)).fetchall() if s.e._yes(app, p)]
            out.append({"app": s.e.dev._app(app)["name"], "allowed_by": s.a._lynkid(who), "at": at, "roles": json.loads(people) if people else None, "people": sorted(s.a._lynkid(p) for p in users)})
        return {"apps": out, "changes": [{"app": s.e.dev._app(a)["name"], "by": s.a._lynkid(b), "what": w, "at": at} for a, b, w, at in s.db.execute("select app,by,what,at from el_orglog where org=? order by at", (org,)).fetchall()]}

    # ---- apps nobody uses, reports, the stop button
    def keep(s, person, app, now=None):
        """The person keeps an app they have not used for long: their yes starts again for a year."""
        r = s.db.execute("select locns,facts from el_yes where app=? and person=?", (app, person)).fetchone()
        if not r or not s.e._yes(app, person, now): raise KeyError("there is no such app")
        s.a.withdraw_consent(person, r[0], "replaced", now); locns = s.a.grant_consent(person, "developer-app", f"app:{app}", "sign_in", E.LIM["consent_days"], now)
        s.db.execute("update el_yes set locns=?, last=? where app=? and person=?", (locns, _now(now), app, person)); s.db.execute("delete from el_idle where app=? and person=?", (app, person)); s.db.commit()
    def gone(s, app, person):
        s.db.execute("delete from el_pictures where app=? and person=?", (app, person)); s.db.execute("delete from el_idle where app=? and person=?", (app, person)); s.db.execute("delete from el_work where app=? and person=?", (app, person)); s.db.commit()
    def report(s, person, app, reason, now=None):
        """This app is not right. A person at LynkOmni looks; nothing stops by itself, and the app never learns who said it."""
        if reason not in E.REG["report_reasons"]: raise ValueError("reason")
        s.e.dev._app(app); old = s.db.execute("select id from el_reports where app=? and person=? and closed=0", (app, person)).fetchone()
        if old: return old[0]
        i = s.p.safety.report(s.a._lynkid(person), "developer_app", {"app": app, "reason": reason}); s.db.execute("insert into el_reports values(?,?,?,?,?,0)", (i, app, person, reason, _now(now))); s.db.commit(); return i
    def reported(s, staff):
        """For the desk: the most people first; urgent from three people or one unsafe."""
        s._staff(staff); rows = s.db.execute("select app,count(distinct person),sum(reason='unsafe') from el_reports where closed=0 group by app order by 2 desc", ()).fetchall()
        return [{"app": a, "name": s.e.dev._app(a)["name"], "people": n, "urgent": n >= E.LIM["report_people"] or bool(u)} for a, n, u in rows]
    def pause(s, app, staff, on, why, now=None):
        """The stop button: nobody can sign in with this app anywhere until it is lifted. Always with a reason; lifting needs someone else."""
        s._staff(staff); s.e.dev._app(app); r = s.db.execute("select by from el_paused where app=?", (app,)).fetchone()
        if not (why or "").strip(): raise ValueError("say why")
        if on: s.db.execute("insert or replace into el_paused values(?,?,?,?)", (app, staff, why.strip()[:300], _now(now)))
        elif r and r[0] == staff: raise PermissionError("someone else lifts it")
        else: s.db.execute("delete from el_paused where app=?", (app,)); s.db.execute("update el_reports set closed=1 where app=?", (app,))
        s.db.commit(); s.e.dev._fact("dev.sign_in.paused", now, app_id=app, on=bool(on))
    def paused(s, app): return s.db.execute("select 1 from el_paused where app=?", (app,)).fetchone() is not None
    def new_signing_key(s, first, second, why, now=None):
        """An emergency: LynkOmni's own signing key is changed at once by two people, and the old one opens nothing from that moment."""
        s._staff(first, second)
        if not (why or "").strip(): raise ValueError("say why")
        k = E.new_key(); s.db.execute("delete from el_keys"); s.db.execute("insert into el_keys values(?,?,?)", (E.public(k)["kid"], secretbox.seal(k), _now(now))); s.db.commit(); s.e.dev._fact("dev.sign_in.key_changed", now)
    def before_closing(s, person, now=None):
        """What the person sees before their account closes: the apps they get in to with it, so they can add another way in there first."""
        return [{**x, "hidden_email": s.hides(x["app"], person)} for x in s.e.apps(person, now)]

    # ---- the app's own proof
    def prove(s, app, by, mail_from=()):
        """The text record to put in the domain settings of each address people are sent back to, and of each domain the company writes to private addresses from."""
        s.e.dev._need(app, by, "team"); r = s.e._reg(app); out = []
        for h in mail_from:
            if D.endpoint_problem(f"https://{h}/"): raise ValueError("a domain such as example.com")
        for host in sorted({*s._hosts(r), *(h.lower() for h in mail_from)}):
            s.db.execute("insert or ignore into el_sites values(?,?,?,null)", (app, host, secrets.token_hex(16)))
            out.append({"name": f"{RECORD}.{host}", "value": s.db.execute("select token from el_sites where app=? and host=?", (app, host)).fetchone()[0]})
        s.db.commit(); return out
    def _hosts(s, r): return sorted({E.urlsplit(u).hostname for u in r["redirects"] if u.startswith("https://")})
    def proved(s, app, t):
        """Looks at the records now. An address on the developer's own computer needs none: only the team uses it."""
        for (host,) in s.db.execute("select host from el_sites where app=?", (app,)).fetchall():
            r = s.db.execute("select token from el_sites where app=? and host=?", (app, host)).fetchone()
            if r and r[0] in s.e.dev.web.texts(f"{RECORD}.{host}"): s.db.execute("update el_sites set good=? where app=? and host=?", (t, app, host))
        s.db.commit(); return s.still_proved(app, t)
    def still_proved(s, app, t=None):
        good = dict(s.db.execute("select host,good from el_sites where app=?", (app,)).fetchall()); hosts = s._hosts(s.e._reg(app)); stale = (E.LIM["prove_days"] + E.LIM["prove_grace_days"]) * DAY
        return all(good.get(h) is not None and (t is None or t - good[h] < stale) for h in hosts)
    def alike(s, app):
        """The checked app or LynkOmni name this one could be taken for, or None."""
        me = s.e.dev._app(app); mine = {"username": app, "name": me["name"]}
        others = [{"username": a, "name": s.e.dev._app(a)["name"]} for (a,) in s.db.execute("select app from el_apps where app<>?", (app,)).fetchall() if s._company(a) != s._company(app) and s.e.looked(a)]
        return PC.look_alike(mine, [{"username": "lynkomni", "name": "LynkOmni"}, *others])
    def new_secret(s, app, by, token=None, now=None):
        """A new secret, shown once. The old one works for one more day, so nothing breaks while it is changed."""
        t = _now(now); s.e.dev._need(app, by, "team"); s.e.dev._fresh(by, token, t); r = s.e._reg(app)
        if r["kind"] != "server": raise ValueError("an app on a person's device has no secret")
        new = "lks_" + secrets.token_urlsafe(32); s.db.execute("insert or replace into el_old values(?,?,?)", (app, r["secret"], t + E.LIM["secret_overlap_h"] * 3600)); s.db.execute("update el_apps set secret=? where app=?", (lookup_digest(new), app)); s.db.commit(); return new
    def old_secret(s, app, secret, t):
        r = s.db.execute("select digest,until from el_old where app=?", (app,)).fetchone(); return bool(r) and t < r[1] and hmac.compare_digest(lookup_digest(secret), r[0])
    def set_own_key(s, app, by, jwk, token=None, now=None):
        """The high level, for banks, health and governments: the app signs with its own key instead of a secret, sends each request first and proves its key each time."""
        s.e.dev._need(app, by, "team"); s.e.dev._fresh(by, token, _now(now))
        if jwk is not None and not E.thumb(jwk): raise ValueError("a P-256 public key")
        s.db.execute("delete from el_own_key where app=?", (app,))
        if jwk is not None: s.db.execute("insert into el_own_key values(?,?)", (app, json.dumps({k: jwk[k] for k in ("kty", "crv", "x", "y")})))
        s.db.commit()
    def high(s, app): return s.db.execute("select 1 from el_own_key where app=?", (app,)).fetchone() is not None
    def own_key(s, app, assertion, t):
        n = E.assertion_of(assertion, json.loads(s.db.execute("select jwk from el_own_key where app=?", (app,)).fetchone()[0]), app, t)
        if not n or s.db.execute("insert or ignore into el_proofs values(?,?)", (lookup_digest(f"assertion|{app}|{n}"), t)).rowcount != 1: raise s._refuse("invalid_client", "this is not signed with the app's own key, or was used before")
        s.db.commit()

    # ---- figures without people
    def count(s, app, kind, t):
        day = time.strftime("%Y-%m-%d", time.gmtime(t)); s.db.execute("insert into el_day values(?,?,?,1) on conflict(app,day,kind) do update set n=n+1", (app, day, kind)); s.db.commit()
    def figures(s, app, by, first, last):
        """How many started, said yes or said no between two days. A number under five is not shown, so nobody is recognised."""
        s.e.dev._need(app, by, "read"); rows = dict(s.db.execute("select kind,sum(n) from el_day where app=? and day between ? and ? group by kind", (app, first, last)).fetchall())
        return {k: (n if (n := rows.get(k, 0)) == 0 or n >= E.LIM["small_group"] else None) for k in ("started", "yes", "no")}

    # ---- once a minute, after the first half's own round
    def tick(s, t):
        s._leavers(t); n = s._send(t)
        for app, person in s.db.execute("select y.app,y.person from el_yes y left join el_idle i on i.app=y.app and i.person=y.person where y.last<=? and i.app is null", (t - E.LIM["idle_remind_days"] * DAY,)).fetchall():
            s.db.execute("insert into el_idle values(?,?,?)", (app, person, t)); s.db.commit()
            if s.e._yes(app, person, t): s.a.emit(person, "ElsewhereUnused", {"lynkid": s.a._lynkid(person), "app": app}, t)
        for (app,) in s.db.execute("select distinct app from el_sites where good is not null and good<=?", (t - E.LIM["prove_days"] * DAY,)).fetchall():
            if not s.proved(app, t): s.db.execute("update el_sites set good=null where app=? and good<=?", (app, t - (E.LIM["prove_days"] + E.LIM["prove_grace_days"]) * DAY))
        s.db.execute("delete from el_devices where at<?", (t - DAY,)); s.db.execute("delete from el_guess where at<?", (t - DAY,)); s.db.execute("delete from el_old where until<?", (t,)); s.db.execute("delete from el_fresh where ask not in (select ask from el_asks)"); s.db.commit(); return n
