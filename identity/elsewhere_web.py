"""The addresses other companies' apps and libraries call for Continue with LynkOmni (build section 11), in the exact words and status codes of the
standards: OpenID Connect Core and Discovery, OAuth 2.0 (RFC 6749, 6750, 7009, 8628, 9126, 9207, 9449), FedCM and OpenID4VCI. It only reads the request and
writes the answer; every rule is the engine's (identity/elsewhere.py and its parts). tests/test_elsewhere_conformance.py walks it as the official tests do.

Kept here: a wrong app or return address is told to the person on LynkOmni's own page and never sends the browser anywhere; nothing with a key or a fact is
ever kept by a browser or a proxy; a word sent twice is refused; words LynkOmni does not know are passed over, as the standard asks."""
import base64, json
from urllib.parse import parse_qsl, quote, unquote_plus, urlsplit

from core import elsewhere as E, ways_in as W

STATUS = {"invalid_client": 401, "invalid_token": 401, "slow_down": 400, "temporarily_unavailable": 503}
PRIVATE = {"cache-control": "no-store", "pragma": "no-cache", "x-content-type-options": "nosniff"}
OPEN = {"cache-control": "public, max-age=3600", "access-control-allow-origin": "*", "x-content-type-options": "nosniff"}
ASKED = ("client_id", "redirect_uri", "scope", "state", "code_challenge", "code_challenge_method", "response_type", "nonce", "max_age", "prompt")


