"""Continue with LynkOmni: the pure rules (catalog/sign-in-elsewhere.v1.json; build section 11). What an app may register and ask, and the signed answer
in the open standards OpenID Connect and OAuth 2.0: code flow with PKCE (S256) only, ES256 signatures."""
import base64, hashlib, hmac, json, os, re
from urllib.parse import urlencode, urlsplit

from core import developers as D

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "sign-in-elsewhere.v1.json"), encoding="utf-8") as _f: REG = json.load(_f)
LIM, FACTS, ISSUER, STAY = REG["limits"], REG["facts"], REG["issuer"], REG["stay"]["scope"]
b64 = lambda raw: base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
unb64 = lambda s: base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def redirect_problem(url, test=False):
    """Why an app may not be answered at this address, or None. A developer's own computer only for the app's own team."""
    if not isinstance(url, str) or len(url) > 500 or re.search(r"[\s\\*\x00-\x20\x7f-\uffff]", url): return "not_an_address"
    if test and re.fullmatch(r"http://(localhost|127\.0\.0\.1)(:\d{1,5})?(/[^#]*)?", url): return None
    return D.endpoint_problem(url)


def open_facts():
    """The facts that can be asked now: LynkCheck's yes-only proofs join only while a country is open for them."""
    return {**FACTS, **({k: v for k, v in REG["proofs"].items() if isinstance(v, dict)} if REG["proofs"]["open_in"] else {})}
def widen(scope, registered):
    """The standard word profile, read as those of its facts the app registered."""
    return " ".join(x for w in (scope or "").split() for x in ([f for f in REG["profile"] if f in registered] if w == "profile" else [w]))
def facts(scope):
    """The facts a request names, in the register's order; ValueError for one LynkOmni never gives."""
    FACTS = open_facts(); asked = set((scope or "").split()) - {STAY}
    if "openid" not in asked: raise ValueError("openid")
    if asked - set(FACTS): raise ValueError(sorted(asked - set(FACTS))[0])
    return [f for f in FACTS if f in asked]


def again(max_age, prompt):
    """How fresh the person's own proof must be, in seconds, when an app asks to check again (OpenID Connect max_age and prompt); None when it does not ask."""
    if prompt == "none": raise ValueError("LynkOmni always shows its own page")
    if prompt not in (None, "login", "consent"): raise ValueError("prompt")
    if prompt == "login": return 0
    if max_age is None: return None
    if not re.fullmatch(r"\d{1,9}", str(max_age)): raise ValueError("max_age")
    return int(max_age)
def may_join(signed_in_there, claims, app, now):
    """What another company's app asks before it joins LynkOmni to an account it already has: the person is signed in there and here, just now. The same email address is never proof."""
    return bool(signed_in_there) and bool(claims) and claims.get("iss") == ISSUER and claims.get("aud") == app and claims.get("exp", 0) > now and now - claims.get("auth_time", 0) <= LIM["ask_s"]


def challenge(verifier): return b64(hashlib.sha256(verifier.encode()).digest())
def verifier_ok(verifier, kept): return isinstance(verifier, str) and re.fullmatch(r"[A-Za-z0-9._~-]{43,128}", verifier) is not None and hmac.compare_digest(challenge(verifier), kept)


def looks_needed(asked): return 2 if "email" in asked else 1
def check(x):
    """What is still to do before everyone can sign in with an app: each point with whether it is done and whether it must be."""
    return [{"id": i, "done": bool(x.get(i)), "must": m} for i, m in REG["checks"].items()]
def sample(who, asked):
    """What a made-up person of the practice place gives: always the same number, so an app can try a second visit."""
    p = REG["practice"]["people"][who]; v = {**REG["practice"]["facts"], "email": p.get("email", REG["practice"]["facts"]["email"])}
    out = {"sub": f"practice-{who}"}
    for f in asked:
        if f != "openid" and f in v: out[FACTS[f]["claims"][0]] = v[f]
        if f == "email": out["email_verified"] = True
    return out


def back(url, iss=ISSUER, **answer):
    """The registered address with the answer behind it; who answers is always named (RFC 9207), so answers of two providers are never mixed up."""
    return url + ("&" if urlsplit(url).query else "?") + urlencode({**{k: v for k, v in answer.items() if v is not None}, "iss": iss})


def new_key():
    from cryptography.hazmat.primitives.asymmetric import ec
    return format(ec.generate_private_key(ec.SECP256R1()).private_numbers().private_value, "064x")
