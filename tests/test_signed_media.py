"""Video a camera signed itself (LynkCCTV improvement 20, core/signed_media.py): each group of pictures against the camera's own signature. The
camera here is tests/camera_signer.py; the open framework's own signed files are tried too when LYNK_SIGNED_FILES names their folder."""
import os
import unittest

from cryptography.hazmat.primitives.asymmetric import rsa

from core import signed_media as S
from tests.camera_signer import NOW, Signer, certificate, pem, picture, stream

ROOT = certificate("Acme maker")
CAM = certificate("Acme camera SN-77", ROOT)


def said(r):
    return [p["state"] for p in r["parts"]]


class SignedVideo(unittest.TestCase):
    def go(self, codec="h264", cert=CAM, how=None, **k):
        return stream(codec, Signer(codec, *cert, **k), **(how or {}))

    def test_a_whole_stream_is_right_in_every_way_a_camera_may_write_it(self):
        big = rsa.generate_private_key(65537, 2048)
        for codec in ("h264", "h265"):
            for k in ({}, {"lists": False}, {"algo": "sha512"}, {"chain_in_each": False}, {"own_bytes": True}, {"cert": certificate("Acme camera R", ROOT, big)}):
                r = S.check(codec, self.go(codec, **k), pem(ROOT[0]))
                self.assertEqual((r["state"], r["known"], said(r), r["unsigned_end"]), ("right", "trusted", ["right"] * 4, 0), (codec, k.keys()))
                self.assertEqual(r["camera"], {"software": "1.4", "serial": "SN-77", "maker": "Acme"})
                self.assertEqual((r["parts"][0]["from"], r["parts"][0]["to"]), (NOW, NOW + 2))
        r = S.check("h264", self.go(how={"part": True}), pem(ROOT[0]))
        self.assertEqual(said(r), ["right"] * 4)

    def test_one_changed_picture_spoils_its_own_group_and_no_other(self):
        for at, name in ((9, "an ordinary picture"), (7, "the whole picture a group begins with")):
            L = self.go()
            L[at] = L[at][:-3] + b"\x02\x02\x80"
            r = S.check("h264", L, pem(ROOT[0]))
            self.assertEqual(said(r), ["right", "changed", "right", "right"], name)
            self.assertEqual((r["state"], r["parts"][1]["changed"], r["parts"][1]["missing"]), ("changed", 1, 0), name)
        L = self.go(lists=False)
        L[9] = L[9][:-3] + b"\x02\x02\x80"
        self.assertEqual(said(S.check("h264", L)), ["right", "changed", "right", "right"])

    def test_taken_out_put_in_and_moved(self):
        L = self.go()
        r = S.check("h264", L[:9] + L[11:])
        self.assertEqual((said(r), r["state"], r["parts"][1]["missing"]), (["right", "missing", "right", "right"], "missing", 2))
        r = S.check("h264", L[:7] + L[14:])                                 # a whole group with its message
        self.assertEqual((r["state"], said(r)), ("missing", ["right", "missing", "right"]))
        r = S.check("h264", L[:9] + [picture("h264", False, 999)] + L[9:])
        self.assertEqual((said(r), r["parts"][1]["changed"]), (["right", "changed", "right", "right"], 1))
        r = S.check("h264", L[:9] + [L[10], L[9]] + L[11:])
        self.assertEqual(said(r), ["right", "changed", "right", "right"])
        r = S.check("h264", L[7:14] + L[:7] + L[14:])                       # two groups in the wrong order
        self.assertEqual(r["state"], "changed")

    def test_only_a_trusted_maker_says_which_camera_it_was(self):
        L = self.go()
        self.assertEqual(S.check("h264", L)["known"], "unknown")
        r = S.check("h264", L, pem(certificate("Acme maker")[0]))           # the same name, another key
        self.assertEqual((r["state"], r["known"]), ("right", "unknown"))
        self.assertEqual(len(r["certificates"]), 1)
        old = certificate("Acme camera", ROOT, days=(-10, -2))
        self.assertEqual(S.check("h264", self.go(cert=old), pem(ROOT[0]))["known"], "out_of_time")
        mixed = L[:14] + self.go(cert=certificate("Somebody"))[14:]         # the end signed by somebody else
        r = S.check("h264", mixed, pem(ROOT[0]))
        self.assertEqual((r["known"], len(r["certificates"])), ("unknown", 2))

    def test_a_forged_or_absent_signature_never_counts(self):
        L = self.go()
        L[6] = L[6].replace(b"SN-77", b"SN-78")
        r = S.check("h264", L, pem(ROOT[0]))
        self.assertEqual(said(r)[0], "changed")
        self.assertEqual(S.check("h264", [picture("h264", i % 5 == 0, i) for i in range(20)])["state"], "not_signed")
        r = S.check("h264", self.go()[:-3])                                 # it was cut before the last message came
        self.assertEqual((r["state"], r["unsigned_end"]), ("right", 4))
        self.assertEqual(S.check("h264", self.go(how={"sign": False}))["state"], "changed")

    def test_a_message_without_a_signature_stands_when_the_next_one_vouches_for_it(self):
        s, L = Signer("h264", *CAM), []
        for g in range(4):
            for i in range(5):
                p = picture("h264", i == 0, g * 10 + i)
                L.append(p)
                s.add(p, i == 0)
            L.append(s.close(NOW + g, NOW + g + 1, sign=g % 2 == 1))
        self.assertEqual(said(S.check("h264", L)), ["right"] * 4)
        L[2] = L[2][:-3] + b"\x02\x02\x80"                         # a change in a group whose own message has no signature is still seen
        self.assertEqual(said(S.check("h264", L)), ["changed", "right", "right", "right"])
        L[5] = L[5].replace(b"SN-77", b"SN-78")
        self.assertEqual(said(S.check("h264", L))[:2], ["changed", "changed"])

    def test_a_camera_switched_on_again_starts_a_new_line(self):
        a, b = self.go(), stream("h264", Signer("h264", *CAM))
        self.assertEqual(S.check("h264", a + b)["state"], "changed")        # the same hours twice
        later = Signer("h264", *CAM)
        L = []
        for g in range(2):
            for i in range(5):
                p = picture("h264", i == 0, g * 10 + i)
                L.append(p)
                later.add(p, i == 0)
            L.append(later.close(NOW + 100 + g, NOW + 101 + g))
        self.assertEqual(S.check("h264", a + L)["state"], "right")

    def test_broken_messages_are_left_out_never_a_crash(self):
        L = self.go()
        for i in range(30, len(L[6]), 37):
            S.check("h264", L[:6] + [L[6][:i]] + L[7:])
            S.check("h264", L[:6] + [L[6][:i] + b"\xff" + L[6][i + 1:]] + L[7:], pem(ROOT[0]))
        self.assertIsNone(S.note("h264", b"\x06\x05\x04abcd\x80"))

    @unittest.skipUnless(os.environ.get("LYNK_SIGNED_FILES"), "the open framework's sample files are not here")
    def test_the_open_frameworks_own_files(self):
        folder = os.environ["LYNK_SIGNED_FILES"]

        def read(n):
            with open(os.path.join(folder, n), "rb") as f:
                return f.read()
        for codec in ("h264", "h265"):
            c, L = S.pieces(read(f"test_signed_{codec}.mp4"))
            r = S.check(c, L, read("ca.pem"))
            self.assertEqual((c, r["state"], len(r["parts"])), (codec, "right", 5))
            r = S.check(*S.pieces(read(f"test_tampered_{codec}.mp4")), read("ca.pem"))
            self.assertEqual((said(r), r["parts"][2]["changed"]), (["right", "right", "changed", "right", "right"], 1))
            self.assertEqual(S.check(*S.pieces(read(f"test_{codec}.mp4")))["state"], "not_signed")


if __name__ == "__main__":
    unittest.main()
