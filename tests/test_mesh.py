"""LynkMesh in the cloud: passes, keys, taking a device out, and what other devices carry here (section 14, lane M4)."""
import json
import os
import subprocess
import sys
import unittest
import unittest.mock
from core import mesh as M  # noqa: E402
from services.mesh import MeshCloud, open_area, packet_body, seal_area, signed, signing_pair  # noqa: E402
from services.platform import Platform  # noqa: E402
from services.sealing import generate_keypair, unseal  # noqa: E402
import base64  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Mesh(unittest.TestCase):
    def setUp(self):
        mode = unittest.mock.patch.dict(os.environ, {"LYNK_MODE": "sandbox"}); mode.start(); self.addCleanup(mode.stop)   # for this test only: everything on, simulators
        self.p = Platform()
        self.p.register("m1", "RW")
        self.t = 1_800_000_000
        self.got = []
        self.c = MeshCloud(self.p, lambda b, d, x: self.got.append((b, d, x)) is None and x != "bad", now=lambda: self.t)
        self.keys = {}

    def dev(self, dev, areas=("sales", "stock"), business="m1", role="owner"):
        priv, pub = generate_keypair()
        sp, su = signing_pair()
        self.keys[dev] = (priv, sp)
        return self.c.add(business, "p1", dev, areas, base64.b64encode(pub).decode(), su, role)

    def box(self, dev, box):
        return json.loads(unseal(base64.b64decode(box), self.keys[dev][0]))["keys"]

    def pk(self, id_, dev, text, kind="batch"):
        return {"id": id_, "kind": kind, "body": packet_body(self.c.seal_pub, dev, self.keys[dev][1], text)}

    def test_the_register_and_the_port_agree(self):
        self.assertEqual(subprocess.run([sys.executable, "tools/mesh_vectors.py", "--check"], cwd=ROOT, capture_output=True).returncode, 0)

    def test_a_pass_is_signed_and_holds_only_the_areas_given(self):
        with self.assertRaises(PermissionError):
            self.dev("x", role="cashier")
        with self.assertRaises(ValueError):
            self.dev("x", ["money"])
        g = self.dev("a")
        self.assertTrue(signed(self.c.sign_pub, g["pass"]["text"], g["pass"]["sig"]))
        self.assertFalse(signed(self.c.sign_pub, g["pass"]["text"].replace("stock", "tasks"), g["pass"]["sig"]))
        self.assertIsNone(M.pass_ok(json.loads(g["pass"]["text"]), "m1", "p1", 1, self.t))
        self.assertEqual(M.pass_ok(json.loads(g["pass"]["text"]), "m1", "p1", 1, self.t + 14 * 86400), "ended")
        self.assertEqual(sorted(self.box("a", g["box"])), ["call|1", "sales|1", "stock|1"])

    def test_devices_of_one_area_read_each_other_and_nobody_else_does(self):
        a, b = self.box("a", self.dev("a")["box"]), self.box("b", self.dev("b", ["stock"])["box"])
        x = seal_area(a["stock|1"], "stock", 1, "six bottles")
        self.assertEqual(open_area(b["stock|1"], "stock", 1, x), "six bottles")
        self.assertIsNone(open_area(a["sales|1"], "stock", 1, x))
        self.assertIsNone(open_area(b["stock|1"], "stock", 2, x))
        self.p.register("m2", "RW")
        other = self.box("c", self.dev("c", ["stock"], "m2")["box"])
        self.assertIsNone(open_area(other["stock|1"], "stock", 1, x))

    def test_a_device_taken_out_gets_no_new_key_and_no_new_pass(self):
        for d in ("a", "b", "lost"):
            self.dev(d)
        with self.assertRaises(PermissionError):
            self.c.remove("m1", "lost", "cashier")
        with self.assertRaises(KeyError):
            self.c.remove("m2", "lost", "owner")
        n = self.c.remove("m1", "lost", "owner")
        self.assertTrue(signed(self.c.sign_pub, n["text"], n["sig"]))
        x = json.loads(n["text"])
        self.assertEqual((x["key_set"], sorted(x["boxes"]), sorted(x["passes"])), (2, ["a", "b"], ["a", "b"]))
        self.assertEqual(sorted(self.box("a", x["boxes"]["a"])), ["call|1", "call|2", "sales|1", "sales|2", "stock|1", "stock|2"])      # the old records stay readable
        with self.assertRaises(PermissionError):
            self.c.renew("lost")
        self.assertEqual(sorted(self.box("new", self.dev("new")["box"])), ["call|2", "sales|2", "stock|2"])       # a newcomer reads nothing older

    def test_what_a_device_may_see_is_changed_in_a_signed_notice(self):
        self.dev("a")
        self.dev("b")
        with self.assertRaises(PermissionError):
            self.c.change("m1", "b", ["sales"], "cashier")
        with self.assertRaises(ValueError):
            self.c.change("m1", "b", [], "owner")
        with self.assertRaises(KeyError):
            self.c.change("m2", "b", ["sales"], "owner")
        n = self.c.change("m1", "b", ["sales"], "manager")
        self.assertTrue(signed(self.c.sign_pub, n["text"], n["sig"]))
        x = json.loads(n["text"])
        self.assertEqual(json.loads(x["passes"]["b"]["text"])["areas"], ["sales"])
        self.assertEqual(sorted(self.box("b", x["boxes"]["b"])), ["call|1", "call|2", "sales|1", "sales|2"])      # no new key for the stock
        self.assertIn("stock|2", self.box("a", x["boxes"]["a"]))

    def test_one_answer_for_every_copy_and_none_for_a_changed_one(self):
        self.dev("a")
        pk = self.pk("b1", "a", "three sales")
        raw = bytearray(base64.b64decode(pk["body"]))
        raw[-1] ^= 1
        self.assertEqual(self.c.take({**pk, "body": base64.b64encode(bytes(raw)).decode()}), {"state": "unreadable"})
        one, two = self.c.take(pk), self.c.take(pk)
        self.assertEqual(one, two)
        self.assertEqual(self.got, [("m1", "a", "three sales")])
        self.assertTrue(json.loads(one["answer"]["text"])["ok"])
        self.assertTrue(signed(self.c.sign_pub, one["answer"]["text"], one["answer"]["sig"]))
        self.assertEqual(self.c.take({**self.pk("b1", "a", "other sales")}), {"state": "refused"})                 # the same number for something else

    def test_a_batch_in_another_devices_name_is_refused(self):
        self.dev("a")
        self.dev("b")
        self.keys["a"] = self.keys["b"]
        self.assertEqual(self.c.take(self.pk("b1", "a", "forged")), {"state": "unreadable"})
        self.assertEqual(self.c.take({"id": "b2", "kind": "money", "body": ""}), {"state": "refused"})
        self.assertEqual(self.got, [])

    def test_what_the_cloud_refuses_is_said_and_sales_of_a_removed_device_still_count(self):
        self.dev("a")
        self.assertFalse(json.loads(self.c.take(self.pk("b1", "a", "bad"))["answer"]["text"])["ok"])
        old = self.pk("b2", "a", "sold before")
        self.c.remove("m1", "a", "owner")
        self.assertTrue(json.loads(self.c.take(old)["answer"]["text"])["ok"])

    def test_nothing_is_earned_and_no_key_is_written_down(self):
        a = self.box("a", self.dev("a")["box"])
        self.c.take(self.pk("b1", "a", "three sales"))
        self.assertEqual([e for e in self.p.c.store.all_of("revenue.earned") if e["payload"]["stream"] == "mesh"], [])
        rows = json.dumps([list(r) for t in ("mesh_devices", "mesh_sites", "mesh_answers") for r in self.p.c.store.db.execute(f"select * from imp_{t}")])
        for k in a.values():
            self.assertNotIn(k, rows)
        self.assertNotIn("three sales", rows)
        self.t += 15 * 86400
        self.assertEqual(self.c.tidy(), 1)

    def test_what_a_device_calls_out_names_nobody_and_changes(self):
        key, now = bytes(range(32)), 1_800_000_000
        one, next_window = M.called(key, "till", now), M.called(key, "till", now + 900)
        self.assertEqual(len(one), 8)
        self.assertNotEqual(one, next_window)
        self.assertEqual(M.who_called(one, key, ["till", "phone"], now + 901), "till")                         # a clock a little behind
        self.assertIsNone(M.who_called(one, key, ["till", "phone"], now + 3600))
        self.assertIsNone(M.who_called(one, bytes(32), ["till", "phone"], now))                                 # another place learns nothing
        self.assertLessEqual(M.wait_s(60, "till"), 180)

    def test_devices_of_a_place_share_a_key_to_know_each_other_and_a_removed_one_loses_it(self):
        a, b = self.dev("a"), self.dev("b")
        one = self.box("a", a["box"])["call|1"]
        self.assertEqual(one, self.box("b", b["box"])["call|1"])
        n = json.loads(self.c.remove("m1", "b", "owner")["text"])
        self.assertNotIn("b", n["boxes"])
        new = self.box("a", n["boxes"]["a"])["call|2"]
        self.assertNotEqual(new, one)
        tag = M.called(base64.b64decode(new), "a", 1_800_000_000)
        self.assertIsNone(M.who_called(tag, base64.b64decode(one), ["a", "b"], 1_800_000_000))


if __name__ == "__main__":
    unittest.main()
