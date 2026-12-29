"""Ready-made provider connections: add the keys the provider gives, press Test, and LynkOmni talks to it.

Each connector in providers/connectors.v1.json describes a provider's test and live addresses, how its requests are signed,
a harmless test call, how its notices (webhooks and callbacks) are checked, and how LynkOmni's operations (charge, status,
refund, send, check, topup, order, search, quote) map onto its API. This file turns that description into working calls.

Rules kept here:
- Keys are never stored in the repository or in a record: a connection keeps only the names of its keys, and the values are
  read from the secret store at call time. Nothing returned by this module contains a key.
- A request that moves money carries an idempotency key derived from LynkOmni's own key, so a retry never charges twice.
- Nothing is ever reported as confirmed until the provider says so: a new request is "sent"; only the provider's own status
  (or a notice checked against its signature and then confirmed by a status call) gives "confirmed" or "failed". The states
  are the five user states only: queued, sent, accepted, confirmed, failed.
- Money is integer minor units. A provider that wants major units gets an exact decimal string worked out with whole numbers.
"""
import base64, datetime, hashlib, hmac, json, os, re, time, urllib.parse, urllib.request, uuid

HERE = os.path.dirname(os.path.abspath(__file__))
CONNECTORS = os.path.join(HERE, "connectors.v1.json")
ENVS = ("test", "live")
STATES = ("queued", "sent", "accepted", "confirmed", "failed")
_CACHE = {}


def connectors():
    if "c" not in _CACHE:
        with open(CONNECTORS, encoding="utf-8") as f:
            _CACHE["c"] = json.load(f)["connectors"]
    return _CACHE["c"]


def manifest(cid):
    return connectors()[cid]


def key_names(cid):
    """The names of the keys staff must add for this connector (never their values)."""
    a = manifest(cid)["auth"]
    names = [a[k] for k in ("user", "client_id", "secret", "subscription_key", "partner") if a.get(k)]
    names += list(a.get("login", {}).values()) + list(a.get("keys", {}).values()) + a.get("extra", [])
    w = manifest(cid)["webhook"]
    names += [w[k] for k in ("secret", "public_key") if w.get(k) and w[k] not in names]
    return list(dict.fromkeys(names))


def secret_ref(provider, env, name, country=None):
    """Where a key lives in the secret store. Records keep this reference, never the key."""
    if env not in ENVS:
        raise ValueError("env must be test or live")
    scope = f"{provider}/{country}" if country else provider
    return f"secret://providers/{scope}/{env}/{name}"


class MemorySecrets:
    """A secret store kept in memory, for tests and local runs. Production uses the cloud secret manager behind the same get()."""
    def __init__(self, values=None):
        self._v = dict(values or {})
    def put(self, ref, value):
        self._v[ref] = value
    def get(self, ref):
        if ref not in self._v:
            raise KeyError(f"missing key {ref}")
        return self._v[ref]
    def has(self, ref):
        return ref in self._v
    def drop(self, ref):
        self._v.pop(ref, None)


def urllib_transport(method, url, headers, body, timeout=20):
    """The real network call, used in the cloud. Tests pass their own transport."""
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:  # nosec B310: https addresses from the connector register only
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers or {}), e.read() or b""


def major_string(minor, currency):
    """Exact major-unit string from integer minor units, without floats: 1050 USD -> '10.50', 500 RWF -> '500'."""
    from core.money import CURRENCIES
    d = CURRENCIES[currency]
    if not isinstance(minor, int):
        raise TypeError("amounts are whole minor units")
    sign, n = ("-" if minor < 0 else ""), abs(minor)
    if d == 0:
        return f"{sign}{n}"
    q, r = divmod(n, 10 ** d)
    return f"{sign}{q}.{r:0{d}d}"


def minor_exact(major, currency):
    """Whole minor units from a provider's major-unit text ('-10.5' USD -> -1050), or None when it is not exactly that many: never rounded."""
    from core.money import CURRENCIES
    m = re.fullmatch(r"(-?)(\d{1,15})(?:\.(\d{1,8}))?", str(major))
    if not m or currency not in CURRENCIES:
        return None
    d, part = CURRENCIES[currency], (m[3] or "").rstrip("0")
    if len(part) > d:
        return None
    n = int(m[2]) * 10 ** d + int(part.ljust(d, "0") or 0)
    return -n if m[1] else n


