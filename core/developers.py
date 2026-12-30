"""LynkDev's rules (blueprint sections 50 and 92, build section 11; catalog/developers.v1.json): keys, permissions, repeats, versions,
speed, webhooks and what a log may hold. Pure rules only; services/developers.py keeps the records. Whole numbers only."""
import datetime as dt, hashlib, hmac, ipaddress, json, os, re
from urllib.parse import urlsplit

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def _read(name):
    with open(os.path.join(_ROOT, "catalog", name), encoding="utf-8") as f: return json.load(f)
REG = _read("developers.v1.json")
APIS = {a["id"]: a for a in _read("apis.v1.json")["apis"]}
EVENTS = {e["type"]: e for e in REG["events"]}
KEY_FORM = re.compile(r"^lk_(test|live)_[A-Za-z0-9_-]{32,}$")
PASS_FORM = re.compile(r"^lk_pass_[A-Za-z0-9_-]{32,}$")


class ApiError(Exception):
    """A refusal a developer can act on: its code, the plain reason and the fix. It never carries what was sent."""
    def __init__(self, code, retry_after=None, detail=()):
        self.code, self.retry_after, self.detail = code, retry_after, list(detail)
        self.status, self.message, self.fix = REG["errors"][code]
        super().__init__(f"{code}: {self.message}")
    def body(self, request_id):
        out = {"error": {"code": self.code, "message": self.message, "fix": self.fix, "request_id": request_id}}
        if self.detail: out["error"].update(message=f"{self.message} {'; '.join(self.detail)}.", fields=self.detail)      # names of fields and what they should be, never what was sent
        if self.retry_after is not None: out["error"]["retry_after_s"] = self.retry_after
        return out


def may(role, what): return what in REG["roles"].get(role, ())
def full(api, scope): return f"{api}:{scope}"


def known_scope(s):
    api, _, name = s.partition(":"); return api in APIS and name in APIS[api]["scopes"]
def check_scopes(scopes):
    """Every permission by its API and its own name; a wildcard is never accepted."""
    if not scopes: raise ApiError("unknown_scope")
    for s in scopes:
        api, _, name = s.partition(":")
        if api not in APIS: raise ApiError("unknown_api")
        if name not in APIS[api]["scopes"]: raise ApiError("unknown_scope")
    return sorted(set(scopes))


def is_write(scope):
    """Reading, or anything more. A permission whose name is not plainly reading counts as writing (the safe side)."""
    return scope.rsplit(".", 1)[-1] not in ("read", "check", "events", "webhooks")


def network_ok(allowed, address):
    if not allowed: return True
    try: a = ipaddress.ip_address(address)
    except ValueError: return False
    return any(a in ipaddress.ip_network(n, strict=False) for n in allowed)


