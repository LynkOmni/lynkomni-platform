"""What a business's own devices send for its other tools (build section 11, catalog/device-records.v1.json)."""
import json, os, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import api_fields as AF, device_records as DR
from tests.test_api_routes import Base  # noqa: E402

ONE = {"text": "x", "whole": 7, "money": 7, "time": 7, "yesno": True, "day": "2026-12-01", "list": []}
def row(scope, i="a1", **x): return {**{k: ONE[t.rstrip("?")] for k, t in AF.F["gives"][scope].items()}, "id": i, **x}


class Records(Base):
    def setUp(self): super().setUp(); self.r = self.p.device_records

    def test_the_register_holds_no_person_place_or_words(self): self.assertEqual(DR.problems(), [])

    def test_every_kind_is_answered_and_only_to_its_own_business(self):
        for x in DR.REG["scopes"]:
            self.assertEqual(self.r.take("m1", "owner", "d1", x, 5, [row(x)]), {"joined": 1, "again": 0, "refused": [], "left": 0}); self.assertEqual(self.ok(x)["records"], [row(x)]); self.assertEqual(self.ok(x, tail="/a1"), row(x)); self.assertEqual(self.r.all("m2", x), [])

    def test_the_newest_stays_and_the_rest_is_refused_whole(self):
        s = "gate:passages.read"; take = lambda at, *l, **k: self.r.take("m1", "manager", k.pop("d", "d1"), s, at, list(l), **k)
        take(5, row(s, price_minor=200)); self.assertEqual(take(4, row(s, price_minor=1))["again"], 1); self.assertEqual(self.ok(s)["records"][0]["price_minor"], 200)
        bad = [{**row(s, "b"), "plate": "RAB 123 C"}, {k: v for k, v in row(s, "c").items() if k != "how"}, row(s, "d", price_minor=1.5), row(s, "e", at=None), row(s, "f", flags=[{"a": {"b": 1}}]), row(s, "g h"), row(s, "i", kind="x" * 201), row(s, "j", at=True)]
        self.assertEqual(take(6, *bad)["refused"], list(range(8))); self.assertEqual(len(self.ok(s)["records"]), 1)
        self.assertEqual(take(7, row(s, "k"), whole=True)["left"], 1); self.assertEqual([x["id"] for x in self.ok(s)["records"]], ["k"]); self.assertEqual(take(3, whole=True)["left"], 0)
        for role in ("guard", "cashier"):
            with self.assertRaises(PermissionError): self.r.take("m1", role, "d1", s, 9, [])
        with self.assertRaises(ValueError): self.r.take("m1", "owner", "d1", "invoicing:invoices.read", 9, [])
        with self.assertRaises(ValueError): self.r.take("m1", "owner", "d1", s, 9, [row(s)] * 501)

    def test_filters(self):
        s = "cctv:alarms.read"; self.r.take("m1", "owner", "d1", s, 5, [row(s, "a", done=True, kind="smoke"), row(s, "b", done=False, kind="line")])
        self.assertEqual([x["id"] for x in self.ok(s, tail="?done=false")["records"]], ["b"]); self.assertEqual([x["id"] for x in self.ok(s, tail="?kind=smoke")["records"]], ["a"])

    def test_what_the_services_send_is_what_the_cloud_takes(self):
        f = os.path.join(tempfile.mkdtemp(), "x.json"); js = os.path.join(ROOT, "ts", "dist", "test", "devicerecords.test.js")
        if not os.path.exists(js): self.skipTest("TypeScript is not built here")
        subprocess.run(["node", "--test", js], env={**os.environ, "DR_OUT": f}, capture_output=True); got = json.load(open(f)); self.assertEqual(set(got), set(DR.REG["scopes"]))
        for x, rows in got.items():
            self.assertTrue(rows, x); self.assertEqual(self.r.take("m1", "owner", "d1", x, 5, rows)["refused"], [], (x, rows[:1])); self.assertEqual(len(self.ok(x)["records"]), min(len(rows), 50), x)


if __name__ == "__main__": unittest.main()