def major_whole(minor, currency):
    from core.money import CURRENCIES
    d = CURRENCIES[currency]
    q, r = divmod(minor, 10 ** d)
    if r:
        raise ValueError("this provider takes whole units only; the amount has a fraction")
    return q


def _get_path(obj, path):
    cur = obj
    for part in path.split("."):
        if isinstance(cur, list):
            cur = cur[int(part)]
        elif isinstance(cur, dict):
            cur = cur.get(part)
        else:
            return None
        if cur is None:
            return None
    return cur


def _parts(fields):
    """A form of several parts, each as it is (a dict as JSON); the line between them never occurs inside one."""
    data = {k: v if isinstance(v, bytes) else (json.dumps(v, separators=(",", ":")) if isinstance(v, (dict, list)) else str(v)).encode() for k, v in fields.items()}
    line = "lynk" + hashlib.sha256(b"".join(data.values())).hexdigest()[:40]
    body = b"".join(b"--%s\r\nContent-Disposition: form-data; name=\"%s\"\r\n\r\n%s\r\n" % (line.encode(), k.encode(), v) for k, v in data.items())
    return body + b"--%s--\r\n" % line.encode(), f"multipart/form-data; boundary={line}"


def render(template, ctx):
    """Fill {names} from ctx. A string that is exactly one {name} keeps the value's own type (number, list, true or false)."""
    if isinstance(template, dict):
        return {k: render(v, ctx) for k, v in template.items()}
    if isinstance(template, list):
        return [render(v, ctx) for v in template]
    if isinstance(template, str):
        if template.startswith("{") and template.endswith("}") and template.count("{") == 1:
            name = template[1:-1]
            if name not in ctx:
                raise KeyError(f"missing value {name}")
            return ctx[name]
        try:
            return template.format_map(_Strict(ctx))
        except KeyError as e:
            raise KeyError(f"missing value {e.args[0]}") from None
    return template


