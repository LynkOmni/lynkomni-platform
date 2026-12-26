"""Real cameras through the open standard (LynkCCTV, improvements 19 and 22), tried on a simulator that behaves as the standard says and has
the faults real cameras have."""
import unittest

from core import onvif as O
from services import camera_connect as C
from tests.camera_sim import Sim

NET = ("127.0.0.0/8",)                                   # the simulator lives on this computer, which is never a camera otherwise


class Connecting(unittest.TestCase):
    def go(self, user="admin", password="right one", **k):
        self.sim = Sim(**k)
        self.addCleanup(self.sim.close)
        return C.connect(self.sim.address, user, password, NET)

    def test_a_new_camera_is_connected_with_a_real_picture(self):
        for way in ("digest", "digest256"):
            r = self.go(way=way)
            self.assertTrue(r["ok"], r)
            self.assertEqual((r["maker"], r["model"], r["standards"]), ("Sample Maker", "Dome 4", ["T", "G", "M"]))
            self.assertEqual((r["keep"]["id"], r["keep"]["codec"], r["wall"]["id"]), ("main", "h265", "sub"))         # kept in full, shown small among many
            self.assertEqual(r["done"], O.RULES["steps"])
            self.assertLess(r["took_ms"], 5000)
            self.assertNotIn("right one", repr(r))

    def test_an_older_camera_stays_welcome(self):
        r = self.go(way="token", new=False)
        self.assertTrue(r["ok"], r)
        self.assertEqual((r["standards"], r["keep"]["codec"]), (["S"], "h264"))
        self.assertIn("old_standard", r["warnings"])

    def test_a_wrong_clock_never_looks_like_a_wrong_password(self):
        r = self.go(way="token", new=False, clock=-7200)         # two hours behind
        self.assertTrue(r["ok"], r)
        self.assertIn("clock_wrong", r["warnings"])
        self.assertAlmostEqual(r["clock_off_s"], -7200, delta=2)

    def test_a_wrong_password_is_tried_once(self):
        for way in ("digest", "token"):
            r = self.go(password="wrong one", way=way)
            self.assertEqual((r["ok"], r["why"], r["step"]), (False, "wrong_password", "sign_in"))
            self.assertEqual(self.sim.wrong, 1, way)               # a camera may lock itself after a few

    def test_each_trouble_has_its_own_fix(self):
        self.assertEqual(self.go(user="", password="")["why"], "no_password")
        self.assertEqual(self.go(locked=True)["why"], "locked")
        self.assertEqual(self.go(stream=False)["why"], "no_stream")
        self.assertEqual(self.go(broken="<!DOCTYPE a><a/>")["why"], "bad_answer")
        O.RULES["picture_s"], was = 1, O.RULES["picture_s"]
        try:
            r = self.go(picture=False)
        finally:
            O.RULES["picture_s"] = was
        self.assertEqual((r["why"], r["step"], r["done"][-1]), ("no_picture", "picture", "stream"))
        self.sim.close()
        self.assertEqual(C.connect(self.sim.address, "a", "b", NET)["why"], "no_answer")
        for why in ("no_password", "locked", "no_stream", "bad_answer", "no_picture", "no_answer", "wrong_password", "not_home"):
            self.assertIn(why, O.RULES["fixes"])

    def test_only_cameras_of_the_site(self):
        for bad in ("http://203.0.113.9/onvif", "http://127.0.0.1/onvif", "http://169.254.169.254/latest", "http://camera.example/onvif", "ftp://192.168.1.4/", "http://[::1]/"):
            self.assertEqual(C.connect(bad, "a", "b")["why"], "not_home", bad)
        self.assertTrue(O.home("192.168.1.4") and O.home("10.0.0.9") and O.home("fd00::4"))

    def test_a_camera_never_sends_lynkcctv_elsewhere(self):
        r = self.go(elsewhere="203.0.113.9")                      # it names an outside address for its services and its stream
        self.assertTrue(r["ok"], r)
        self.assertTrue(r["keep"]["stream"].startswith("rtsp://127.0.0.1:"))
        for bad in ("file:///etc/passwd", "rtsp://", "rtsp://1.2.3.4:99999/", "rtsp://1.2.3.4/a\r\nX: y"):
            with self.assertRaises(O.Trouble):
                O.own(bad, "192.168.1.4", ("rtsp",))

    def test_cameras_are_found_once(self):
        self.sim = Sim()
        self.addCleanup(self.sim.close)
        L = C.find(NET, self.sim.udp.getsockname(), 1)
        self.assertEqual(L, [{"id": "urn:uuid:cam-1", "address": self.sim.address, "name": "Front door", "hardware": "Dome4"}])

    def test_a_camera_that_was_not_found_is_connected_by_what_a_person_types(self):
        self.sim = Sim()
        self.addCleanup(self.sim.close)
        web, tv = self.sim.web.server_port, self.sim.tv.getsockname()[1]
        for text in (f"127.0.0.1:{web}", f" http://127.0.0.1:{web} ", f"http://127.0.0.1:{web}/onvif/device_service"):
            self.assertTrue(C.connect_typed(text, "admin", "right one", NET)["ok"], text)
        O.RULES["ports"], was = [9, web], O.RULES["ports"]                                 # nothing answers at the first door, so the next is tried
        try:
            self.assertEqual(C.connect_typed("127.0.0.1", "admin", "right one", NET)["model"], "Dome 4")
            self.assertEqual(C.connect_typed("127.0.0.1", "admin", "wrong one", NET)["why"], "wrong_password")
            self.assertEqual(self.sim.wrong, 1)
        finally:
            O.RULES["ports"] = was
        r = C.connect_typed(f"rtsp://admin:right%20one@127.0.0.1:{tv}/main", "", "", NET)   # only its video
        self.assertTrue(r["ok"], r)
        self.assertEqual((r["keep"], r["warnings"]), ({"id": "video", "codec": "h265", "stream": f"rtsp://127.0.0.1:{tv}/main"}, ["video_only", "not_private"]))
        self.assertNotIn("right", repr(r))
        self.assertEqual(C.connect_typed(f"rtsp://127.0.0.1:{tv}/main", "admin", "wrong", NET)["why"], "wrong_password")
        for bad in ("", "camera", "203.0.113.9", "rtsp://203.0.113.9/a", "ftp://192.168.1.4", "192.168.1.4:99999", "rtsp://192.168.1.4@203.0.113.9/x", "192.168.1.4/../x y"):
            self.assertFalse(C.connect_typed(bad, "a", "b")["ok"], bad)

    def test_the_known_answer_of_the_standard(self):
        # ONVIF's own worked example: nonce LKqI6G/AikKCQrN0zqZFlg==, 2010-09-16T07:50:45Z, userpassword gives tuOSpGlFlIXsozq4HFNeeGeFLEI=
        import base64
        self.assertIn("tuOSpGlFlIXsozq4HFNeeGeFLEI=", O.token("user", "userpassword", base64.b64decode("LKqI6G/AikKCQrN0zqZFlg=="), "2010-09-16T07:50:45Z"))

    def test_a_whole_picture_is_known_in_its_pieces(self):
        head = b"\x80\x60" + b"\x00" * 10
        self.assertTrue(O.whole_picture("h264", head + b"\x65\x00\x00"))
        self.assertFalse(O.whole_picture("h264", head + b"\x41\x00\x00"))
        self.assertTrue(O.whole_picture("h264", head + b"\x7c\x85\x00"))                       # the first piece of a big one
        self.assertTrue(O.whole_picture("h264", head + b"\x18\x00\x02\x67\x00\x00\x02\x65\x00"))    # packed together with its settings
        self.assertTrue(O.whole_picture("h265", head + b"\x62\x01\x93"))
        self.assertIsNone(O.whole_picture("h264", b"\x00" * 20))


if __name__ == "__main__":
    unittest.main()