class Web:
    def __init__(s, e): s.e = e
    def handle(s, method, url, headers=None, body="", person=None, session=None, now=None):
        """One request: (status, headers, body). `person` and `session` are the signed-in person of the ordinary cookie, already checked by the device session."""
        from identity.elsewhere import Refused
        h = {k.lower(): v for k, v in (headers or {}).items()}; u = urlsplit(url); head = method.upper() == "HEAD"; method = "GET" if head else method.upper()
        want = ROUTES.get(u.path) or (ROUTES.get("/cards/status/") if u.path.startswith("/cards/status/") else None)
        if not want: return s._say(404, {"error": "not_found"})
        if method not in want[0]: return 405, {**PRIVATE, "allow": ", ".join(want[0])}, ""
        try:
            q = s._form(u.query); f = s._form(body) if method == "POST" and u.path != "/cards/card" else {}
            if method == "POST" and u.path != "/cards/card" and not h.get("content-type", "").startswith("application/x-www-form-urlencoded"): raise Refused("invalid_request", "send application/x-www-form-urlencoded")
            out = getattr(s, want[1])(h=h, q=q, f=f, u=u, body=body, person=person, session=session, now=now)
        except Refused as x: out = s._refused(x, h, u.path)
        except LookupError: out = s._say(404, {"error": "not_found"})
        except PermissionError: out = s._say(401, {"error": "access_denied"})
        except ValueError as x: out = s._say(400, {"error": "invalid_request", "error_description": str(x)})
        return (*out[:2], "") if head else out
    # ---- reading and writing
    @staticmethod
    def _say(status, doc, extra=PRIVATE): return status, {"content-type": "application/json; charset=utf-8", **extra}, json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    @staticmethod
    def _form(text):
        from identity.elsewhere import Refused
        try: pairs = parse_qsl(text or "", keep_blank_values=False, max_num_fields=60, strict_parsing=bool(text))
        except ValueError: raise Refused("invalid_request", "this request cannot be read") from None
        if len({k for k, _ in pairs}) != len(pairs): raise Refused("invalid_request", "a word was sent twice")
        return dict(pairs)
    def _refused(s, x, h, path):
        if x.back and path == "/authorize": return 303, {**PRIVATE, "location": x.back}, ""
        code = STATUS.get(x.code, 400); more = {}
        if path == "/authorize": return code if code != 401 else 400, PRIVATE, json.dumps({"page": "cannot_open", "why": x.code})
        if path == "/userinfo": more = {"www-authenticate": f'{"DPoP" if h.get("authorization", "").lower().startswith("dpop") else "Bearer"} error="{x.code}"'}
        elif code == 401 and h.get("authorization", "").lower().startswith("basic "): more = {"www-authenticate": 'Basic realm="LynkOmni"'}
        return s._say(code, {"error": x.code, "error_description": x.why}, {**PRIVATE, **more})
    def _app(s, h, f):
        """(the app, its secret or signed assertion). One way of proving itself at a time."""
        from identity.elsewhere import Refused
        auth = h.get("authorization", "")
        if auth.lower().startswith("basic "):
            if f.get("client_secret") or f.get("client_assertion"): raise Refused("invalid_request", "prove yourself in one way only")
            try: a, _, b = base64.b64decode(auth[6:], validate=True).decode().partition(":")
            except ValueError: raise Refused("invalid_client", "this cannot be read") from None
            a, b = unquote_plus(a), unquote_plus(b)
            if f.get("client_id") not in (None, a): raise Refused("invalid_request", "two different apps were named")
            return a, b
        if f.get("client_assertion"):
            if f.get("client_assertion_type") != "urn:ietf:params:oauth:client-assertion-type:jwt-bearer": raise Refused("invalid_client", "this kind of proof is not known")
            try: a = json.loads(E.unb64(f["client_assertion"].split(".")[1]))["sub"]
            except (IndexError, KeyError, TypeError, ValueError): raise Refused("invalid_client", "this cannot be read") from None
            return a, f["client_assertion"]
        if not f.get("client_id"): raise Refused("invalid_client", "say which app you are")
        if f.get("client_secret"): raise Refused("invalid_client", "send the secret in the Authorization header")
        return f["client_id"], None

    # ---- signing in
    def discovery(s, **_): return s._say(200, E.discovery(), OPEN)
    def keys(s, now, **_): return s._say(200, s.e.keys(now), OPEN)
    def authorize(s, q, f, person, session, now, **_):
        """The browser comes here. The answer is LynkOmni's own page for this request, or the way back when nothing needs asking."""
        from identity.elsewhere import Refused
        a = {**q, **f}; app = a.get("client_id", "")
        if a.get("ask"): return 200, PRIVATE, json.dumps({"page": "yes", "ask": a["ask"]})      # the page itself is ts/src/elsewhereview.ts elYesHtml
        if a.get("request_uri"): ask = s.e.ask_pushed(app, a["request_uri"], now)
        else:
            if "request" in a: s.e._look(app, a.get("redirect_uri"), a.get("scope"), a.get("state"), a.get("code_challenge")); raise Refused("request_not_supported", "send the request itself", E.back(a["redirect_uri"], error="request_not_supported", state=a.get("state")))
            r = {k: a[k] for k in ASKED[1:] if k in a}; [r.setdefault(k, None) for k in ("redirect_uri", "scope", "state", "code_challenge")]; r.setdefault("response_type", None); r.setdefault("code_challenge_method", "plain")
            if r.get("prompt") == "none": r.pop("prompt"); r.pop("max_age", None); return 303, {**PRIVATE, "location": s.e.silent(app, person, session, now, **r)}, ""
            ask = s.e.ask(app, now=now, **r)
        return 303, {**PRIVATE, "location": f"{E.ISSUER}/authorize?ask={quote(ask)}"}, ""
    def pushed(s, h, f, now, **_):
        app, secret = s._app(h, f); r = {k: f[k] for k in ASKED[1:] if k in f}
        if "request_uri" in f: from identity.elsewhere import Refused; raise Refused("invalid_request", "send the request itself")
        r.setdefault("code_challenge_method", "plain"); r.setdefault("response_type", None); return s._say(201, s.e.push(app, secret, now, **r))
    def token(s, h, f, now, **_):
        kind = f.get("grant_type")
        if kind == "urn:ietf:params:oauth:grant-type:pre-authorized_code": return s._say(200, s.e.cards.token(f.get("pre-authorized_code"), f.get("tx_code"), now))
        app, secret = s._app(h, f)
        if kind == "urn:ietf:params:oauth:grant-type:device_code": return s._say(200, s.e.plus.device_poll(app, f.get("device_code"), secret, now, h.get("dpop")))
        return s._say(200, s.e.token(app, f.get("code"), f.get("redirect_uri"), f.get("code_verifier"), secret, kind or "", now, f.get("refresh_token"), h.get("dpop")))
    def userinfo(s, h, now, **_):
        kind, _, tok = h.get("authorization", "").partition(" ")
        if not tok or kind.lower() not in ("bearer", "dpop"): return s._say(401, {"error": "invalid_token"}, {**PRIVATE, "www-authenticate": "Bearer"})
        return s._say(200, s.e.userinfo(tok, now, h.get("dpop")))
    def revoke(s, h, f, now, **_): app, secret = s._app(h, f); s.e.revoke(app, f.get("token"), secret, now); return 200, PRIVATE, ""
    def device(s, h, f, now, **_): app, secret = s._app(h, f); return s._say(200, s.e.plus.device_start(app, secret, f.get("scope", "openid"), f.get("screen", ""), now, f.get("login_hint")))

    # ---- the browser's own window (closed until the security review)
    def _to(s, h, status, doc): return s._say(status, doc, {**PRIVATE, **({"access-control-allow-origin": h["origin"], "access-control-allow-credentials": "true", "vary": "origin"} if h.get("origin") else {})})
    @staticmethod
    def _own_cookie(h): return next((v for k, _, v in (c.strip().partition("=") for c in h.get("cookie", "").split(";")) if k == E.REG["window"]["cookie"]), None)
    def change_password(s, u, **_):
        """The standard address password managers open (catalog/ways-in.v1.json password.change_address): one step to the account's Security page."""
        return 302, {"location": W.change_password_address(u.path), "cache-control": "no-store"}, ""
    def window_root(s, **_): return s._say(200, s.e.window.root(), OPEN)
    def window_config(s, **_): return s._say(200, s.e.window.config(), OPEN)
    def window_accounts(s, h, now, **_): return s._say(200, s.e.window.accounts(h, s._own_cookie(h), now))
    def window_app(s, h, q, **_): return s._to(h, 200, s.e.window.app(q.get("client_id")))
    def window_answer(s, h, f, now, **_): return s._to(h, 200, s.e.window.answer(h, s._own_cookie(h), f, now))
    def window_stop(s, h, f, now, **_): return s._to(h, 200, s.e.window.stop(h, s._own_cookie(h), f, now))

    # ---- cards (closed until then too)
    def _cards(s):
        if not E.REG["cards"]["open"]: raise LookupError("closed")
    def cards_issuer(s, **_):
        s._cards(); return s._say(200, {"credential_issuer": E.ISSUER, "credential_endpoint": f"{E.ISSUER}/cards/card", "credential_configurations_supported": {k: {"format": "dc+sd-jwt", "vct": v["type"], "cryptographic_binding_methods_supported": ["jwk"], "credential_signing_alg_values_supported": ["ES256"], "proof_types_supported": {"jwt": {"proof_signing_alg_values_supported": ["ES256"]}}} for k, v in E.REG["cards"]["kinds"].items()}}, OPEN)
    def cards_keys(s, now, **_): s._cards(); return s._say(200, {"issuer": E.ISSUER, "jwks": s.e.cards.keys(now)}, OPEN)
    def card(s, h, body, now, **_):
        s._cards(); proof = (json.loads(body or "{}").get("proofs") or {}).get("jwt") or [""]; return s._say(200, {"credentials": [{"credential": s.e.cards.card(h.get("authorization", "").partition(" ")[2], proof[0], now)}]})
    def card_ask(s, h, q, f, now, **_):
        """An app asks (POST, proving itself); the wallet reads the question by its number (GET), without a word about the person."""
        s._cards()
        if not f: return s._say(200, s.e.cards.question(q.get("id"), now))
        app, secret = s._app(h, f); return s._say(201, s.e.cards.ask(app, secret, f.get("kind"), f.get("needs", "").split(), now, f.get("wants", "").split()))
    def card_answer(s, f, now, **_):
        s._cards(); vp = json.loads(f.get("vp_token") or "{}"); one = next(iter(vp.values()), "") if isinstance(vp, dict) else vp; s.e.cards.answer(f.get("state"), one[0] if isinstance(one, list) and one else one, now); return s._say(200, {})
    def card_result(s, h, f, now, **_): s._cards(); app, secret = s._app(h, f); return s._say(200, s.e.cards.result(app, secret, f.get("id"), now))
    def card_status(s, u, now, **_):
        s._cards(); n = u.path.rsplit("/", 1)[1]
        if not n.isdigit() or len(n) > 6: raise LookupError("list")
        return 200, {**OPEN, "content-type": "application/statuslist+jwt"}, s.e.cards.status(int(n), now)


ROUTES = {"/.well-known/openid-configuration": (("GET",), "discovery"), "/.well-known/oauth-authorization-server": (("GET",), "discovery"), "/keys": (("GET",), "keys"), "/authorize": (("GET", "POST"), "authorize"), "/par": (("POST",), "pushed"), "/token": (("POST",), "token"),
          "/userinfo": (("GET", "POST"), "userinfo"), "/revoke": (("POST",), "revoke"), "/device": (("POST",), "device"), "/.well-known/change-password": (("GET",), "change_password"), "/.well-known/web-identity": (("GET",), "window_root"), "/window/config.json": (("GET",), "window_config"), "/window/accounts": (("GET",), "window_accounts"),
          "/window/app": (("GET",), "window_app"), "/window/answer": (("POST",), "window_answer"), "/window/stop": (("POST",), "window_stop"), "/.well-known/openid-credential-issuer": (("GET",), "cards_issuer"), "/.well-known/jwt-vc-issuer": (("GET",), "cards_keys"), "/cards/card": (("POST",), "card"), "/cards/ask": (("GET", "POST"), "card_ask"), "/cards/answer": (("POST",), "card_answer"), "/cards/result": (("POST",), "card_result"), "/cards/status/": (("GET",), "card_status")}
