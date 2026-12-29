"""The site holds the keys to its video (CCTV UPDATE, master blueprint section 89; improvement 27; catalog/cctv.v1.json cloud). Runs on the
site's own recorder. A day of one camera has its own key; each piece of video is locked with a key made from it, so sharing one minute never
opens the next. The day's key travels only sealed (services/sealing.py) to the site itself, or to one phone the owner allowed. The site's own
key can be opened with the owner's recovery code, which LynkOmni never sees. Standard, reviewed ciphers only (the cryptography library)."""
import hashlib
import hmac
import json
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from services import sealing

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "cctv.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)["cloud"]
LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"                    # no I, L, O or U, so nobody reads one for another
ALIKE = str.maketrans("ILO", "110")
SIZE = RULES["code_groups"] * RULES["code_group"]                  # 40 letters of 5 bits: 35 of chance (175 bits) and 5 that check the rest


class Locked(Exception):
    """This key does not open that."""


def _make(secret, what, salt=b""):
    return HKDF(hashes.SHA256(), 32, salt=salt or None, info=b"lynkcctv-v1|" + what).derive(secret)


def _checks(body):
    n = int.from_bytes(hashlib.sha256(b"lynkcctv-code|" + body.encode()).digest()[:4], "big")
    return "".join(LETTERS[(n >> (5 * i)) & 31] for i in range(5))


def new_code():
    """A recovery code to write on paper, in groups of five."""
    body = "".join(LETTERS[b & 31] for b in os.urandom(SIZE - 5))
    return show(body + _checks(body))


def show(code):
    return "-".join(code[i:i + RULES["code_group"]] for i in range(0, len(code), RULES["code_group"]))


def read_code(typed):
    """The code as it was made, however it was typed; None when a letter is wrong or missing."""
    c = "".join(ch for ch in typed.upper().translate(ALIKE) if ch.isalnum())
    if len(c) != SIZE or any(ch not in LETTERS for ch in c) or not hmac.compare_digest(c[-5:], _checks(c[:-5])):
        return None
    return c


def _lock(key, plain, about):
    nonce = os.urandom(12)
    return nonce + ChaCha20Poly1305(key).encrypt(nonce, plain, about)


def _open(key, blob, about):
    try:
        return ChaCha20Poly1305(key).decrypt(blob[:12], blob[12:], about)
    except (InvalidTag, ValueError):
        raise Locked() from None


class Site:
    """The keys of one site, on its own recorder. private never leaves the site except locked with the owner's recovery code."""
    def __init__(self, site, private=None):
        self.id = site
        if private is None:
            private, _ = sealing.generate_keypair()
        self.private = private
        self.public = X25519PrivateKey.from_private_bytes(private).public_key().public_bytes_raw()
        self._days = {}

    def __repr__(self):
        return f"Site({self.id})"

    # ---- the recovery code
    def spare(self, code):
        """The site's key, locked with the recovery code: this may be kept anywhere, also at LynkOmni."""
        c = read_code(code)
        if c is None:
            raise Locked()
        return _lock(_make(c.encode(), b"recovery", self.id.encode()), self.private, self.id.encode())

    @staticmethod
    def recover(site, spare, code):
        """A new recorder after a fire or a theft: the owner's code brings the old video back."""
        c = read_code(code)
        if c is None:
            raise Locked()
        return Site(site, _open(_make(c.encode(), b"recovery", site.encode()), spare, site.encode()))

    # ---- days
    def day(self, camera, day, sealed=None):
        """The key of one camera's day (day: whole days since 1970): a new one, or the one sealed to this site before."""
        k = (camera, day)
        if sealed is not None:
            self._days[k] = _unseal(sealed, self.private)
        elif k not in self._days:
            self._days[k] = os.urandom(32)
        return self._days[k]

    def sealed_day(self, camera, day):
        """What the cloud keeps of it: only this site can open it."""
        return sealing.seal(self.day(camera, day), self.public)

    def grant_day(self, camera, day, phone_public):
        """The day for one phone. Whether its owner may look is decided before (LiveCameras.look), never here."""
        return sealing.seal(self.day(camera, day), phone_public)

    def grant_piece(self, piece, phone_public):
        """One piece only, for somebody outside: it opens nothing else of that day."""
        return sealing.seal(piece_key(self.day(piece["camera"], piece["start"] // 86_400), piece), phone_public)


def _unseal(blob, private):
    try:
        return sealing.unseal(blob, private)
    except (InvalidTag, ValueError):
        raise Locked() from None


def about(piece):
    """What a locked piece is tied to: moved to another camera or another time, it no longer opens."""
    return json.dumps([piece["camera"], piece["start"], piece["end"], piece["digest"]], separators=(",", ":")).encode()


def piece_key(day_key, piece):
    return _make(day_key, b"piece", hashlib.sha256(about(piece)).digest())


def lock(day_key, piece, video):
    """One piece of video, locked before it leaves the site. piece: {camera, start, end, digest}, digest being the video's own fingerprint."""
    if hashlib.sha256(video).hexdigest() != piece["digest"]:
        raise ValueError("the video is not the one that was recorded")
    return _lock(piece_key(day_key, piece), video, about(piece))


def unlock(key, piece, blob):
    """The video again, or Locked. It must also be the very video that was recorded."""
    video = _open(key, blob, about(piece))
    if hashlib.sha256(video).hexdigest() != piece["digest"]:
        raise Locked()
    return video
