"""Pages behind a password (EVERY OPTION, 29 December 2026): LynkQuery's own reader signs in with the name and password the owner gave, so
a new website can be checked before it opens, or a folder that only customers see.

The login goes straight to the platform's safe; here stands only the reference to it. It is sent to that one website alone, only on a safe
address (https), only below the folder the owner named, and never on to where a page leads. The website said no once: it is not tried
again until the owner gives the login anew, so nobody's account is locked by us."""
import base64
import re
import urllib.parse

from services import query as Q

_LINE = re.compile(r"[^\x00-\x1f\x7f]{1,200}")
_FOLDER = re.compile(r"/[^\s?#\x00-\x1f]{0,200}")


class QueryGate:
    TABLES = ("qy_gate",)

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.safe = s.unlock = None                        # set by the platform: safe(owner, secret) -> "secret://…", unlock(reference) -> the secret or None
        s.db.execute("create table if not exists qy_gate(owner text, site text, folder text, secret_ref text, by_who text, since integer, state text, primary key(owner, site))")

    def set(s, owner, role, who, site, name, password, folder, consent, now=None):
        if role != "owner": raise PermissionError("not_allowed")
        if consent is not True: raise PermissionError("no_consent")
        x = s.q._site(owner, site)
        # a website that is locked from its first page cannot show the business's line, so one below a proven website counts as proven too
        if not x["proven"] and not any(site.endswith("." + r) for r, in s.db.execute("select site from qy_site where owner=? and proven=1", (owner,))): raise PermissionError("not_yours")
        if not x["front"].startswith("https://") or not isinstance(name, str) or not isinstance(password, str) or not isinstance(folder, str) or not _LINE.fullmatch(name) or ":" in name or not _LINE.fullmatch(password) or not _FOLDER.fullmatch(folder) or ".." in folder: raise ValueError("fields")
        if s.safe is None: raise LookupError("no_door")
        ref = s.safe(owner, f"{name}:{password}")
        if not str(ref).startswith("secret://"): raise LookupError("no_door")
        old = s.db.execute("select secret_ref from qy_gate where owner=? and site=?", (owner, site)).fetchone()
        s.db.execute("insert or replace into qy_gate values(?,?,?,?,?,?,'on')", (owner, site, folder, ref, who, Q._now(now)))
        s.db.execute("insert into qy_log(owner, at, who, what, about) values(?,?,?,'gate',?)", (owner, Q._now(now), who, site)); s.db.commit()
        if old and old[0] != ref: s.q.let_go(old[0])

    def sign(s, owner, site, address):
        """(host, folder, header) for this very address, or None. The header is made for one visit and kept nowhere."""
        r = s.db.execute("select folder, secret_ref from qy_gate where owner=? and site=? and state='on'", (owner, site)).fetchone()
        if not r or s.unlock is None: return None
        host = urllib.parse.urlsplit(s.q._site(owner, site)["front"]).hostname
        if not goes(address, host, r[0]): return None
        try: secret = s.unlock(r[1])
        except Exception: secret = None                 # the safe does not answer now: the page is read as anybody sees it
        return (host, r[0], "Basic " + base64.b64encode(secret.encode()).decode()) if isinstance(secret, str) and ":" in secret else None

    def answered(s, owner, site, status):
        """What the website said to the login: a no stops it at once."""
        if status == 401: s.db.execute("update qy_gate set state='key' where owner=? and site=?", (owner, site))

    def state(s, owner, site):
        r = s.db.execute("select folder, state from qy_gate where owner=? and site=?", (owner, site)).fetchone(); return {"folder": r[0], "state": r[1]} if r else None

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
