"""The recorder looks after itself: only signed, whole and newer software, a few at a time, and back again when one fails."""
import base64
import hashlib
import unittest

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from core import keeper as K

KEY = Ed25519PrivateKey.generate()
KEYS = {"k1": base64.b64encode(KEY.public_key().public_bytes_raw()).decode()}
FILES = {"keeper": b"new program"}


def note(key=KEY, **x):
    n = {"version": "1.10.0", "for": "recorder", "files": {"keeper": hashlib.sha256(FILES["keeper"]).hexdigest()}, "key": "k1", **x}
    return {**n, "sig": base64.b64encode(key.sign(K.text(n))).decode()}


class Care(unittest.TestCase):
    def test_only_signed_whole_and_newer_software_goes_in(self):
        self.assertIsNone(K.may_install(note(), FILES, "1.9.9", KEYS))                                 # 10 is more than 9, whatever the letters say
        self.assertEqual(K.may_install(note(), {"keeper": b"changed"}, "1.9.9", KEYS), "not_whole")
        self.assertEqual(K.may_install(note(), {**FILES, "more": b""}, "1.9.9", KEYS), "not_whole")
        self.assertEqual(K.may_install(note(), FILES, "1.10.0", KEYS), "not_newer")
        self.assertEqual(K.may_install(note(**{"for": "camera"}), FILES, "1.9.9", KEYS), "not_for_this")
        self.assertEqual(K.may_install({**note(), "version": "9.0.0"}, FILES, "1.9.9", KEYS), "not_signed")
        self.assertEqual(K.may_install(note(key=Ed25519PrivateKey.generate()), FILES, "1.9.9", KEYS), "not_signed")
        self.assertEqual(K.may_install({}, FILES, "1.9.9", KEYS), "not_signed")

    def test_a_failure_on_the_third_leaves_the_rest_alone(self):
        U = [{"id": f"c{i}", "state": "waiting"} for i in range(1, 31)]
        self.assertEqual(K.next_ones(U, True), [])                                                     # never while an alarm is open
        self.assertEqual(K.next_ones(U, False), ["c1"])                                                # one alone first
        U[0]["state"] = "done"
        self.assertEqual(K.next_ones(U, False), ["c2", "c3", "c4"])                                     # then a tenth of thirty
        U[1]["state"], U[2]["state"], U[3]["state"] = "done", "back", "done"
        self.assertEqual(K.next_ones(U, False), [])
        self.assertEqual(sum(u["state"] == "waiting" for u in U), 26)
        self.assertEqual(K.next_ones([{"id": "a", "state": "waiting"}, {"id": "b", "state": "waiting", "spare": True}], False), ["b"])

    def test_it_must_watch_every_camera_again_or_it_comes_back(self):
        self.assertEqual(K.after(0, 20, ["a", "b"], ["b", "a", "c"], True), "done")
        self.assertIsNone(K.after(0, 179, ["a", "b"], ["a"], True))
        self.assertEqual(K.after(0, 180, ["a", "b"], ["a"], True), "back")
        self.assertEqual(K.after(0, 180, [], [], False), "back")

    def test_the_health_page_says_the_one_thing_to_do_first(self):
        good = dict(used_bp=4000, disk_ok=True, heat_tenths_c=None, busy_bp=3000, late_s=0, lost_bp=0, spare_quiet_s=2, clock_ok=True)
        self.assertEqual(K.health(good), {"state": "ok", "todo": []})
        self.assertEqual(K.health({**good, "spare_quiet_s": None}), {"state": "ok", "todo": ["no_spare"]})
        self.assertEqual(K.health({**good, "used_bp": 9000}), {"state": "look", "todo": ["disk_full"]})
        self.assertEqual(K.health({**good, "used_bp": 9000, "heat_tenths_c": 910}), {"state": "danger", "todo": ["too_hot", "disk_full"]})
        said = K.health(dict(used_bp=9900, disk_ok=False, heat_tenths_c=950, busy_bp=9900, late_s=60, lost_bp=900, spare_quiet_s=900, clock_ok=False))["todo"]
        self.assertEqual(set(said) | {"no_spare"}, set(K.CARE["todo"]))


if __name__ == "__main__":
    unittest.main()
