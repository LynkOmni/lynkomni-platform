"""Johnny's CTV-33 (LynkCCTV): a changed second is found in a clip the camera signed and in one it did not; and a copy that leaves with content
credentials says who made it, what was done to it and whether anybody touched it since (services/camera_proof.py)."""
import hashlib
import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

from core import cctv
from core import video as V
from services import camera_proof as P
from tests.camera_signer import NOW, Signer, certificate, pem
from tests.test_video import nals

ROOT = certificate("Maker")
CAM = certificate("Camera", ROOT)


def film(signer=None, groups=4):
    """Files of one second and ten pictures each, from the test pattern; each may carry the camera's message about the second before."""
    sets, parts = {}, []
    for n in nals("h265"):
        k = n[0] >> 1 & 63
        if k in (32, 33, 34):
            sets[{32: "vps", 33: "sps", 34: "pps"}[k]] = n
        elif k < 32:
            parts.append(n)
    parts, files, note = parts[:10], [], None
    for g in range(groups):
        out, W = V.start("h265", sets), []
        for i, n in enumerate(parts):
            if signer:
                if i == 0 and g:
                    note = signer.close(NOW + g - 1, NOW + g)
                signer.add(n, i == 0)
            W.append({"t": (g * 10 + i) * 9_000, "whole": i == 0, "parts": ([note] if i == 0 and note else []) + [n]})
        files.append(out + V.more(1, 0, W, 9_000))
    return files


def touched(file):
    """One byte of one picture, and the file still plays."""
    b = bytearray(file)
    b[-40] ^= 1
    return bytes(b)


class Proof(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.dir = d.name

    def put(self, files):
        names = [os.path.join(self.dir, f"{i}.mp4") for i in range(len(files))]
        for n, d in zip(names, files):
            with open(n, "wb") as f:
                f.write(d)
        return names

    def test_ctv_33_a_changed_second_is_found_with_and_without_the_cameras_signature(self):
        # Four seconds. Somebody changes one picture in the third one, after the recording.
        for signs in (True, False):
            files = film(Signer("h265", *CAM) if signs else None)
            before, chain = "", []
            for i, d in enumerate(files):                                  # LynkCCTV's own seal, on every camera
                digest = hashlib.sha256(d).hexdigest()
                before = cctv.seal("key", before, "cc1", NOW + i, NOW + i + 1, digest)
                chain.append({"camera": "cc1", "start": NOW + i, "end": NOW + i + 1, "digest": digest, "seal": before})
            self.assertIsNone(cctv.chain_break("key", chain))
            names = self.put(files)
            r = P.camera_signed(names, pem(ROOT[0]))
            self.assertEqual((r["state"], r["known"], len(r["parts"])), ("right", "trusted", 3) if signs else ("not_signed", None, 0))
            files[2] = touched(files[2])
            names = self.put(files)
            self.assertEqual([hashlib.sha256(d).hexdigest() == p["digest"] for d, p in zip(files, chain)], [True, True, False, True])       # found by the seal, either way
            r = P.camera_signed(names, pem(ROOT[0]))
            if signs:                                                       # and by the camera: the third group, one picture
                self.assertEqual([(p["state"], p["changed"]) for p in r["parts"]], [("right", 0), ("right", 0), ("changed", 1)])
                self.assertEqual((r["parts"][2]["from"], r["parts"][2]["to"]), (NOW + 2, NOW + 3))
                # somebody who also has the seal's key can seal the changed file again, and the camera's signature still says no
                again = cctv.seal("key", chain[1]["seal"], "cc1", NOW + 2, NOW + 3, hashlib.sha256(files[2]).hexdigest())
                self.assertNotEqual(again, chain[2]["seal"])
                self.assertEqual(r["state"], "changed")
            else:
                self.assertEqual(r["state"], "not_signed")

    def test_the_clip_of_a_camera_that_is_not_video_is_said_to_be_broken(self):
        with self.assertRaises(P.S.BadFile):
            P.camera_signed(self.put([b"not a video at all, only words"]))
        for cut in range(40, 900, 61):
            try:
                P.camera_signed(self.put([film()[0][:cut]]))
            except P.S.BadFile:
                pass

    @unittest.skipUnless(P.ready(), "c2pa-python is not here")
    def test_a_copy_carries_its_credentials_and_any_change_after_is_seen(self):
        now = datetime.now(timezone.utc)

        def cert(name, by=None):
            k = ec.generate_private_key(ec.SECP256R1())
            n = x509.Name([x509.NameAttribute(NameOID.ORGANIZATION_NAME, name), x509.NameAttribute(NameOID.COMMON_NAME, name)])
            b = (x509.CertificateBuilder().subject_name(n).issuer_name(by[0].subject if by else n).public_key(k.public_key()).serial_number(x509.random_serial_number())
                 .not_valid_before(now - timedelta(1)).not_valid_after(now + timedelta(300)).add_extension(x509.BasicConstraints(by is None, None), True)
                 .add_extension(x509.SubjectKeyIdentifier.from_public_key(k.public_key()), False).add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key((by[1] if by else k).public_key()), False)
                 .add_extension(x509.KeyUsage(by is not None, False, False, False, False, by is None, by is None, False, False), True))
            if by:
                b = b.add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.EMAIL_PROTECTION]), False)
            return b.sign(by[1] if by else k, hashes.SHA256()), k

        root = cert("Root")
        shop = cert("Corner Shop", root)

        def sign(d):
            r, s = decode_dss_signature(shop[1].sign(d, ec.ECDSA(hashes.SHA256())))
            return r.to_bytes(32, "big") + s.to_bytes(32, "big")

        source, original = self.put([film()[0], film(Signer("h265", *CAM), 2)[1]])
        out = os.path.join(self.dir, "copy.mp4")
        facts = {"pack": "ce1", "seal": "ab12", "missing": 0, "camera_signature": "right", "who": "Paul"}
        self.assertTrue(P.with_credentials(source, out, facts, pem(shop[0], root[0]), sign, True, original))
        r = P.credentials(out, pem(root[0]))
        self.assertEqual((r["state"], r["known"], r["actions"]), ("right", True, ["c2pa.opened", "c2pa.edited"]))
        self.assertEqual(r["facts"], {"pack": "ce1", "seal": "ab12", "missing": 0, "camera_signature": "right"})      # never a person's name
        good, who = P.check(out, pem(root[0])), P.check(out); self.assertEqual((good["result"], good["facts"]["pack"], who["result"], P.check(source)["result"]), ("passed", "ce1", "please_check", "please_check"))
        self.assertEqual(P.credentials(out)["known"], False)                                                           # nobody says who the signer is
        with open(out, "rb") as f:
            b = f.read()
        self.assertNotIn(b"Paul", b)
        at = b.rindex(b"mdat") + 200
        with open(out, "wb") as f:
            f.write(b[:at] + bytes([b[at] ^ 1]) + b[at + 1:])
        self.assertEqual(P.credentials(out, pem(root[0]))["state"], "changed")
        self.assertEqual((P.check(out, pem(root[0]))["result"], P.check(out, pem(root[0]))["facts"]), ("not_passed", None)); self.assertEqual(P.credentials(source)["state"], "none")
        self.assertEqual(sorted(os.listdir(self.dir)), ["0.mp4", "1.mp4", "copy.mp4"])


if __name__ == "__main__":
    unittest.main()
