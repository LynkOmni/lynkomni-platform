"""LynkQuery in the cloud (owner, 25 December 2026; rules: catalog/query.v1.json, engines ts/src/query*.ts): the only part that goes out to
the web, what waits between two visits, the day's watch, and the automations.

One pace for each website, however many customers ask about it. A visit goes only to a public address on the ordinary web ports, every step
of a redirect is checked again, a page is read up to the register's size, and the crawler always says who it is. A search engine's own
pages are never read. A customer's Google connection is only a reference in the secret store, given by the owner for a website proven to be
theirs. No record here carries a visitor, a contact or a key."""
import calendar
import hashlib
import http.client
import json
import os
import re
import secrets
import socket
import ssl
import threading
import time
import unicodedata
import urllib.parse
import warnings
import zlib

from providers.ways import public_address

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "query.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
ROBOT = REG["robot"]
LISTS = frozenset(REG["logs"]["lists"].values())      # the robots' owners publish these files for everyone
AGENT = f"Mozilla/5.0 (compatible; {ROBOT['name']}/1.0; +https://lynkomni.com/robot)"
COUNTER = REG["counter"]
with open(os.path.join(ROOT, "contract", "time-zone-countries.v1.json"), encoding="utf-8") as _f: ZONES = {z: c for c, l in json.load(_f)["countries"].items() for z in l}
with open(os.path.join(ROOT, "contract", "countries.v1.json"), encoding="utf-8") as _f: LANDS = set(json.load(_f)["countries"])          # the two-letter codes of the countries
HOPS = 5
DAY = 86400


def _now(now): return int(time.time() if now is None else now)


def search_engine(url):
    """A search engine's own front and result pages."""
    u = urllib.parse.urlsplit(url)
    parts = (u.hostname or "").split(".")
    path = u.path or "/"
    return any(p in ROBOT["never_labels"] for p in parts[:-1]) and (path == "/" or any(path == p or path.startswith(p if p.endswith("/") else p + "/") for p in ROBOT["never_paths"]))


def robots(text, robot=ROBOT["name"]):
    """The robots file's rules for one robot: its own group when it is named, else everyone's (the same as ts/src/queryweb.ts)."""
    groups, delays, names, reading = {}, {}, [], False
    for raw in text[:ROBOT["robots_max_bytes"]].replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        key, colon, val = raw.split("#")[0].strip().partition(":")
        key, val = key.strip().lower(), val.strip()
        if not colon or not key: continue
        if key == "user-agent":
            if reading: names, reading = [], False
            names.append(val.lower()); groups.setdefault(val.lower(), [])
        elif names and key in ("allow", "disallow"):
            reading = True
            if val:
                for n in names: groups[n].append((key == "allow", val))
        elif names and key == "crawl-delay":
            reading = True
            m = re.fullmatch(r"(\d{1,6})(?:\.(\d+))?", val)
            if m:
                for n in names: delays[n] = int(m[1]) + (1 if (m[2] or "").strip("0") else 0)
    who = max((n for n in groups if n and n != "*" and robot.lower().startswith(n)), key=len, default="*")
    return {"rules": groups.get(who, []), "delay_s": delays.get(who, 0)}


def _fits(rule, path):
    end = rule.endswith("$")
    bits = (rule[:-1] if end else rule).split("*")
    if not path.startswith(bits[0]): return False
    at = len(bits[0])
    for i, b in enumerate(bits[1:], 1):
        if end and i == len(bits) - 1: return len(path) - len(b) >= at and path.endswith(b)
        f = path.find(b, at)
        if f < 0: return False
        at = f + len(b)
    return not end or at == len(path)


def allowed(r, url):
    """The longest rule that fits decides; when two are equal, open wins."""
    u = urllib.parse.urlsplit(url)
    path = (u.path or "/") + (f"?{u.query}" if u.query else "")
    if path == "/robots.txt": return True
    hit = max(((len(p), a) for a, p in r["rules"] if _fits(p, path)), default=None)
    return hit is None or hit[1]


def _small(body):
    """What a visitor's browser sent: a small set of plain values, or None."""
    if len(body or b"") > 2048: return None
    try:
        b = json.loads(body)
    except (ValueError, UnicodeDecodeError, RecursionError):
        return None
    return b if isinstance(b, dict) else None


def clean_page(path):
    """The same as qePage in ts/src/queryembed.ts: no question part, and no part that could name a person or hold a key."""
    p = urllib.parse.unquote(re.split(r"[?#]", path)[0])
    p = "".join(c for c in p if unicodedata.category(c)[0] != "C")
    out = ["*" if re.search(r"@|\d{6,}", re.sub(r"[\s().+-]", "", x)) or (len(x) >= 20 and re.search(r"\d", x) and not re.search(r"[-_ ]", x)) or re.fullmatch(r"[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}", x) else x for x in p.split("/") if x]
    return ("/" + "/".join(out))[:COUNTER["page_max"]]


def clean_word(typed):
    """The same as qeTyped in ts/src/queryembed.ts. None: it is not counted."""
    if not isinstance(typed, str): return None
    w = " ".join(unicodedata.normalize("NFKC", typed).lower().split())
    if not any(c.isalnum() for c in w) or re.search(r"@|\d{6,}", re.sub(r"[\s().+-]", "", w)) or len(w) > REG["keywords"]["max_letters"] or len(w.split(" ")) > REG["keywords"]["max_words"] or any(unicodedata.category(c) == "Cc" for c in w): return None
    return w


def clean_name(typed):
    """The same as qeName in ts/src/queryembed.ts: the name a shared link carries. None: it is not counted."""
    if not isinstance(typed, str): return None
    w = " ".join(unicodedata.normalize("NFKC", typed).lower().replace("_", " ").split())
    bare = re.sub(r"[\s().+-]", "", re.sub(r"(19|20)\d\d([-. ]?\d\d){0,2}", "", w, flags=re.A))
    if not any(c.isalnum() for c in w) or re.search(r"@|\d{6,}", bare) or any(unicodedata.category(c) == "Cc" for c in w) or len(w) > REG["shared_links"]["name_max"] or any(len(x) >= 20 and re.search(r"\d", x) for x in re.split("[ -]", w)): return None
    return w


def _unpack(body, how, most):
    """Unpacked up to the size limit, so a small file cannot grow without end."""
    if how in ("gzip", "x-gzip", "deflate"):
        d = zlib.decompressobj(47 if how != "deflate" else 15)
        try:
            return d.decompress(body, most)
        except zlib.error:
            return b""
    return body[:most]


def _cut(wire):
    try: wire.shutdown(socket.SHUT_RDWR)
    except OSError: pass


def fetch(url, most=None, resolve=socket.getaddrinfo, connect=socket.create_connection, timeout=20, clock=time.monotonic, whole=60, how="GET", sign=None, lang=None):
    """One polite visit. Returns the last answer with every step it took; status 0 is no answer. Raises PermissionError for an address we never visit.
    sign: a login that travels only to its own website and folder (services/query_gate.py), asked again at every step."""
    most, hops, start = most or ROBOT["page_max_bytes"], [], clock()
    for _ in range(HOPS + 1):
        try:
            u = urllib.parse.urlsplit(url)
            port = u.port or (443 if u.scheme == "https" else 80)
        except ValueError:
            raise PermissionError("not an address we visit") from None
        if u.scheme not in ("http", "https") or not u.hostname or u.username or u.password or port not in (80, 443) or len(url) > ROBOT["address_max"] or (search_engine(url) and url not in LISTS):
            raise PermissionError("not an address we visit")
        try:
            sock = connect((public_address(u.hostname, port, resolve), port), timeout)
        except PermissionError:
            raise
        except (OSError, ValueError):
            return {"address": url, "status": 0, "hops": hops, "headers": {}, "body": b"", "ms": int((clock() - start) * 1000), "loop": False}
        # one hand on the wire: a website that sends a letter now and then, or never finishes its greeting, is let go when its time is over
        late, wire = threading.Event(), sock.dup(); over = threading.Timer(max(0.01, start + whole - clock()), lambda: (late.set(), _cut(wire))); over.daemon = True; over.start()
        try:
            if u.scheme == "https":
                tls = ssl.create_default_context()
                tls.minimum_version = ssl.TLSVersion.TLSv1_2
                sock = tls.wrap_socket(sock, server_hostname=u.hostname)
            c = http.client.HTTPConnection(u.hostname, port, timeout=timeout)
            c.sock = sock
            c.request(how, urllib.parse.quote(u.path or "/", safe="/%:@!$&'()*+,;=~-._") + (f"?{urllib.parse.quote(u.query, safe=chr(37) + '=&/?:@!$()*+,;~-._')}" if u.query else ""), headers={"User-Agent": AGENT, "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5", "Accept-Encoding": "gzip", **({"Accept-Language": lang} if lang else {}), **(({"Authorization": sign[2]} if isinstance(sign[2], str) else dict(sign[2])) if sign and _signs(url, *sign[:2]) else {})})
            r = c.getresponse()
            head = {}
            for k, v in r.getheaders(): k = k.lower(); head[k] = f"{head[k]}\n{v}" if k == "set-cookie" and k in head else v    # a page may set several cookies; each has its own line
            body = b"" if r.status in (301, 302, 303, 307, 308) else _unpack(r.read(most), head.get("content-encoding", "").lower(), most)
            if late.is_set(): raise TimeoutError("took too long")
        except (OSError, http.client.HTTPException, ValueError):
            return {"address": url, "status": 0, "hops": hops, "headers": {}, "body": b"", "ms": int((clock() - start) * 1000), "loop": False}
        finally:
            over.cancel(); wire.close(); sock.close()
        if r.status in (301, 302, 303, 307, 308) and head.get("location"):
            try: to = urllib.parse.urldefrag(urllib.parse.urljoin(url, head["location"]))[0]
            except ValueError: return {"address": url, "status": 0, "hops": [*hops, {"from": url, "status": r.status}], "headers": {}, "body": b"", "ms": int((clock() - start) * 1000), "loop": False}   # sent on to nowhere
            hops.append({"from": url, "status": r.status})
            if any(h["from"] == to for h in hops) or len(hops) > HOPS:
                return {"address": url, "status": r.status, "hops": hops, "headers": head, "body": b"", "ms": int((clock() - start) * 1000), "loop": True}
            url = to
            continue
        return {"address": url, "status": r.status, "hops": hops, "headers": head, "body": body, "ms": int((clock() - start) * 1000), "loop": False}



