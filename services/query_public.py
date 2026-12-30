"""Everything of LynkQuery that customers' websites and servers call without signing in, behind one function, so the platform needs one route:

    status, headers, body = answer(cloud, method, path, headers, body)

/lynk.js                      the script a business puts on its own website (web/query/lynk.js)
/lynk-fix.js                  its second part, which it brings itself where approved changes are switched on (web/query/lynk-fix.js)
/<key>/count, found, speed    a visit, a search in the website's box, how fast a page felt, and done (a call, an email, a file, a form): totals only; the answer is always the same
/<key>/pages.json             the pages the search box reads
/<key>/fixes.json             approved titles and descriptions
/<key>/products.txt           the own products, for shops of search engines and AI assistants that read the list every day
/<key>/check, check/<ticket>  the free check an agency offers
/log                          a server sends its log, with its own key: Authorization: Bearer <key>

No cookie is set or read, no visitor's address is looked at, and nothing about who asked is kept or written down."""
import json
import os
import re

from services import query as Q

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY, TICKET = r"([A-Za-z0-9_-]{10,80})", r"([A-Za-z0-9_-]{10,80})"
SAFE = {"access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer"}
_SCRIPT = {}


def _script(name):
    if name not in _SCRIPT:
        with open(os.path.join(HERE, "web", "query", name), "rb") as f: _SCRIPT[name] = f.read()
    return _SCRIPT[name]


def _say(status, x=None, keep=0):
    h = {**SAFE, "cache-control": f"public, max-age={keep}" if keep else "no-store"}
    return (status, h, b"") if x is None else (status, {**h, "content-type": "application/json; charset=utf-8"}, json.dumps(x, ensure_ascii=False, separators=(",", ":")).encode())


def _later(rest, x=None):
    st, h, b = _say(503, x); return st, {**h, "retry-after": str(rest["try_again_s"])}, b


def answer(c, method, path, headers, body=b"", now=None):
    """c: QueryCloud. path without the host; what stands after ? is not read. headers: any mapping of names to texts."""
    h = {str(k).lower(): str(v) for k, v in dict(headers).items()}; path = path.split("?", 1)[0]; get, post = method in ("GET", "HEAD"), method == "POST"
    if method == "OPTIONS": return 204, {**SAFE, "access-control-allow-methods": "GET, POST", "access-control-max-age": "86400"}, b""
    if path in ("/lynk.js", "/lynk-fix.js"): return (200, {**SAFE, "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=3600"}, _script(path[1:])) if get else _say(405)
    if path == "/log":
        if not post: return _say(405)
        if (r := c.rest.at(None, now) or c.rest.at(c.logs.owner(h.get("authorization", "")), now)): return _later(r)
        m = re.fullmatch(r"Bearer +(\S{10,200})", h.get("authorization", ""))
        try: r = c.logs.receive(m[1], body, h.get("content-encoding", ""), now) if m else None
        except ValueError: return _say(413)
        return _say(401) if r is None else _say(200, r)
    m = re.fullmatch(f"/{KEY}/(count|found|speed|done|pages\\.json|fixes\\.json|products\\.txt|check)(?:/{TICKET})?", path)
    if not m or (m[3] and m[2] != "check"): return _say(404)
    key, what, ticket = m.groups(); origin, agent = h.get("origin", ""), h.get("user-agent", "")
    rest = c.rest.at(None, now) or c.rest.at(c.rest._owner(key), now)
    if what in ("count", "found", "speed", "done"):
        if not post: return _say(405)
        if rest: c.rest.hold(what, (key, origin, agent, body), now); return _say(204)
        {"count": c.count, "found": c.found, "speed": c.site.speed, "done": c.done}[what](key, origin, agent, body, now); return _say(204)
    if what != "check":
        if not get: return _say(405)
        if what == "products.txt":
            if rest and rest["position"] == "off": return _later(rest)
            r = c.db.execute("select owner, site from qy_key where site_key=?", (key,)).fetchone()
            return (200, {**SAFE, "cache-control": "public, max-age=3600", "content-type": "text/tab-separated-values; charset=utf-8"}, c.check.goods_file(*r)[2].encode()) if r else _say(404)
        if rest and rest["position"] == "off": return c.rest.give(path, None, True) or _later(rest, [] if what == "pages.json" else {})
        l = c.pages(key) if what == "pages.json" else c.site.shown(key)
        return _say(404) if l is None else c.rest.give(path, _say(200, l, 300), False)
    if get != bool(ticket) or not (get or post): return _say(405)
    if rest: return _say(200, {"state": "later"})             # the box says: please try again later
    r = c.site.answer(ticket, now) if ticket else c.site.ask(key, origin, agent, body, now)
    return _say(404, {"state": "fault"}) if r is None else _say(200, r)
