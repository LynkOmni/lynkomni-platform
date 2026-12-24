"""Continue with LynkOmni: the pure rules (catalog/sign-in-elsewhere.v1.json; build section 11). What an app may register and ask, and the signed answer
in the open standards OpenID Connect and OAuth 2.0: code flow with PKCE (S256) only, ES256 signatures."""
import base64, hashlib, hmac, json, os, re
from urllib.parse import urlencode, urlsplit

from core import developers as D

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "sign-in-elsewhere.v1.json"), encoding="utf-8") as _f: REG = json.load(_f)
LIM, FACTS, ISSUER = REG["limits"], REG["facts"], REG["issuer"]
b64 = lambda raw: base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
unb64 = lambda s: base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def redirect_problem(url, test=False):
    """Why an app may not be answered at this address, or None. A developer's own computer only for the app's own team."""
    if not isinstance(url, str) or len(url) > 500 or re.search(r"[\s\\*\x00-\x20\x7f-\uffff]", url): return "not_an_address"
    if test and re.fullmatch(r"http://(localhost|127\.0\.0\.1)(:\d{1,5})?(/[^#]*)?", url): return None
    return D.endpoint_problem(url)


def facts(scope):
    """The facts a request names, in the register's order; ValueError for one LynkOmni never gives."""
    asked = set((scope or "").split())
    if "openid" not in asked: raise ValueError("openid")
    if asked - set(FACTS): raise ValueError(sorted(asked - set(FACTS))[0])
    return [f for f in FACTS if f in asked]


def challenge(verifier): return b64(hashlib.sha256(verifier.encode()).digest())
def verifier_ok(verifier, kept): return isinstance(verifier, str) and re.fullmatch(r"[A-Za-z0-9._~-]{43,128}", verifier) is not None and hmac.compare_digest(challenge(verifier), kept)


def back(url, **answer):
    """The registered address with the answer behind it; who answers is always named (RFC 9207), so answers of two providers are never mixed up."""
    return url + ("&" if urlsplit(url).query else "?") + urlencode({**{k: v for k, v in answer.items() if v is not None}, "iss": ISSUER})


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


def sign(key, claims, typ="JWT"):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    head = ".".join(b64(json.dumps(x, separators=(",", ":"), ensure_ascii=False).encode()) for x in ({"alg": "ES256", "kid": public(key)["kid"], "typ": typ}, claims))
    r, s = utils.decode_dss_signature(_private(key).sign(head.encode(), ec.ECDSA(hashes.SHA256()))); return head + "." + b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))


def read(token, keys):
    """What another company's app does with an answer: the claims when one of LynkOmni's public keys signed them, else None."""
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    try:
        a, b, c = token.split("."); head, sig = json.loads(unb64(a)), unb64(c); k = next(k for k in keys if k["kid"] == head["kid"])
        if head["alg"] != "ES256" or len(sig) != 64: return None
        pub = ec.EllipticCurvePublicNumbers(int.from_bytes(unb64(k["x"]), "big"), int.from_bytes(unb64(k["y"]), "big"), ec.SECP256R1()).public_key()
        pub.verify(utils.encode_dss_signature(int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big")), f"{a}.{b}".encode(), ec.ECDSA(hashes.SHA256())); return json.loads(unb64(b))
    except (InvalidSignature, StopIteration, ValueError, KeyError, TypeError): return None


def discovery():
    """The page every sign-in library reads first: /.well-known/openid-configuration."""
    return {"issuer": ISSUER, "authorization_endpoint": ISSUER + "/authorize", "token_endpoint": ISSUER + "/token", "userinfo_endpoint": ISSUER + "/userinfo", "jwks_uri": ISSUER + "/keys", "revocation_endpoint": ISSUER + "/revoke",
            "scopes_supported": list(FACTS), "claims_supported": [c for f in FACTS.values() for c in f["claims"]], "response_types_supported": ["code"], "response_modes_supported": ["query"], "grant_types_supported": ["authorization_code"], "subject_types_supported": ["pairwise"],
            "id_token_signing_alg_values_supported": ["ES256"], "token_endpoint_auth_methods_supported": ["client_secret_basic", "none"], "code_challenge_methods_supported": ["S256"], "authorization_response_iss_parameter_supported": True, "backchannel_logout_supported": True, "backchannel_logout_session_supported": False}
