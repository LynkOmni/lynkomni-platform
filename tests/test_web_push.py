"""NOTICE: real notifications to browsers (services/web_push.py), with the standard's own example."""
import json, os, struct, sys, time, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from cryptography.exceptions import InvalidSignature  # noqa: E402
from cryptography.hazmat.primitives import hashes  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec, utils  # noqa: E402
from cryptography.hazmat.primitives.ciphers.aead import AESGCM  # noqa: E402
from cryptography.hazmat.primitives.kdf.hkdf import HKDF  # noqa: E402
from services import web_push as W  # noqa: E402

NOW = 1_800_000_000
OK = "https://fcm.googleapis.com/fcm/send/abc"


def device():
    k = ec.generate_private_key(ec.SECP256R1())
    return k, W.b64(W._raw(k.public_key())), W.b64(b"0123456789abcdef")


def opened(body, key, auth):
    """What the browser does with it."""
    salt, n = body[:16], body[20]
    theirs, sealed = body[21:21 + n], body[21 + n:]
    shared = key.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), theirs))
    ikm = HKDF(hashes.SHA256(), 32, W.unb64(auth), b"WebPush: info\0" + W._raw(key.public_key()) + theirs).derive(shared)
    cek, nonce = (HKDF(hashes.SHA256(), n_, salt, b"Content-Encoding: " + i + b"\0").derive(ikm) for n_, i in ((16, b"aes128gcm"), (12, b"nonce")))
    return AESGCM(cek).decrypt(nonce, sealed, None).rstrip(b"\x02")


class Push(unittest.TestCase):
    def setUp(self):
        self.key, self.p, self.a = device()
        self.w = W.WebPush(W.new_key(), "hello@lynkomni.com")
        self.w.join("ama", "phone", OK, self.p, self.a)
        self.words = {"title": "Order 7", "body": "On the way", "neutral": "LynkOmni: you have a new notification.", "labels": {"acknowledge": "Seen"}}

    def test_the_standards_own_example(self):
        body = W.lock(b"When I grow up, I want to be a watermelon", "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg",
                      ec.derive_private_key(int.from_bytes(W.unb64("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big"), ec.SECP256R1()), W.unb64("DGv6ra1nlYgDCS1FRnbzlw"))
        self.assertEqual(W.b64(body), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN")

    def test_only_the_device_can_read_it(self):
        m = self.w.message("order_step", self.words, "/orders/7", "7", chosen="full")
        self.assertEqual(self.w.send("ama", "order_step", m, NOW), {"phone": "sent"})
        url, head, body = self.w.transport.sent[0]
        self.assertNotIn(b"On the way", body); self.assertRegex(head["Topic"], "^[0-9a-f]{32}$"); self.assertEqual(json.loads(opened(body, self.key, self.a))["b"], "On the way")
        t, k = head["Authorization"][len("vapid t="):].split(", k=")
        h, b, s = t.split("."); raw = W.unb64(s)
        pub = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), W.unb64(k))
        pub.verify(utils.encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big")), f"{h}.{b}".encode(), ec.ECDSA(hashes.SHA256()))
        with self.assertRaises(InvalidSignature):
            pub.verify(utils.encode_dss_signature(1, 1), f"{h}.{b}".encode(), ec.ECDSA(hashes.SHA256()))
        self.assertEqual(json.loads(W.unb64(b))["aud"], "https://fcm.googleapis.com")

    def test_only_the_neutral_words_travel_unless_the_person_chose(self):
        self.assertEqual(self.w.message("order_step", self.words, "/orders/7", "7")["b"], self.words["neutral"])
        self.assertEqual(self.w.message("payslip_ready", self.words, "/pay", "7", chosen="full")["b"], self.words["neutral"])

    def test_only_the_makers_own_hosts_are_ever_called(self):
        for bad in ("http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://127.0.0.1/", "https://user@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://push.apple.com.x/", "https://notify.windows.com/"):
            self.assertFalse(W.allowed_host(bad), bad)
        for good in (OK, "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=x"):
            self.assertTrue(W.allowed_host(good), good)
        with self.assertRaises(ValueError):
            self.w.message("order_step", self.words, "//evil.example")

    def test_what_is_over_is_not_sent_and_the_newest_replaces(self):
        m = self.w.message("queue_your_turn", self.words, "/queue", "T1")
        self.assertEqual(self.w.send("ama", "queue_your_turn", m, NOW, at=NOW - 16 * 60), {})
        self.w.send("ama", "queue_your_turn", m, NOW, at=NOW - 60); h = self.w.transport.sent[0][1]
        self.assertEqual((h["TTL"], h["Urgency"]), (str(14 * 60), "high"))
        a, b = (self.w.message("order_step", self.words, "/o", r) for r in ("7", "7")); self.assertEqual(a["t"], b["t"])
        self.assertEqual(self.w.message("order_step", self.words, "/o", "7", take_back=True), {"t": "r:7", "x": 1})

    def test_a_gone_device_is_forgotten_and_one_browser_has_one_person(self):
        self.w.transport.answers[OK] = 410
        self.assertEqual(self.w.send("ama", "order_step", self.w.message("order_step", self.words, "/o"), NOW), {"phone": "gone"}); self.assertEqual(self.w.subs, {})
        self.w.join("ama", "phone", OK, self.p, self.a); self.w.join("ben", "phone", OK, self.p, self.a); self.assertEqual(list(self.w.subs), [("ben", "phone")])
        self.w.leave("ben"); self.assertEqual(self.w.subs, {})

    def test_too_long_becomes_the_plain_one_and_stays_under_a_kilobyte(self):
        m = self.w.message("order_step", {**self.words, "body": "x" * 3000}, "/o", "7", chosen="full")
        self.assertEqual(m["b"], self.words["neutral"]); self.assertLess(len(json.dumps(m)), 1024)

    def test_a_device_that_went_quiet_is_named(self):
        self.w.arrived("ama", "phone", NOW - 8 * 86400); self.assertEqual(self.w.silent("ama", NOW), ["phone"])

    def test_the_service_worker_reads_the_same_letters(self):
        sw = open(os.path.join(ROOT, "web", "lite", "sw.js"), encoding="utf-8").read()
        for k in ("m.t", "one.h", "one.b", "m?.u", "m?.s", "m?.r", "m?.k", "m?.x", "m?.a", "m.at"):
            self.assertIn(k, sw)


if __name__ == "__main__":
    unittest.main()
