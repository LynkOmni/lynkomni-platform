"""Continue with LynkOmni for organisations: the pure rules (catalog/sign-in-elsewhere.v1.json "work"; build section 11). What an owner may ask of every
work sign-in, what a work app is told about people who join and leave (SCIM 2.0, RFC 7643 and 7644), and the signed answer for older work apps that only know SAML 2.0."""
import base64, datetime as dt, hashlib, re, zlib
from xml.etree import ElementTree as X

from core.elsewhere import ISSUER, REG

W = REG["work"]
SAML, SAMLP, DS = "urn:oasis:names:tc:SAML:2.0:assertion", "urn:oasis:names:tc:SAML:2.0:protocol", "http://www.w3.org/2000/09/xmldsig#"
EXC = "http://www.w3.org/2001/10/xml-exc-c14n#"
METADATA = f"{ISSUER}/saml/metadata"


def rules(**r):
    """An owner's rules, checked. Empty means nothing more than what LynkOmni asks of everyone."""
    out = {k: r.get(k) for k in ("again_min", "hours")} | {"known_device": bool(r.get("known_device")), "countries": sorted(set(r.get("countries") or []))}
    if set(r) - set(out): raise ValueError(sorted(set(r) - set(out))[0])
    for k in ("again_min", "hours"):
        if out[k] is not None and out[k] not in W["rules"][k]: raise ValueError(k)
    if len(out["countries"]) > W["rules"]["countries_max"] or not all(re.fullmatch(r"[A-Z]{2}", c) for c in out["countries"]): raise ValueError("countries")
    return out
def refuses(rule, country, new_device):
    """Why the organisation does not let this sign-in through, or None. A country nobody can tell is not one of the chosen ones."""
    if rule["known_device"] and new_device: return "known_device"
    if rule["countries"] and country not in rule["countries"]: return "countries"
    return None


def person(number, name, role=None):
    """What a work app hears of one person: its own number for them, the display name, and the role only when the owner shares roles. Never an email address, phone number or legal name."""
    return {"schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"], "externalId": number, "userName": number, "displayName": name, "active": True, **({"roles": [{"value": role, "primary": True}]} if role else {})}
def change(doc): return {"schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"], "Operations": [{"op": "replace", "value": {k: v for k, v in doc.items() if k in ("active", "displayName", "roles")}}]}