def _signs(url, host, folder):
    from services.query_gate import goes
    return goes(url, host, folder)


def look(url, visit=fetch, **more):
    """Is it there, and how big is it? Only the head is asked for; a server that does not answer that is asked for the first letter."""
    a = visit(url, how="HEAD", **more)
    return a if 200 <= a["status"] < 300 or a["status"] in (404, 410) else visit(url, most=1, **more)



def door(host, now, resolve=socket.getaddrinfo, connect=socket.create_connection, port=443, trust=None):
    """How safe a website's own door is: days until its certificate ends (0 when it ended) and whether it still lets in the old TLS 1.0 and 1.1. What could not be learned is left out."""
    out = {}
    def shake(c):
        with connect((public_address(host, port, resolve), port), 10) as raw, c.wrap_socket(raw, server_hostname=host) as w: return w.getpeercert()
    try: out["cert_days"] = max(0, int(ssl.cert_time_to_seconds(shake(ssl.create_default_context(cafile=trust))["notAfter"]) - now) // DAY)
    except ssl.SSLCertVerificationError as e:
        if e.verify_code == 10: out["cert_days"] = 0          # it has ended
    except (OSError, ValueError, KeyError): pass
    try:
        c = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT); c.check_hostname, c.verify_mode = False, ssl.CERT_NONE; c.set_ciphers("ALL:@SECLEVEL=0")
        with warnings.catch_warnings(): warnings.simplefilter("ignore"); c.minimum_version, c.maximum_version = ssl.TLSVersion.TLSv1, ssl.TLSVersion.TLSv1_1
    except (ValueError, ssl.SSLError): return out             # this computer no longer speaks it, so it cannot ask
    try: shake(c); out["old_tls"] = True
    except ssl.SSLError as e:
        if "NO_PROTOCOLS" not in str(e).upper().replace(" ", "_"): out["old_tls"] = False
    except (OSError, ValueError): out.update({"old_tls": False} if "cert_days" in out else {})
    return out


def span(key):
    """First and last day of a month (2026-12), or of the week that ends on a day (2026-12-27)."""
    import datetime as dt
    if len(key) == 10: d = dt.date.fromisoformat(key); return (d - dt.timedelta(days=6)).isoformat(), key
    d = dt.date.fromisoformat(key + "-01"); return d.isoformat(), ((d + dt.timedelta(days=32)).replace(day=1) - dt.timedelta(days=1)).isoformat()


