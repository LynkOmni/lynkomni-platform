"""A camera's password and software (LynkCCTV, improvement 24), on the simulated camera."""
import hashlib
import unittest

from core.cctv import REG as RULES
from services import camera_care as K
from services.camera_connect import connect
from tests.camera_sim import Sim

NET = ("127.0.0.0/8",)
FILE = b"the maker's new software"
PRINT = hashlib.sha256(FILE).hexdigest()


class Care(unittest.TestCase):
    def sim(self, **k):
        s = Sim(**k)
        self.addCleanup(s.close)
        return s

    def test_a_new_password_is_long_and_the_camera_works_with_it(self):
        for way in ("digest", "digest256", "token"):
            s = self.sim(way=way)
            self.assertEqual(K.change_password(s.address, "admin", "right one", NET)["why"], "not_private")       # said first, nothing sent
            self.assertEqual(s.password, "right one")
            r = K.change_password(s.address, "admin", "right one", NET, open_line=True)
            self.assertTrue(r["ok"], r)
            self.assertEqual(len(r["password"]), RULES["camera_care"]["password"])
            self.assertTrue(connect(s.address, "admin", r["password"], NET)["ok"])
            self.assertEqual(connect(s.address, "admin", "right one", NET)["why"], "wrong_password")

    def test_a_refusal_leaves_the_old_password(self):
        s = self.sim(takes=False)
        self.assertEqual(K.change_password(s.address, "admin", "right one", NET, open_line=True), {"ok": False, "why": "not_taken"})
        self.assertTrue(connect(s.address, "admin", "right one", NET)["ok"])
        s = self.sim()
        self.assertEqual(K.change_password(s.address, "admin", "wrong", NET, open_line=True)["why"], "wrong_password")
        self.assertEqual(s.password, "right one")

    def test_new_software_only_from_the_right_file_and_back_with_a_picture(self):
        s = self.sim()
        go = lambda sim, f=FILE, p=PRINT: K.update_software(sim.address, "admin", "right one", f, p, NET, sleep=lambda _: None)
        self.assertEqual(go(s, b"something else")["why"], "wrong_file")
        self.assertEqual(s.got, b"")                     # not a byte left
        self.assertEqual(go(s), {"ok": True, "before": "2.1", "after": "2.2"})
        self.assertEqual(s.got, FILE)
        self.assertEqual(go(self.sim(after="2.1"))["why"], "same_as_before")
        self.assertEqual(go(self.sim(after=""))["why"], "no_way")
        self.assertEqual(go(self.sim(back=False))["why"], "not_back")

    def test_software_waits_for_its_hour(self):
        tried = []
        w = K.SoftwareLater(lambda *a: tried.append(a) or {"ok": a[0] != "bad", "why": "not_taken"})
        self.assertFalse(w.plan("c1", 500, 100, b"other", PRINT))
        self.assertFalse(w.plan("c1", 100, 100, FILE, PRINT))
        self.assertTrue(w.plan("c1", 500, 100, FILE, PRINT) and w.plan("c2", 500, 100, FILE, PRINT))
        self.assertIsNone(w.due(499, None))
        sign_in = lambda c: ("bad" if c == "c2" else "good", "u", "p")
        self.assertEqual(w.due(500, sign_in)[0], "c1")
        self.assertEqual(w.due(501, sign_in)[1]["ok"], False)
        self.assertIsNone(w.due(900, sign_in))             # refused once, never tried again by itself
        self.assertEqual([x["camera"] for x in w.waiting], ["c2"])

    def test_every_answer_has_words(self):
        self.assertEqual(set(RULES["camera_care"]["fixes"]), {"not_private", "not_taken", "unsure", "wrong_file", "too_big", "no_way", "not_back", "same_as_before"})


if __name__ == "__main__":
    unittest.main()
