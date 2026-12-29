"""LynkOmni's kit for Python (LynkSDK). For a server or a till, never for an app in a customer's hands: the key is a secret.
Money is a whole number in the smallest unit of its currency; quantities are thousandths; time is seconds since 1970."""
import asyncio, base64, hashlib, hmac, json, os, random, time, uuid
import urllib.error, urllib.parse, urllib.request
from collections import OrderedDict

# <register>
# Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.
API_VERSION = "2026-12-23"
KIT_VERSION = "1.1.0"
TRIES = 4
FIRST_WAIT_MS = 500
LONGEST_WAIT_MS = 8000
TOLD_WAIT_S = 60
TIMEOUT_S = 30
KEPT = 100
TOLERANCE_S = 300
RETRY = [429, 500, 502, 503, 504]
RETRY_CODES = ["repeat_running"]
NEVER = ["coming_soon", "day_used_up", "agent_day", "rule_day"]
SAYS = {"no_connection": ["LynkOmni could not be reached.", "Check the connection. A change can be put in the outbox and sent later."], "not_whole": ["Only whole numbers are sent.", "Write money in its smallest unit and quantities in thousandths."], "no_key": ["There is no key.", "Put the key in LYNKOMNI_KEY."], "bad_notice": ["This notice was not signed by LynkOmni, or it is too old.", "Refuse it. Check that the secret and the untouched body are used."], "not_this_way": ["These records cannot be used that way.", "Look at the permission's page in the documentation."], "bad_answer": ["The answer could not be read.", "Try again. A change is safe to send again."]}
APIS = {
    "pos": {"catalog": "lgmc", "orders": "lgmc", "sales": "lg", "shifts": "lg"},
    "accounting": {"books": "lg", "journal": "m", "reports": "r"},
    "invoicing": {"invoices": "lgm", "credit_notes": "m"},
    "crm": {"contacts": "lgmc", "partners.registrations": "mc", "partners.updates": "lg", "tasks": "lgm"},
    "stock": {"stock": "lg", "holds": "lgmc", "transfers": "lgm", "reorders": "m"},
    "rewards": {"points": "lgmc"},
    "analytics": {"reports": "r", "exports": "lg"},
    "growth": {"campaigns": "lg", "audiences": "lg"},
    "chat": {"conversations": "lgmc", "messages": "m", "queues": "lg", "statuses": "lgm", "notices": "m"},
    "support": {"tickets": "lgmc", "articles": "lgmc"},
    "payments": {"payments": "lgmc", "refunds": "mc"},
    "recovery": {"retries": "lgmc"},
    "checkout": {"paylinks": "lgmc"},
    "assistant": {"assist": "m", "drafts": "m"},
    "cards": {"cards": "mc", "limits": "mc", "statements": "lg"},
    "developer": {"apps": "lgmc", "plans": "lg"},
    "bookings": {"availability": "lg", "bookings": "mc", "layouts": "lg"},
    "essentials": {"purchases": "lgmc"},
    "motion-land": {"units": "lg", "trips": "lg", "places": "lg", "routes": "lg", "maps": "lg"},
    "motion-sea": {"units": "lg", "voyages": "lg", "places": "lg", "maps": "lg"},
    "motion-air": {"units": "lg", "flights": "lg", "places": "lg", "maps": "lg"},
    "map": {"maps": "lg", "places": "lgmc", "areas": "lgmc"},
    "trace": {"shipments": "lgm", "proof": "lg", "passes": "lgmc"},
    "guard": {"assets": "lg", "rules": "lg"},
    "sentry": {"alerts": "lg", "incidents": "lg"},
    "cctv": {"cameras": "lg", "clips": "lg", "alarms": "lg"},
    "gate": {"lanes": "lg", "passages": "lg", "passes": "lgm"},
    "ops": {"apps": "lg", "records": "lgmc"},
    "storefront": {"listings": "lgmc", "orders": "lg", "reviews": "lg", "returns": "lg", "problems": "lg", "deliveries": "lgmc"},
    "translation": {"texts": "m"},
    "identity": {"identity": "lgmc"},
    "usernames": {"shops": "lg"},
    "documents": {"files": "lgm", "documents": "lgmc", "signatures": "mc"},
    "attendance": {"people": "lgmc", "checkins": "lg", "visitors": "lg", "hours": "lg"},
    "queue": {"places": "lg", "tickets": "lgm", "waits": "lg"},
    "survey": {"surveys": "lgm", "answers": "lg", "results": "lg"},
    "exchange": {"rates": "lg", "quotes": "m", "requests": "lgmc", "transfers": "lgmc", "recipients": "lg"},
    "bet": {"shops": "lg", "bets": "lg", "tickets": "lg", "payouts": "lg", "referrals": "lg", "settlements": "lg"},
    "voting": {"votes": "lgm", "rolls": "mc", "results": "lg", "proofs": "lg"},
    "check": {"checks": "lgm", "codes": "lgmc", "helpers": "m"},
    "hr": {"staff": "lgm", "leave": "lgm"},
    "projects": {"projects": "lgmc", "tasks": "lgmc", "time": "lg"},
    "school": {"classes": "lg", "timetable": "lg", "attendance": "lg", "marks": "lg", "fees": "lg"},
    "academy": {"courses": "lgm", "learners": "lg", "results": "lg"},
    "property": {"properties": "lg", "units": "lg", "leases": "lg", "repairs": "lgm"},
    "jobs": {"jobs": "lgmc", "applications": "lg", "offers": "mc"},
    "devices": {"devices": "lg", "connections": "lgmc"},
}
# </register>


