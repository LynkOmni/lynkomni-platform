"""LynkDev in the cloud (blueprint sections 50 and 92, build section 11): apps, their team, keys, a business's permission, the one front
door every API answers through, webhooks, use, spending limits and versions, on core/developers.py and catalog/developers.v1.json.

Kept here: a key and a webhook secret are shown once (a key is kept only as its digest, a webhook secret in the vault, because it has
to sign); no key, secret or person's detail is ever in an event, a log or a notice; a call works only inside what the key holds, the
app asked for, the business allowed and the plan includes; a repeated request never does its work twice; a notice is thin and is sent
to every endpoint in order of its own number; stopping an app or taking back a permission works at once, webhooks included."""
import datetime as dt, json, secrets, time, uuid
from urllib.parse import parse_qs, parse_qsl, unquote, urlencode, urlsplit
from core import developers as D
from core import saver_own
from core.secrethash import lookup_digest
from services.billing import API_BUSINESS_DISCOUNT_BPS, API_OWN_ACCOUNT, API_PRICES
from services.control import COMPANY
from services.hub_copy import is_copy
from services.switches import STAYS

DAY = 86400
UNITS = {"translated_characters": (API_PRICES["translation_per_million_chars_cents"], 1_000_000), "assistant_questions": (API_PRICES["lynkassist_requests_per_1000_cents"], 1000)}      # sold by the amount: cents for how many
def _now(n): return time.time() if n is None else n
def _day(t): return time.strftime("%Y-%m-%d", time.gmtime(t))
API_FIELDS = D._read("api-fields.v1.json")
def only_fields(out, names):
    """A smaller answer for a slow line: only the fields asked for, and always the id."""
    names = {n.strip() for n in names if n.strip()} | {"id"}; cut = lambda r: {k: v for k, v in r.items() if k in names}
    return {**out, "records": [cut(r) for r in out["records"]]} if isinstance(out.get("records"), list) else cut(out) if "id" in out else out
def record_in(path):
    """The record a path names (its last part), or nothing when it names a list."""
    parts = [x for x in (path or "").split("?")[0].split("/") if x]
    return parts[-1][:80] if len(parts) > 1 and any(c.isdigit() for c in parts[-1]) else None
def _date(t): return dt.datetime.fromtimestamp(t, dt.timezone.utc).date()


class PracticeWeb:
    """Stands in for the internet in tests and practice: every address answers what it was told to (200 when nothing was said)."""
    def __init__(s): s.answers, s.got, s.points_to, s.records = {}, [], {}, {}
    def addresses(s, host): return s.points_to.get(host, ["93.184.216.34"])
    def texts(s, name): return s.records.get(name, [])            # the text records found at a name in the owner's domain settings
    def post(s, url, headers, body, timeout_s):
        s.got.append((url, headers, body)); a = s.answers.get(url, 200)
        return a.pop(0) if isinstance(a, list) else a
    def send(s, method, url, headers, body, timeout_s):
        """A request whose answer is read too: (status, words). A new record gets a number."""
        s.got.append((f"{method} {url}", headers, body)); a = s.answers.get(f"{method} {url}"); a = a.pop(0) if isinstance(a, list) and a else a
        return a if a else (201, json.dumps({"id": f"r{len(s.got)}"})) if method == "POST" else (200, "{}")