def aws_sign(method, url, headers, body, key_id, secret, region, service, stamp):
    """Amazon's published request signing, version 4: the same headers with X-Amz-Date and Authorization added. The key itself is never sent.
    `stamp` is the time as 20150830T123600Z; every header handed in is signed."""
    u = urllib.parse.urlsplit(url); h = {**headers, "X-Amz-Date": stamp}; seen = {**{k.lower(): " ".join(str(v).split()) for k, v in h.items()}, "host": u.netloc}
    names = ";".join(sorted(seen)); query = "&".join(sorted(f"{urllib.parse.quote(k, safe='-_.~')}={urllib.parse.quote(v, safe='-_.~')}" for k, v in urllib.parse.parse_qsl(u.query, keep_blank_values=True)))
    asked = "\n".join([method, u.path or "/", query, *(f"{k}:{seen[k]}" for k in sorted(seen)), "", names, hashlib.sha256(body or b"").hexdigest()])
    scope = f"{stamp[:8]}/{region}/{service}/aws4_request"; to_sign = "\n".join(["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(asked.encode()).hexdigest()])
    k = ("AWS4" + secret).encode()
    for part in (stamp[:8], region, service, "aws4_request"):
        k = hmac.new(k, part.encode(), hashlib.sha256).digest()
    return {**h, "Authorization": f"AWS4-HMAC-SHA256 Credential={key_id}/{scope}, SignedHeaders={names}, Signature={hmac.new(k, to_sign.encode(), hashlib.sha256).hexdigest()}"}


class _Strict(dict):
    def __missing__(self, k):
        raise KeyError(k)


def _form(body):
    flat = {k: (json.dumps(v) if isinstance(v, (dict, list)) else ("true" if v is True else "false" if v is False else str(v))) for k, v in body.items()}
    return urllib.parse.urlencode(flat).encode()


class Connector:
    """One provider connection in one environment (test or live), for one country when the keys are per country."""

    def __init__(self, cid, env, refs, secrets, transport=None, clock=None):
        if env not in ENVS:
            raise ValueError("env must be test or live")
        self.cid, self.env, self.m = cid, env, manifest(cid)
        self.refs, self.secrets = dict(refs), secrets
        self.transport = transport or urllib_transport
        self.clock = clock or time.time
        self._token = None

    # keys are read only at call time and never kept on the object beyond a short-lived access token
    def _key(self, name):
        if not name:
            return ""
        if name not in self.refs:
            raise KeyError(f"key {name} is not added for {self.cid}")
        return self.secrets.get(self.refs[name])

    def _extra(self):
        return {n: self._key(n) for n in self.m["auth"].get("extra", [])}

    def base(self):
        return render(self.m["base"][self.env], self._extra())

    def _token_for(self, a):
        now = self.clock()
        if self._token and self._token[1] > now + 30:
            return self._token[0]
        scheme = a["scheme"]
        if scheme == "momo_token":
            basic = base64.b64encode(f"{self._key(a['user'])}:{self._key(a['secret'])}".encode()).decode()
            status, _, body = self.transport("POST", self.base() + a["token_path"], {"Authorization": "Basic " + basic, "Ocp-Apim-Subscription-Key": self._key(a["subscription_key"])}, b"")
        elif scheme == "daraja_token":
            basic = base64.b64encode(f"{self._key(a['client_id'])}:{self._key(a['secret'])}".encode()).decode()
            status, _, body = self.transport("GET", self.base() + a["token_path"], {"Authorization": "Basic " + basic}, None)
        elif scheme == "token_login":                          # a sign-in call with the provider's own field names, as a form or as headers
            sent = {field: self._key(name) for field, name in a["login"].items()}
            if a["login_as"] == "headers":
                status, _, body = self.transport("POST", self.base() + a["token_path"], {"Content-Type": "application/json", **sent}, b"")
            else:
                status, _, body = self.transport("POST", self.base() + a["token_path"], {"Content-Type": "application/x-www-form-urlencoded"}, urllib.parse.urlencode(sent).encode())
        else:
            url = a.get("token_url") or (self.base() + a["token_path"])
            url = url[self.env] if isinstance(url, dict) else url          # some keep a separate sign-in address for tests
            fields = {"client_id": self._key(a["client_id"]), "client_secret": self._key(a["secret"]), "grant_type": "client_credentials"}
            if a.get("audience"):
                fields["audience"] = a["audience"][self.env]
            if a.get("token_body") == "form":
                status, _, body = self.transport("POST", url, {"Content-Type": "application/x-www-form-urlencoded"}, urllib.parse.urlencode(fields).encode())
            else:
                status, _, body = self.transport("POST", url, {"Content-Type": "application/json"}, json.dumps(fields).encode())
        if status >= 300:
            raise PermissionError(f"{self.cid}: the provider refused the keys (HTTP {status})")
        data = json.loads(body or b"{}")
        tok = data.get(a.get("token_field", "access_token")) or _get_path(data, "data.access_token")
        if not tok:
            raise PermissionError(f"{self.cid}: no access token came back")
        ttl = int(data.get("expires_in") or _get_path(data, "data.expires_in") or a.get("token_s", 300))
        self._token = (tok, now + ttl)
        return tok

    def headers(self):
        a, h = self.m["auth"], {"Accept": self.m["auth"].get("accept", "application/json")}
        s = a["scheme"]
        if s == "bearer":
            h["Authorization"] = "Bearer " + self._key(a["secret"])
        elif s == "basic":
            user = self._key(a["user"])
            pw = "" if a.get("secret_is_user") else self._key(a["secret"])
            h["Authorization"] = "Basic " + base64.b64encode(f"{user}:{pw}".encode()).decode()
        elif s == "header":
            h[a["header"]] = self._key(a["secret"])
        elif s == "key_headers":                               # several keys, each in its own header
            h.update({name: self._key(k) for name, k in a["keys"].items()})
        elif s == "token_header":
            h[a["header"]] = a["prefix"] + self._key(a["secret"])
        elif s in ("oauth2_client_credentials", "daraja_token"):
            h["Authorization"] = "Bearer " + self._token_for(a)
        elif s == "token_login":
            h[a.get("header", "Authorization")] = a.get("prefix", "") + self._token_for(a)
        elif s == "momo_token":
            h["Authorization"] = "Bearer " + self._token_for(a)
            h["Ocp-Apim-Subscription-Key"] = self._key(a["subscription_key"])
            h["X-Target-Environment"] = self._key("target_environment") if "target_environment" in self.refs else "sandbox"
        elif s in ("smile_signature", "user_consent", "aws_sigv4"):
            pass  # signed in the body; or each call carries the key of the one person who gave their consent
        else:
            raise ValueError(f"unknown auth scheme {s}")
        h.update(a.get("headers", {}))
        return h

    def _ctx(self, params):
        ctx = dict(self._extra())
        ctx.update(params)
        a = self.m["auth"]
        if a["scheme"] == "smile_signature":
            ts = datetime.datetime.fromtimestamp(self.clock(), datetime.timezone.utc).isoformat()
            pid = self._key(a["partner"])
            ctx.update(partner_id=pid, smile_timestamp=ts, smile_signature=smile_signature(self._key(a["secret"]), pid, ts))
        if "short_code" in ctx and "passkey" in ctx:
            stamp = datetime.datetime.fromtimestamp(self.clock(), datetime.timezone(datetime.timedelta(hours=3))).strftime("%Y%m%d%H%M%S")
            ctx.update(daraja_timestamp=stamp, daraja_password=base64.b64encode(f"{ctx['short_code']}{ctx['passkey']}{stamp}".encode()).decode())
        ctx.setdefault("now_iso", datetime.datetime.fromtimestamp(self.clock(), datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
        if "key" in ctx:
            ctx.setdefault("key_uuid", str(uuid.uuid5(uuid.NAMESPACE_URL, f"lynkomni:{self.cid}:{ctx['key']}")))
        if "currency" in ctx:
            ctx.setdefault("currency_lower", str(ctx["currency"]).lower())
        return ctx

    def request(self, spec, params):
        """Build one request without sending it: (method, url, headers, body bytes)."""
        ctx = self._ctx(params)
        if "amount_minor" in params:
            enc, cur, minor = spec.get("amount", "minor"), params["currency"], params["amount_minor"]
            if enc == "minor":
                ctx["amount"] = minor
            elif enc == "major_string":
                ctx["amount"] = major_string(minor, cur)
            elif enc == "major_whole":
                ctx["amount"] = major_whole(minor, cur)
            else:
                raise ValueError(f"unknown amount form {enc}")
        url = spec.get("base", self.base()) + render(spec["path"], ctx)          # a few providers sign in at another address of theirs
        h = self.headers()
        h.update(render(spec.get("headers", {}), ctx))
        if spec.get("idempotency_header") and "key" in ctx:
            h[spec["idempotency_header"]] = f"lynk-{self.cid}-{ctx['key']}"
        if spec.get("reference_header"):
            h[spec["reference_header"]] = ctx["key_uuid"]
        body = None
        if "body" in spec:
            filled = render(spec["body"], ctx)
            if spec.get("encode") == "form":
                body, h["Content-Type"] = _form(filled), "application/x-www-form-urlencoded"
            elif spec.get("encode") == "multipart":
                body, h["Content-Type"] = _parts(filled)
            else:
                body, h["Content-Type"] = json.dumps(filled, separators=(",", ":")).encode(), spec.get("content_type", "application/json")
        a = self.m["auth"]
        if a["scheme"] == "aws_sigv4":                                    # signed last, over everything that is sent
            h = aws_sign(spec["method"], url, h, body, self._key(a["user"]), self._key(a["secret"]), self._key("region"), a["service"], datetime.datetime.fromtimestamp(self.clock(), datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ"))
        return spec["method"], url, h, body, ctx

    def health(self):
        """The harmless test call staff press Test for. Never returns a key; says only whether the provider accepted the keys."""
        spec = self.m["health"]
        try:
            if spec.get("token_only"):
                self._token_for(self.m["auth"])
                return {"ok": True, "status": 200, "detail": "keys_accepted"}
            method, url, h, body, _ = self.request(spec, {k: v for k, v in self._extra().items()} | {"health_msisdn": "0"})
            status, _, raw = self.transport(method, url, h, body)
        except (KeyError, PermissionError) as e:
            return {"ok": False, "status": None, "detail": str(e).split(":")[-1].strip()}
        ok = 200 <= status < 300 or (spec.get("optional") and status in (400, 404)) or bool(spec.get("says") and spec["says"] in (raw or b"").decode("utf-8", "replace"))      # a made-up code refused as such: the keys themselves were known
        return {"ok": bool(ok), "status": status, "detail": "keys_accepted" if ok else ("keys_refused" if status in (401, 403) else "provider_error")}

    def run(self, op, **params):
        """Send one operation. The answer is 'sent' with the provider's reference; it is never 'confirmed' here. A plain question
        (a rate, a list check) also brings back what the provider said, unread."""
        spec = self.m["ops"][op]
        method, url, h, body, ctx = self.request(spec, params)
        status, _, raw = self.transport(method, url, h, body)
        if status >= 300:
            if any(w in (raw or b"").decode("utf-8", "replace").lower() for w in spec.get("repeat_says", ())):
                return {"state": "sent", "http": status, "ref": None, "detail": "asked_before"}      # the first one went through: a repeat is never told as failed
            return {"state": "failed", "http": status, "ref": None}
        if spec.get("answer") == "@bytes":                                       # a file, handed on as it came
            return {"state": "sent", "http": status, "ref": ctx.get("key"), "answer": raw or b""}
        data = json.loads(raw or b"{}") if raw else {}
        rf = spec.get("ref", "id")
        ref = ctx["key_uuid"] if rf == "@reference" else (ctx.get("key") if rf == "@key" else _get_path(data, rf))
        out = {"state": "sent", "http": status, "ref": ref}
        if spec.get("answer"):                                       # a question the provider answers at once (a rate, a list check): its answer as it came
            if spec.get("exact"): data = json.loads(raw or b"{}", parse_float=str)      # amounts stay the text the provider wrote, never a float
            out["answer"] = data if spec["answer"] == "@all" else _get_path(data, spec["answer"])
        return out

    def status(self, ref, **params):
        """Ask the provider for the true state. Only this (or a checked notice followed by this) gives confirmed or failed."""
        spec = self.m["ops"].get("status")
        if not spec:
            return {"state": "sent", "ref": ref}
        method, url, h, body, _ = self.request(spec, dict(params, ref=ref))
        status, _, raw = self.transport(method, url, h, body)
        if status >= 300:
            return {"state": "sent", "ref": ref, "http": status}
        data = json.loads(raw or b"{}")
        got = _get_path(data, spec["state_field"])
        got = "" if got is None else str(got)
        if got in spec["confirmed"]:
            return {"state": "confirmed", "ref": ref}
        if got in spec.get("failed", []) or (spec.get("failed_other") and got and got not in spec["confirmed"]):
            return {"state": "failed", "ref": ref}
        return {"state": "accepted" if got else "sent", "ref": ref}

    def verify_notice(self, headers, body, url=None, params=None):
        """Check a webhook or callback really came from the provider. Returns True, False, or 'lookup' when the provider signs
        nothing and the notice must be confirmed with a status call. A True notice is still confirmed with status() before
        money is counted (confirm rule in the register)."""
        w = self.m["webhook"]
        hdr = {k.lower(): v for k, v in (headers or {}).items()}
        return verify(w, hdr, body, url=url, params=params, key=lambda n: self._key(n), now=self.clock())


def smile_signature(api_key, partner_id, timestamp):
    return base64.b64encode(hmac.new(api_key.encode(), (timestamp + partner_id + "sid_request").encode(), hashlib.sha256).digest()).decode()


def _timestamped(header, body, secret, now, tolerance, sign="v1"):
    parts = dict(p.split("=", 1) for p in header.split(",") if "=" in p)
    t, sig = parts.get("t") or "", parts.get(sign)
    if not t.isdigit() or not sig or abs(now - int(t)) > tolerance:
        return False
    want = hmac.new(secret.encode(), t.encode() + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(want, sig)


def verify(w, hdr, body, url=None, params=None, key=None, now=None):
    s = w["scheme"]
    body = body if isinstance(body, bytes) else (body or "").encode()
    if s == "status_lookup":
        return "lookup"
    if s in ("stripe_signature", "timestamped_hmac"):
        return _timestamped(hdr.get(w["header"].lower(), ""), body, key(w["secret"]), now or time.time(), w.get("tolerance_s", 300), w.get("sign", "v1"))
    if s == "timestamp_header_hmac":                            # the time (in milliseconds) and the body, signed together
        t, sig = hdr.get(w["time_header"].lower(), ""), hdr.get(w["header"].lower(), "")
        if not t.isdigit() or abs((now or time.time()) - int(t) / 1000) > w.get("tolerance_s", 300):
            return False
        return hmac.compare_digest(hmac.new(key(w["secret"]).encode(), t.encode() + body, hashlib.sha256).hexdigest(), sig)
    if s == "hmac_sha512_hex":
        return hmac.compare_digest(hmac.new(key(w["secret"]).encode(), body, hashlib.sha512).hexdigest(), hdr.get(w["header"].lower(), ""))
    if s == "hmac_sha256_hex":
        return hmac.compare_digest(hmac.new(key(w["secret"]).encode(), body, hashlib.sha256).hexdigest(), hdr.get(w["header"].lower(), ""))
    if s == "shared_secret_header":
        return hmac.compare_digest(key(w["secret"]), hdr.get(w["header"].lower(), ""))
    if s == "twilio_signature":
        data = url + "".join(k + v for k, v in sorted((params or {}).items()))
        want = base64.b64encode(hmac.new(key(w["secret"]).encode(), data.encode(), hashlib.sha1).digest()).decode()
        return hmac.compare_digest(want, hdr.get(w["header"].lower(), ""))
    if s == "adyen_hmac":
        item = json.loads(body)["notificationItems"][0]["NotificationRequestItem"]
        fields = [item.get("pspReference", ""), item.get("originalReference", ""), item.get("merchantAccountCode", ""), item.get("merchantReference", ""),
                  str(item["amount"]["value"]), item["amount"]["currency"], item.get("eventCode", ""), item.get("success", "")]
        want = base64.b64encode(hmac.new(bytes.fromhex(key(w["secret"])), ":".join(fields).encode(), hashlib.sha256).digest()).decode()
        return hmac.compare_digest(want, (item.get("additionalData") or {}).get("hmacSignature", ""))
    if s == "smile_signature":
        data = json.loads(body)
        want = smile_signature(key("api_key"), key("partner_id"), data.get("timestamp", ""))
        return hmac.compare_digest(want, data.get("signature", ""))
    if s == "rsa_sha256":
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding
        from cryptography.exceptions import InvalidSignature
        pub = serialization.load_pem_public_key(key(w["public_key"]).encode())
        try:
            pub.verify(base64.b64decode(hdr.get(w["header"].lower(), "")), body, padding.PKCS1v15(), hashes.SHA256())
            return True
        except (InvalidSignature, ValueError):
            return False
    raise ValueError(f"unknown notice scheme {s}")


class ConnectedProvider:
    """A payment provider behind the Provider interface (core/providers.py), built from a connector. charge() never says a
    payment succeeded: it returns 'sent' with the provider's reference, and confirm() asks the provider for the true state."""

    def __init__(self, connector, methods=(), extra=None):
        self.c, self.name, self.methods, self.extra = connector, connector.cid, tuple(methods), dict(extra or {})
        self.sent = {}

    def charge(self, amount_minor, currency, method, key):
        if key in self.sent:  # the same key never charges twice
            return self.sent[key]
        r = self.c.run("charge", amount_minor=amount_minor, currency=currency, method=method, key=key, **self.extra)
        out = {"ok": None, "state": r["state"], "ref": r["ref"], "amount_minor": amount_minor, "currency": currency}
        if r["state"] == "failed":
            out["ok"] = False
        else:
            self.sent[key] = out
        return out

    def confirm(self, key):
        got = self.sent.get(key)
        if not got:
            return {"ok": False, "state": "failed"}
        r = self.c.status(got["ref"], key=key, **self.extra)
        got.update(state=r["state"], ok=True if r["state"] == "confirmed" else (False if r["state"] == "failed" else None))
        return got

    def settlement_report(self, day):
        raise NotImplementedError("settlement reports come from the provider's report file or API once the account is open")
