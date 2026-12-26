"""LynkCCTV's video is locked on the site, kept in two places, and LynkOmni cannot open it (CTV-36)."""
import hashlib
import sqlite3
import unittest

from core import camera_keys as K
from services import sealing
from services.camera_cloud import CameraCloud, SandboxVideoStore

D = 86_400
NOW = 20_000 * D


def piece(video, camera="cam1", start=NOW):
    return {"camera": camera, "start": start, "end": start + 10, "digest": hashlib.sha256(video).hexdigest()}


class Keys(unittest.TestCase):
    def test_the_recovery_code_is_read_as_people_type_it(self):
        c = K.new_code()
        self.assertEqual((len(c), c.count("-")), (47, 7))                                    # eight groups of five and seven lines between
        self.assertEqual(K.show(K.read_code(c.lower().replace("-", " ").replace("0", "o").replace("1", "l"))), c)
        wrong = ("2" if c[0] != "2" else "3") + c[1:]
        self.assertIsNone(K.read_code(wrong))
        self.assertIsNone(K.read_code(c[:-1]))
        self.assertEqual(K.read_code("01234-56789-ABCDE-FGHJK-MNPQR-STVWX-YZ012-JVFW6"), "01234-56789-ABCDE-FGHJK-MNPQR-STVWX-YZ012-JVFW6".replace("-", ""))         # the same answer as ts/src/camcode.ts

    def test_a_piece_opens_only_with_its_own_key_and_in_its_own_place(self):
        s, v = K.Site("s1"), b"video of ten seconds"
        p = piece(v)
        blob = K.lock(s.day("cam1", 20_000), p, v)
        self.assertNotIn(v, blob)
        key = K.piece_key(s.day("cam1", 20_000), p)
        self.assertEqual(K.unlock(key, p, blob), v)
        for bad in ({**p, "camera": "cam2"}, {**p, "start": p["start"] + 1}):
            with self.assertRaises(K.Locked):
                K.unlock(key, bad, blob)
        with self.assertRaises(K.Locked):
            K.unlock(key, p, blob[:-1] + bytes([blob[-1] ^ 1]))                                  # one changed bit
        with self.assertRaises(ValueError):
            K.lock(s.day("cam1", 20_000), p, b"another video")

    def test_one_minute_for_somebody_outside_opens_nothing_else(self):
        s, a, b = K.Site("s1"), b"first", b"second"
        pa, pb = piece(a), piece(b, start=NOW + 10)
        mine, pub = sealing.generate_keypair()
        key = sealing.unseal(s.grant_piece(pa, pub), mine)
        day = s.day("cam1", 20_000)
        self.assertEqual(K.unlock(key, pa, K.lock(day, pa, a)), a)
        with self.assertRaises(K.Locked):
            K.unlock(key, pb, K.lock(day, pb, b))

    def test_after_a_fire_the_code_brings_the_video_back(self):
        s, code, v = K.Site("s1"), K.new_code(), b"the night before"
        p, spare, sealed = piece(v), s.spare(code), s.sealed_day("cam1", 20_000)
        blob = K.lock(s.day("cam1", 20_000), p, v)
        new = K.Site.recover("s1", spare, code.lower())
        self.assertEqual(K.unlock(K.piece_key(new.day("cam1", 20_000, sealed), p), p, blob), v)
        for other in (K.new_code(), "nonsense"):
            with self.assertRaises(K.Locked):
                K.Site.recover("s1", spare, other)
        with self.assertRaises(K.Locked):
            K.Site.recover("s2", spare, code)                                                       # another site's key never opens here
        with self.assertRaises(K.Locked):
            K.Site("s1").day("cam1", 20_000, sealed)