def _private(key):
    from cryptography.hazmat.primitives.asymmetric import ec
    return ec.derive_private_key(int(key, 16), ec.SECP256R1())
def public(key):
    """The public half as other companies read it (JWK); its name is its own fingerprint (RFC 7638)."""
    n = _private(key).public_key().public_numbers(); j = {"crv": "P-256", "kty": "EC", "x": b64(n.x.to_bytes(32, "big")), "y": b64(n.y.to_bytes(32, "big"))}
    return {**j, "use": "sig", "alg": "ES256", "kid": b64(hashlib.sha256(json.dumps(j, sort_keys=True, separators=(",", ":")).encode()).digest())}


def assertion(key, app, now, jti=None):
    """How an app at the high level proves itself: signed with its own key, for LynkOmni only, used once (private_key_jwt, RFC 7523)."""
    return _signed(key, {"alg": "ES256", "typ": "JWT"}, {"iss": app, "sub": app, "aud": ISSUER, "iat": int(now), "exp": int(now) + 60, "jti": jti or b64(os.urandom(12))})
def assertion_of(token, jwk, app, now):
    """The assertion's own number when it is good, else None. The caller keeps the number, so it works once."""
    c = _checked(token, jwk)
    if not c or c.get("iss") != app or c.get("sub") != app or c.get("aud") != ISSUER or not isinstance(c.get("exp"), int) or not now < c["exp"] <= now + 300: return None
    return c["jti"] if isinstance(c.get("jti"), str) and 8 <= len(c["jti"]) <= 100 else None


def new_rsa():
    from cryptography.hazmat.primitives import serialization as S
    from cryptography.hazmat.primitives.asymmetric import rsa
    return rsa.generate_private_key(65537, 2048).private_bytes(S.Encoding.PEM, S.PrivateFormat.PKCS8, S.NoEncryption()).decode()
def _rsa(key):
    from cryptography.hazmat.primitives.serialization import load_pem_private_key
    return load_pem_private_key(key.encode(), None)
def public_rsa(key):
    n = _rsa(key).public_key().public_numbers(); j = {"e": b64(n.e.to_bytes(3, "big")), "kty": "RSA", "n": b64(n.n.to_bytes(256, "big"))}
    return {**j, "use": "sig", "alg": "RS256", "kid": b64(hashlib.sha256(json.dumps(j, sort_keys=True, separators=(",", ":")).encode()).digest())}
def sign_rsa(key, claims):
    """The same answer for a library that only knows the older RS256."""
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding
    text = ".".join(b64(json.dumps(x, separators=(",", ":"), ensure_ascii=False).encode()) for x in ({"alg": "RS256", "kid": public_rsa(key)["kid"], "typ": "JWT"}, claims)); return text + "." + b64(_rsa(key).sign(text.encode(), padding.PKCS1v15(), hashes.SHA256()))
def _read_rsa(token, jwk):
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    try:
        a, b, c = token.split(".")
        if json.loads(unb64(a)).get("alg") != "RS256": return None
        rsa.RSAPublicNumbers(int.from_bytes(unb64(jwk["e"]), "big"), int.from_bytes(unb64(jwk["n"]), "big")).public_key().verify(unb64(c), f"{a}.{b}".encode(), padding.PKCS1v15(), hashes.SHA256()); return json.loads(unb64(b))
    except (InvalidSignature, AttributeError, KeyError, TypeError, ValueError): return None


def _signed(key, head, claims):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    text = ".".join(b64(json.dumps(x, separators=(",", ":"), ensure_ascii=False).encode()) for x in (head, claims))
    r, s = utils.decode_dss_signature(_private(key).sign(text.encode(), ec.ECDSA(hashes.SHA256()))); return text + "." + b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))
