"""LynkCheck's check codes (CHECK UPDATE, blueprint 117.3 C, D, E and H; catalog/checks.v1.json codes): what is signed, how a code is read
and checked with no internet, and what each state means. The TypeScript port is ts/src/checkcode.ts; the shared cases are
contract/vectors/checkcodes.v1.json (python3 tools/checkcodes_vectors.py after a change).

- A token is <payload>.<signature>[.<key payload>.<key signature>], base64url without padding. The signature is ECDSA P-256 over SHA-256, which
  every browser can check by itself. A till that sells with no internet signs with its own key, which LynkOmni signed for that business and for a time.
- The payload never holds a person's name, number or contact; a name on the paper is compared through a digest bound to this one code."""
import base64
import hashlib
import json
import unicodedata

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature

from core import checks as CK
from core.queue_tickets import ALPHABET

CODES = CK.REGISTER["codes"]
KIND = {**{d: "document.code" for d in CODES["documents"]}, "ticket": "ticket.used_once", "label": "thing.label"}
VERSION = 1
FIELDS = ("v", "code", "what", "by", "name", "at", "facts", "file", "holder", "until", "place", "day", "k")
SIGN = ec.ECDSA(hashes.SHA256(), deterministic_signing=True)


def b64(raw): return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def unb64(text):
    raw = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
    if b64(raw) != text: raise ValueError("not one way to write it")               # one token has one spelling
    return raw


def canonical(obj): return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def format_code(n):
    g, k = CODES["shape"]["groups"], CODES["shape"]["length"]; out = []
    for _ in range(g * k): n, r = divmod(n, len(ALPHABET)); out.append(ALPHABET[r])
    s = "".join(reversed(out)); return "-".join(s[i:i + k] for i in range(0, len(s), k))


def tidy(text):
    """The code a person typed or read out, in its one form; None when it cannot be one."""
    s = "".join(c for c in unicodedata.normalize("NFKC", str(text or "")).upper() if c not in " -_.·–—\t\n"); g, k = CODES["shape"]["groups"], CODES["shape"]["length"]
    return "-".join(s[i:i + k] for i in range(0, len(s), k)) if len(s) == g * k and all(c in ALPHABET for c in s) else None


def holder(code, name):
    """The name on a paper, bound to this one code: the same person on two papers cannot be joined by it."""
    s = " ".join(unicodedata.normalize("NFKC", str(name or "")).lower().split())
    return hashlib.sha256(f"lynkcheck-holder|{code}|{s}".encode()).hexdigest()[:32] if s else None


def file_digest(raw): return hashlib.sha256(raw).hexdigest()


def payload_problem(p):
    """What is wrong with a payload before it is signed, or None."""
    if set(p) - set(FIELDS): return "unknown_field"
    if p.get("v") != VERSION or tidy(p.get("code")) != p.get("code"): return "code"
    if p.get("what") not in KIND: return "what"
    if not isinstance(p.get("at"), int) or isinstance(p["at"], bool) or p["at"] <= 0: return "at"
    if not str(p.get("by") or "").strip() or not str(p.get("name") or "").strip(): return "issuer"
    f = p.get("facts") or {}
    if len(f) > CODES["most_facts"] or any(k not in CODES["facts"] or not isinstance(v, (str, int)) or isinstance(v, bool) or len(str(v)) > 80 for k, v in f.items()): return "facts"
    return None


# ---- keys and signatures
def new_key(): return ec.generate_private_key(ec.SECP256R1())
def public(key): return b64(key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint))


def hint(pub):
    """The short name of a key, written in what it signs, so a device can tell a false code from a key it has not heard of yet."""
    return hashlib.sha256(pub.encode()).hexdigest()[:8]


def _sign(key, body):
    r, s = decode_dss_signature(key.sign(body, SIGN)); return b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))