class LynkOmniError(Exception):
    def __init__(self, status, code, message, fix, fields=(), request_id=""):
        super().__init__(f"{message} {fix}".strip())
        self.status, self.code, self.reason, self.fix, self.fields, self.request_id = status, code, message, fix, list(fields), request_id


def _own(code): return LynkOmniError(0, code, *SAYS[code])
def _whole(v):
    if isinstance(v, float) or isinstance(v, int) and abs(v) > 2**53 - 1: raise _own("not_whole")
    for x in v.values() if isinstance(v, dict) else v if isinstance(v, (list, tuple)) else (): _whole(x)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a): return None                  # a key is never carried to another address


class Records:
    def __init__(self, kit, api, name, ways): self._kit, self._api, self._name, self._ways = kit, api, name, ways
    def _ask(self, way, method, id=None, query=None, fields=None, repeat_key=None):
        if way not in self._ways or (way in "gc" and (id is None or str(id) in ("", ".", ".."))): raise _own("not_this_way")
        return self._kit.request(method, f"/v1/{self._api}/{self._name}" + ("" if id is None else "/" + urllib.parse.quote(str(id), safe="")), query, fields, repeat_key)
    def list(self, **query):
        """One page: {"records": [...], "next": ...}. Ask for fewer fields with only="id,total_minor"."""
        return self._ask("l", "GET", None, query)
    def get(self, id, **query): return self._ask("g", "GET", id, query)
    def read(self, **query):
        """A report has no list: it is read as one answer."""
        return self._ask("r", "GET", None, query)
    def make(self, fields, repeat_key=None): return self._ask("m", "POST", None, None, fields, repeat_key)
    def change(self, id, fields, repeat_key=None): return self._ask("c", "PATCH", id, None, fields, repeat_key)
    def each(self, **query):
        """Every record, page after page."""
        while True:
            page = self.list(**query); yield from page["records"]
            if page["next"] in (None, query.get("after")): return
            query["after"] = page["next"]


class _Api: pass


class _Aio:
    """Each call runs in a thread of its own, so the event loop goes on."""
    def __init__(self, x): self._x = x
    def __getattr__(self, name):
        v = getattr(self._x, name)
        if name == "each":
            async def each(**query):
                it, end = v(**query), object()
                while (r := await asyncio.to_thread(next, it, end)) is not end: yield r
            return each
        if not callable(v): return _Aio(v)
        async def call(*a, **k): return await asyncio.to_thread(v, *a, **k)
        return call