def _checked(token, jwk):
    """The claims when this public key signed them with ES256, else None. The key never comes from the token's own words except in a proof."""
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    try:
        a, b, c = token.split("."); sig = unb64(c)
        if json.loads(unb64(a)).get("alg") != "ES256" or len(sig) != 64: return None
        pub = ec.EllipticCurvePublicNumbers(int.from_bytes(unb64(jwk["x"]), "big"), int.from_bytes(unb64(jwk["y"]), "big"), ec.SECP256R1()).public_key()
        pub.verify(utils.encode_dss_signature(int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big")), f"{a}.{b}".encode(), ec.ECDSA(hashes.SHA256())); return json.loads(unb64(b))
    except (InvalidSignature, AttributeError, KeyError, TypeError, ValueError): return None
def sign(key, claims, typ="JWT"): return _signed(key, {"alg": "ES256", "kid": public(key)["kid"], "typ": typ}, claims)
def read(token, keys):
    """What another company's app does with an answer: the claims when one of LynkOmni's public keys signed them, else None."""
    try: kid = json.loads(unb64(token.split(".")[0]))["kid"]
    except (AttributeError, KeyError, TypeError, ValueError): return None
    k = next((k for k in keys if k["kid"] == kid), None); return (_read_rsa if k["kty"] == "RSA" else _checked)(token, k) if k else None


def thumb(j):
    """The fingerprint of an app's own public key (RFC 7638), P-256 only; None for anything else."""
    try:
        if j["kty"] != "EC" or j["crv"] != "P-256" or "d" in j or len(unb64(j["x"])) != 32 or len(unb64(j["y"])) != 32: return None
        return b64(hashlib.sha256(json.dumps({k: j[k] for k in ("crv", "kty", "x", "y")}, sort_keys=True, separators=(",", ":")).encode()).digest())
    except (KeyError, TypeError, ValueError): return None


def proof(key, method, url, now, access=None, jti=None):
    """What an app sends with a request to show it still holds its own key (DPoP, RFC 9449): for this method, this address, this moment and this token."""
    pub = {k: public(key)[k] for k in ("kty", "crv", "x", "y")}
    claims = {"jti": jti or b64(os.urandom(12)), "htm": method, "htu": url, "iat": int(now), **({"ath": b64(hashlib.sha256(access.encode()).digest())} if access else {})}
    return _signed(key, {"alg": "ES256", "typ": "dpop+jwt", "jwk": pub}, claims)
def proof_of(token, method, url, now, access=None):
    """(the key's fingerprint, the proof's own number) of a good proof, else None. The caller keeps the number, so a proof works once."""
    try: head = json.loads(unb64(token.split(".")[0])); t = thumb(head["jwk"])
    except (AttributeError, IndexError, KeyError, TypeError, ValueError): return None
    if not t or head.get("typ") != "dpop+jwt": return None
    c = _checked(token, head["jwk"])
    if not c or c.get("htm") != method or c.get("htu") != url or not isinstance(c.get("iat"), int) or abs(now - c["iat"]) > LIM["proof_s"] or not isinstance(c.get("jti"), str) or not 8 <= len(c["jti"]) <= 100: return None
    if (b64(hashlib.sha256(access.encode()).digest()) if access else None) != c.get("ath"): return None
    return t, c["jti"]


def discovery():
    """The page every sign-in library reads first: /.well-known/openid-configuration."""
    return {"issuer": ISSUER, "authorization_endpoint": ISSUER + "/authorize", "token_endpoint": ISSUER + "/token", "userinfo_endpoint": ISSUER + "/userinfo", "jwks_uri": ISSUER + "/keys", "revocation_endpoint": ISSUER + "/revoke", "device_authorization_endpoint": ISSUER + "/device", "pushed_authorization_request_endpoint": ISSUER + "/par",
            "scopes_supported": [*open_facts(), "profile", STAY], "claims_supported": [c for f in open_facts().values() for c in f["claims"]], "response_types_supported": ["code"], "response_modes_supported": ["query"], "grant_types_supported": ["authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:device_code"], "subject_types_supported": ["pairwise"],
            "id_token_signing_alg_values_supported": ["ES256", "RS256"], "token_endpoint_auth_methods_supported": ["client_secret_basic", "private_key_jwt", "none"], "token_endpoint_auth_signing_alg_values_supported": ["ES256"], "prompt_values_supported": ["none", "login", "consent"], "code_challenge_methods_supported": ["S256"], "dpop_signing_alg_values_supported": ["ES256"], "authorization_response_iss_parameter_supported": True, "backchannel_logout_supported": True, "backchannel_logout_session_supported": False}


def inside_app(agent="", dest=""):
    """Is the page inside another app's window or another page's frame, where that app could read what is typed? The browser says so itself: its own words
    for a built-in window, and Sec-Fetch-Dest for a frame. Both are signs, not proof, so nothing else here rests on them."""
    a = agent or ""
    return dest in ("iframe", "frame", "embed", "object") or "; wv)" in a or bool(re.search(r"\((iPhone|iPad|iPod)[^)]*\).*AppleWebKit(?!.*Safari/)", a))