def fingerprint(method, path, body):
    """The same request gives the same mark whatever order its fields came in."""
    return hashlib.sha256(json.dumps([method, path, body], sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()


def version_state(version, today):
    """current, older (still works), ending (with its last day) or ended. `today` is a date."""
    v = next((x for x in REG["versions"]["known"] if x["id"] == version), None)
    if v is None: raise ApiError("unknown_version")
    if v["ends_on"] is None: return {"state": "current" if version == REG["versions"]["current"] else "older", "ends_on": None}
    return {"state": "ended" if today > dt.date.fromisoformat(v["ends_on"]) else "ending", "ends_on": v["ends_on"]}


def end_date_ok(told_on, ends_on):
    """A version ends at least a year after developers were told."""
    n = REG["versions"]["notice_months"]; y, m = divmod(told_on.month - 1 + n, 12)
    last = (dt.date(told_on.year + y + (m + 1) // 12, (m + 1) % 12 + 1, 1) - dt.timedelta(days=1)).day
    return ends_on >= dt.date(told_on.year + y, m + 1, min(told_on.day, last))


# ---- webhooks
def destination(url):
    """The kind of the developer's own cloud place this address names (queue, bus, stream, topic, hub), or None for a web address."""
    return next((k["id"] for k in REG["destinations"]["kinds"] if re.fullmatch(k["form"], url or "")), None)


def endpoint_problem(url, addresses=()):
    """Why an address may not receive notices, or None. `addresses` are what its name points to at that moment: checked when it is
    saved and again before every send, so a name can never be turned towards a private network later."""
    try: u = urlsplit(url); port = u.port
    except ValueError: return "not_an_address"
    if u.scheme != "https" or not u.hostname: return "needs_https"
    if u.username or u.password: return "no_sign_in_inside"
    if u.fragment: return "no_fragment"
    if port not in (None, 443): return "wrong_port"
    host = u.hostname.rstrip(".")
    try: found = [ipaddress.ip_address(host)]
    except ValueError:
        if "." not in host or host.endswith((".local", ".internal", ".localhost", ".home.arpa")): return "private_place"
        found = [ipaddress.ip_address(a) for a in addresses]
    for a in found:
        a = getattr(a, "ipv4_mapped", None) or a
        if not a.is_global or a.is_multicast: return "private_place"
    return None


def sign(secret, at, body): return hmac.new(secret.encode(), f"{int(at)}.{body}".encode(), hashlib.sha256).hexdigest()
def signature_header(secrets, at, body):
    """One mark for each secret in use, so a secret is changed without losing a notice."""
    return ",".join([f"t={int(at)}"] + [f"v1={sign(s, at, body)}" for s in secrets])


def verify_signature(secret, header, body, now):
    """What the receiving app does (the SDKs use the same cases): the time within the tolerance and one mark that matches."""
    parts = [p.split("=", 1) for p in (header or "").split(",") if "=" in p]
    at = next((v for k, v in parts if k == "t"), "")
    if not at.isascii() or not at.isdigit() or abs(int(now) - int(at)) > REG["webhooks"]["tolerance_s"]: return False
    want = sign(secret, int(at), body)
    return any([hmac.compare_digest(want.encode(), v.encode()) for k, v in parts if k == "v1"])


def next_try(first_at, tries):
    """When a notice that failed `tries` times is sent again, or None once its three days are over."""
    waits = REG["webhooks"]["waits_s"]
    if tries >= len(waits): return None
    at = first_at + sum(waits[:tries + 1])
    return at if at - first_at <= REG["webhooks"]["give_up_hours"] * 3600 else None


def notice(event, business, sequence, live):
    """A thin notice: which record changed, never what it says about anyone."""
    e = EVENTS[event["type"]]
    return {"id": event["id"], "type": event["type"], "created": event["ts"], "business": business, "live": live, "sequence": sequence,
            "api": e["api"], "record": {"field": e["record"], "id": event["payload"].get(e["record"])}}


# ---- logs, money and use
def clean(value):
    """What a log may keep: every secret-looking field is hidden, however deep it sits."""
    never = REG["logs"]["never"]
    if isinstance(value, dict): return {k: "hidden" if k.lower().replace("-", "_") in never else clean(v) for k, v in value.items()}
    if isinstance(value, list): return [clean(v) for v in value]
    if isinstance(value, str) and re.search(r"lk_(test|live|pass)_|lkwh_", value): return "hidden"
    return value


def price_of(units, cents, per, discount_bps=0):
    """The price of an amount sold at so many cents for so many, worked exactly and rounded once, half up."""
    top = units * cents * (10000 - discount_bps); den = per * 10000
    return (2 * top + den) // (2 * den)
def cost_cents(units, included, cents_per_1000, discount_bps=0):
    """A month's price for one kind of use: only what is above the included part, worked exactly and rounded once, half up."""
    top = max(0, units - included) * cents_per_1000 * (10000 - discount_bps); den = 1000 * 10000
    return (2 * top + den) // (2 * den)


def crossed(before, after, limit):
    """The alert lines this step crossed (80% and 100%), each told once."""
    if not limit: return []
    return [p for p in REG["alerts_percent"] if before * 100 < p * limit <= after * 100]


def problems():
    out = []
    contract = json.load(open(max((os.path.join(_ROOT, "contract", f) for f in os.listdir(os.path.join(_ROOT, "contract")) if re.fullmatch(r"event-payloads\.v\d+\.json", f)),
                                  key=lambda p: int(re.search(r"v(\d+)\.json$", p).group(1))), encoding="utf-8"))["events"]
    signals = json.load(open(os.path.join(_ROOT, "merchant", "events.v1.json"), encoding="utf-8"))["events"]      # what the cloud itself tells about a business, beside the contract
    for t, e in EVENTS.items():
        if t not in contract and t not in signals: out.append(f"{t}: not in the contract")
        elif e["record"] not in (contract[t]["payload"]["properties"] if t in contract else signals[t]["payload"]): out.append(f"{t}: no {e['record']}")
        if e["api"] not in APIS or e["scope"] not in APIS[e["api"]]["scopes"]: out.append(f"{t}: {e['api']}:{e['scope']} is no permission")
        if is_write(e["scope"]): out.append(f"{t}: a notice needs only a reading permission")
    if len(EVENTS) != len(REG["events"]): out.append("an event is listed twice")
    if REG["versions"]["current"] not in [v["id"] for v in REG["versions"]["known"]]: out.append("the current version is not known")
    if sum(REG["webhooks"]["waits_s"]) > REG["webhooks"]["give_up_hours"] * 3600: out.append("the last try is after giving up")
    return out


def deeper(v, most):
    """Whether a body is nested deeper than `most` levels; it stops looking as soon as it is."""
    level = [v]
    for _ in range(most):
        level = [x for y in level if isinstance(y, (dict, list)) for x in (y.values() if isinstance(y, dict) else y)]
        if not level: return False
    return any(isinstance(x, (dict, list)) for x in level)
