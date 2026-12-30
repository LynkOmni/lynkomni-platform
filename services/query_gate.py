"""Pages behind a password (EVERY OPTION, 29 December 2026): LynkQuery's own reader signs in with the name and password the owner gave, so
a new website can be checked before it opens, or a folder that only customers see.

The login goes straight to the platform's safe; here stands only the reference to it. It is sent to that one website alone, only on a safe
address (https), only below the folder the owner named, and never on to where a page leads. The website said no once: it is not tried
again until the owner gives the login anew, so nobody's account is locked by us.

Lines of the website's own server (30 December 2026) go the same way: a shop whose server stops every robot it does not know gives its
owner a few lines, and only a visit that carries them is let in. They open pages everybody may read, so they go to the whole website,
and a no is only shown, not final: nothing can be locked by them."""
import base64
import json
import re
import time
import urllib.parse

from services import query as Q

_LINE = re.compile(r"[^\x00-\x1f\x7f]{1,200}")
_FOLDER = re.compile(r"/[^\s?#\x00-\x1f]{0,200}")
_NAME, _VALUE, _ENDS = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,59}"), re.compile(r"[!-~](?:[ -~]{0,1998}[!-~])?"), re.compile(r"(?:^|;)\s*expires=(\d{9,11})(?!\d)")
LINES = 5
# what a visit says by itself, what would sign somebody in, and what would hide who is asking
OWN = {"host", "connection", "content-length", "transfer-encoding", "te", "trailer", "upgrade", "expect", "keep-alive", "accept", "accept-encoding", "accept-language", "user-agent", "authorization", "proxy-authorization", "cookie", "range", "referer", "origin", "from", "forwarded", "via", "x-forwarded-for", "x-real-ip"}


class QueryGate:
    TABLES = ("qy_gate",)

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.safe = s.unlock = None                        # set by the platform: safe(owner, secret) -> "secret://…", unlock(reference) -> the secret or None
        s.db.execute("create table if not exists qy_gate(owner text, site text, folder text, secret_ref text, by_who text, since integer, state text, names text, until integer, primary key(owner, site))")

    def set(s, owner, role, who, site, name, password, folder, consent, now=None):
        if role != "owner": raise PermissionError("not_allowed")
        if consent is not True: raise PermissionError("no_consent")
        x = s._own(owner, site)
        if not isinstance(name, str) or not isinstance(password, str) or not isinstance(folder, str) or not _LINE.fullmatch(name) or ":" in name or not _LINE.fullmatch(password) or not _FOLDER.fullmatch(folder) or ".." in folder: raise ValueError("fields")
        s._put(owner, site, who, folder, f"{name}:{password}", None, None, now)

    def lines(s, owner, role, who, site, lines, consent, now=None):
        """The lines the website's own server asks for, each [name, what stands in it]."""
        if role != "owner": raise PermissionError("not_allowed")
        if consent is not True: raise PermissionError("no_consent")
        s._own(owner, site)
        if not isinstance(lines, list) or not 1 <= len(lines) <= LINES or any(not isinstance(l, list) or len(l) != 2 or not all(isinstance(v, str) for v in l) or not _NAME.fullmatch(l[0]) or l[0].lower() in OWN or not _VALUE.fullmatch(l[1]) for l in lines) or len({l[0].lower() for l in lines}) != len(lines): raise ValueError("fields")
        ends = [int(m) for _, v in lines for m in _ENDS.findall(v)]
        s._put(owner, site, who, "/", json.dumps(lines), json.dumps([n for n, _ in lines]), min(ends) if ends else None, now)

    def _own(s, owner, site):
        x = s.q._site(owner, site)
        # a website that is locked from its first page cannot show the business's line, so one below a proven website counts as proven too
        if not x["proven"] and not any(site.endswith("." + r) for r, in s.db.execute("select site from qy_site where owner=? and proven=1", (owner,))): raise PermissionError("not_yours")
        if not x["front"].startswith("https://"): raise ValueError("fields")
        return x

    def _put(s, owner, site, who, folder, secret, names, until, now):
        if s.safe is None: raise LookupError("no_door")
        ref = s.safe(owner, secret)
        if not str(ref).startswith("secret://"): raise LookupError("no_door")
        old = s.db.execute("select secret_ref from qy_gate where owner=? and site=?", (owner, site)).fetchone()
        s.db.execute("insert or replace into qy_gate values(?,?,?,?,?,?,'on',?,?)", (owner, site, folder, ref, who, Q._now(now), names, until))
        s.db.execute("insert into qy_log(owner, at, who, what, about) values(?,?,?,'gate',?)", (owner, Q._now(now), who, site)); s.db.commit()
        if old and old[0] != ref: s.q.let_go(old[0])

    def sign(s, owner, site, address):
        """(host, folder, header) for this very address, or None. The header is made for one visit and kept nowhere: the login as text, the server's lines as a list."""
        r = s.db.execute("select folder, secret_ref, names from qy_gate where owner=? and site=? and (state='on' or names is not null)", (owner, site)).fetchone()
        if not r or s.unlock is None: return None
        host = urllib.parse.urlsplit(s.q._site(owner, site)["front"]).hostname
        if not goes(address, host, r[0]): return None
        try: secret = s.unlock(r[1])
        except Exception: secret = None                 # the safe does not answer now: the page is read as anybody sees it
        if r[2] is not None:
            try: return (host, r[0], json.loads(secret)) if isinstance(secret, str) else None
            except ValueError: return None
        return (host, r[0], "Basic " + base64.b64encode(secret.encode()).decode()) if isinstance(secret, str) and ":" in secret else None

    def hidden(s, owner, site, address):
        """Whether this page is behind a login. The server's lines open pages everybody may read, so those are not."""
        x = s.sign(owner, site, address); return x is not None and isinstance(x[2], str)

    def answered(s, owner, site, status):
        """What the website said: a no to the login stops it at once; a no to the lines is only shown until a page opens again."""
        s.db.execute("update qy_gate set state='key' where owner=? and site=? and (?=401 or (names is not null and ? in (403, 429)))", (owner, site, status, status))
        if status == 200: s.db.execute("update qy_gate set state='on' where owner=? and site=? and names is not null", (owner, site))

    def state(s, owner, site):
        r = s.db.execute("select folder, state, names, until from qy_gate where owner=? and site=?", (owner, site)).fetchone()
        return None if not r else {"folder": r[0], "state": r[1]} if r[2] is None else {"folder": r[0], "state": r[1], "lines": json.loads(r[2]), "until": time.strftime("%Y-%m-%d", time.gmtime(r[3])) if r[3] else None}

    def _end(s, owner, site):
        r = s.db.execute("select secret_ref from qy_gate where owner=? and site=?", (owner, site)).fetchone()
        if r: s.db.execute("delete from qy_gate where owner=? and site=?", (owner, site)); s.q.let_go(r[0])
        return r is not None


def goes(address, host, folder):
    """Whether a login may travel with this address: a safe address of this very website, below the folder, with no way around it."""
    try: u = urllib.parse.urlsplit(address); port = u.port
    except ValueError: return False
    path = urllib.parse.unquote(u.path or "/")
    return u.scheme == "https" and u.hostname == host and port in (None, 443) and "/.." not in path and "\\" not in path and (path == folder or path.startswith(folder if folder.endswith("/") else folder + "/"))