class Cloud(unittest.TestCase):
    def setUp(self):
        self.a, self.b = SandboxVideoStore("a", "africa"), SandboxVideoStore("b", "africa")
        self.said = []
        self.db = sqlite3.connect(":memory:")
        self.c = CameraCloud(self.db, [self.a, self.b, SandboxVideoStore("c", "europe")], lambda *x: self.said.append(x))
        self.site, self.code = K.Site("s1"), K.new_code()

    def on(self, tier="plus"):
        return self.c.switch_on("m1", "s1", "africa", tier, self.site.public, self.site.spare(self.code), True)

    def send(self, v, start=NOW, **k):
        p = piece(v, start=start)
        d = start // D
        return self.c.put(k.get("who", "m1"), "s1", p, self.site.sealed_day("cam1", d), K.lock(self.site.day("cam1", d), p, v), start + 10)

    def test_a_stolen_cloud_password_opens_nothing(self):
        self.assertIsNone(self.on())
        v = b"what the camera saw " * 50
        self.assertEqual(self.send(v), "safe")
        everything = b"".join(self.a.kept.values()) + "".join(self.db.iterdump()).encode()
        for secret in (v[:20], self.site.private, self.site.private.hex().encode(), self.site.day("cam1", 20_000), self.site.day("cam1", 20_000).hex().encode(), self.code.encode(), K.read_code(self.code).encode()):
            self.assertNotIn(secret, everything)
        got = self.c.get("m1", self.c.find("m1", "s1")[0])
        with self.assertRaises(K.Locked):
            K.Site("thief").day("cam1", 20_000, got["day"])
        again = K.Site.recover("s1", self.c.spare("m1", "s1"), self.code)                              # the owner, with the paper
        self.assertEqual(K.unlock(K.piece_key(again.day("cam1", 20_000, got["day"]), got["piece"]), got["piece"], got["blob"]), v)
        self.assertIsNone(self.c.get("m2", self.c.find("m1", "s1")[0]))
        self.assertIsNone(self.c.spare("m2", "s1"))

    def test_nothing_starts_before_the_code_is_on_paper(self):
        go = lambda region, ok: self.c.switch_on("m1", "s1", region, "plus", self.site.public, self.site.spare(self.code), ok)
        self.assertEqual(go("africa", False), "write_code_first")
        self.assertEqual(go("the moon", True), "choose_region")
        self.assertEqual(go("europe", True), "not_here_yet")                                        # only one place there: never called safe
        self.assertEqual(self.send(b"x"), "not_yours")

    def test_safe_means_two_places_said_so(self):
        self.on()
        self.b.away = True
        self.assertEqual(self.send(b"one"), "one_copy")
        self.assertEqual(self.said, [])
        self.b.away = False
        self.c.tick(NOW + 60)
        self.assertEqual([k for k, *_ in self.said], ["safe"])
        self.assertEqual(self.a.kept, self.b.kept)
        self.assertEqual(self.send(b"one"), "safe")                                                   # sent again: nothing twice
        self.assertEqual((len(self.a.kept), len(self.said)), (1, 1))

    def test_a_damaged_copy_is_made_again_from_the_other(self):
        self.on("pro")
        self.send(b"one")
        k = next(iter(self.a.kept))
        good, self.a.kept[k] = self.a.kept[k], b"damaged"
        self.c.tick(NOW + D)
        self.assertEqual(self.a.kept[k], b"damaged")                                                  # looked at once a week
        self.assertEqual(self.c.get("m1", k)["blob"], good)                                           # and never given out meanwhile
        self.c.tick(NOW + 7 * D + 10)
        self.assertEqual(self.a.kept[k], good)
        self.assertEqual([x[0] for x in self.said], ["safe", "copy_lost", "safe"])

    def test_when_its_time_is_over_it_is_gone_everywhere(self):
        self.on("free")                                                                                # one day
        self.send(b"one")
        self.b.away = True
        self.c.tick(NOW + D + 10)
        self.assertEqual((len(self.a.kept), len(self.b.kept)), (0, 1))
        self.assertNotEqual(self.said[-1][0], "gone")                                                  # not said before it is true
        self.b.away = False
        self.c.tick(NOW + D + 70)
        self.assertEqual((len(self.b.kept), self.said[-1][0], self.c.days.items()), (0, "gone", []))
        self.assertEqual(self.send(b"one"), "gone")                                                     # and it does not come back


if __name__ == "__main__":
    unittest.main()
