"""A camera that signs its video (ONVIF Media Signing), for tests only: LynkCCTV itself never signs in a camera's name."""
import hashlib
import struct
from datetime import datetime, timedelta, timezone

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa
from cryptography.x509.oid import NameOID

from core.signed_media import HASH, UUID

NOW = 1_790_000_000


def certificate(name, by=None, key=None, days=(-10, 3650)):
    key = key or ec.generate_private_key(ec.SECP256R1())
    n = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, name)])
    at = datetime.fromtimestamp(NOW, timezone.utc)
    c = (x509.CertificateBuilder().subject_name(n).issuer_name(by[0].subject if by else n).public_key(key.public_key()).serial_number(x509.random_serial_number())
         .not_valid_before(at + timedelta(days=days[0])).not_valid_after(at + timedelta(days=days[1])).add_extension(x509.BasicConstraints(by is None, None), True).sign(by[1] if by else key, hashes.SHA256()))
    return c, key


def pem(*certs):
    return b"".join(c.public_bytes(serialization.Encoding.PEM) for c in certs)


def put_in(data):
    out, zeros = bytearray(), 0
    for b in data:
        if zeros >= 2 and b <= 3:
            out.append(3)
            zeros = 0
        out.append(b)
        zeros = zeros + 1 if b == 0 else 0
    return bytes(out)


class Signer:
    def __init__(self, codec, cert, key, algo="sha256", lists=True, chain_in_each=True, own_bytes=False):
        self.codec, self.cert, self.key, self.algo, self.lists, self.each, self.own = codec, cert, key, algo, lists, chain_in_each, own_bytes
        self.names, self.anchor, self.before, self.number = [], None, None, 0

    def h(self, *b):
        return hashlib.new(self.algo, b"".join(b)).digest()

    def add(self, nal, first=False):
        self.names.append(self.h(nal) if first else self.h(self.anchor, self.h(nal)))
        if first:
            self.anchor = self.names[-1]

    def _note(self, marks, tags, sign):
        tlv = lambda tag, v: bytes([tag]) + len(v).to_bytes(2, "big") + v
        body = b"".join(tlv(t, v) for t, v in tags)
        head = b"\x06\x05" if self.codec == "h264" else b"\x4e\x01\x05"
        room = 80 if isinstance(self.key, ec.EllipticCurvePrivateKey) else 256
        size = 17 + len(body) + (3 + 3 + room if sign else 0)
        start = head + b"\xff" * (size // 255) + bytes([size % 255])
        begin = UUID + bytes([marks | (0x40 if self.own else 0)]) + body
        signature = b""
        if sign:
            data = start + (put_in(begin) if self.own else begin)
            if isinstance(self.key, rsa.RSAPrivateKey):
                got = self.key.sign(data, padding.PSS(padding.MGF1(hashes.SHA256()), 32), hashes.SHA256())
            else:
                got = self.key.sign(data, ec.ECDSA({"sha256": hashes.SHA256, "sha512": hashes.SHA512}[self.algo]()))
            signature = tlv(3, b"\x01" + len(got).to_bytes(2, "big") + got.ljust(room, b"\x01"))
        whole = begin + signature
        assert len(whole) == size
        return start + put_in(whole) + b"\x80"

    def _facts(self):
        oid = next(k for k, v in HASH.items() if v == self.algo)
        return [(4, b"\x01" + bytes([len(oid)]) + oid + b"\0\0\0"), (5, b"\x01\x031.4\x05SN-77\x04Acme")]

    def certificate_note(self):
        return self._note(0x80, self._facts() + [(6, b"\x01\0" + pem(self.cert))], True)

    def close(self, start, end, part=False, sign=True):
        """The message about everything since the last one; it belongs to the next group itself only when it has no signature."""
        self.number += 1
        t = lambda s: struct.pack(">q", (s + 11_644_473_600) * 10_000_000)
        size = len(self.h())
        tags = self._facts() + ([(6, b"\x01\0" + pem(self.cert))] if self.each else [])
        tags.append((1, b"\x02\x1a\x06\x00" + bytes([part]) + t(start) + t(end) + self.number.to_bytes(4, "big") + len(self.names).to_bytes(2, "big") + self.h(*self.names) + (self.before or b"\0" * size)))
        if self.lists:
            tags.append((2, b"\x01" + b"".join(self.names)))
        n = self._note(0, tags, sign)
        self.before, self.names = self.names[-1] if part else self.names[0], []
        if not sign:
            self.names.append(self.h(n if self.own else self._as_written(n)))
        return n

    @staticmethod
    def _as_written(n):
        from core.signed_media import _plain
        return _plain(n)


def picture(codec, first, i, bulk=60):
    body = hashlib.sha256(f"{first}{i}".encode()).digest() * (bulk // 32 + 1)
    head = (b"\x65" if first else b"\x41") if codec == "h264" else (b"\x26\x01" if first else b"\x02\x01")
    return head + b"\x80" + body.replace(b"\0", b"\x01") + b"\x80"


def stream(codec, signer, groups=4, each=6, **how):
    """Groups of pictures with a message after each, just before the next whole picture's group begins to count."""
    out = [] if signer.each else [signer.certificate_note()]
    for g in range(groups):
        for i in range(each):
            p = picture(codec, i == 0, g * 100 + i)
            out.append(p)
            signer.add(p, i == 0)
        out.append(signer.close(NOW + g * 2, NOW + g * 2 + 2, **how))
    return out