# ---- SAML 2.0. Every element is written in its canonical form at once (exclusive canonical XML), so what is signed is exactly what is sent
def _t(s): return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\r", "&#xD;")
def _a(s): return str(s).replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;").replace("\t", "&#x9;").replace("\n", "&#xA;").replace("\r", "&#xD;")
def _at(t): return dt.datetime.fromtimestamp(int(t), dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
def b64(raw): return base64.b64encode(raw).decode()


def saml_request(text):
    """An older app's request from its web address: its number, who asks and where it wants the answer. ValueError for anything else."""
    try:
        d = zlib.decompressobj(-15); raw = d.decompress(base64.b64decode(text or "", validate=True), W["saml"]["request_max"])
        if d.unconsumed_tail or not raw: raise ValueError
        if b"<!" in raw or b"<?xml-" in raw: raise ValueError                                            # no document type, entities or comments: nothing outside the request itself
        e = X.fromstring(raw)
    except Exception: raise ValueError("this is not a SAML request") from None
    issuer = e.find(f"{{{SAML}}}Issuer"); out = {"id": e.get("ID") or "", "entity": (issuer.text or "").strip() if issuer is not None else "", "acs": e.get("AssertionConsumerServiceURL"), "again": e.get("ForceAuthn") in ("true", "1")}
    if e.tag != f"{{{SAMLP}}}AuthnRequest" or e.get("Version") != "2.0" or not re.fullmatch(r"[A-Za-z_][\w.-]{7,127}", out["id"]) or not out["entity"]: raise ValueError("this is not a SAML request")
    return out


def _assertion(i, entity, acs, req, claims, t, signature=""):
    ends = _at(t + W["saml"]["valid_s"]); facts = {k: v for k, v in claims.items() if k not in ("iss", "aud", "iat", "exp", "sub", "nonce", "auth_time", "session_expires_at") and v is not None}
    rows = "".join(f'<Attribute Name="{_a(k)}" NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:basic"><AttributeValue>{_t(str(v).lower() if isinstance(v, bool) else v)}</AttributeValue></Attribute>' for k, v in facts.items())
    over = f' SessionNotOnOrAfter="{_at(claims["session_expires_at"])}"' if claims.get("session_expires_at") else ""
    return (f'<Assertion xmlns="{SAML}" ID="{i}" IssueInstant="{_at(t)}" Version="2.0"><Issuer>{_t(METADATA)}</Issuer>{signature}'
            f'<Subject><NameID Format="urn:oasis:names:tc:SAML:2.0:nameid-format:persistent">{_t(claims["sub"])}</NameID><SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><SubjectConfirmationData InResponseTo="{_a(req)}" NotOnOrAfter="{ends}" Recipient="{_a(acs)}"></SubjectConfirmationData></SubjectConfirmation></Subject>'
            f'<Conditions NotBefore="{_at(t - 60)}" NotOnOrAfter="{ends}"><AudienceRestriction><Audience>{_t(entity)}</Audience></AudienceRestriction></Conditions>'
            f'<AuthnStatement AuthnInstant="{_at(claims["auth_time"])}" SessionIndex="{i}"{over}><AuthnContext><AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:unspecified</AuthnContextClassRef></AuthnContext></AuthnStatement>'
            + (f"<AttributeStatement>{rows}</AttributeStatement>" if rows else "") + "</Assertion>")
def _response(i, acs, req, t, status, inside=""):
    return (f'<samlp:Response xmlns:samlp="{SAMLP}" Destination="{_a(acs)}" ID="{i}" InResponseTo="{_a(req)}" IssueInstant="{_at(t)}" Version="2.0"><Issuer xmlns="{SAML}">{_t(METADATA)}</Issuer>'
            f"<samlp:Status>{status}</samlp:Status>{inside}</samlp:Response>")


def saml_key():
    """A signing key and the certificate older apps read it from."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization as s
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    k = rsa.generate_private_key(public_exponent=65537, key_size=3072); n = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "LynkOmni work apps")]); now = dt.datetime.now(dt.timezone.utc)
    c = x509.CertificateBuilder().subject_name(n).issuer_name(n).public_key(k.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now - dt.timedelta(days=1)).not_valid_after(now + dt.timedelta(days=W["saml"]["certificate_days"])).sign(k, hashes.SHA256())
    return k.private_bytes(s.Encoding.PEM, s.PrivateFormat.PKCS8, s.NoEncryption()).decode(), b64(c.public_bytes(s.Encoding.DER))


def saml_yes(key, cert, ids, entity, acs, req, claims, t):
    """The answer after a yes: one signed statement, for one app, one address and one request, good for a few minutes."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    r, i = ids; digest = b64(hashlib.sha256(_assertion(i, entity, acs, req, claims, t).encode()).digest())
    info = (f'<SignedInfo xmlns="{DS}"><CanonicalizationMethod Algorithm="{EXC}"></CanonicalizationMethod><SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"></SignatureMethod><Reference URI="#{i}">'
            f'<Transforms><Transform Algorithm="{DS}enveloped-signature"></Transform><Transform Algorithm="{EXC}"></Transform></Transforms><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></DigestMethod><DigestValue>{digest}</DigestValue></Reference></SignedInfo>')
    sig = serialization.load_pem_private_key(key.encode(), None).sign(info.encode(), padding.PKCS1v15(), hashes.SHA256())
    signature = f'<Signature xmlns="{DS}">{info.replace(chr(32) + f"xmlns={chr(34)}{DS}{chr(34)}", "", 1)}<SignatureValue>{b64(sig)}</SignatureValue><KeyInfo><X509Data><X509Certificate>{cert}</X509Certificate></X509Data></KeyInfo></Signature>'
    return _response(r, acs, req, t, '<samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"></samlp:StatusCode>', _assertion(i, entity, acs, req, claims, t, signature))
def saml_no(i, acs, req, t):
    return _response(i, acs, req, t, '<samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Responder"><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:RequestDenied"></samlp:StatusCode></samlp:StatusCode>')
def saml_metadata(certs):
    """The page an older app reads once to know LynkOmni: its address and the certificates its answers can carry."""
    keys = "".join(f'<KeyDescriptor use="signing"><KeyInfo xmlns="{DS}"><X509Data><X509Certificate>{c}</X509Certificate></X509Data></KeyInfo></KeyDescriptor>' for c in certs)
    return f'<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="{METADATA}"><IDPSSODescriptor WantAuthnRequestsSigned="false" protocolSupportEnumeration="{SAMLP}">{keys}<NameIDFormat>urn:oasis:names:tc:SAML:2.0:nameid-format:persistent</NameIDFormat><SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="{ISSUER}/saml"></SingleSignOnService></IDPSSODescriptor></EntityDescriptor>'