class QueryCloud:
    """Websites, whose turn it is, and what waits. visit: how a page is fetched (tests hand in their own)."""

    def __init__(s, platform, visit=fetch):
        s.p, s.db, s.visit, s.maybe, s.far = platform, platform.c.store.db, visit, {}, {}; s.own_host = None          # own_host(owner): the business's own web address, once its pages answer there (M sets it with the route)
        s.peek = look if visit is fetch else visit; s.wire = door if visit is fetch else None
        s.db.executescript("""
        create table if not exists qy_site(owner text, site text, front text, client text, proven integer, google_ref text, ill text, primary key(owner, site));
        create table if not exists qy_once(owner text, site text, kind text, about text, at integer, primary key(owner, site, kind, about));
        create table if not exists qy_proof(owner text, site text, part text, day text, answer text, low integer, high integer, pages integer, primary key(owner, site, part));
        create table if not exists qy_prove(owner text, site text, at integer, state text, primary key(owner, site));
        create table if not exists qy_pace(site text primary key, next_at integer, pace_ms integer);
        create table if not exists qy_robots(origin text primary key, rules text, read_at integer, open integer);
        create table if not exists qy_wait(id integer primary key, owner text, site text, address text, why text, tries integer, due integer, unique(owner, address));
        create table if not exists qy_page(owner text, site text, address text, seen_at integer, answer text, primary key(owner, address));
        create table if not exists qy_reported(owner text, month text, n integer, primary key(owner, month));
        create table if not exists qy_used(owner text, month text, pages integer, primary key(owner, month));
        create table if not exists qy_visit(owner text, site text, day text, page text, source text, device text, views integer, visits integer, primary key(owner, site, day, page, source, device));
        create table if not exists qy_camp(owner text, site text, day text, link text, n integer, primary key(owner, site, day, link));
        create table if not exists qy_land(owner text, site text, day text, kind text, value text, n integer, primary key(owner, site, day, kind, value));
        create table if not exists qy_done(owner text, site text, day text, page text, kind text, n integer, primary key(owner, site, day, page, kind));
        create table if not exists qy_find(owner text, site text, day text, word text, found integer, n integer, primary key(owner, site, day, word, found));
        create table if not exists qy_elsewhere(owner text, site text, host text, day text, n integer, primary key(owner, site, host, day)) without rowid;
        create table if not exists qy_minute(site_key text primary key, minute integer, n integer);
        create table if not exists qy_key(site_key text primary key, owner text, site text, on_since integer);
        create table if not exists qy_was(owner text, site text, address text, day text, words text, primary key(owner, address)) without rowid;
        create table if not exists qy_list(owner text, address text, site text, title text, heads text, words text, read_at integer, primary key(owner, address));
        create table if not exists qy_draft(id integer primary key, owner text, kind text, about text, made integer, state text, by_who text);""")
        from services.query_keep import QueryKeep
        s.keep = QueryKeep(s)
        from services.query_check import QueryCheck
        s.check = QueryCheck(s)
        from services.query_desk import QueryDesk
        s.desk = QueryDesk(s)
        from services.query_ask import QueryAsk
        s.asks = QueryAsk(s)
        from services.query_rivals import QueryRivals
        s.rivals = QueryRivals(s)
        from services.query_start import QueryStart
        s.begin = QueryStart(s)
        from services.query_see import QuerySee
        s.see = QuerySee(s)
        from services.query_write import QueryWrite
        s.write = QueryWrite(s)
        from services.query_logs import QueryLogs
        s.logs = QueryLogs(s)
        from services.query_site import QuerySite
        s.site = QuerySite(s)
        s.let_go = lambda ref: None                     # the secret store forgets a key nobody needs any more: set by the platform
        s.paid = None                                   # LynkAds: (owner, website) -> [{word, spend}], whole minor units of the last 28 days
        from services.query_near import QueryNear
        s.near = QueryNear(s)                           # its places: query_near.MapDoor(platform.map_cloud)
        from services.query_market import QueryMarket
        s.shop = QueryMarket(s)                         # its shop: query_market.MarketDoor(platform.market)
        from services.query_google import QueryGoogle
        s.google = QueryGoogle(s)
        from services.query_leave import QueryLeave
        s.leave = QueryLeave(s)
        from services.query_gate import QueryGate
        s.gate = QueryGate(s)
        from services.query_guests import QueryGuests
        s.guests = QueryGuests(s)
        from services.query_show import QueryShow
        s.show = QueryShow(s)
        from services.query_share import QueryShare
        s.share = QueryShare(s)
        from services.query_alike import QueryAlike
        s.alike = QueryAlike(s)
        from services.query_harm import QueryHarm
        s.harm = QueryHarm(s)
        from services.query_door import QueryDoor
        s.door = QueryDoor(s)
        from services.query_rest import QueryRest
        s.rest = QueryRest(s)                           # its switch: set by services/query_join.py

    # ---- websites
    def tier(s, owner):
        b = getattr(s.p, "billing", None)
        return (b.tier(owner, "lynkquery") if b else None) or "free"

    def add_site(s, owner, front, client=None, commit=True):
        u = urllib.parse.urlsplit(front)
        host = (u.hostname or "").lower()
        if u.scheme not in ("http", "https") or "." not in host or search_engine(f"https://{host}/"): raise ValueError("bad_address")
        site = host.removeprefix("www.")
        if s.db.execute("select 1 from qy_site where owner=? and site=?", (owner, site)).fetchone(): return site
        if s.db.execute("select count(*) from qy_site where owner=?", (owner,)).fetchone()[0] >= REG["plans"][s.tier(owner)]["sites"]: raise ValueError("plan_limit")
        s.db.execute("insert into qy_site values(?,?,?,?,0,null,null)", (owner, site, f"{u.scheme}://{host}/", client))
        if commit: s.db.commit()
        return site

    @staticmethod
    def host_of(address):
        """The website an address belongs to, or None when it is no web address."""
        try: u = urllib.parse.urlsplit(address)
        except ValueError: return None
        return (u.hostname or "").lower().removeprefix("www.") if u.scheme in ("http", "https") else None

    def must_reach(s, owner, site):
        """Refuses with the true reason: the owner lets the website rest, or the plan does not reach it."""
        if site in s.leave.resting(owner): raise ValueError("rests")
        if site not in s.within(owner): raise ValueError("plan_limit")

    def within(s, owner):
        """The websites the plan reaches, the ones added first, without those that rest. The others wait, and nothing of them is deleted."""
        return sorted(r[0] for r in s.db.execute("select site from qy_site where owner=? order by rowid limit ?", (owner, REG["plans"][s.tier(owner)]["sites"])) if r[0] not in s.leave.resting(owner))

    def sites(s, owner): return [r[0] for r in s.db.execute("select site from qy_site where owner=? order by site", (owner,))]

    def prove(s, owner, site):
        """The business's own line must be on the front page now; nobody proves a website by saying so."""
        front = s._site(owner, site)["front"]; ok = s.mark(owner, site).encode() in s.visit(front)["body"]
        if ok: s.db.execute("update qy_site set proven=1 where owner=? and site=?", (owner, site)); s.db.commit()
        return ok

    @staticmethod
    def mark(owner, site):
        """The line that proves a website: a word of its own for each business and website. It is no secret, it stands on the page."""
        return "lynkquery-" + hashlib.sha256(f"{owner}\n{site}".encode()).hexdigest()[:24]

    def proof(s, owner, site):
        r = s.db.execute("select state from qy_prove where owner=? and site=?", (owner, site)).fetchone(); return "proven" if s._site(owner, site)["proven"] else r[0] if r else "not_asked"

    def looked(s, owner, site, address, body):
        """The front page was read, for whatever reason, while the business waits to hear whether its line is there."""
        if not s.db.execute("select 1 from qy_prove where owner=? and site=? and state='waiting'", (owner, site)).fetchone() or address != s._site(owner, site)["front"]: return
        ok = s.mark(owner, site).encode() in body
        s.db.execute("update qy_prove set state=? where owner=? and site=?", ("found" if ok else "not_found", owner, site))
        if ok: s.db.execute("update qy_site set proven=1 where owner=? and site=?", (owner, site))

    def connect_google(s, owner, site, role, consent, secret_ref):
        s.check_google(owner, site, role, consent, secret_ref)
        old = s._site(owner, site)["google_ref"]
        if old and old != secret_ref: s.let_go(old)
        s.db.execute("update qy_site set google_ref=? where owner=? and site=?", (secret_ref, owner, site)); s.db.commit()

    def check_google(s, owner, site, role, consent, secret_ref):
        if role != "owner": raise PermissionError("only the owner connects")
        if not consent: raise PermissionError("no_consent")
        if not s._site(owner, site)["proven"]: raise PermissionError("not_yours")
        if not str(secret_ref).startswith("secret://"): raise ValueError("a key is only a reference to the secret store")

    def end_google(s, owner, site, role):
        if role != "owner": raise PermissionError("only the owner ends it")
        s._end_google(owner, site); s.db.commit()

    def _end_google(s, owner, site):
        """What came through the connection goes with it, and the secret store forgets the key."""
        ref = s._site(owner, site)["google_ref"]; s.db.execute("update qy_site set google_ref=null where owner=? and site=?", (owner, site)); s.keep.end_google(owner, site); s.desk.end_google(owner, site); s.google.end(owner, site)
        if ref: s.let_go(ref)

    def _site(s, owner, site):
        r = s.db.execute("select front, client, proven, google_ref, ill from qy_site where owner=? and site=?", (owner, site)).fetchone()
        if not r: raise LookupError("not_found")
        return dict(zip(("front", "client", "proven", "google_ref", "ill"), r))

    # ---- pages of the plan
    def left(s, owner, now=None):
        m = time.strftime("%Y-%m", time.gmtime(_now(now)))
        r = s.db.execute("select pages from qy_used where owner=? and month=?", (owner, m)).fetchone()
        return max(0, REG["plans"][s.tier(owner)]["pages"] - (r[0] if r else 0))

    def reported(s, owner, now=None): return (s.db.execute("select n from qy_reported where owner=? and month=?", (owner, time.strftime("%Y-%m", time.gmtime(_now(now))))).fetchone() or (0,))[0]

    def room_for_report(s, owner, now=None):
        """What counts as a research report stands in catalog/query.v1.json counting. Asked before the work, counted once it is done."""
        if s.reported(owner, now) >= REG["plans"][s.tier(owner)]["reports"]: raise ValueError("plan_limit")

    def _report(s, owner, now): s.db.execute("insert into qy_reported values(?,?,1) on conflict(owner, month) do update set n=n+1", (owner, time.strftime("%Y-%m", time.gmtime(now))))

    def _use(s, owner, now):
        m = time.strftime("%Y-%m", time.gmtime(now))
        s.db.execute("insert into qy_used values(?,?,1) on conflict(owner, month) do update set pages=pages+1", (owner, m))

    # ---- the waiting list and one pace for each website
    def ask(s, owner, addresses, why="check", now=None):
        """Puts addresses in line. Each waits once for an owner, and only an owner's own websites are followed."""
        mine, n = set(s.sites(owner)), 0
        for a in addresses:
            host = (urllib.parse.urlsplit(a).hostname or "").lower().removeprefix("www.")
            if host in mine: n += s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,?,0,?)", (owner, host, a, why, _now(now))).rowcount
        s.db.commit()
        return n

    def waiting(s, owner): return s.db.execute("select count(*) from qy_wait where owner=?", (owner,)).fetchone()[0]

    def _robots(s, address, t):
        """This website's robots file, kept for a day. No answer or a fault keeps the crawler out until it answers. None: it was just asked, so the page waits its turn."""
        u = urllib.parse.urlsplit(address)
        origin = f"{u.scheme}://{u.netloc}"
        k = s.db.execute("select rules, read_at, open from qy_robots where origin=?", (origin,)).fetchone()
        if k and t - k[1] < (ROBOT["robots_keep_s"] if k[2] else 3600): return json.loads(k[0]) if k[2] else "closed"
        a = s.visit(origin + "/robots.txt")
        shut = a["status"] == 0 or a["status"] == 429 or a["status"] >= 500
        rules = robots(a["body"].decode("utf-8", "replace")) if 200 <= a["status"] < 300 else {"rules": [], "delay_s": 0}
        s.db.execute("insert or replace into qy_robots values(?,?,?,?)", (origin, json.dumps(rules), t, int(not shut)))
        return None

    def step(s, now=None, most=50):
        """Visits whose turn has come: at most one for each website now, whoever asked. The robots file is asked first and always obeyed."""
        t, done = _now(now), []
        if s.rest.at(None, t): return done                      # LynkQuery is switched off for everybody
        rows = s.db.execute("select w.id, w.owner, w.site, w.address, w.why, w.tries, coalesce(p.pace_ms, ?) from qy_wait w left join qy_pace p on p.site=w.site where w.due<=? and coalesce(p.next_at, 0)<=? group by w.site order by min(w.id) limit ?", (ROBOT["pace_ms"], t, t, most)).fetchall()
        for i, owner, site, address, why, tries, pace in rows:
            if (rest := s.rest.at(owner, t)): s.db.execute("update qy_wait set due=? where owner=?", (t + rest["try_again_s"], owner)); continue
            probe = why.startswith("probe:")          # the robots file, the page list and the like: never a page of the plan
            mine = why not in ("outline", "rival", "listing") and why != "body" and not why.startswith(("door:", "once:", "linked:", "file:"))                    # a page listed for a page plan is somebody else's: only its headings are kept (query_desk.py)
            file = why.startswith("file:")                      # a picture, a script or a page of another website: only whether it is there and how big
            free = probe or file or why in ("prove", "body")                      # costs no page, so it goes on when the month's pages are used
            if not free and not s.left(owner, t):              # a running check ends with what it has read
                s.db.execute("delete from qy_wait where owner=? and why='run'", (owner,)); s.db.execute("update qy_wait set due=? where owner=? and why not in ('prove','body') and why not like 'probe:%' and why not like 'file:%'", (t + DAY, owner)); continue
            try:
                rob = s._robots(address, t)
                if rob is None:
                    s.db.execute("insert or replace into qy_pace values(?,?,?)", (site, t + -(-pace // 1000), pace)); continue
                if rob == "closed" and why != "probe:robots":
                    s.db.execute("delete from qy_wait where owner=? and site=? and tries>=? and (why='run' or why like 'probe:%' or why like 'file:%') and why<>'probe:robots'", (owner, site, ROBOT["tries"] - 1)); s.db.execute("update qy_wait set tries=tries+1 where owner=? and site=? and why<>'probe:robots'", (owner, site))      # a check does not wait for ever for a robots file that fails
                    s.db.execute("update qy_wait set due=? where owner=? and site=?", (t + 3600, owner, site)); continue
                if why != "probe:robots" and not allowed(rob, address):
                    s.db.execute("delete from qy_wait where id=?", (i,))
                    if file: continue
                    s.desk.closed(owner, address); s.site.closed(owner, address, why, t); s.looked(owner, site, address, b""); s.harm.closed(owner, why, site) if why.startswith("linked:") else None
                    if mine and not probe: s.db.execute("insert or replace into qy_page values(?,?,?,?,?)", (owner, site, address, t, json.dumps({"closed_by_robots": True})))
                    continue
                least = max(ROBOT["pace_ms"], REG["scope"]["slow_pace_ms"] if mine and s.check.scope(owner, site)["slow"] else 0, min(ROBOT["pace_max_ms"], (0 if rob == "closed" else rob["delay_s"]) * 1000))
                sign = s.gate.sign(owner, site, address) if mine or file else None
                lang = s.check.scope(owner, site)["lang"] if mine and not file else ""
                a = (s.peek if file else s.visit)(address, **({"sign": sign} if sign else {}), **({"lang": lang} if lang else {}))
                if sign and _signs(a.get("address", address), *sign[:2]): s.gate.answered(owner, site, a["status"])
            except PermissionError:
                s.db.execute("delete from qy_wait where id=?", (i,))
                if file: continue
                s.desk.closed(owner, address); s.site.closed(owner, address, why, t); s.looked(owner, site, address, b""); s.harm.closed(owner, why, site) if why.startswith("linked:") else None; continue
            busy = a["status"] in (0, 429, 503)
            try: asked = int(a["headers"].get("retry-after", 0)) * 1000
            except ValueError: asked = 0
            pace = min(ROBOT["pace_max_ms"], max(pace * ROBOT["back_off"], asked, least)) if busy or a["ms"] > ROBOT["slow_ms"] else max(least, pace // ROBOT["back_off"])
            s.db.execute("insert or replace into qy_pace values(?,?,?)", (site, t + -(-pace // 1000), pace))
            if busy and tries + 1 < ROBOT["tries"]:
                s.db.execute("update qy_wait set tries=tries+1, due=? where id=?", (t + -(-pace // 1000), i)); continue
            s.db.execute("delete from qy_wait where id=?", (i,))
            if not free: s._use(owner, t)
            if mine and not probe: s.db.execute("insert or replace into qy_page values(?,?,?,?,?)", (owner, site, address, t, json.dumps({"status": a["status"], "hops": len(a["hops"]), "loop": a["loop"], "ms": a["ms"], "bytes": len(a["body"]), "file": a["headers"].get("content-type", "text/html").split(";")[0].strip().lower() not in ("text/html", "application/xhtml+xml", "")})))
            done.append({"owner": owner, "site": site, "address": address, "why": why, "status": a["status"], "answer": a})
        s.db.commit()
        return done

    # ---- the day's watch
    def watch(s, owner, site, now=None):
        """Down or hidden is told once, and again only after it was well in between. One bad look proves nothing: the next one, a minute later, must say the same."""
        x = s._site(owner, site)
        try: a = s.visit(x["front"])
        except PermissionError: a = {"status": 0, "headers": {}, "body": b""}                  # its name leads nowhere we may go: nobody can open it
        head = a["body"][:200_000].decode("utf-8", "replace").lower()
        hidden = "noindex" in a["headers"].get("x-robots-tag", "").lower() or any("noindex" in part.split(">")[0] for part in head.split("<meta") if "robots" in part.split(">")[0])
        ill = "query_site_down" if a["status"] == 0 or a["status"] >= 500 else "query_site_hidden" if hidden else None
        if ill == x["ill"]: s.maybe.pop((owner, site), None); return None
        if ill and s.maybe.get((owner, site)) != ill: s.maybe[owner, site] = ill; return None
        s.maybe.pop((owner, site), None)
        s.db.execute("update qy_site set ill=? where owner=? and site=?", (ill, owner, site)); s.db.commit()
        return ill

    # ---- the counter and search box on a customer's own website
    def switch_on(s, owner, site, role, now=None, commit=True):
        """The owner switches the counter on for a website proven to be theirs. Returns the code its script carries; it is no secret and opens nothing."""
        if role != "owner": raise PermissionError("only the owner switches it on")
        if not s._site(owner, site)["proven"]: raise PermissionError("not_yours")
        r = s.db.execute("select site_key from qy_key where owner=? and site=?", (owner, site)).fetchone()
        if r: return r[0]
        k = secrets.token_urlsafe(12)
        s.db.execute("insert into qy_key values(?,?,?,?)", (k, owner, site, _now(now)))
        if commit: s.db.commit()
        return k

    def switch_off(s, owner, site, role, commit=True):
        if role != "owner": raise PermissionError("only the owner switches it off")
        s.db.execute("delete from qy_minute where site_key in (select site_key from qy_key where owner=? and site=?)", (owner, site))
        s.db.execute("delete from qy_key where owner=? and site=?", (owner, site))
        if commit: s.db.commit()

    def _at_another(s, owner, site, host, now):
        """The own counter runs at an address that is not the business's: a copy, a translation or a test. Only the address and a number are kept."""
        E = REG["elsewhere"]
        if not re.fullmatch(r"(?=.{4,100}$)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*", host) or any(host == x or host.endswith("." + x) for x in [*E["leave"], "localhost", "local", "test", "invalid", "internal", *(x for x, in s.db.execute("select site from qy_site where owner=?", (owner,)))]): return
        day = time.strftime("%Y-%m-%d", time.gmtime(now)); have = s.db.execute("select 1 from qy_elsewhere where owner=? and site=? and host=? limit 1", (owner, site, host)).fetchone()
        if have or s.db.execute("select count(distinct host) from qy_elsewhere where owner=? and site=?", (owner, site)).fetchone()[0] < E["hosts"]: s.db.execute("insert into qy_elsewhere values(?,?,?,?,1) on conflict do update set n=n+1", (owner, site, host, day))

    def elsewhere(s, owner, site, since):
        """[address, first day, times in the last days], the busiest first; None when there is none."""
        E = REG["elsewhere"]; mine = {x for x, in s.db.execute("select site from qy_site where owner=?", (owner,))}
        l = [[h, d, n] for h, d, n in s.db.execute("select host, min(day), sum(case when day>=? then n else 0 end) k from qy_elsewhere where owner=? and site=? group by host having k>=? order by k desc, host", (since, owner, site, E["least"])) if h not in mine]
        return {"all": len(l), "rows": l[:E["shown"]]} if l else None

    def _from(s, key, origin, agent, now, tell=False):
        """Whose website this came from; None when it is not that website, a robot, or far too many at once."""
        r = s.db.execute("select owner, site from qy_key where site_key=?", (key,)).fetchone()
        host = (urllib.parse.urlsplit(origin or "").hostname or "").removeprefix("www.")
        if not r or re.search(r"bot|crawl|spider|headless|preview", agent or "", re.I): return None
        if host != r[1]:
            if tell and host:
                was = s.far.get(key, (0, 0)); s.far[key] = (now // 60, was[1] + 1 if was[0] == now // 60 else 1)      # a stranger's flood is not written down
                if len(s.far) > 10000: s.far.clear()
                elif s.far[key][1] <= COUNTER["a_minute"]: s._at_another(*r, host, now)
            return None
        s.db.execute("insert into qy_minute values(?,?,1) on conflict(site_key) do update set n=case when minute=excluded.minute then n+1 else 1 end, minute=excluded.minute", (key, now // 60))
        n = s.db.execute("select n from qy_minute where site_key=?", (key,)).fetchone()[0]
        return r if n <= COUNTER["a_minute"] else None

    def count(s, key, origin, agent, body, now=None):
        """One visit, as a total. Only the listed parts are read; nothing about the visitor, their address or their device's name is kept. The answer is always the same, so nobody learns anything from it."""
        t = _now(now)
        who = s._from(key, origin, agent, t, True)
        b = _small(body)
        if who and b and set(b) <= {"page", "kind_of_source", "kind_of_device", "first", "before", "name", "zone", "language"} and b.get("kind_of_source") in COUNTER["sources"] and b.get("kind_of_device") in COUNTER["devices"] and isinstance(b.get("first"), bool) and isinstance(b.get("page"), str) and b["page"].startswith("/"):
            owner, site = who
            day, page = time.strftime("%Y-%m-%d", time.gmtime(t)), clean_page(b["page"])
            if not s.db.execute("select 1 from qy_visit where owner=? and site=? and day=? and page=? limit 1", (owner, site, day, page)).fetchone() and s.db.execute("select count(distinct page) from qy_visit where owner=? and site=? and day=?", (owner, site, day)).fetchone()[0] >= COUNTER["pages_a_day"]:
                page = "/*"
            s.db.execute("insert into qy_visit values(?,?,?,?,?,?,1,?) on conflict do update set views=views+1, visits=visits+excluded.visits", (owner, site, day, page, b["kind_of_source"] if b["first"] else "inside", b["kind_of_device"], int(b["first"])))
            if b["first"] and (name := clean_name(b.get("name"))) and (s.db.execute("select 1 from qy_camp where owner=? and site=? and day=? and link=?", (owner, site, day, name)).fetchone() or s.db.execute("select count(*) from qy_camp where owner=? and site=? and day=?", (owner, site, day)).fetchone()[0] < COUNTER["names_a_day"]):
                s.db.execute("insert into qy_camp values(?,?,?,?,1) on conflict do update set n=n+1", (owner, site, day, name))
            if b["first"]:
                for kind, v in (("country", ZONES.get(b.get("zone")) if isinstance(b.get("zone"), str) else None), ("language", b["language"] if isinstance(b.get("language"), str) and re.fullmatch("[a-z]{2,3}", b["language"]) else None)):
                    if v: s.db.execute("insert into qy_land values(?,?,?,?,?,1) on conflict do update set n=n+1", (owner, site, day, kind, v))      # each by itself: never together, never with the page
            came = b.get("before")
            if not b["first"] and isinstance(came, str) and came.startswith("/") and page != "/*" and (came := clean_page(came)) != page and s.db.execute("select 1 from qy_visit where owner=? and site=? and day=? and page=? limit 1", (owner, site, day, came)).fetchone() and (s.db.execute("select 1 from qy_way where owner=? and site=? and day=? and came=? and page=?", (owner, site, day, came, page)).fetchone() or s.db.execute("select count(*) from qy_way where owner=? and site=? and day=?", (owner, site, day)).fetchone()[0] < COUNTER["ways_a_day"]):
                s.db.execute("insert into qy_way values(?,?,?,?,?,1) on conflict do update set n=n+1", (owner, site, day, came, page))      # one step, only between pages counted that day
        s.db.commit()

    def done(s, key, origin, agent, body, now=None):
        """What a visitor did on a page (called, wrote, opened a file, left, sent a form), as a total: never the number, the address or what was typed."""
        t = _now(now); who, b = s._from(key, origin, agent, t), _small(body)
        name = clean_name(b.pop("name", None)) if b and b.get("kind") == "own" else None
        if who and b and set(b) == {"page", "kind"} and (b["kind"] in REG["shared_links"]["acts"] or name) and isinstance(b["page"], str) and b["page"].startswith("/"):
            day, page = time.strftime("%Y-%m-%d", time.gmtime(t)), clean_page(b["page"])
            if name: b["kind"] = "own:" + name                                # an action the business named itself on its own button, link or form
            if (not name or s.db.execute("select 1 from qy_done where owner=? and site=? and day=? and kind=?", (*who, day, b["kind"])).fetchone() or s.db.execute("select count(distinct kind) from qy_done where owner=? and site=? and day=? and kind like 'own:%'", (*who, day)).fetchone()[0] < COUNTER["own_a_day"]) and s.db.execute("select 1 from qy_visit where owner=? and site=? and day>=? and page=? limit 1", (*who, time.strftime("%Y-%m-%d", time.gmtime(t - DAY)), page)).fetchone():       # only a page that was counted
                s.db.execute("insert into qy_done values(?,?,?,?,?,1) on conflict do update set n=n+1", (*who, day, page, b["kind"]))
        s.db.commit()

    def did(s, owner, site, today, unsure=()):
        """The last 28 days beside the 28 before: names of shared links from the smallest group up, and what visitors did. No earlier figure where counting had not begun or stood still."""
        at = lambda n: time.strftime("%Y-%m-%d", time.gmtime(calendar.timegm(time.strptime(today, "%Y-%m-%d")) - n * DAY)); least = REG["privacy"]["min_group"]
        began = s.db.execute("select min(day) from qy_visit where owner=? and site=?", (owner, site)).fetchone()[0]; whole = bool(began) and began <= at(55) and not any(at(55) <= d <= today for d in unsure)
        def two(table, col): return s.db.execute(f"select {col}, sum(case when day>=? then n else 0 end) a, sum(case when day<? then n else 0 end) from {table} where owner=? and site=? and day between ? and ? group by {col} having a>0 order by a desc, {col}", (at(27), at(27), owner, site, at(55), today)).fetchall()
        started = lambda table: (s.db.execute(f"select min(day) from {table} where owner=? and site=?", (owner, site)).fetchone()[0] or today) <= at(55)
        camps, acts = started("qy_camp") and whole, started("qy_done") and whole
        month = today[:8] + "01"; some = s.db.execute("select 1 from qy_done where owner=? and site=? limit 1", (owner, site)).fetchone(); seen = dict(s.db.execute("select kind, sum(n) from qy_done where owner=? and site=? and day between ? and ? group by kind", (owner, site, month, today)))
        return {**s._lands(owner, site, at(27), today), "month": {k: seen.get(k, 0) for k in (*REG["shared_links"]["acts"], *(x for x in seen if x.startswith("own:")))} if some else {}, "camps": [[w, n, b if camps and b >= least else None] for w, n, b in two("qy_camp", "link") if n >= least][:50],
                "acts": [[k, n, b if acts else None, [list(r) for r in s.db.execute("select page, sum(n) from qy_done where owner=? and site=? and kind=? and day between ? and ? group by page having sum(n)>=? order by sum(n) desc, page limit 5", (owner, site, k, at(27), today, least))]] for k, n, b in two("qy_done", "kind")]}

    def _lands(s, owner, site, a, b):
        """Countries (from the clock setting of the devices, so a guess) and languages of the visits, from the smallest group up; for a language, whether a page of the website is in it (null while no page was read)."""
        q = lambda kind: s.db.execute("select value, sum(n) from qy_land where owner=? and site=? and kind=? and day between ? and ? group by value having sum(n)>=? order by 2 desc, 1 limit 20", (owner, site, kind, a, b, REG["privacy"]["min_group"])).fetchall()
        have = {re.split("[-_]", l.strip().lower())[0] for l, in s.db.execute("select distinct lang from qy_face where owner=? and site=? and lang<>''", (owner, site))}
        return {"lands": [list(r) for r in q("country")], "tongues": [[v, n, v in have if have else None] for v, n in q("language")]}

    def did_month(s, owner, site, month):
        """The same for one month, or one week named by its last day, as it ended, for its report."""
        a, b = span(month)
        least = REG["privacy"]["min_group"]; q = lambda sql, *x: s.db.execute(sql, (owner, site, a, b, *x)).fetchall(); of = "where owner=? and site=? and day between ? and ?"
        return {**s._lands(owner, site, a, b), "month": {}, "camps": [[w, n, None] for w, n in q(f"select link, sum(n) from qy_camp {of} group by link having sum(n)>=? order by 2 desc, 1 limit 50", least)],
                "acts": [[k, n, None, [list(r) for r in q(f"select page, sum(n) from qy_done {of} and kind=? group by page having sum(n)>=? order by 2 desc, 1 limit 5", k, least)]] for k, n in q(f"select kind, sum(n) from qy_done {of} group by kind order by 2 desc, 1")]}

    def found(s, key, origin, agent, body, now=None):
        """One search in the website's box, as a total. What looks like a person's contact is thrown away, also when a browser sends it."""
        t = _now(now)
        who = s._from(key, origin, agent, t)
        b = _small(body)
        w = clean_word(b.get("word")) if who and b and set(b) == {"word", "found"} and isinstance(b["found"], bool) else None
        if w and not s.db.execute("select 1 from qy_find where owner=? and site=? and day=? and word=? limit 1", (*who, day := time.strftime("%Y-%m-%d", time.gmtime(t)), w)).fetchone() and s.db.execute("select count(distinct word) from qy_find where owner=? and site=? and day=?", (*who, day)).fetchone()[0] >= COUNTER["finds_a_day"]: w = None      # no flood of made-up words
        if w: s.db.execute("insert into qy_find values(?,?,?,?,?,1) on conflict do update set n=n+1", (*who, time.strftime("%Y-%m-%d", time.gmtime(t)), w, int(b["found"])))
        s.db.commit()

    def visits(s, owner, site, since, until, by="page"):
        col = {"page": "page", "source": "source", "device": "device", "day": "day"}[by]
        return {k: {"visits": v, "views": n} for k, v, n in s.db.execute(f"select {col}, sum(visits), sum(views) from qy_visit where owner=? and site=? and day between ? and ? group by {col} order by sum(views) desc, {col}", (owner, site, since, until))}

    def searches(s, owner, site, since, until, found):
        """Words typed in the box, from five times up; fewer could point at one person."""
        return s.db.execute("select word, sum(n) from qy_find where owner=? and site=? and day between ? and ? and found=? group by word having sum(n)>=? order by sum(n) desc, word", (owner, site, since, until, int(found), REG["privacy"]["min_group"])).fetchall()

    def keep_page(s, owner, address, title, heads, words, hidden, now=None):
        """A page of the owner's own website for its search box. A page hidden from search is not in it."""
        s._keep_page(owner, address, title, heads, words, hidden, now); s.db.commit()

    def _keep_page(s, owner, address, title, heads, words, hidden, now=None):
        site = (urllib.parse.urlsplit(address).hostname or "").lower().removeprefix("www.")
        s._site(owner, site)
        old = s.db.execute("select words from qy_list where owner=? and address=?", (owner, address)).fetchone(); text = words.strip()[:REG["search_box"]["text_max"]]
        if hidden or not title.strip(): s.db.execute("delete from qy_was where owner=? and address=?", (owner, address))
        elif old and old[0] != text: s.db.execute("insert or replace into qy_was values(?,?,?,?,?)", (owner, site, address, time.strftime("%Y-%m-%d", time.gmtime(_now(now))), old[0]))          # the text before the last change, to set beside the new one
        s.db.execute("delete from qy_list where owner=? and address=?", (owner, address))
        if s.db.execute("select count(*) from qy_list where owner=? and site=?", (owner, site)).fetchone()[0] >= REG["search_box"]["pages"]: return
        if not hidden and title.strip(): s.db.execute("insert into qy_list values(?,?,?,?,?,?,?)", (owner, address, site, title.strip()[:300], heads.strip()[:1000], text, _now(now)))

    def pages(s, key):
        """The list the search box reads: public pages only, already on the customer's website."""
        r = s.db.execute("select owner, site from qy_key where site_key=?", (key,)).fetchone()
        return [dict(zip(("address", "title", "heads", "text"), x)) for x in s.db.execute("select address, title, heads, words from qy_list where owner=? and site=? order by address limit ?", (*r, REG["search_box"]["pages"]))] if r else None

    def tidy(s, now=None):
        """Totals older than the register's months go."""
        y, m = (int(x) for x in time.strftime("%Y %m", time.gmtime(_now(now))).split())
        n = y * 12 + m - 1 - COUNTER["keep_months"]
        day = f"{n // 12:04d}-{n % 12 + 1:02d}-01"
        gone = sum(s.db.execute(f"delete from {x} where day<?", (day,)).rowcount for x in ("qy_visit", "qy_find", "qy_way", "qy_camp", "qy_done", "qy_land")); s.db.commit()
        return gone

    def once(s, owner, site, kind, about, t):
        """True the first time only, so the same thing is told once."""
        return bool(s.db.execute("insert or ignore into qy_once values(?,?,?,?,?)", (owner, site, kind, about, t)).rowcount)

    def proofs(s, owner, site): return [{"part": p, "day": d, "answer": a, "low": lo, "high": hi, "pages": n} for p, d, a, lo, hi, n in s.db.execute("select part, day, answer, low, high, pages from qy_proof where owner=? and site=? order by part", (owner, site))]

    def prove_fixes(s, owner, site, now):
        """Pages whose fix has been live for 28 days, 28 days before and after, beside the pages nobody touched in the same days."""
        d = lambda x: time.strftime("%Y-%m-%d", time.gmtime(x)); W, n = 28 * DAY, 0
        path = lambda a: urllib.parse.urlsplit(a).path or "/"
        for part, in s.db.execute("select distinct part from qy_fix where owner=? and site=? and state='live'", (owner, site)).fetchall():
            l = [(path(p), at) for p, at, end in s.db.execute("select page, live_at, shows_to from qy_fix where owner=? and site=? and part=? and state='live' and live_at<=?", (owner, site, part, now - W)) if not end or end >= d(at + W)]      # what showed for some days only proves nothing here
            if not l: continue
            visits = lambda a, b: dict(s.db.execute("select page, sum(visits) from qy_visit where owner=? and site=? and day>=? and day<? group by page", (owner, site, d(a), d(b))))
            touched = {path(p) for p, in s.db.execute("select page from qy_fix where owner=? and site=? and live_at is not null", (owner, site))}; mid = sorted(at for _, at in l)[len(l) // 2]; b0, a0 = visits(mid - W, mid), visits(mid, mid + W)
            pair = lambda p, at: {"before": visits(at - W, at).get(p, 0), "after": visits(at, at + W).get(p, 0)}
            changed = [x for x in (pair(p, at) for p, at in dict(l).items()) if x["before"]]; same = [{"before": v, "after": a0.get(p, 0)} for p, v in b0.items() if p not in touched]
            r = s.check.reader({"do": "proof", "changed": changed, "same": same})
            if r and r.get("why") != "too_few_pages": s.db.execute("insert or replace into qy_proof values(?,?,?,?,?,?,?,?)", (owner, site, part, d(now), r["answer"], r["low_pct"], r["high_pct"], len(changed))); n += 1
        s.db.commit(); return n

    def tidy_all(s, now=None):
        """Everything that is only kept for a time goes when that time is over; the weekly check calls it."""
        t = _now(now); today = time.strftime("%Y-%m-%d", time.gmtime(t))
        if not s.once("", "", "tidy", today, t): return                                    # once a day, whichever business comes first
        for x in (s, s.site, s.logs, s.door, s.rest, s.show, s.share): x.tidy(now)
        old, K = t - COUNTER["keep_months"] * 31 * DAY, REG["keeping"]; day = time.strftime("%Y-%m-%d", time.gmtime(old))
        s.db.execute("delete from qy_elsewhere where day<?", (time.strftime("%Y-%m-%d", time.gmtime(t - REG["elsewhere"]["days"] * DAY)),))
        for x in ("qy_place", "qy_shown", "qy_gday", "qy_answer", "qy_moved", "qy_own", "qy_wordday"): s.db.execute(f"delete from {x} where day<?", (day,))
        for x, at in (("qy_log", "at"), ("qy_text", "at"), ("qy_run", "ended"), ("qy_once", "at"), ("qy_robots", "read_at")): s.db.execute(f"delete from {x} where {at}<?", (old,))
        for x in ("qy_used", "qy_reported", "qy_band"): s.db.execute(f"delete from {x} where month<?", (day[:7],))
        s.db.execute("delete from qy_draft where state<>'draft' and made<?", (old,)); s.db.execute("delete from qy_pace where next_at<?", (t - 30 * DAY,))
        s.db.execute("delete from qy_letgo where at<?", (t - K["word_back_days"] * DAY,)); s.db.execute("delete from qy_was where day<?", (time.strftime("%Y-%m-%d", time.gmtime(t - REG["table"]["was_days"] * DAY)),))
        for x in ("qy_invite", "qy_ticket"): s.db.execute(f"delete from {x} where ends<?", (t,))
        s.db.execute("delete from qy_page where seen_at<? and json_extract(answer,'$.status')>=400", (t - K["gone_page_days"] * DAY,))
        s.db.execute("delete from qy_change where rowid in (select c.rowid from qy_change c join (select owner, device, max(seq) m from qy_change group by owner, device) d on d.owner=c.owner and d.device=c.device where c.seq<=d.m-?)", (K["changes_a_device"],)); s.db.commit()

    # ---- drafts wait for a person
    def draft(s, owner, kind, about, now=None):
        i = s.db.execute("insert into qy_draft(owner, kind, about, made, state) values(?,?,?,?,'draft')", (owner, kind, json.dumps(about, sort_keys=True), _now(now))).lastrowid; s.db.commit()
        return i

    def drafts(s, owner): return [{"id": i, "kind": k, **json.loads(a)} for i, k, a in s.db.execute("select id, kind, about from qy_draft where owner=? and state='draft' order by id", (owner,))]

    def draft_cards(s, owner, most):
        """What the cloud prepared and a person has not decided yet, the newest first, in the few lines a screen shows of each."""
        l = s.db.execute("select id, kind, about from qy_draft where owner=? and state='draft' order by id desc limit ?", (owner, most)).fetchall(); out, name = [], {c["id"]: c["name"] for c in s.keep.clients(owner)}
        for i, k, a in l:
            d = json.loads(a); x = {"id": i, "kind": k, "site": d.get("website"), "name": "", "month": d.get("month"), "rows": [], "all": 0}
            if k == "client_report": rows = [[w, v["visits"]] for w, v in d["websites"].items()]; x.update(name=name.get(d["client"], ""), site=next(iter(d["websites"]), None))
            elif k == "own_report": rows = []; x["name"] = d["name"]
            elif k == "redirect": rows = [[d["from"], d["to"]]]
            elif k == "redirects": rows = [[r["from"], r["to"]] for r in d["redirects"]] + [[r if isinstance(r, str) else r["address"], None] for r in d["ask"]]
            elif k == "free_and_paid": rows = [[w["word"], w["spend"]] for w in d["words"]]
            else: continue
            if d.get("figs"): x["figs"] = d["figs"]
            out.append({**x, "rows": rows[:10], "all": len(rows)})
        return out

    def decide(s, owner, draft_id, who, role, yes):
        if role not in REG["roles"]["approve"] or who == "LynkAssist": raise PermissionError("a person who may approve")
        n = s.db.execute("update qy_draft set state=?, by_who=? where id=? and owner=? and state='draft'", ("approved" if yes else "refused", who, draft_id, owner)).rowcount; s.db.commit()
        if not n: raise LookupError("not_found")
        return True

    # ---- what a business's own app may read (services/query_api.py)
    def site_rows(s, owner, now=None):
        left = s.left(owner, now)
        return [{"id": site, "address": front, "proven": bool(proven), "counter": bool(on), "state": {"query_site_down": "down", "query_site_hidden": "hidden"}.get(ill, "well"), "pages_waiting": n, "pages_left_this_month": left}
                for site, front, proven, ill, on, n in s.db.execute("select q.site, q.front, q.proven, q.ill, exists(select 1 from qy_key k where k.owner=q.owner and k.site=q.site), (select count(*) from qy_wait w where w.owner=q.owner and w.site=q.site) from qy_site q where q.owner=? order by q.site", (owner,))]

    def page_rows(s, owner, site=None, one=None, after=None, most=-1):
        """The pages read, one after another by their address; `after` goes on from there without looking at the ones before."""
        out = []
        for address, w, t, a, links, taps in s.db.execute("select address, site, seen_at, answer, (select links from qy_web b where b.owner=p.owner and b.site=p.site and b.address=p.address), (select taps from qy_web b where b.owner=p.owner and b.site=p.site and b.address=p.address) from qy_page p where owner=? and (? is null or site=?) and (? is null or address=?) and (? is null or address>?) order by address limit ?", (owner, site, site, one, one, after, after, most)):
            x = json.loads(a); out.append({"id": address, "website": w, "read_at": t, "closed_by_robots": bool(x.get("closed_by_robots")), "status": x.get("status"), "sent_on_times": x.get("hops"), "milliseconds": x.get("ms"), "bytes": x.get("bytes"), "own_links": links, "taps": taps})
        return out

    def draft_rows(s, owner):
        """Fixes that wait or were decided. A report or a hint the cloud prepared is no fix, so it is not among them."""
        out = []
        for i, k, a, t, st in s.db.execute("select id, kind, about, made, state from qy_draft where owner=? and kind in ('redirect','redirects') order by id", (owner,)):
            d = json.loads(a); l = [d] if k == "redirect" else d["redirects"]
            out += [{"id": str(i) if k == "redirect" else f"{i} {n}", "kind": "redirect", "state": st, "made_at": t, "page": None, "was": x["from"], "becomes": x["to"]} for n, x in enumerate(l, 1)]
        return out + s.site.fix_rows(owner)

    def forget(s, owner):
        """Everything of a business that leaves, in every table that has an owner."""
        s.db.execute("delete from qy_minute where site_key in (select site_key from qy_key where owner=?)", (owner,))
        for r, in s.db.execute("select google_ref from qy_site where owner=? and google_ref is not null union select secret_ref from qy_ai where owner=? union select secret_ref from qy_gate where owner=?", (owner, owner, owner)).fetchall(): s.let_go(r)
        for t in s.leave.tables(): s.db.execute(f"delete from {t} where owner=?", (owner,))
        s.begin.unwanted(); s.db.commit()


class QueryAutomations:
    """The automations the cloud runs by itself. Those that read rankings or links run on the engines' own results, handed in by the desk."""

    def __init__(s, platform, cloud): s.p, s.q, s.read_on = platform, cloud, None

    def _tell(s, m, kind, ref, aid): s.p.c.store.append(m, "server", "AlertSent", {"kind": kind, "ref": ref, "by_automation": aid})

    def watch(s, subject, payload, now=None):
        out = []
        for site in s.q.within(subject):
            k = s.q.watch(subject, site, now)
            if k: s._tell(subject, k, site, "query-watch"); out.append({"site": site, "kind": k})
        return {"websites": out} if out else None

    def crawl(s, subject, payload, now=None):
        if s.q.rest.at(None, now): s.q.rest.sleep(); return
        s.q.rest.wake(now); s.q.check.step(now)                # every minute, so it leaves no line in the history: a day has more minutes than runs, and the check itself says what it read

    def weekly_check(s, subject, payload, now=None):
        s.q.tidy_all(now)
        n = 0
        for x in s.q.within(subject):
            s.q.alike.look(subject, x, now); s.q.desk.cover_keep(subject, x, time.strftime("%Y-%m-%d", time.gmtime(_now(now))))
            every = s.q.check.scope(subject, x)["every"]
            if every == "ask" or s.q.check.scope(subject, x)["day"] is not None or (every == "month" and s.q.db.execute("select 1 from qy_run where owner=? and site=? and began>?", (subject, x, _now(now) - REG["scope"]["month_days"] * DAY + 3600)).fetchone()): continue
            try: s.q.check.start(subject, "owner", x, now); n += 1
            except ValueError: break                           # the month's pages are used
        return {"waiting": n} if n else None

    def page_moved(s, subject, payload, now=None):
        old, new = payload.get("from"), payload.get("to")
        if not old or not new or old == new: return None
        return {"draft": s.q.draft(subject, "redirect", {"from": old, "to": new}, now)}

    def goals(s, subject, payload, now=None):
        l = s.q.keep.goal_news(subject, now)
        for g in l: s._tell(subject, "query_goal_" + g["state"], g["id"], "query-goals")
        return {"goals": [g["id"] for g in l]} if l else None

    def season(s, subject, payload, now=None):
        l = s.q.keep.seasons(subject, now)
        for x in l: s._tell(subject, "query_season", x["word"], "query-season")
        return {"words": [x["word"] for x in l]} if l else None

    def client_reports(s, subject, payload, now=None):
        l = s.q.keep.client_reports(subject, now); return {"drafts": l} if l else None

    def wrong_answer(s, subject, payload, now=None):
        l = s.q.desk.ask_again(subject, now)
        for x in l: s._tell(subject, "query_wrong_answer", x["id"], "query-wrong-answer")
        return {"ask_again": len(l)} if l else None

    def ask_answers(s, subject, payload, now=None):
        s.q.asks.step(subject, now, 5)                         # as above

    def rivals_week(s, subject, payload, now=None):
        n = s.q.rivals.week(subject, now); s.q.rivals.ads(now); return {"waiting": n} if n else None

    def branches(s, subject, payload, now=None):
        n = s.q.near.week(subject, now); return {"words": n} if n else None

    def own_searches(s, subject, payload, now=None):
        n = s.q.shop.week(subject, now); return {"words": n} if n else None

    def popularity(s, subject, payload, now=None):
        n = s.q.rivals.month(now); return {"websites": n} if n else None

    def engine_days(s, subject, payload, now=None):
        s.q.rivals.engine(now)                                 # once a day, whichever business comes first

    def open_copy(s, subject, payload, now=None):
        s.q.begin.step(now)                                    # as above

    def rising(s, subject, payload, now=None):
        l = s.q.begin.week(subject, now); return {"words": l} if l else None

    def place_moves(s, subject, payload, now=None):
        l = s.q.keep.moves(subject)
        for x in l: s._tell(subject, "query_place_moved", f"{x['website']} {x['word']}", "query-place-moves")
        return {"words": [x["word"] for x in l]} if l else None

    def robot_lists(s, subject, payload, now=None):
        day = _now(now) // DAY                                 # one reading serves every business
        if s.read_on == day: return None
        s.read_on = day; n = s.q.see.robot_lists(now); return {"lists": n} if n else None

    def tell_engines(s, subject, payload, now=None):
        d = s.q.see.tell(subject, now); return {"told": d} if d else None

    def own_reports(s, subject, payload, now=None):
        l = s.q.write.month(subject, now) + s.q.write.week(subject, now); return {"drafts": l} if l else None

    def site_day(s, subject, payload, now=None):
        s.q.leave.day(subject, now); s.q.check.frames_day(subject, _now(now)); s.q.check.daily_day(subject, _now(now)); s.q.check.aside_day(subject, _now(now)); s.q.see.watch_day(subject, _now(now)); s.q.keep.fill_day(subject); n = s.q.site.day(subject, now); l = s.q.site.news(subject)
        for x in l: s._tell(subject, "query_address_lost", x["address"], "query-moved-addresses")
        return {"waiting": n, "lost": l} if n or l else None

    def draft_fixes(s, subject, payload, now=None):
        n = s.q.site.propose(subject, now); return {"drafts": n} if n else None

    def links_attack(s, subject, payload, now=None):
        l = s.q.harm.day(subject, now)
        for x in l: s._tell(subject, "query_links_attack", x["website"], "query-links-attack")
        return {"drafts": l} if l else None

    def fall(s, subject, payload, now=None):
        """Told when visits fell by a tenth or more, once in 28 days for each website, with what made them fall."""
        from services.query_screen import drops
        out, t = [], _now(now)
        for x in s.q.within(subject):
            r = s.q.check.reader({"do": "fall", "rows": rows}) if (rows := drops(s.q, subject, x, t, 1_000_000)[0]) else None
            if r and s.q.once(subject, x, "fall", str(t // (28 * DAY)), t): s._tell(subject, "query_fall", x, "query-fall"); out.append({"website": x, "lost": r["lost"], "cause": r["causes"][0]["cause"]})
        s.q.db.commit(); return {"fell": out} if out else None

    def lost_links(s, subject, payload, now=None):
        """Gone pages that others still link to, as a draft of redirects; the same ones are drafted once."""
        out, t = 0, _now(now)
        for x in s.q.within(subject):
            to = {}
            for l in (s.q.desk.links(subject, x).get("") or {"links": []})["links"]: to.setdefault(l["to"], set()).add(s.q.host_of(l["from"]))
            st = {a: json.loads(b).get("status", 0) for a, b in s.q.db.execute("select address, answer from qy_page where owner=? and site=?", (subject, x))}; title = dict(s.q.db.execute("select page, title from qy_face where owner=? and site=?", (subject, x)))
            broken = [{"address": a, "linking": len(h), "visits": 0} for a, h in to.items() if a and (st.get(a) == 0 or st.get(a, 200) >= 400)]
            r = s.q.check.reader({"do": "lost", "broken": broken, "live": [{"address": a, "title": title.get(a) or ""} for a, c in st.items() if c == 200]}) if broken else None
            if r and (r["redirects"] or r["ask"]) and s.q.once(subject, x, "lost", hashlib.sha256(json.dumps(sorted(b["address"] for b in broken)).encode()).hexdigest()[:24], t): s.q.draft(subject, "redirects", {"website": x, "redirects": r["redirects"][:500], "ask": r["ask"][:500]}, t); out += 1
        s.q.db.commit(); return {"drafts": out} if out else None

    def before_publish(s, subject, payload, now=None):
        """A page about to go out from another LynkOmni service, checked before it does; it never holds the page back by itself."""
        if not payload.get("html") or not payload.get("address"): return None
        l = s.q.check.reader({"do": "publish", "read": {"address": payload["address"], "status": 200, "hops": 0, "html": payload["html"], "headers": {}, "ms": 0}})
        return {"findings": l} if l else None

    def fix_proof(s, subject, payload, now=None):
        n = sum(s.q.prove_fixes(subject, x, _now(now)) + s.q.see.prove_halves(subject, x, _now(now)) for x in s.q.sites(subject)); return {"proofs": n} if n else None

    def google(s, subject, payload, now=None):
        for x in s.q.within(subject):                          # the checks whose day and hour a business chose itself
            if s.q.check.due(subject, x, now):
                try: s.q.check.start(subject, "owner", x, now)
                except ValueError: break
        out, stopped = s.q.google.step(subject, now)
        for x in stopped: s._tell(subject, "query_source_stopped", x, "query-google")
        return {"days": out, "stopped": stopped} if out or stopped else None

    def source_stopped(s, subject, payload, now=None):
        """An own account that answers no more (its key was refused, or its month is used), told once until it works again."""
        out, t = [], _now(now)
        for a in s.q.asks.accounts(subject, t):
            if a["state"] == "on": s.q.db.execute("delete from qy_once where owner=? and kind='source' and about=?", (subject, a["assistant"]))
            elif s.q.once(subject, "", "source", a["assistant"], t): s._tell(subject, "query_source_stopped", a["assistant"], "query-source-stopped"); out.append(a["assistant"])
        s.q.db.commit(); return {"stopped": out} if out else None

    def free_and_paid(s, subject, payload, now=None):
        """Words paid for in LynkAds although the own page is already first, as a draft once a month; nothing before LynkAds hands in what it spent."""
        out, t = 0, _now(now)
        for x in s.q.within(subject):
            paid = s.q.paid(subject, x) if s.q.paid else []
            r = s.q.check.reader({"do": "paid", "paid": paid, "own": [{"word": p["word"], "position_x10": s.q.keep._place(subject, x, p["word"]) or 9999} for p in paid]}) if paid else None
            if r and s.q.once(subject, x, "paid", time.strftime("%Y-%m", time.gmtime(t)), t): s.q.draft(subject, "free_and_paid", {"website": x, **r}, t); out += 1
        s.q.db.commit(); return {"drafts": out} if out else None

    def handlers(s): return {"query-google": s.google, "query-own-searches": s.own_searches, "query-branches": s.branches, "query-free-and-paid": s.free_and_paid, "query-fall": s.fall, "query-lost-links": s.lost_links, "query-before-publish": s.before_publish, "query-fix-proof": s.fix_proof, "query-source-stopped": s.source_stopped, "query-links-attack": s.links_attack, "query-draft-fixes": s.draft_fixes, "query-moved-addresses": s.site_day, "query-own-reports": s.own_reports, "query-robot-lists": s.robot_lists, "query-tell-engines": s.tell_engines, "query-place-moves": s.place_moves, "query-rising": s.rising, "query-open-copy": s.open_copy, "query-rivals": s.rivals_week, "query-popularity": s.popularity, "query-engine-days": s.engine_days, "query-ask-answers": s.ask_answers, "query-wrong-answer": s.wrong_answer, "query-goals": s.goals, "query-season": s.season, "query-client-reports": s.client_reports, "query-watch": s.watch, "query-crawl": s.crawl, "query-weekly-check": s.weekly_check, "query-page-moved": s.page_moved}


def register(flow, platform, cloud):
    """Joins LynkFlow once catalog/automations.v1.json carries LynkQuery's automations; before that nothing runs."""
    from services.flow import REGISTER
    a = QueryAutomations(platform, cloud)
    for aid, fn in a.handlers().items():
        if aid in REGISTER: flow.handle(aid, lambda f, m, p, t, fn=fn, aid=aid: None if aid != "query-crawl" and cloud.rest.wait(aid, m, p, fn, t) else fn(m, p, t))         # LynkFlow hands itself over first
    return a