class LynkOmni:
    def __init__(self, key=None, base="https://api.lynkomni.com", business="", version=API_VERSION, tries=TRIES, timeout_s=TIMEOUT_S, first_wait_ms=FIRST_WAIT_MS, proxy="", watch=None, app="", opener=None):
        self._key = key or os.environ.get("LYNKOMNI_KEY")
        if not self._key: raise _own("no_key")
        self.base, self.business, self.version, self.tries, self.timeout_s, self.first_wait_ms, self._kept = base.rstrip("/"), business, version, tries, timeout_s, first_wait_ms, OrderedDict()
        self.proxy, self.watch, self.app, self.opener = proxy, watch, app, opener
        self._open = opener or urllib.request.build_opener(_NoRedirect, *([urllib.request.ProxyHandler({})] if proxy else [])).open
        for api, records in APIS.items():
            a = _Api(); setattr(self, api.replace("-", "_"), a)
            for n, ways in records.items(): setattr(a, n.replace(".", "_"), Records(self, api, n, ways))
    def __repr__(self): return f"LynkOmni(base={self.base!r}, business={self.business!r})"

    def with_(self, **other):
        """The same kit with something else for one call or one business: kit.with_(timeout_s=5).pos.sales.list(). The first one stays as it was."""
        return LynkOmni(**{"key": self._key, **{k: getattr(self, k) for k in ("base", "business", "version", "tries", "timeout_s", "first_wait_ms", "proxy", "watch", "app", "opener")}, **other})
    @property
    def aio(self):
        """The same kit for asyncio: await kit.aio.pos.sales.list(), and async for sale in kit.aio.pos.sales.each()."""
        return _Aio(self)

    def request(self, method, path, query=None, fields=None, repeat_key=None):
        """One request, tried again when that is safe: a change always carries one repeat key, so it is never done twice."""
        if fields is not None: _whole(fields)
        q = urllib.parse.urlencode({k: v for k, v in {**({"business": self.business} if self.business else {}), **(query or {})}.items() if v is not None}); url = self.base + path + (f"?{q}" if q else "")
        kept = self._kept.get(url) if method == "GET" else None
        headers = {"Authorization": f"Bearer {self._key}", "LynkOmni-Version": self.version, "User-Agent": f"lynkomni-python/{KIT_VERSION}" + (" " + "".join(c for c in self.app if " " <= c <= "~") if self.app else "")}
        if fields is not None: headers["Content-Type"] = "application/json"
        if method != "GET": headers["Idempotency-Key"] = repeat_key or str(uuid.uuid4())
        if kept: headers["If-None-Match"] = kept[0]
        n = 0
        while True:
            n += 1; told, status, rid, began = None, 0, "", time.monotonic()
            try:
                req = urllib.request.Request(url, method=method, headers=headers, data=None if fields is None else json.dumps(fields, ensure_ascii=False).encode())
                if self.proxy:                                         # the proxy given here is always used, whatever the computer's own settings say
                    p = urllib.parse.urlsplit(self.proxy); req.set_proxy(f"{p.hostname}:{p.port or 80}", "http")
                    if p.username: req.add_unredirected_header("Proxy-authorization", "Basic " + base64.b64encode(urllib.parse.unquote(f"{p.username}:{p.password or ''}").encode()).decode())
                try: r = self._open(req, timeout=self.timeout_s)
                except urllib.error.HTTPError as e: r = e
                with r: status, text, told = r.status, r.read().decode("utf-8", "replace"), r.headers.get("Retry-After"); mark, rid = r.headers.get("ETag"), r.headers.get("Request-Id") or ""
                if status == 304 and kept: return json.loads(kept[1])
                try: out = json.loads(text)
                except ValueError: out = None
                if status < 300 and out is not None:
                    if method == "GET" and mark:
                        self._kept.pop(url, None); self._kept[url] = (mark, text)
                        if len(self._kept) > KEPT: self._kept.popitem(last=False)
                    return out
                e = out.get("error") if isinstance(out, dict) else None; e = e if isinstance(e, dict) else {}
                problem = _own("bad_answer") if status < 300 else LynkOmniError(status, e.get("code", "refused"), e.get("message", f"The answer was {status}."), e.get("fix", ""), e.get("fields", ()), e.get("request_id", rid))
            except OSError: problem = _own("no_connection")
            except Exception as e:
                import http.client
                if not isinstance(e, http.client.HTTPException): raise
                problem = _own("no_connection")
            finally:
                if self.watch:
                    try: self.watch({"method": method, "path": path, "status": status, "ms": round((time.monotonic() - began) * 1000), "try": n, "request_id": rid})
                    except Exception: pass                    # a watcher never breaks a request
            again = problem.code not in NEVER and (problem.status == 0 or problem.status in RETRY or problem.code in RETRY_CODES); wait = int(told) if told and told.isascii() and told.isdigit() else None
            if not again or n >= self.tries or (wait is not None and wait > TOLD_WAIT_S): raise problem from None
            time.sleep(wait if wait is not None else min(LONGEST_WAIT_MS, self.first_wait_ms * 2 ** (n - 1)) * (0.5 + random.random() / 2) / 1000)
    def outbox(self, file):
        """Changes made without a connection, kept in one file and sent later in their order, each only once."""
        return Outbox(self, file)