class Developers:
    def __init__(s, p, web=None):
        s.p, s.c, s.db, s.web, s.routes = p, p.c, p.c.store.db, web or PracticeWeb(), {}
        from services.practice_places import PracticePlaces
        s.places = PracticePlaces(s)
        s.via = None
        from services.agent_door import AgentDoor
        s.db.executescript("""
        create table if not exists dv_units(owner text, business text, month text, kind text, n integer, included integer, primary key(owner, business, month, kind));
        create table if not exists dv_apps(app text primary key, owner text, name text, scopes text, state text, version text, own text, at real);
        create table if not exists dv_team(app text, person text, role text, primary key(app, person));
        create table if not exists dv_keys(key_id text primary key, app text, env text, digest text unique, name text, scopes text, networks text, at real, ends real, stopped real, last_used real, place text);
        create table if not exists dv_allowed(app text, business text, scope text, by text, at real, primary key(app, business, scope));
        create table if not exists dv_repeat(app text, env text, k text, mark text, state text, answer text, at real, primary key(app, env, k));
        create table if not exists dv_log(request_id text primary key, app text, key_id text, env text, business text, scope text, method text, path text, sent text, status integer, code text, ms integer, at real, place text, record text, address text);
        create table if not exists dv_tries(send text, at real, said text); create index if not exists dv_tries_of on dv_tries(send);
        create index if not exists dv_log_app on dv_log(app, at);
        create table if not exists dv_day(owner text, day text, n integer, primary key(owner, day));
        create table if not exists dv_second(key_id text primary key, at integer, n integer);
        create table if not exists dv_limits(owner text primary key, cap_cents integer);
        create table if not exists dv_told(k text primary key);
        create table if not exists dv_hooks(hook text primary key, app text, env text, url text, events text, secrets text, state text, seq integer, failing_since real, at real);
        create table if not exists dv_sends(send text primary key, hook text, business text, event text, type text, body text, seq integer, state text, tries integer, first_at real, next_at real, last_code text, at real, unique(hook, event));
        create index if not exists dv_sends_due on dv_sends(state, next_at);
        create table if not exists dv_places(place text primary key, app text, name text, doc text, at real, used real);
        create table if not exists dv_seen(business text primary key, seq integer);""")
        s.agents = AgentDoor(s)
        from services.dev_desk import DevDesk
        from services.dev_more import DevMore
        from services.dev_safe import DevSafe
        s.safe = DevSafe(s)                                   # blocked addresses, what is not safe yet, what is left today
        from services.dev_watch import DevWatch
        s.watch = DevWatch(s)                                 # passes made from a key, the log at the developer's own place, who changed what
        s.more = DevMore(s)                                   # own alarms, answer times, own events, earlier settings, an app handed over
        s.desk = DevDesk(s)                                   # names and notes of keys, requests found and grouped, one notice again
        from services.cloud_events import SandboxCloudEvents
        s.clouds = SandboxCloudEvents()
        from services.dev_files import SettingsFile, Batches
        s.files, s.batches = SettingsFile(s), Batches(s)
        from services.dev_rules import Rules
        s.rules = Rules(s)
        from services.hub import Hub
        s.hub = Hub(s)
        from services.maker_profiles import MakerProfiles
        s.makers = MakerProfiles(s)                           # device profiles from makers and developers (DRIVER UPDATE D32, D57)
        s.gate = s.hub.gate                                                       # no permission is written down for an app nobody looked at

    # ---- small helpers
    @staticmethod
    def now(n=None): return _now(n)
    @staticmethod
    def day(t): return _day(t)
    def _fact(s, type_, now=None, **facts):
        s.c.store.append(COMPANY, "server", type_, facts, ts=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(_now(now))))
    def _app(s, app):
        r = s.db.execute("select app,owner,name,scopes,state,version,own from dv_apps where app=?", (app,)).fetchone()
        if not r: raise KeyError("no such app")
        return dict(app=r[0], owner=r[1], name=r[2], scopes=json.loads(r[3]), state=r[4], version=r[5], own=r[6])
    def role(s, app, person):
        r = s.db.execute("select role from dv_team where app=? and person=?", (app, person)).fetchone()
        return r[0] if r else None
    def _need(s, app, person, what):
        if not D.may(s.role(app, person), what): raise PermissionError(f"this person may not do that on this app ({what})")
        a = s._app(app)
        if a["state"] == "removed": raise KeyError("this app was deleted")
        return a
    def _fresh(s, person, token, now):
        if not s.p.account.ways.step_up_valid(token, D.REG["keys"]["step_up"], now=now, person=person):
            raise PermissionError("prove it is you again: password, passkey or 2FA")
    def _once(s, key):
        if s.db.execute("select 1 from dv_told where k=?", (key,)).fetchone(): return False
        s.db.execute("insert into dv_told values(?)", (key,)); s.db.commit(); return True

    # ---- apps and their team
    def create_app(s, person, name, scopes, own_business=None, now=None, sign_in_only=False):
        """An app of a developer, or (own_business) a business's own app for its own data: that one needs no LynkDev plan. One that only signs people in
        (identity/elsewhere.py) asks no business for anything."""
        name = (name or "").strip()
        if not 1 <= len(name) <= 50: raise ValueError("an app's name has 1 to 50 characters")
        scopes = [] if sign_in_only else D.check_scopes(scopes)
        if own_business and not all(D.APIS[x.split(":")[0]]["own_account"] for x in scopes): raise D.ApiError("scope_missing")
        app = secrets.token_hex(6)
        s.db.execute("insert into dv_apps values(?,?,?,?,?,?,?,?)", (app, person, name, json.dumps(scopes), "on", D.REG["versions"]["current"], own_business, _now(now)))
        s.db.execute("insert into dv_team values(?,?,?)", (app, person, "owner")); s.db.commit()
        s._fact("dev.app.made", now, app_id=app, scopes=scopes, own=bool(own_business)); s.watch.did(app, person, "app", "made", name, now); s.more.remember(app, person, now)
        return app
    def set_role(s, app, by, person, role, now=None):
        """The app's owner sets the team; nobody changes their own role, and an app always keeps an owner."""
        a = s._need(app, by, "team")
        if by == person or person == a["owner"]: raise PermissionError("nobody changes their own role, and the app keeps its owner")
        if role is not None and role not in ("developer", "viewer"): raise ValueError("developer or viewer")
        s.db.execute("delete from dv_team where app=? and person=?", (app, person))
        if role: s.db.execute("insert into dv_team values(?,?,?)", (app, person, role))
        s.db.commit(); s._fact("dev.team.changed", now, app_id=app, role=role or "removed"); s.watch.did(app, by, "team", "changed" if role else "deleted", f"@{person} {role}" if role else f"@{person}", now)
    def ask_more(s, app, by, scopes, now=None):
        """An app may ask for more. Nothing opens by itself: each business still has to allow the new permission."""
        a = s._need(app, by, "build"); new = sorted(set(a["scopes"]) | set(D.check_scopes(scopes)))
        s.db.execute("update dv_apps set scopes=? where app=?", (json.dumps(new), app)); s.db.commit()
        s._fact("dev.app.asks", now, app_id=app, scopes=new); more = sorted(set(new) - set(a["scopes"])); more and s.watch.did(app, by, "scopes", "made", ", ".join(more), now); s.more.remember(app, by, now); return new
    def ask_less(s, app, by, scopes, now=None):
        """The app gives permissions up: gone from every business and every key at once. A key left with nothing stops."""
        a = s._need(app, by, "team"); gone = set(scopes) & set(a["scopes"])
        if gone == set(a["scopes"]): raise ValueError("an app keeps at least one permission: switch the app off instead")
        s.db.execute("update dv_apps set scopes=? where app=?", (json.dumps(sorted(set(a["scopes"]) - gone)), app))
        for (b,) in s.db.execute("select distinct business from dv_allowed where app=?", (app,)).fetchall(): s.take_back(b, app, gone, now)
        for kid, sc in s.db.execute("select key_id,scopes from dv_keys where app=? and stopped is null", (app,)).fetchall():
            left = sorted(set(json.loads(sc)) - gone)
            if left != sorted(json.loads(sc)): s.db.execute("update dv_keys set scopes=?, stopped=? where key_id=?", (json.dumps(left), None if left else _now(now), kid))
        for h in [s._hook(x[0]) for x in s.db.execute("select hook from dv_hooks where app=? and state!='removed'", (app,)).fetchall()]:
            ev = [e for e in h["events"] if D.full(D.EVENTS[e]["api"], D.EVENTS[e]["scope"]) not in gone]
            if ev != h["events"]: s.db.execute("update dv_hooks set events=?, state=? where hook=?", (json.dumps(ev), h["state"] if ev else "removed", h["hook"]))
        s.db.commit(); s._fact("dev.app.asks", now, app_id=app, scopes=sorted(set(a["scopes"]) - gone)); gone and s.watch.did(app, by, "scopes", "deleted", ", ".join(sorted(gone)), now); s.more.remember(app, by, now); return sorted(set(a["scopes"]) - gone)
    def set_app(s, app, by, on, now=None):
        s._need(app, by, "team"); s.db.execute("update dv_apps set state=? where app=?", ("on" if on else "stopped", app)); s.db.commit()
        s._fact("dev.app.state", now, app_id=app, on=bool(on)); s.watch.did(app, by, "app", "on" if on else "off", "", now)

    # ---- keys
    def new_key(s, app, by, env, scopes=None, name="", days=None, networks=(), token=None, now=None, place=None, net=None, how="made"):
        """Shown once. A live key asks the person to prove it is them (developer_key_new); a key never holds more than its app."""
        a, t, K = s._need(app, by, "live" if env == "live" else "keys"), _now(now), D.REG["keys"]
        if env not in D.REG["environments"]: raise ValueError("test or live")
        if env == "live": s._fresh(by, token, t); s._live_plan(a)
        scopes = D.check_scopes(scopes or a["scopes"])
        if not set(scopes) <= set(a["scopes"]): raise D.ApiError("scope_missing")
        if days is not None and not 1 <= days <= K["longest_days"]: raise ValueError(f"1 to {K['longest_days']} days")
        for n in networks: D.network_ok([n], "192.0.2.1")                       # a wrong network is refused here, not at the first call
        if place and (env != "test" or is_copy(place) or not s.db.execute("select 1 from dv_places where place=? and app=?", (place, app)).fetchone()): raise D.ApiError("place_gone")
        if net is None and env == "live" and not networks: net = s.desk.first(app)
        if net: s.desk.net(app, net)
        used = s.db.execute("select count(*) from dv_keys where app=? and stopped is null and (ends is null or ends>?)", (app, t)).fetchone()[0]
        if used >= K["per_app"]: raise ValueError(f"an app has at most {K['per_app']} keys: stop one first")
        key, kid = D.REG["environments"][env]["prefix"] + secrets.token_urlsafe(32), secrets.token_hex(6)
        s.db.execute("insert into dv_keys values(?,?,?,?,?,?,?,?,?,?,?,?)", (kid, app, env, lookup_digest(key), name[:50], json.dumps(scopes), json.dumps(list(networks)), t, t + (days or K["longest_days"]) * DAY, None, None, place))
        if net: s.desk.use(kid, net)
        s.db.commit(); s._fact("dev.key.made", now, app_id=app, key_id=kid, env=env, scopes=scopes)
        s.watch.did(app, by, "keys", how, name[:50] or kid, now)
        return {"key_id": kid, "key": key, "ends": t + (days or K["longest_days"]) * DAY}
    def roll_key(s, key_id, by, overlap_h=24, token=None, now=None):
        """A new key with the same permissions; the old one keeps working for the chosen hours, so nothing stops meanwhile."""
        if overlap_h not in D.REG["keys"]["roll_overlap_hours"]: raise ValueError("choose one of the listed times")
        r = s.db.execute("select app,env,scopes,networks,name,stopped,ends,place from dv_keys where key_id=?", (key_id,)).fetchone(); t = _now(now)
        if not r or r[5] or r[6] <= t: raise ValueError("this key no longer works: make a new one")
        s._need(r[0], by, "live" if r[1] == "live" else "keys")
        end = t + overlap_h * 3600; old = r[6]
        s.db.execute("update dv_keys set ends=? where key_id=?", (min(old, end) if overlap_h else t, key_id))
        try: new = s.new_key(r[0], by, r[1], json.loads(r[2]), r[4], None, json.loads(r[3]), token, now, r[7], s.desk.net_of(key_id), "replaced")
        except Exception:
            s.db.execute("update dv_keys set ends=? where key_id=?", (old, key_id)); s.db.commit(); raise
        s._fact("dev.key.rolled", now, app_id=r[0], key_id=key_id, new_key_id=new["key_id"], overlap_h=overlap_h); s.desk.carry(key_id, new["key_id"]); return new
    def stop_key(s, key_id, by, now=None):
        r = s.db.execute("select app,name from dv_keys where key_id=?", (key_id,)).fetchone()
        if not r: raise KeyError("no such key")
        s._need(r[0], by, "keys"); s.watch.did(r[0], by, "keys", "stopped", r[1] or key_id, now); s.db.execute("update dv_keys set stopped=coalesce(stopped,?) where key_id=?", (_now(now), key_id)); s.db.commit()
        s._fact("dev.key.stopped", now, app_id=r[0], key_id=key_id)
    def found_in_public(s, text, now=None):
        """A key seen in public code is stopped at once and its app's owner is told. The text itself is kept nowhere."""
        import re
        out = []
        for key in set(re.findall(r"lk_(?:test|live)_[A-Za-z0-9_-]{32,}", text)):
            r = s.db.execute("select key_id,app from dv_keys where digest=? and stopped is null", (lookup_digest(key),)).fetchone()
            if not r: continue
            s.db.execute("update dv_keys set stopped=? where key_id=?", (_now(now), r[0])); s.db.commit(); out.append(r[0])
            s._fact("dev.key.leaked", now, app_id=r[1], key_id=r[0]); s._tell(s._app(r[1]), "dev_key_leaked", r[0], {})
        for given in set(re.findall(r"lk_pass_[A-Za-z0-9_-]{32,}", text)): s.watch.end(given)       # a pass that was seen ends at once; it would have ended by itself soon
        return out
    def keys(s, app, by, now=None):
        s._need(app, by, "read"); t = _now(now)
        return [{"key_id": r[0], "env": r[1], "place": r[7], "name": r[2], "scopes": json.loads(r[3]), "ends": r[4], "last_used": r[6], "works": not r[5] and r[4] > t}
                for r in s.db.execute("select key_id,env,name,scopes,ends,stopped,last_used,place from dv_keys where app=? order by at", (app,))]

    # ---- a business's permission
    def allow(s, business, app, scopes, by, now=None):
        """The business says yes to each permission by name; never to all at once and never to one the app did not ask for."""
        a = s._app(app)
        if a["own"] and a["own"] != business: raise PermissionError("this app belongs to another business")
        s.gate(business, app, scopes, now)
        for x in D.check_scopes(scopes):
            if x not in a["scopes"]: raise D.ApiError("scope_missing")
            s.db.execute("insert or ignore into dv_allowed values(?,?,?,?,?)", (app, business, x, by, _now(now)))
        first = s.db.execute("select 1 from dv_seen where business=?", (business,)).fetchone()
        if not first:                                                            # notices start from now: nothing from before the permission is ever sent
            rows = s.db.execute("select max(seq) from events where merchant=?", (business,)).fetchone()
            s.db.execute("insert into dv_seen values(?,?)", (business, rows[0] or 0))
        s.db.commit(); s.c.store.append(business, "server", "consent.granted", {"party": f"app:{app}", "lender": f"app:{app}", "scopes": sorted(scopes)})
    def take_back(s, business, app, scopes=None, now=None):
        """Works at once: calls are refused and waiting notices are dropped."""
        gone = [r[0] for r in s.db.execute("select scope from dv_allowed where app=? and business=?", (app, business)) if scopes is None or r[0] in scopes]
        for x in gone: s.db.execute("delete from dv_allowed where app=? and business=? and scope=?", (app, business, x))
        for send, type_ in s.db.execute("select n.send,n.type from dv_sends n join dv_hooks h on h.hook=n.hook where h.app=? and n.business=? and n.state in ('queued','sent')", (app, business)).fetchall():
            e = D.EVENTS[type_]
            if D.full(e["api"], e["scope"]) in gone: s.db.execute("update dv_sends set state='failed', last_code='no_consent' where send=?", (send,))
        s.db.commit(); s.c.store.append(business, "server", "consent.revoked", {"party": f"app:{app}", "scopes": gone}); return gone
    def allowed(s, business, app): return {r[0] for r in s.db.execute("select scope from dv_allowed where app=? and business=?", (app, business))}
    def apps_of(s, business):
        """What the owner sees: each app, its permissions and its last look at the business."""
        out = {}
        for app, x in s.db.execute("select app,scope from dv_allowed where business=? order by app,scope", (business,)).fetchall():
            out.setdefault(app, {"app": app, "name": s._app(app)["name"], "scopes": [], "last": None})["scopes"].append(x)
        for a in out.values(): a["last"] = s.db.execute("select max(at) from dv_log where app=? and business=?", (a["app"], business)).fetchone()[0]
        return list(out.values())

    # ---- plans, speed and money
    def _tier(s, a): return s.p.billing.tier(a["owner"], "lynkdev")
    def _live_plan(s, a):
        if a["own"]:
            for x in a["scopes"]: s._own_plan(a, x)
        elif s._tier(a) == "free": raise D.ApiError("plan_needed")
    def _own_plan(s, a, scope):
        fam = D.APIS[scope.split(":")[0]]["family"]
        if fam == "platform": return
        ways = API_OWN_ACCOUNT.get(s.p.billing.tier(a["own"], fam), ())
        if ("write" if D.is_write(scope) else "read") not in ways: raise D.ApiError("plan_needed")
    def set_cap(s, person, cents):
        """The most a developer pays for calls above the plan in a month. With no limit set, nothing above the plan is ever charged."""
        if cents is not None and (type(cents) is not int or cents < 0): raise ValueError("a whole number of cents")
        s.db.execute("insert or replace into dv_limits values(?,?)", (person, cents)); s.db.commit()
    def extra_cents(s, person, month, more=0, day=None):
        """This month's price of the calls above each day's allowance ($0.0005 each, services/improvements.py Meter)."""
        limit = s.p.billing.entitlement(person, "lynkdev").get("api_calls_per_day")
        if limit is None: return s.unit_cents(person, month)
        days = dict(s.db.execute("select day,n from dv_day where owner=? and day like ?", (person, month + "%")).fetchall())
        if more: days[day] = days.get(day, 0) + more
        from services.improvements import Meter
        return D.cost_cents(sum(max(0, n - limit) for n in days.values()), 0, int(Meter.OVER_USD * 100000)) + s.unit_cents(person, month)
    def unit_cents(s, person, month, kind=None, more=0):
        """This month's price of what is sold by its amount (services/billing.py API_PRICES), only above what each business's plan holds."""
        use = {}
        for k, n, inc in s.db.execute("select kind,n,included from dv_units where owner=? and month=?", (person, month)).fetchall(): use[k] = use.get(k, 0) + (0 if inc is None else max(0, n - inc))
        if kind: use[kind] = use.get(kind, 0) + more
        off = s._off(person); full = {k: D.price_of(n, *UNITS[k], 0) for k, n in use.items()}
        # LynkSaver on several of LynkOmni's own APIs (core/saver_own.py; closed until its price check): the bigger of it and the Business plan's discount counts, never both
        plain = sum(D.price_of(n, *UNITS[k], off) for k, n in use.items()); return min(plain, saver_own.several("dev_apis", [{"id": k, "price": v, "deal": off} for k, v in full.items()])["pay"]) if saver_own.is_open("dev_apis") else plain
    def _off(s, person): return API_BUSINESS_DISCOUNT_BPS if s.p.billing.tier(person, "lynkdev") == "business" else 0
    def spend(s, business, kind, n, included=0, only_ask=False):
        """What the call now being answered uses of something with a price. Above the plan it is used only under the spending limit its payer set, and
        nothing is ever charged without one; practice places never come here."""
        who, t = s._payer; month = _day(t)[:7]; had = s.db.execute("select n from dv_units where owner=? and business=? and month=? and kind=?", (who, business, month, kind)).fetchone(); had = had[0] if had else 0
        over = 0 if included is None else max(0, had + n - included) - max(0, had - included)
        if over:
            cap = (s.db.execute("select cap_cents from dv_limits where owner=?", (who,)).fetchone() or (None,))[0]
            if not cap or s.extra_cents(who, month) - s.unit_cents(who, month) + s.unit_cents(who, month, kind, over) > cap: raise D.ApiError("cap_reached")
        if not only_ask: s.db.execute("insert into dv_units values(?,?,?,?,?,?) on conflict(owner,business,month,kind) do update set n=n+excluded.n, included=excluded.included", (who, business, month, kind, n, included))
    def _speed(s, a, key_id, env, t):
        most = D.REG["rates"]["per_second"]["test" if env == "test" else "business" if a["own"] else s._tier(a)]
        r = s.db.execute("select at,n from dv_second where key_id=?", (key_id,)).fetchone(); sec = int(t)
        n = (r[1] if r and r[0] == sec else 0) + 1
        if n > most: raise D.ApiError("too_fast", retry_after=1)
        s.db.execute("insert or replace into dv_second values(?,?,?)", (key_id, sec, n))
    def _use(s, a, t):
        who, day = a["own"] or a["owner"], _day(t); fam = None if a["own"] else s.p.billing.entitlement(who, "lynkdev")
        n = (s.db.execute("select n from dv_day where owner=? and day=?", (who, day)).fetchone() or (0,))[0]
        limit = fam.get("api_calls_per_day") if fam else None
        if limit is not None and n >= limit:
            cap = (s.db.execute("select cap_cents from dv_limits where owner=?", (who,)).fetchone() or (None,))[0]
            if s._tier(a) == "free" or not cap: raise D.ApiError("day_used_up", retry_after=int((int(t) // DAY + 1) * DAY - t))
            if s.extra_cents(who, day[:7], 1, day) > cap: raise D.ApiError("cap_reached")
        s.db.execute("insert into dv_day values(?,?,1) on conflict(owner,day) do update set n=n+1", (who, day))

    # ---- the front door
    def route(s, scope, fn):
        """A service's own function that answers one permission: fn(business, method, path, body) -> a plain answer. The front door never
        reads a service's records itself."""
        D.check_scopes([scope]); s.routes[scope] = fn
    def call(s, key, scope, business, method="GET", path="", body=None, repeat_key=None, address="", version=None, now=None, door=None, have=None):
        """One request. have is the mark (ETag) of the answer the app already holds: when nothing changed, 304 comes back without the answer. (door is the key of an AI agent, whose requests come only through its own door.) Always returns {status, body, headers}: a refusal says why and how to fix it."""
        t, rid, began = _now(now), "req_" + secrets.token_hex(12), time.perf_counter()
        seen = {"app": None, "key_id": None, "env": None, "place": None, "record": None}
        try: status, out, headers = s._answer(key, scope, business, method.upper(), path, body, repeat_key, address, version, t, seen, door)
        except D.ApiError as e:
            status, out, headers = e.status, e.body(rid), {"Retry-After": str(e.retry_after)} if e.retry_after is not None else {}
        if status == 200 and method.upper() == "GET":
            only = parse_qs(urlsplit(path).query).get("only")
            if only: out = only_fields(out, only[0].split(","))
            mark = '"' + D.fingerprint("GET", "", out)[:32] + '"'; headers = {**headers, "ETag": mark}
            if have and have == mark: status, out = 304, {}
        code = out["error"]["code"] if status >= 400 and "error" in out else None
        s.db.execute("insert into dv_log values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (rid, seen["app"], seen["key_id"], seen["env"], business if seen["app"] else None, scope if seen["app"] else None, method.upper(),
                     path.split("?")[0][:200] if seen["app"] else None, json.dumps(D.clean(sorted(body) if isinstance(body, dict) else None)), status, code, int((time.perf_counter() - began) * 1000), t, seen["place"], seen["record"], (address or None) if seen["app"] else None))
        s.db.commit()
        return {"status": status, "body": out, "headers": {**headers, "Request-Id": rid}}
    def http(s, method, url, headers, raw=b"", address="", now=None):
        """One request as it comes over the web (api.lynkomni.com/v1/...): the address and the method say which permission it needs, everything else is
        call()'s. Gives the status, the headers and the body to send back."""
        h = {k.lower(): v for k, v in headers.items()}; u = urlsplit(url); q = parse_qsl(u.query); business = next((v for k, v in q if k == "business"), ""); path = u.path + ("?" + urlencode([x for x in q if x[0] != "business"]) if [x for x in q if x[0] != "business"] else "")
        key = h.get("authorization", ""); key = key[7:] if key.startswith("Bearer ") else ""
        parts = [unquote(x) for x in u.path.split("/") if x]; api = D.APIS.get(parts[1]) if len(parts) > 2 and parts[0] == "v1" else None
        fits = [f"{api['id']}:{x}" for x in api["scopes"] if x.rsplit(".", 1)[0] == parts[2] and D.is_write(f"{api['id']}:{x}") == (method != "GET")] if api else []
        given = s.watch.held(key); held = set(given[1]) if given else set(json.loads((s.db.execute("select scopes from dv_keys where digest=?", (lookup_digest(key),)).fetchone() or ["[]"])[0])) if key else set()
        scope = next((x for x in fits if x in held), fits[0] if fits else "")
        try:
            if len(raw) > D.REG["body"]["bytes"]: raise RecursionError
            body = json.loads(raw, parse_float=lambda x: float(x)) if raw else None
            if D.deeper(body, D.REG["body"]["deep"]): raise RecursionError
        except ValueError: body = "not JSON"
        except RecursionError:                                                   # refused before a key is looked up or anything is counted
            e, rid = D.ApiError("body_too_big"), "req_" + secrets.token_hex(12); return e.status, {"Content-Type": "application/json", "Cache-Control": "private, no-store", "Request-Id": rid}, json.dumps(e.body(rid)).encode()
        if u.path == D.REG["more"]["own"]["path"] and method == "POST":           # what the app writes about itself: no business, no permission, nothing counted
            st, out = s.more.http_own(key, body, address, _now(now)); return st, {"Content-Type": "application/json", "Cache-Control": "private, no-store"}, json.dumps(out, ensure_ascii=False).encode()
        if u.path == D.REG["watch"]["pass"]["path"] and method == "POST":           # a pass made from the app's own key
            st, out = s.watch.make(key, body, address, _now(now)); return st, {"Content-Type": "application/json", "Cache-Control": "private, no-store"}, json.dumps(out).encode()
        if len(parts) > 4: scope = ""
        r = s.call(key, scope, business, method, path, body, h.get("idempotency-key"), address, h.get("lynkomni-version"), now, None, h.get("if-none-match"))
        return r["status"], {"Content-Type": "application/json", "Cache-Control": "private, no-store", **r["headers"]}, b"" if r["status"] == 304 else json.dumps(r["body"], ensure_ascii=False).encode()
    def _land(s, m):
        """The business's own country; empty when nothing says it."""
        return s.p.switches.land(m)
    def _answer(s, key, scope, business, method, path, body, repeat_key, address, version, t, seen, door=None):
        if not key and not door: raise D.ApiError("no_key")
        q = "select key_id,app,env,scopes,networks,ends,stopped,place from dv_keys where "
        given = None if door else s.watch.held(key)                              # a pass stands for the key it was made from, with its own permissions and end
        r = s.db.execute(q + "key_id=?", (door or given[0],)).fetchone() if door or given else s.db.execute(q + "digest=?", (lookup_digest(key),)).fetchone() if D.KEY_FORM.match(key) else None
        if not r: raise D.ApiError("bad_key")
        if not door and s.agents.is_agent(r[0]): raise D.ApiError("agent_only")
        kid, a, env = r[0], s._app(r[1]), r[2]; seen.update(app=a["app"], key_id=kid, env=env, place=r[7]); slot = f"{env}|{r[7]}" if r[7] else env
        if r[6]: raise D.ApiError("key_stopped")
        if r[5] <= t or given and given[2] <= t: raise D.ApiError("key_ended")
        if not door and s.safe.is_blocked(a["app"], address): raise D.ApiError("address_blocked")
        if not door and not D.network_ok(s.desk.places(kid, json.loads(r[4])), address): raise D.ApiError("wrong_network")
        if a["state"] != "on": raise D.ApiError("app_stopped")
        s._speed(a, kid, env, t)
        D.check_scopes([scope])
        ver = version or a["version"]; vs = D.version_state(ver, _date(t))
        if vs["state"] == "ended": raise D.ApiError("version_ended")
        headers = {"LynkOmni-Version": ver, **({"Sunset": vs["ends_on"]} if vs["ends_on"] else {})}
        if scope not in json.loads(r[3]) or given and scope not in given[1]: raise D.ApiError("scope_missing")
        place = r[7]
        if env == "live" and is_copy(business):                                  # a business tries the app on a practice copy (services/hub_copy.py): the same key, and nothing real behind it
            if scope not in s.hub.copy.may(business, a["app"], t): raise D.ApiError("no_consent")
            env, place = "test", business; slot = f"test|{place}"; seen.update(env=env, place=place)
        if env == "live":
            if a["own"]:
                if business != a["own"]: raise D.ApiError("no_consent")
                s._own_plan(a, scope)
            else:
                if s._tier(a) == "free": raise D.ApiError("plan_needed")
                if scope not in s.allowed(business, a["app"]): raise D.ApiError("no_consent")
        if method in D.REG["idempotency"]["required_for"] and not repeat_key: raise D.ApiError("repeat_key_needed")
        rep = repeat_key[:D.REG["idempotency"]["longest"]] if repeat_key and method in D.REG["idempotency"]["methods"] else None
        if method == "GET": seen["record"] = record_in(path)
        if rep:
            mark = D.fingerprint(method, f"{business}|{scope}|{path}", body)
            old = s.db.execute("select mark,state,answer,at from dv_repeat where app=? and env=? and k=?", (a["app"], slot, rep)).fetchone()
            if old and t - old[3] <= D.REG["idempotency"]["keep_days"] * DAY:
                if old[0] != mark: raise D.ApiError("repeat_key_changed")
                if old[1] == "running": raise D.ApiError("repeat_running")
                st, out = json.loads(old[2]); return st, out, {**headers, "Idempotent-Replayed": "true"}      # the same answer again: nothing is done or counted twice
        if env == "live":
            if scope not in s.routes: raise D.ApiError("coming_soon")             # said before anything is counted
            wait = s.p.switches.door(D.APIS[scope.split(":")[0]]["family"], s._land(business), method != "GET", STAYS.get(scope, ""), t)
            if wait is not None: raise D.ApiError("maintenance", wait)            # a service switched off for work: refused before anything is counted or done
            s._use(a, t); headers.update(s.safe.left(a, t))
        if rep: s.db.execute("insert or replace into dv_repeat values(?,?,?,?,?,?,?)", (a["app"], slot, rep, mark, "running", None, t))
        s.db.execute("update dv_keys set last_used=? where key_id=?", (t, kid)); s.db.commit()
        try:
            if place: st, out = 200, s.places.answer(place, a, scope, method, path, body, kid, t, seen)
            elif env == "test": st, out = 200, {"test": True, "api": scope.split(":")[0], "path": path}
            else:
                s._payer, s.via = (a["own"] or a["owner"], t), door                # via: the AI agent that asks, so a service can say who wrote
                try: st, out = 200, s.routes[scope](business, method, path, body)
                finally: s.via = None
        except D.ApiError:
            if rep: s.db.execute("delete from dv_repeat where app=? and env=? and k=?", (a["app"], slot, rep))
            raise
        except (ValueError, PermissionError, KeyError) as e:                      # the service itself said no: its plain reason, and the same answer to a repeat
            st, out = (403 if isinstance(e, PermissionError) else 404 if isinstance(e, KeyError) else 422), {"error": {"code": "refused", "message": str(e.args[0]) if e.args else "refused", "fix": "Change the request and send it with a new Idempotency-Key."}}
        except Exception:                                                        # our fault: the repeat key is free again and nothing about the inside is shown
            if rep: s.db.execute("delete from dv_repeat where app=? and env=? and k=?", (a["app"], slot, rep))
            raise D.ApiError("our_side") from None
        if rep: s.db.execute("update dv_repeat set state='done', answer=? where app=? and env=? and k=?", (json.dumps([st, out]), a["app"], slot, rep))
        if env == "live":
            s.c.store.append(business, "server", "api.access", {"app_id": a["app"], "scope": scope})            # the business can always see who read what
        return st, out, headers

    # ---- what a developer sees
    def log(s, app, by, only_errors=False, now=None, limit=100):
        s._need(app, by, "read")
        q = "select request_id,env,business,scope,method,path,status,code,ms,at,place,record from dv_log where app=? and at>?" + (" and status>=400" if only_errors else "") + " order by at desc, rowid desc limit ?"
        rows = s.db.execute(q, (app, _now(now) - D.REG["logs"]["keep_days"] * DAY, limit)).fetchall()
        return [dict(zip(("request_id", "env", "business", "scope", "method", "path", "status", "code", "ms", "at", "place", "record"), r), fix=D.REG["errors"][r[7]][2] if r[7] in D.REG["errors"] else None) for r in rows]
    def health(s, app, by, now=None):
        """The last day: calls, errors by reason with their fix, and endpoints that fail. The most common problem comes first."""
        s._need(app, by, "read"); since = _now(now) - DAY
        n, bad = s.db.execute("select count(*), coalesce(sum(status>=400),0) from dv_log where app=? and at>?", (app, since)).fetchone()
        why = s.db.execute("select code,count(*) c from dv_log where app=? and at>? and status>=400 group by code order by c desc, code", (app, since)).fetchall()
        hooks = [r[0] for r in s.db.execute("select url from dv_hooks where app=? and (state='stopped' or failing_since is not null)", (app,))]
        ms = [r[0] for r in s.db.execute("select ms from dv_log where app=? and at>? order by ms", (app, since)).fetchall()]; at = lambda p: ms[max(0, -(-len(ms) * p // 100) - 1)] if ms else None
        return {"half_within_ms": at(50), "most_within_ms": at(95), "calls": n, "errors": bad, "why": [{"code": c, "times": k, "fix": (D.REG["errors"].get(c) or [0, "", "Read the message of the request."])[2]} for c, k in why], "failing_endpoints": hooks}
    def unusual(s, now=None):
        """Keys used far more than usual, or mostly refused, in the last day: told once a day to the developer and, for a live key, to the
        businesses it read. Never an accusation; nothing stops by itself."""
        t, U, out = _now(now), API_FIELDS["unusual"], []
        for app, kid, env, n, bad in s.db.execute("select app,key_id,env,count(*),sum(status>=400) from dv_log where at>? and at<=? and key_id is not null group by key_id", (t - DAY, t)).fetchall():
            old = s.db.execute("select count(*), min(at) from dv_log where key_id=? and at<=? and at>?", (kid, t - DAY, t - (U["days"] + 1) * DAY)).fetchone(); days = min(U["days"], int((t - DAY - old[1]) // DAY) + 1) if old[0] else 0
            why = "much_more" if days and n >= U["least"] and n * days >= U["times"] * old[0] else "mostly_refused" if n >= U["refused_least"] and bad * 100 > U["refused_percent"] * n else None
            if not why or not s._once(f"odd|{kid}|{_day(t)}"): continue
            out.append({"key_id": kid, "why": why, "calls": n, "refused": bad, "usual": old[0] // days if days else None}); a = s._app(app); s._tell(a, "dev_unusual_use", kid, {"why": why, "calls": n})
            if env == "live":
                for (b,) in s.db.execute("select distinct business from dv_log where key_id=? and at>? and status<400 and business is not null", (kid, t - DAY)).fetchall(): s.c.store.append(b, "server", "AlertSent", {"kind": "dev_unusual_use", "ref": app, "detail": {"app": a["name"], "why": why}, "by_automation": "lynkdev"})
        return out
    def record(s, app, by, business, api, id_, now=None):
        """One real record as this app may see it: what happened to it (from the business's own log, only what the app is allowed), what it
        belongs with, and this app's own requests and notices about it. Never what the record says: the app reads that through the API."""
        a = s._need(app, by, "read"); may = s.allowed(business, app); D.check_scopes([x for x in a["scopes"] if x.startswith(api + ":")])
        seen, near = [], {}
        for e in s.c.store.since(business):
            k = D.EVENTS.get(e["type"])
            if not k or D.full(k["api"], k["scope"]) not in may: continue
            ids = {f: v for f, v in e["payload"].items() if f.endswith("_id") and isinstance(v, str)}
            if id_ not in ids.values(): continue
            seen.append({"at": e["ts"], "event": e["type"], "id": e["id"]})
            for f, v in ids.items():
                if v != id_: near[v] = f
        since = _now(now) - D.REG["logs"]["keep_days"] * DAY
        asked = s.db.execute("select request_id,method,scope,status,at from dv_log where app=? and business=? and record=? and at>? order by at desc, rowid desc limit 50", (app, business, id_, since)).fetchall()
        told = s.db.execute("select n.send,n.type,n.seq,n.state,n.tries from dv_sends n join dv_hooks h on h.hook=n.hook where h.app=? and n.business=? and n.event in (%s) order by n.seq" % ",".join("?" * len(seen)), (app, business, *(x["id"] for x in seen))).fetchall() if seen else []
        if not seen and not asked: raise D.ApiError("not_found")
        return {"id": id_, "history": seen, "related": [{"field": f, "id": v} for v, f in sorted(near.items(), key=lambda x: (x[1], x[0]))],
                "requests": [dict(zip(("request_id", "method", "scope", "status", "at"), r)) for r in asked], "notices": [dict(zip(("send", "type", "sequence", "state", "tries"), r)) for r in told]}
    def usage(s, person, month):
        limit = s.p.billing.entitlement(person, "lynkdev").get("api_calls_per_day")
        return {"days": dict(s.db.execute("select day,n from dv_day where owner=? and day like ? order by day", (person, month + "%")).fetchall()), "per_day": limit, "extra_cents": s.extra_cents(person, month),
                "priced": {k: {"used": n, "above_plan": o, "cents": D.price_of(o, *UNITS[k], s._off(person))} for k, n, o in s.db.execute("select kind,sum(n),sum(case when included is null or n<=included then 0 else n-included end) from dv_units where owner=? and month=? group by kind order by kind", (person, month)).fetchall()}}

    # ---- webhooks
    def add_endpoint(s, app, by, env, url, events, now=None):
        a = s._need(app, by, "build"); W = D.REG["webhooks"]
        if env not in D.REG["environments"]: raise ValueError("test or live")
        cloud = D.destination(url)
        if cloud and env == "live" and not s.clouds.signed: raise ValueError("cloud_soon")
        bad = None if cloud else D.endpoint_problem(url) or D.endpoint_problem(url, s.web.addresses(D.urlsplit(url).hostname))
        if bad: raise ValueError(bad)
        if not events: raise ValueError("choose the events")
        for e in events:
            if e not in D.EVENTS: raise ValueError(f"{e} is not sent to apps")
            if D.full(D.EVENTS[e]["api"], D.EVENTS[e]["scope"]) not in a["scopes"]: raise D.ApiError("scope_missing")
        if s.db.execute("select count(*) from dv_hooks where app=? and state!='removed'", (app,)).fetchone()[0] >= W["per_app"]: raise ValueError(f"at most {W['per_app']} endpoints")
        hook, secret = "we_" + secrets.token_hex(8), "lkwh_" + secrets.token_urlsafe(32)
        ref = s._keep(secret)
        s.db.execute("insert into dv_hooks values(?,?,?,?,?,?,?,?,?,?)", (hook, app, env, url, json.dumps(sorted(set(events))), json.dumps([[ref, None]]), "on", 0, None, _now(now))); s.db.commit(); s.more.remember(app, by, now); s.watch.did(app, by, "hooks", "made", url, now)
        s._fact("dev.endpoint.made", now, app_id=app, hook=hook, events=sorted(set(events))); return {"hook": hook, "secret": secret}
    def _keep(s, secret):
        ref = uuid.uuid4().hex; s.db.execute("create table if not exists dv_vault(ref text primary key, sealed blob)")
        from core.secretbox import seal
        s.db.execute("insert into dv_vault values(?,?)", (ref, seal(secret))); return ref
    def _open(s, ref):
        from core.secretbox import unseal
        return unseal(s.db.execute("select sealed from dv_vault where ref=?", (ref,)).fetchone()[0])
    def _hook(s, hook):
        r = s.db.execute("select hook,app,env,url,events,secrets,state,seq,failing_since from dv_hooks where hook=?", (hook,)).fetchone()
        if not r: raise KeyError("no such endpoint")
        return dict(zip(("hook", "app", "env", "url", "events", "secrets", "state", "seq", "failing_since"), r), events=json.loads(r[4]), secrets=json.loads(r[5]))
    def roll_secret(s, hook, by, overlap_h=24, now=None):
        """Both secrets sign during the overlap, so no notice is lost while the server is changed."""
        h = s._hook(hook); s._need(h["app"], by, "keys"); t = _now(now)
        if overlap_h not in D.REG["webhooks"]["roll_overlap_hours"]: raise ValueError("choose one of the listed times")
        secret = "lkwh_" + secrets.token_urlsafe(32)
        keep = [[r, min(e or 9e15, t + overlap_h * 3600)] for r, e in h["secrets"] if e is None or e > t] if overlap_h else []
        s.db.execute("update dv_hooks set secrets=? where hook=?", (json.dumps([[s._keep(secret), None]] + keep[:1]), hook)); s.db.commit(); s.watch.did(h["app"], by, "hooks", "replaced", h["url"], now); return secret
    def remove_endpoint(s, hook, by, now=None):
        """Gone for good, with what still waited for it."""
        h = s._hook(hook); s._need(h["app"], by, "build"); s.db.execute("update dv_hooks set state='removed' where hook=?", (hook,))
        s.db.execute("update dv_sends set state='failed', last_code='endpoint_removed' where hook=? and state in ('queued','sent')", (hook,)); s.db.commit(); s._fact("dev.endpoint.removed", now, app_id=h["app"], hook=hook); s.more.remember(h["app"], by, now); s.watch.did(h["app"], by, "hooks", "deleted", h["url"], now)
    def set_events(s, hook, by, events, now=None):
        h = s._hook(hook); a = s._need(h["app"], by, "build")
        if not events or any(e not in D.EVENTS or D.full(D.EVENTS[e]["api"], D.EVENTS[e]["scope"]) not in a["scopes"] for e in events): raise ValueError("choose events the app has permission for")
        s.db.execute("update dv_hooks set events=? where hook=?", (json.dumps(sorted(set(events))), hook)); s.db.commit(); s.more.remember(h["app"], by, now); sorted(set(events)) != sorted(h["events"]) and s.watch.did(h["app"], by, "hooks", "changed", h["url"], now)
    def set_endpoint(s, hook, by, on, now=None):
        h = s._hook(hook); s._need(h["app"], by, "build")
        s.db.execute("update dv_hooks set state=?, failing_since=null where hook=?", ("on" if on else "off", hook)); s.db.commit(); s.more.remember(h["app"], by, now); s.watch.did(h["app"], by, "hooks", "on" if on else "off", h["url"], now)

    def follow(s, business, now=None):
        """Reads the business's new events once and puts a notice in line for every endpoint that may have it. The order is the log's own."""
        r = s.db.execute("select seq from dv_seen where business=?", (business,)).fetchone(); t, n = _now(now), 0
        if not r: return 0
        hooks = [s._hook(x[0]) for x in s.db.execute("select distinct h.hook from dv_hooks h join dv_allowed a on a.app=h.app where a.business=? and h.state in ('on','stopped') and h.env='live'", (business,)).fetchall()]
        last, may = r[0], {}; ruled = [x for (x,) in s.db.execute("select distinct r.app from dv_rule_yes y join dv_rules r on r.rule=y.rule where y.business=? and r.state='on'", (business,)).fetchall()]
        for e in s.c.store.since(business, r[0]):
            last = e["seq"]; k = D.EVENTS.get(e["type"])
            if not k: continue
            for app in ruled:
                if app not in may: may[app] = s.allowed(business, app) if s._app(app)["state"] == "on" else set()
                if D.full(k["api"], k["scope"]) in may[app]: s.rules.heard(app, business, e, t, True)
            for h in hooks:
                if e["type"] not in h["events"]: continue
                if h["app"] not in may: may[h["app"]] = s.allowed(business, h["app"]) if s._app(h["app"])["state"] == "on" else set()
                if D.full(k["api"], k["scope"]) not in may[h["app"]]: continue
                n += s._line_up(h, business, e, t)
        s.db.execute("update dv_seen set seq=? where business=?", (last, business)); s.db.commit(); return n
    def _line_up(s, h, business, e, t):
        if s.db.execute("select 1 from dv_sends where hook=? and event=?", (h["hook"], e["id"])).fetchone(): return 0
        h["seq"] += 1; body = json.dumps(D.notice(e, business, h["seq"], h["env"] == "live"), separators=(",", ":"))
        s.db.execute("insert into dv_sends values(?,?,?,?,?,?,?,?,?,?,?,?,?)", ("wh_" + uuid.uuid4().hex, h["hook"], business, e["id"], e["type"], body, h["seq"], *(("queued", 0, t, t, None) if h["state"] == "on" else ("failed", 0, t, None, "endpoint_stopped")), t))
        s.db.execute("update dv_hooks set seq=? where hook=?", (h["seq"], h["hook"])); return 1
    def send_test(s, hook, by, type_, now=None):
        """A made-up notice of one kind, signed like a real one, so a server is tried before any business is joined."""
        h = s._hook(hook); s._need(h["app"], by, "build")
        if type_ not in D.EVENTS: raise ValueError(f"{type_} is not sent to apps")
        t = _now(now); made = {"id": uuid.uuid4().hex, "type": type_, "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t)), "payload": {D.EVENTS[type_]["record"]: "sample"}}
        body = json.dumps({**D.notice(made, "sample", 0, False), "test": True}, separators=(",", ":"))
        return s._post(h, made["id"], body, t)
    def _post(s, h, send, body, t):
        marks, cloud = [s._open(r) for r, e in h["secrets"] if e is None or e > t], D.destination(h["url"])
        if cloud:                                                                # the cloud's own answer counts, like a web server's 200
            try: got = s.clouds.put(cloud, h["url"], {"id": send, "order": h["hook"], "signature": D.signature_header(marks, t, body), "body": body})
            except Exception: return "no_answer"
            return 200 if got == "taken" else got
        bad = D.endpoint_problem(h["url"], s.web.addresses(D.urlsplit(h["url"]).hostname))      # looked up again at every send
        if bad: return bad
        try: got = s.web.post(h["url"], {"Content-Type": "application/json", "LynkOmni-Delivery": send, "LynkOmni-Signature": D.signature_header(marks, t, body)}, body, D.REG["webhooks"]["timeout_s"])
        except Exception: return "no_answer"
        return got
    def deliver(s, now=None, most=200):
        """Sends what is due, each endpoint's in order of their numbers and at most `most` for each at a time, so a slow or failing endpoint
        never holds up another. A notice that failed waits for its own next turn; the later ones go on, and the number tells the app the order."""
        t, done, failed = _now(now), 0, 0
        due = [(h, *n) for (h,) in s.db.execute("select distinct hook from dv_sends where state in ('queued','sent') and next_at<=?", (t,)).fetchall()
               for n in s.db.execute("select send,business,body,tries,first_at,seq from dv_sends where hook=? and state in ('queued','sent') and next_at<=? order by seq limit ?", (h, t, most)).fetchall()]
        held = set()
        for hook, send, business, body, tries, first, seq in due:
            h = s._hook(hook)
            if h["state"] != "on" or s._app(h["app"])["state"] != "on" or hook in held: continue
            if s._waits(json.loads(body)["type"], business, t): continue             # its service is switched off for work: it waits, and no try is counted
            began = time.perf_counter(); got = s._post(h, send, body, t); type(got) is int and s.db.execute("insert into dv_try_ms values(?,?,?)", (send, t, int((time.perf_counter() - began) * 1000))); s.db.execute("insert into dv_tries values(?,?,?)", (send, t, str(got))); ok = type(got) is int and 200 <= got < 300
            if ok:
                done += 1; s.db.execute("update dv_sends set state='confirmed', tries=tries+1, last_code=?, at=? where send=?", (str(got), t, send))
                s.db.execute("update dv_hooks set failing_since=null where hook=?", (hook,)); continue
            failed += 1; held.add(hook)                                          # the rest of this endpoint's line waits for its next turn
            nxt = D.next_try(first, tries + 1)
            s.db.execute("update dv_sends set state=?, tries=tries+1, last_code=?, next_at=?, at=? where send=?", ("sent" if nxt else "failed", str(got), max(nxt, t + 1) if nxt else None, t, send))
            since = h["failing_since"] or t
            s.db.execute("update dv_hooks set failing_since=? where hook=?", (since, hook))
            if t - since >= D.REG["webhooks"]["give_up_hours"] * 3600:
                s.db.execute("update dv_hooks set state='stopped' where hook=?", (hook,))
                s.db.execute("update dv_sends set state='failed', last_code=coalesce(last_code,'endpoint_stopped') where hook=? and state in ('queued','sent')", (hook,)); s._fact("dev.endpoint.stopped", now, app_id=h["app"], hook=hook)
                s._tell(s._app(h["app"]), "dev_endpoint_stopped", hook, {"last": str(got)})
        s.db.commit(); s.watch.send(t); return {"confirmed": done, "failed": failed}
    def _waits(s, type_, business, t):
        e = D.EVENTS.get(type_); return bool(e) and s.p.switches.door(D.APIS[e["api"]]["family"], s._land(business), False, now=t) is not None
    def sends(s, hook, by, state=None):
        s._need(s._hook(hook)["app"], by, "read")
        return [dict(zip(("send", "event", "type", "sequence", "state", "tries", "last_code", "next_at"), r)) for r in s.db.execute(
            "select send,event,type,seq,state,tries,last_code,next_at from dv_sends where hook=?" + (" and state=?" if state else "") + " order by seq", (hook, state) if state else (hook,))]
    def resend(s, hook, by, sends=None, now=None):
        """Failed notices again, one or all of them, with why each failed before. Only within the listed days and while still allowed."""
        h = s._hook(hook); s._need(h["app"], by, "build"); t, out = _now(now), []
        if h["state"] != "on": raise ValueError("switch the endpoint on first")
        for r in s.db.execute("select send,type,business,last_code,first_at from dv_sends where hook=? and state='failed' order by seq", (hook,)).fetchall():
            if sends is not None and r[0] not in sends: continue
            e = D.EVENTS[r[1]]
            if t - r[4] > D.REG["webhooks"]["resend_days"] * DAY or D.full(e["api"], e["scope"]) not in (s.allowed(r[2], h["app"]) if h["env"] == "live" else s._app(h["app"])["scopes"]): continue
            s.db.execute("update dv_sends set state='queued', tries=0, first_at=?, next_at=? where send=?", (t, t, r[0])); out.append({"send": r[0], "failed_before": r[3]})
        s.db.commit()
        return s.p.flow.user_action(s._app(h["app"])["owner"], "resend", {"hook": hook, "again": out}, now=now) and out if out else out

    # ---- the clock
    def _tell(s, a, kind, ref, detail):
        s.c.store.append(a["owner"], "server", "AlertSent", {"kind": kind, "ref": ref, "detail": {"app": a["name"], **detail}, "by_automation": "lynkdev"})
    def tidy(s, now=None):
        t = _now(now)
        s.db.execute("delete from dv_log where at<?", (t - D.REG["logs"]["keep_days"] * DAY,)); s.db.execute("delete from dv_repeat where at<?", (t - D.REG["idempotency"]["keep_days"] * DAY,))
        s.db.execute("delete from dv_sends where state in ('confirmed','failed') and first_at<?", (t - D.REG["webhooks"]["resend_days"] * DAY,)); s.db.execute("delete from dv_tries where send not in (select send from dv_sends)"); s.desk.tidy(t); s.more.tidy(t); s.watch.tidy(t); s.places.tidy(t); s.batches.tidy(t); s.rules.tidy(t); s.db.commit()


def register(flow, p):
    d = p.developers

    def webhooks(f, person, pl, now):
        return {"hook": pl.get("hook"), "sent": pl.get("confirmed", 0), "why": "apps this business approved were told of its new records"} if pl.get("confirmed") else None

    def app_automations(f, business, pl, now):
        return {"automations": pl["rule_day"], "why": "apps did what this business allowed them to do by themselves"} if pl.get("rule_day") else None

    def webhook_resend(f, person, pl, now):
        return {"hook": pl["hook"], "again": len(pl["again"]), "failed_before": sorted({x["failed_before"] for x in pl["again"]}), "why": "the developer asked for the failed notices again"}

    def key_rotation_reminder(f, person, pl, now):
        out, K = [], D.REG["keys"]
        for kid, app, ends, at, used in d.db.execute("select k.key_id,k.app,k.ends,k.at,k.last_used from dv_keys k join dv_apps a on a.app=k.app where a.owner=? and k.stopped is null and k.ends>? order by k.at", (person, now)).fetchall():
            left = int((ends - now) // DAY); line = min((x for x in K["remind_days"] if left <= x), default=None)
            if line is not None and d._once(f"end|{kid}|{line}"): d._tell(d._app(app), "dev_key_ends", kid, {"days": left}); out.append(kid)
            elif now - (used or at) >= K["unused_days"] * DAY and d._once(f"idle|{kid}"): d._tell(d._app(app), "dev_key_unused", kid, {"days": int((now - (used or at)) // DAY)}); out.append(kid)
        return {"keys": out, "why": "a key ends soon or has not been used for a long time"} if out else None

    def usage_alert(f, person, pl, now):
        limit, day, out = p.billing.entitlement(person, "lynkdev").get("api_calls_per_day"), _day(now), []
        if not limit: return None
        n = (d.db.execute("select n from dv_day where owner=? and day=?", (person, day)).fetchone() or (0,))[0]
        for x in D.crossed(0, n, limit):
            if d._once(f"use|{person}|{day}|{x}"): out.append(x)
        if not out: return None
        d.c.store.append(person, "server", "AlertSent", {"kind": "dev_usage", "ref": day, "detail": {"percent": max(out), "calls": n, "per_day": limit}, "by_automation": "usage-alert"})
        return {"percent": max(out), "why": "today's calls reached a part of the plan the developer is told about"}

    def api_end_of_life(f, person, pl, now):
        out, today = [], _date(now)
        for app, ver in d.db.execute("select app,version from dv_apps where owner=? and state='on'", (person,)).fetchall():
            v = D.version_state(ver, today)
            if v["state"] != "ending": continue
            left = (dt.date.fromisoformat(v["ends_on"]) - today).days; line = min((x for x in D.REG["versions"]["tell_days"] if left <= x), default=None)
            if line is not None and d._once(f"eol|{app}|{ver}|{line}"): d._tell(d._app(app), "api_end_of_life", ver, {"days": left, "ends_on": v["ends_on"]}); out.append(app)
        return {"apps": out, "why": "an app uses a version that ends"} if out else None

    for k, fn in {"webhooks": webhooks, "app-automations": app_automations, "webhook-resend": webhook_resend, "key-rotation-reminder": key_rotation_reminder, "usage-alert": usage_alert, "api-end-of-life": api_end_of_life}.items(): flow.handle(k, fn)

    def watch(kind, subjects, now):
        """Every minute: new events are read once and due notices go out. The run is recorded once a day, so the history stays readable."""
        out = []
        if kind == "daily":                                                      # one line a day in each business's history, however busy the day was
            for m in subjects:
                y = d.rules.day_of(m, int(now // DAY) - 1)
                if y: out += flow.on_event(m, {"id": f"dv:rules:{int(now // DAY) - 1}", "type": "any_subscribed", "payload": {"rule_day": y}}, now=now)
            d.tidy(now)
        if kind == "hourly": d.hub.tick(now); d.unusual(now)
        if kind != "minutely": return out
        for m in subjects: d.follow(m, now)
        got = d.deliver(now); d.batches.run(now); d.rules.run(now)
        if got["confirmed"]: out += flow.on_event("lynkdev", {"id": f"dv:sent:{int(now // DAY)}", "type": "any_subscribed", "payload": got}, now=now)
        return out
    flow.on_tick.append(watch)
