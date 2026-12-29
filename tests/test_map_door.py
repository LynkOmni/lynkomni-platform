"""The one door between LynkMap's pages and the cloud (services/map_door.py; MAP, section 7B)."""
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.platform import Platform  # noqa: E402

T, M, AT = 1_798_600_000, "m1", [-1_283_300, 36_830_400]


class TheDoor(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.D = self.p.map_door
        for w, r in (("ada", "owner"), ("ben", "manager"), ("cy", "accountant")): self.p.shared.set_role(M, w, r, "x")

    def test_the_conversation_the_page_is_held_against_is_the_doors_own(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "map_door_vectors.py"), "--check"], capture_output=True).returncode, 0)

    def test_who_may_do_what_comes_from_the_session_and_the_role(self):
        c = self.D.call; put = {"kind": "gate", "name": "Gate", "at": AT, "key": "k"}
        self.assertTrue(c("ada", M, "put", put, T)["ok"]); self.assertEqual(c("cy", M, "put", put, T)["why"], "not_allowed"); self.assertEqual(len(c("cy", M, "list", {}, T)["places"]), 1); self.assertNotIn("promises", c("cy", M, "list", {}, T))
        self.assertEqual(c("eve", M, "list", {}, T)["why"], "not_allowed"); self.assertEqual(c("eve", "eve", "list", {}, T)["places"], [])             # a person's own map is their own
        for op in ("decide", "check_name", "feeds", "read_names", "take_credit", "nothing"): self.assertEqual(c("ada", M, op, {}, T), {"ok": False, "why": "none"}, op)
        for a in ({}, {"key": "k", "kind": "gate", "name": "", "at": AT}, {"key": "k", "kind": "gate", "name": "G", "at": "here"}, "text"): self.assertFalse(c("ada", M, "put", a, T)["ok"], a)
        self.assertEqual(c("ada", M, "colour", {"colour": "#0A7D4B"}, T)["why"], "plan"); self.assertEqual(c("ben", M, "promise", {"late_min": 30, "kind": "message"}, T)["ok"], True); self.assertEqual(c("cy", M, "promise", {"late_min": 30, "kind": "message"}, T)["why"], "not_allowed")

    def test_the_same_new_place_sent_twice_is_one_and_private_words_stay_with_the_owner(self):
        c = self.D.call; put = {"kind": "shop", "name": "Safi", "at": AT, "landmark": "Blue door", "public": True, "key": "k", "more": {"note": "Key at the bakery", "secret": "x", "gate": [-1_283_310, 36_830_410]}}
        a, b = c("ada", M, "put", put, T), c("ada", M, "put", put, T); self.assertEqual(a["id"], b["id"]); l = c("ada", M, "list", {}, T)["places"]; self.assertEqual(len(l), 1); self.assertEqual(l[0]["note"], "Key at the bakery"); self.assertNotIn("secret", l[0])
        seen = self.D.public("shown", {"owner": M}, T); self.assertNotIn("bakery", str(seen)); self.assertEqual(seen["places"][0]["name"], "Safi"); box = [-1_300_000, 36_800_000, -1_260_000, 36_840_000]
        self.assertEqual(self.D.public("look", {"box": box}, T)["shops"], []); self.assertTrue(c("ada", M, "shop", {"id": a["id"], "offers": ["bread"]}, T)["on"]); self.assertEqual([s["name"] for s in self.D.public("look", {"box": box}, T)["shops"]], ["Safi"])
        code = c("ada", M, "link", {"id": a["id"]}, T)["url"].split("#")[1]; door = self.D.public("open", {"code": code}, T); self.assertEqual(door["door"]["landmark"], "Blue door"); self.assertNotIn("bakery", str(door)); self.assertEqual(self.D.public("open", {"code": "guess"}, T)["why"], "none")
        self.assertEqual(self.D.public("list", {}, T)["why"], "none"); self.assertEqual(self.D.public("look", {}, T)["why"], "none")

    def test_where_somebody_is_is_seen_only_by_those_they_named(self):
        c = self.D.call; s = c("ama", "ama", "share", {"people": ["kofi"], "seconds": 3600}, T); self.assertTrue(s["ok"], s); i = s["share_id"]; self.assertTrue(c("ama", M, "i_am", {"id": i, "at": AT}, T)["on"]); self.assertEqual(c("kofi", "kofi", "where", {"id": i}, T + 5)["where"]["at"], AT)
        self.assertIsNone(c("ada", M, "where", {"id": i}, T + 5)["where"]); self.assertFalse(c("ada", M, "i_am", {"id": i, "at": AT}, T)["on"]); c("ama", "ama", "stop_me", {"id": i}, T + 6); self.assertIsNone(c("kofi", "kofi", "where", {"id": i}, T + 7)["where"])
        b = c("ama", "ama", "busy", {"kind": "school", "at": AT, "name": "Kilimani School", "weekdays": [1, 2], "from": 420, "to": 480}, T); self.assertTrue(b["ok"], b); self.assertEqual(c("ama", "ama", "busy_agree", {"id": b["id"]}, T)["why"], "not_allowed"); self.assertTrue(c("kofi", "kofi", "busy_agree", {"id": b["id"]}, T)["ok"])


if __name__ == "__main__":
    unittest.main()