class Outbox:
    def __init__(self, kit, file): self._kit, self._file = kit, str(file)
    def _read(self):
        if not os.path.exists(self._file): return {"waiting": [], "refused": []}
        with open(self._file, encoding="utf-8") as f: return json.load(f)
    def _keep(self, d):
        with os.fdopen(os.open(self._file + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f: json.dump(d, f, ensure_ascii=False); f.flush(); os.fsync(f.fileno())
        os.replace(self._file + ".new", self._file)
    def put(self, method, path, fields):
        """Keeps a change to send later and gives back its repeat key. The state is queued until the cloud has answered."""
        _whole(fields); d, repeat = self._read(), str(uuid.uuid4()); d["waiting"].append({"method": method, "path": path, "fields": fields, "repeat": repeat}); self._keep(d); return repeat
    @property
    def waiting(self): return self._read()["waiting"]
    @property
    def refused(self): return self._read()["refused"]
    def send(self):
        """Sends what waits. It stops at the first one that finds no connection; one that is refused is set aside with its reason."""
        accepted = []
        while (d := self._read())["waiting"]:
            x = d["waiting"][0]
            try: accepted.append({"repeat": x["repeat"], "answer": self._kit.request(x["method"], x["path"], None, x["fields"], x["repeat"])})
            except LynkOmniError as e:
                if e.status in (0, 401, 402, 429) or e.status >= 500: break
                d["refused"].append({**x, "code": e.code, "why": str(e)})
            d["waiting"].pop(0); self._keep(d)
        d = self._read(); return {"accepted": accepted, "waiting": len(d["waiting"]), "refused": len(d["refused"])}


def trusted(secret, header, body, now=None):
    """Whether a notice was signed by LynkOmni in the last five minutes. Give the body exactly as it came, before it is read as JSON."""
    body = body if isinstance(body, bytes) else body.encode(); parts = [p.split("=", 1) for p in (header or "").split(",") if "=" in p]; t = next((v for k, v in parts if k == "t"), "")
    if not (t.isascii() and t.isdigit() and len(t) <= 15) or abs(int(time.time() if now is None else now) - int(t)) > TOLERANCE_S: return False
    want = hmac.new(secret.encode(), f"{int(t)}.".encode() + body, hashlib.sha256).hexdigest().encode(); return any([hmac.compare_digest(want, v.encode()) for k, v in parts if k == "v1"])
def sign(secret, body, now=None):
    """A signature as LynkOmni makes it, for your own tests: send your server a notice with this header."""
    t = int(time.time() if now is None else now); return f"t={t},v1=" + hmac.new(secret.encode(), f"{t}.".encode() + (body if isinstance(body, bytes) else body.encode()), hashlib.sha256).hexdigest()
def notice(secret, header, body, now=None):
    """The notice itself, once its signature is right."""
    if not trusted(secret, header, body, now): raise _own("bad_notice")
    return json.loads(body)
