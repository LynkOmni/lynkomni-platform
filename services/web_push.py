"""NOTICE: real notifications to browsers and installed web apps (owner, 25 December 2026; points 5, 14, 84, 109 and part 17b).

The free, open way every browser maker has (Web Push: RFC 8030, 8188, 8291 and 8292). No company in between and nothing to pay. The
words are locked for the one device before they leave, so Apple, Google, Microsoft and Mozilla carry them and cannot read them.
A device that was off gets only the newest line of each matter (Topic), and nothing whose last useful minute has passed (TTL).
The sending key is a secret reference handed in; until LynkOmni's online account exists the transport is the sandbox."""
import base64, functools, hashlib, json, os, struct, time
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from core import notice as N
from core import notice_device as ND

# only the browser makers' own push hosts: a subscription is a web address that comes from outside, never called unless it is one of these
HOSTS = ("fcm.googleapis.com", "updates.push.services.mozilla.com")
HOST_ENDS = (".push.apple.com", ".notify.windows.com")
RECORD = 4096
LONGEST_TTL = 28 * 86400
URGENCY = {"critical": "high", "time_sensitive": "high", "active": "normal", "passive": "low"}


@functools.lru_cache(maxsize=None)
def plain_words(lang):
    """What a browser may show alone, in the device's language: {line, over, lang, rtl}; English where LynkOmni does not speak it."""
    at = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "notice", "i18n")
    lang = lang if isinstance(lang, str) and lang + ".json" in os.listdir(at) else "en"
    with open(os.path.join(at, f"{lang}.json"), encoding="utf-8") as f:
        pack = json.load(f)
    return {"line": pack["texts"]["nx_d_plain"], "over": pack["texts"]["nx_d_over"], "lang": lang, "rtl": pack["dir"] == "rtl"}


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def unb64(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _raw(public):
    return public.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)


def lock(words, p256dh, auth, _key=None, _salt=None):
    """The words locked for one device (RFC 8291). _key and _salt only for the standard's own example in the tests."""
    device, secret = unb64(p256dh), unb64(auth)
    key, salt = _key or ec.generate_private_key(ec.SECP256R1()), _salt or os.urandom(16)
    ours = _raw(key.public_key())
    shared = key.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), device))
    ikm = HKDF(hashes.SHA256(), 32, secret, b"WebPush: info\0" + device + ours).derive(shared)
    cek = HKDF(hashes.SHA256(), 16, salt, b"Content-Encoding: aes128gcm\0").derive(ikm)
    nonce = HKDF(hashes.SHA256(), 12, salt, b"Content-Encoding: nonce\0").derive(ikm)
    return salt + struct.pack("!IB", RECORD, len(ours)) + ours + AESGCM(cek).encrypt(nonce, words + b"\x02", None)


def who_sends(endpoint, private_key, contact, now):
    """The Authorization header that says LynkOmni sent it (RFC 8292), good for twelve hours and for that host only."""
    u = urlsplit(endpoint)
    head = b64(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode())
    body = b64(json.dumps({"aud": f"{u.scheme}://{u.netloc}", "exp": int(now) + 12 * 3600, "sub": f"mailto:{contact}"}, separators=(",", ":")).encode())
    r, s = utils.decode_dss_signature(private_key.sign(f"{head}.{body}".encode(), ec.ECDSA(hashes.SHA256())))
    return f"vapid t={head}.{body}.{b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}, k={b64(_raw(private_key.public_key()))}"


def allowed_host(endpoint):
    try:
        u = urlsplit(endpoint)
        h, port = u.hostname or "", u.port
    except ValueError:
        return False
    return u.scheme == "https" and port in (None, 443) and not u.username and (h in HOSTS or h.endswith(HOST_ENDS))


class SandboxTransport:
    """SANDBOX: records what would be sent. answers: endpoint -> the status its maker would give."""
    def __init__(self, answers=None):
        self.answers, self.sent = answers or {}, []

    def post(self, url, headers, body):
        self.sent.append((url, headers, body))
        return self.answers.get(url, 201)


