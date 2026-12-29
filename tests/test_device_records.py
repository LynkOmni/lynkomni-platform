"""What a business's own devices send for its other tools (build section 11, catalog/device-records.v1.json)."""
import json, os, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import api_fields as AF, device_records as DR
from tests.test_api_routes import T, Base  # noqa: E402

ONE = {"text": "x", "whole": 7, "money": 7, "time": 7, "yesno": True, "day": "2026-12-01", "list": []}
def row(scope, i="a1", **x): return {**{k: ONE[t.rstrip("?")] for k, t in AF.F["gives"][scope].items() if k not in DR.REG["added"]}, "id": i, **x}
def seen(x, r): return {**r, **({"asked": None, "why": None} if "asked" in AF.F["gives"][x] else {})}


class Records(Base):
    def setUp(self): super().setUp(); self.r = self.p.device_records

    def test_the_register_holds_no_person_place_or_words(self): self.assertEqual(DR.problems(), [])

    def test_every_kind_is_answered_and_only_to_its_own_business(self):
        for x in DR.REG["scopes"]:
            self.assertEqual(self.r.take("m1", "owner", "d1", x, 5, [row(x)]), {"joined": 1, "again": 0, "refused": [], "left": 0}); self.assertEqual(self.ok(x)["records"], [seen(x, row(x))]); self.assertEqual(self.ok(x, tail="/a1"), seen(x, row(x))); self.assertEqual(self.r.all("m2", x), [])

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

    def test_another_tool_asks_and_the_device_answers(self):
        W, R = AF.F["samples"], {"gate:passes.write": ("gate:passes.read", "state"), "trace:shipments.write": ("trace:shipments.read", "step"), "property:repairs.write": ("property:repairs.read", "state"), "stock:transfers.write": ("stock:transfers.read", "state"), "crm:tasks.write": ("crm:tasks.read", "state")}
        for w, (r, k) in R.items():
            a, b = (self.ok(w, "POST", body=W[w]) for _ in range(2)); self.assertEqual(a["state"], "asked"); got = {x["id"]: x for x in self.ok(r)["records"]}; self.assertEqual((got[a["id"]][k], got[a["id"]]["asked"], len(got)), ("asked", a["id"], 2))
            self.assertIn({"id": a["id"], "scope": w, "body": W[w]}, self.r.waiting("m1", "owner")); self.assertEqual(self.r.waiting("m2", "owner"), [])
            self.assertTrue(self.r.answered("m1", "manager", a["id"], why="too_long")); self.assertFalse(self.r.answered("m1", "manager", a["id"], made="x"), "the first answer stands")
            self.assertTrue(self.r.answered("m1", "owner", b["id"], made="new1")); got = {x["id"]: x for x in self.ok(r)["records"]}; self.assertEqual((got[a["id"]][k], got[a["id"]]["why"], got[b["id"]][k]), ("refused", "too_long", "made"))
            if r in DR.SCOPES: self.r.take("m1", "owner", "d1", r, 5, [row(r, "new1")])
            else: self.p.property.jobs.put("m1|new1", {"m": "m1", "place": "p", "state": "received"})
            l = {x["id"]: x for x in self.ok(r)["records"]}; self.assertEqual(set(l), {a["id"], "new1"}); self.assertEqual(l["new1"]["asked"], b["id"])
        self.assertEqual([x["body"] for _, x in self.r.asks.items()], [None] * 10, "what was asked is erased"); self.r.tick(now=T + 31 * 86400 + 10**9); self.assertEqual(len(self.r.asks.items()), 0)

    def test_requests_that_cannot_wait(self):
        W = AF.F["samples"]; say = DR.REG["asks"]["says"]
        for w, b, why in (("gate:passes.write", {"label": " "}, "pass"), ("trace:shipments.write", {"weights_g": [True]}, "shipment"), ("property:repairs.write", {"what": " "}, "repair"), ("stock:transfers.write", {"goes_to": "MAIN"}, "transfer"), ("stock:transfers.write", {"lines": [{"item": "a", "quantity_thousandths": 0}]}, "transfer"), ("crm:tasks.write", {"text": "x" * 301}, "task")):
            s, r = self.ask(w, "POST", body={**W[w], **b}); self.assertEqual(s, 422); self.assertEqual(r["error"]["message"], say[why])
        i = self.r.ask("m1", "gate:passes.write", W["gate:passes.write"])
        with self.assertRaises(PermissionError): self.r.answered("m1", "guard", i, made="x")
        with self.assertRaises(KeyError): self.r.answered("m2", "owner", i, made="x")
        for x in ({}, {"made": "a", "why": "b"}, {"why": "Ama said no"}):
            with self.assertRaises(ValueError): self.r.answered("m1", "owner", i, **x)
        for _ in range(199): self.r.ask("m1", "gate:passes.write", W["gate:passes.write"])
        with self.assertRaises(ValueError): self.r.ask("m1", "gate:passes.write", W["gate:passes.write"])

    def test_what_the_services_send_is_what_the_cloud_takes(self):
        f = os.path.join(tempfile.mkdtemp(), "x.json"); js = os.path.join(ROOT, "ts", "dist", "test", "devicerecords.test.js")
        if not os.path.exists(js): self.skipTest("TypeScript is not built here")
        subprocess.run(["node", "--test", js], env={**os.environ, "DR_OUT": f}, capture_output=True); got = json.load(open(f)); self.assertEqual(set(got), set(DR.REG["scopes"]))
        for x, rows in got.items():
            self.assertTrue(rows, x); self.assertEqual(self.r.take("m1", "owner", "d1", x, 5, rows)["refused"], [], (x, rows[:1])); self.assertEqual(len(self.ok(x)["records"]), min(len(rows), 50), x)


if __name__ == "__main__": unittest.main()
