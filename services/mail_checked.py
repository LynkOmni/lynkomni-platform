"""The mark of a checked business in email (with mail/src/checked.ts).

A business that LynkCheck has checked can ask for the mark on a domain of its own. The mark never travels in an email, where anybody
could copy it: every mail server draws it by itself, for an email that is proven to come from a domain that stands on this list.
The list comes in 256 parts by the fingerprint of the domain, each signed here, so a server asks for a part and never says whose email
somebody opened. Each part is worked out when it is asked for: a check that ends, or a business that says no, is gone at once, and an
old copy ends by itself after a week.

Only the business's own mail can ask, over one sealed line, and only for a domain that mail has proven to be the business's own.
Shown are the business's public name, the domain and until when: never a number, a paper or a person."""
import hashlib, hmac, json, re, time

from core.elsewhere import _private, b64, public
from services.mail_stops import KEY_LEAST, LATE_S, seal

HEAD, NEEDS, WEEK_MS = "mail-checked.v1.", "registry", 7 * 86_400_000
DOMAIN = re.compile(r"(?=.{4,253}\Z)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]\Z")


def part_of(domain):
    return hashlib.sha256(domain.encode("ascii")).hexdigest()[:2]


class MailChecked:
    def __init__(s, p, now=time.time):
        s.p, s.now, s.keys, s.marks, s.signer = p, now, {}, {}, None          # marks: domain -> business

    def signs(s, key_id, key):
        """The secret half of the key comes from the secret store; the open half (`open_key`) is what every mail server knows."""
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", key_id):
            raise ValueError("the key needs a short plain name")
        s.signer = (key_id, key)

    def open_key(s):
        key_id, key = s.signer
        jwk = public(key)
        return {"id": key_id, "jwk": {k: jwk[k] for k in ("kty", "crv", "x", "y")}}

    def connect(s, business, key):
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        s.keys[business] = key

    def disconnect(s, business):
        """A business that leaves loses its marks with the line."""
        s.keys.pop(business, None)
        s.marks = {d: m for d, m in s.marks.items() if m != business}

    # ---- the list
    def _until(s, business):
        good = s.p.check_cases._good(business, NEEDS, int(s.now()))
        return good["until"] * 1000 if good else 0

    def part(s, part):
        """One signed part of the list, for anybody who asks."""
        if not re.fullmatch(r"[0-9a-f]{2}", part) or not s.signer:
            raise ValueError("unknown part")
        at, rows = int(s.now() * 1000), []
        for domain, business in sorted(s.marks.items()):
            until = s._until(business) if part_of(domain) == part else 0
            if until:
                rows.append({"domain": domain, "name": s.p.market.shop_name(business), "until": until})
        body = b64(json.dumps({"part": part, "at": at, "ends": at + WEEK_MS, "rows": rows}, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
        return ".".join((body, s.signer[0], s._sign(HEAD + body)))

    def _sign(s, text):
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec, utils
        a, b = utils.decode_dss_signature(_private(s.signer[1]).sign(text.encode("ascii"), ec.ECDSA(hashes.SHA256())))
        return b64(a.to_bytes(32, "big") + b.to_bytes(32, "big"))

    # ---- the line of one business's mail
    def answer(s, business, body, at, sealed):
        """Anything not sealed with the business's own key, or older than five minutes, is refused."""
        key = s.keys.get(business)
        if not key or not str(at).isdigit() or abs(s.now() - int(at)) > LATE_S or not hmac.compare_digest(seal(key, at, body), str(sealed)):
            raise PermissionError("not sealed by this business's mail")
        q = json.loads(body)
        if q.get("ask") == "about":
            names = q.get("domains")
            if not isinstance(names, list) or len(names) > 1000 or not all(isinstance(d, str) for d in names):
                raise ValueError("this question can't be read")
            return {"rows": {d: s._about(business, d) for d in names}, "link": "https://app.lynkomni.com/check"}
        if q.get("ask") == "put":
            return s._put(business, q.get("domain"), q.get("on"))
        raise ValueError("this question can't be read")

    def _about(s, business, domain):
        until, mine = s._until(business), s.marks.get(domain) == business
        state = ("good" if until else "over") if mine else "none" if until else "first"
        return {"state": state, "name": s.p.market.shop_name(business), "until": until if state == "good" else 0}

    def _put(s, business, domain, on):
        if not isinstance(domain, str) or not DOMAIN.match(domain) or not isinstance(on, bool):
            raise ValueError("this question can't be read")
        if on:
            other = s.marks.get(domain)
            if not s._until(business):
                return {"state": "first", "name": s.p.market.shop_name(business), "until": 0}
            if other not in (None, business) and s._until(other):              # another checked business has it: a person looks, nothing is taken from anybody
                return {"state": "taken", "name": "", "until": 0}
            s.marks[domain] = business
        elif s.marks.get(domain) == business:
            del s.marks[domain]
        return s._about(business, domain)