class WebPush:
    def __init__(self, private_key, contact, transport=None):
        self.key, self.contact, self.transport, self.subs = private_key, contact, transport or SandboxTransport(), {}

    # ---- devices
    def join(self, person, device, endpoint, p256dh, auth, lang="en", home="https://account.lynkomni.com"):
        """A device the person allowed. One browser belongs to one person at a time: a new sign-in there ends the old one's.
        lang: the language it shows; home: the LynkOmni host it signed up on (its addresses open there)."""
        host = urlsplit(home).hostname or ""
        if home != f"https://{host}" or not (host == "lynkomni.com" or host.endswith(".lynkomni.com")):
            raise ValueError("only LynkOmni's own hosts")
        if not allowed_host(endpoint):
            raise ValueError("not a browser maker's push address")
        if len(unb64(p256dh)) != 65 or len(unb64(auth)) != 16:
            raise ValueError("not a push key")
        for k in [k for k, s in self.subs.items() if s["endpoint"] == endpoint]:
            del self.subs[k]
        self.subs[(person, device)] = {"endpoint": endpoint, "p256dh": p256dh, "auth": auth, "arrived": None, "lang": lang, "home": home}

    def leave(self, person, device=None):
        """Sign out, Lock everything or a lost phone: nothing more goes there."""
        for k in [k for k in self.subs if k[0] == person and device in (None, k[1])]:
            del self.subs[k]

    def arrived(self, person, device, now):
        self.subs[(person, device)]["arrived"] = now

    def silent(self, person, now):
        """Devices that have not received anything for a while: told to the person before it matters."""
        quiet = N.REG["health"]["quiet_after_days"] * 86400
        return sorted(d for (p, d), s in self.subs.items() if p == person and s["arrived"] is not None and now - s["arrived"] > quiet)

    # ---- sending
    def message(self, kind, words, address, record=None, at=None, until=None, again=False, take_back=False, chosen="neutral", private=False, shared=False):
        """What travels, before it is locked. words: {title, body, neutral, labels}: the full words travel only when the person chose them
        for the locked screen or the message may show them; else only the neutral ones, because a browser cannot tell a locked screen."""
        if not address.startswith("/") or address.startswith("//"):
            raise ValueError("only an address inside LynkOmni")
        o = N.outside(kind, record, "locked", chosen, shared, private=private, again=again)
        if take_back:
            return {"t": o["tag"], "x": 1}
        full = o["words"] == "full"
        m = {"t": o["tag"], "h": words["title"] if full else "LynkOmni", "b": words["body"] if full else words["neutral"], "u": address, "s": int(o["silent"]), "r": int(o["ring_again"]), "k": int(o["stay"]), "at": at}
        acts = [[a["id"], words.get("labels", {}).get(a["id"], "")] for a in o["actions"] if a["way"] == "here"]
        if [a for a in acts if a[1]]:
            m["a"] = [a for a in acts if a[1]]
        if len(json.dumps(m, ensure_ascii=False).encode()) > N.REG["outside"]["bytes_most"]:
            m.update(h="LynkOmni", b=words["neutral"])                                 # always something: the plain one goes out instead
        return m

    def send(self, person, kind, message, now, at=None, until=None):
        """To every device of the person. Returns {device: sent, gone, later or refused}. A browser that can show a message without the
        page's own program (NOTICE point 144) gets the plain line in its language too, so something shows even when LynkOmni's program
        fails there. The words themselves are never in that part."""
        end = N.useful_until(kind, at or now, until)
        ttl = LONGEST_TTL if end is None else int(min(LONGEST_TTL, end - now))
        if ttl < 0:
            return {}
        out = {}
        for k, s in [(k, s) for k, s in self.subs.items() if k[0] == person]:
            letter = message
            if (urlsplit(s["endpoint"]).hostname or "").endswith(tuple(ND.R["plain"]["hosts"])):
                w, over = plain_words(s["lang"]), bool(message.get("x"))
                letter = {**message, **ND.plain_letter("LynkOmni", w["over"] if over else w["line"], s["home"] + message.get("u", "/notifications"), message["t"], w["lang"], w["rtl"], over or bool(message.get("s")), bool(message.get("k")))}
            body = json.dumps(letter, ensure_ascii=False, separators=(",", ":")).encode()
            status = self.transport.post(s["endpoint"], {"TTL": str(ttl), "Urgency": URGENCY[N.level(kind)], "Topic": hashlib.sha256(message["t"].encode()).hexdigest()[:32], "Content-Encoding": "aes128gcm",
                                                         "Content-Type": "application/octet-stream", "Authorization": who_sends(s["endpoint"], self.key, self.contact, now)}, lock(body, s["p256dh"], s["auth"]))
            if status in (404, 410):
                del self.subs[k]                                                       # the browser took it back, or LynkOmni was removed there
            out[k[1]] = "gone" if status in (404, 410) else "sent" if 200 <= status < 300 else "later" if status == 429 or status >= 500 else "refused"
        return out


def new_key():
    return ec.generate_private_key(ec.SECP256R1())