def _good(pub, body, sig):
    try:
        raw = unb64(sig)
        if len(raw) != 64: return False
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), unb64(pub)).verify(encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big")), body, ec.ECDSA(hashes.SHA256()))
        return True
    except (InvalidSignature, ValueError, TypeError): return False


def device_paper(root, pub, by, since, until):
    """LynkOmni's word that this device may sign for this business for a time."""
    body = canonical({"pub": pub, "by": by, "since": since, "until": until, "k": hint(public(root))}); return f"{b64(body)}.{_sign(root, b'lynkcheck-device|' + body)}"


def token(key, payload, paper=None):
    why = payload_problem(payload)
    if why: raise ValueError(why)
    body = canonical({k: v for k, v in {**payload, "k": hint(public(key))}.items() if v not in (None, {}, "")}); return f"{b64(body)}.{_sign(key, b'lynkcheck|' + body)}" + (f".{paper}" if paper else "")


def read(text, roots):
    """The payload of a token whose signature is good, or None. `roots` are LynkOmni's own public keys; nothing else is believed."""
    parts = str(text or "").rsplit("#", 1)[-1].strip().split(".")
    if len(parts) not in (2, 4): return None
    try:
        body = unb64(parts[0]); p = json.loads(body); keys = list(roots)
        if len(parts) == 4:
            paper = unb64(parts[2]); d = json.loads(paper)
            if not any(_good(r, b"lynkcheck-device|" + paper, parts[3]) for r in roots) or d["by"] != p.get("by") or not d["since"] <= p.get("at", 0) < d["until"]: return None
            keys = [d["pub"]]
        if not any(_good(k, b"lynkcheck|" + body, parts[1]) for k in keys): return None
        return None if canonical(p) != body or payload_problem(p) else p
    except (ValueError, KeyError, TypeError, UnicodeDecodeError): return None


def unknown_key(text, roots):
    """True when a well written code was signed with a key this device has not heard of: it needs the internet, and is not called false."""
    parts = str(text or "").rsplit("#", 1)[-1].strip().split(".")
    try: k = json.loads(unb64(parts[2] if len(parts) == 4 else parts[0])).get("k")
    except (ValueError, AttributeError, UnicodeDecodeError): return False
    return len(parts) in (2, 4) and isinstance(k, str) and k not in {hint(r) for r in roots}


# ---- what a code says
def altered(p, seen):
    """Which of the figures the checker sees on the paper differ from what was signed; an unknown one is a difference too."""
    f = p.get("facts") or {}; out = [k for k, v in (seen.get("facts") or {}).items() if str(f.get(k, "")) != str(v)]
    if seen.get("name") is not None and p.get("holder") != holder(p["code"], seen["name"]): out.append("name")
    if seen.get("file") is not None and p.get("file") != seen["file"]: out.append("file")
    return sorted(out)


def state(p, news=None, now=None, seen=None, here=None, today=None):
    """The outcome word of a good code for its kind (catalog/checks.v1.json kinds). `news` is what is known of it since it was issued:
    {state: cancelled | replaced, reason, to} , {used: {...}}, {recalled}, {too_often}."""
    n, kind = news or {}, KIND[p["what"]]
    if n.get("state") == "cancelled": return "cancelled" if kind != "thing.label" else "recalled"
    if kind == "thing.label":
        if n.get("recalled"): return "recalled"
        if p.get("until") and now is not None and now >= p["until"]: return "expired"
        return "scanned_too_often" if n.get("too_often") else "genuine"
    if kind == "ticket.used_once":
        if p.get("place") and here is not None and here != p["place"]: return "wrong_place"
        if p.get("day") and today is not None and today != p["day"]: return "wrong_day"
        return "used" if n.get("used") else "first_use"
    if n.get("state") == "replaced": return "replaced"
    if seen and altered(p, seen): return "altered"
    return "expired" if p.get("until") and now is not None and now >= p["until"] else "real"


def first_use(uses):
    """Which use stands when sites were offline: the earliest, then the device's name so that every site says the same."""
    return min(uses, key=lambda u: (u["at"], u["device"])) if uses else None


def too_often(scans, devices): return scans > CODES["label"]["most_scans"] and devices >= CODES["label"]["places_least"]
