"""Settings as a file, batch files and notices into the developer's own cloud (build section 11, LynkDev). Figures worked by hand. Sample data only."""
import json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import developers as D
from services.platform import Platform

T = 1_800_000_000
SALES, CAT, CATW, INV = "pos:sales.read", "pos:catalog.read", "pos:catalog.write", "invoicing:invoices.read"
WEB, QUEUE = "https://till.example.com/notices", "arn:aws:sqs:eu-west-1:123456789012:till"


class Files(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.p.billing.set_plan("ana", "lynkdev", "starter")
        self.app = self.d.create_app("ana", "Till Reports", [SALES, CAT], now=T); self.d.set_role(self.app, "ana", "ben", "developer", now=T); self.f, self.b = self.d.files, self.d.batches
    def doc(self, **more): return json.dumps({"lynkdev": 1, "app": "Till Reports", **more})

    def test_the_file_comes_back_the_same(self):
        self.d.add_endpoint(self.app, "ana", "test", WEB, ["SaleRecorded"], T); text = self.f.write(self.app, "ana")
        self.assertNotIn("lkwh_", text); p = self.f.preview(self.app, "ana", text, True); self.assertEqual((p["steps"], p["left"], p["problems"]), ([], [], []))

    def test_steps_are_shown_then_done_and_only_those(self):
        text = self.doc(permissions=[SALES, CAT, INV], team={"ben": "viewer", "lin": "developer"}, places=[{"name": "Shop A"}], notices=[{"to": WEB, "events": ["SaleRecorded", "InvoiceIssued"]}], monthly_limit_cents=500)
        p = self.f.preview(self.app, "ana", text); self.assertEqual([(x["do"], x["what"]) for x in p["steps"]], [("add", "permission"), ("change", "person"), ("add", "person"), ("add", "place"), ("add", "notice"), ("change", "limit")])
        self.assertEqual(self.f.now(self.app)["places"], [], "showing changes nothing")
        with self.assertRaises(PermissionError): self.f.apply(self.app, "ben", text, p["mark"], now=T)           # people and money are the owner's
        r = self.f.apply(self.app, "ana", text, p["mark"], now=T); self.assertEqual(r["done"], 6); self.assertTrue(r["secrets"][WEB].startswith("lkwh_"))
        self.assertEqual(self.f.now(self.app)["team"], {"ben": "viewer", "lin": "developer"}); self.assertEqual(self.f.preview(self.app, "ana", text)["steps"], [])
        with self.assertRaises(ValueError): self.f.apply(self.app, "ana", text, p["mark"], now=T)                 # the app is no longer as it was shown

    def test_nothing_goes_away_unless_asked(self):
        self.d.places.make(self.app, "ana", "Old", now=T); self.d.add_endpoint(self.app, "ana", "test", WEB, ["SaleRecorded"], T); k = self.d.new_key(self.app, "ana", "test", [CAT], now=T)
        text = self.doc(permissions=[SALES], places=[], notices=[], team={}); p = self.f.preview(self.app, "ana", text)
        self.assertEqual((p["steps"], [x["what"] for x in p["left"]]), ([], ["notice", "place", "person", "permission"]))
        p = self.f.preview(self.app, "ana", text, True); self.assertEqual(self.f.apply(self.app, "ana", text, p["mark"], True, T)["done"], 4)
        n = self.f.now(self.app); self.assertEqual((n["permissions"], n["team"], n["places"], n["notices"]), ([SALES], {}, [], []))
        self.assertFalse(self.d.keys(self.app, "ana", T)[0]["works"])

    def test_every_problem_is_named_by_its_place(self):
        text = self.doc(color=1, permissions=["pos:all", SALES, SALES], team={"Ben!": "viewer", "lin": "owner"}, places=[{"name": ""}, {"name": "A", "sample": "moon"}], notices=[{"to": "http://x.example.com", "events": ["SaleRecorded"]}, {"to": WEB, "events": []}], monthly_limit_cents=-1)
        self.assertEqual(self.f.preview(self.app, "ana", text)["problems"], [["color", "unknown"], ["permissions[0]", "permission"], ["permissions[2]", "twice"], ["team.Ben!", "person"], ["team.lin", "role"], ["places[0]", "name"], ["places[1]", "sample"], ["notices[0]", "address"], ["notices[1]", "events"], ["monthly_limit_cents", "cents"]])
        self.assertEqual(self.f.preview(self.app, "ana", '{"lynkdev": 1, "app": "Other"}')["problems"], [["app", "other_app"]]); self.assertEqual(self.f.preview(self.app, "ana", "{")["problems"], [["", "not_json"]])
        self.assertEqual(self.f.preview(self.app, "ana", self.doc(notices=[{"to": WEB, "events": ["InvoiceIssued"]}]))["problems"], [["notices[0]", "events"]])

    def test_notices_go_into_the_developers_own_cloud(self):
        for good, kind in ((QUEUE, "queue"), (QUEUE + ".fifo", "queue"), ("projects/my-project/topics/till", "topic"), ("sb://my-company.servicebus.windows.net/till", "hub"), ("arn:aws:sqs:eu:1:x", None), ("arn:aws:iam::123456789012:role/x", None), (WEB, None)): self.assertEqual(D.destination(good), kind, good)
        h = self.d.add_endpoint(self.app, "ana", "test", QUEUE, ["SaleRecorded"], T); self.assertEqual(self.d.send_test(h["hook"], "ana", "SaleRecorded", T), 200)
        kind, place, m = self.d.clouds.got[0]; self.assertEqual((kind, place), ("queue", QUEUE)); self.assertTrue(D.verify_signature(h["secret"], m["signature"], m["body"], T))
        self.d.clouds.answers[QUEUE] = "no_access"; self.assertEqual(self.d.send_test(h["hook"], "ana", "SaleRecorded", T), "no_access")
        with self.assertRaisesRegex(ValueError, "cloud_soon"): self.d.add_endpoint(self.app, "ana", "live", QUEUE, ["SaleRecorded"], T)
        self.assertEqual(self.f.preview(self.app, "ana", self.doc(notices=[{"to": QUEUE, "for": "live", "events": ["SaleRecorded"]}]))["problems"], [["notices", "cloud_soon"]])

    def batch(self, *rows): return "\n".join(json.dumps(r) for r in rows)
    def test_a_batch_is_checked_whole_then_sent_once(self):
        self.d.ask_more(self.app, "ana", [CATW], T); pl = self.d.places.make(self.app, "ana", "Shop A", "empty", now=T); k = self.d.new_key(self.app, "ana", "test", now=T, place=pl)["key"]
        bad = self.b.start(k, None, self.batch({"ref": "a", "do": "make", "in": "pos/catalog", "fields": {"name": "Rice", "price_minor": 900}}, {"ref": "a", "do": "make", "in": "pos/catalog", "fields": {"name": "Tea", "price_minor": 900}}, {"ref": "c", "do": "make", "in": "pos/moon", "fields": {"n": 1}}, {"ref": "d", "do": "change", "in": "pos/catalog", "fields": {"n": 1}}, {"ref": "e", "do": "read", "in": "invoicing/invoices", "record": "x"}, {"ref": "f", "do": "make", "in": "pos/catalog", "fields": {}}) + "\nnonsense", T)
        self.assertEqual((bad["job"], bad["problems"]), (None, [[2, "twice"], [3, "in"], [4, "record"], [5, "scope_missing"], [6, "no_fields"], [7, "not_json"]])); self.assertEqual(self.d.places.of(self.app, "ana")[0]["records"], 0)
        n = D.REG["rates"]["per_second"]["test"] + 5                                                     # five more than one second takes
        r = self.b.start(k, None, self.batch(*[{"ref": f"r{i}", "do": "make", "in": "pos/catalog", "fields": {"name": f"Item {i}", "price_minor": 900}} for i in range(n - 1)], {"ref": "last", "do": "change", "in": "pos/catalog", "record": "none", "fields": {"name": "X"}}), T)
        self.assertEqual(self.b.run(T), n - 5); self.assertEqual(self.b.of(r["job"], "ben")["waiting"], 5); self.assertEqual(self.b.run(T + 1), 5); self.assertEqual(self.b.run(T + 2), 0)
        self.assertEqual(self.b.of(r["job"], "ana"), {"state": "done", "lines": n, "done": n - 1, "refused": 1, "waiting": 0}); self.assertEqual(self.d.places.of(self.app, "ana")[0]["records"], n - 1)
        out = [json.loads(x) for x in self.b.results(r["job"], "ana").splitlines()]; self.assertEqual((out[0]["ref"], out[0]["status"], out[-1]["ref"], out[-1]["answer"]["error"]["code"]), ("r0", 200, "last", "not_found"))
        self.assertIsNone(self.d.db.execute("select max(fields) from dv_job_lines").fetchone()[0], "what was sent is forgotten"); self.d.tidy(T + 31 * 86400)
        with self.assertRaises(KeyError): self.b.of(r["job"], "ana")
    def test_a_batch_can_be_stopped_and_agents_have_none(self):
        self.d.ask_more(self.app, "ana", [CATW], T); pl = self.d.places.make(self.app, "ana", "Shop A", "empty", now=T); k = self.d.new_key(self.app, "ana", "test", now=T, place=pl)["key"]; one = self.batch({"ref": "a", "do": "make", "in": "pos/catalog", "fields": {"name": "Rice", "price_minor": 900}})
        j = self.b.start(k, None, one, T)["job"]; self.b.stop(j, "ben", T); self.assertEqual(self.b.run(T), 0); self.assertEqual(self.b.of(j, "ana")["state"], "stopped")
        g = self.d.agents.make(self.app, "ana", "Helper", [CAT, CATW], place=pl, now=T)
        with self.assertRaises(D.ApiError): self.b.start(g["key"], None, one, T)
        for _ in range(5): self.b.start(k, None, one, T)
        with self.assertRaises(ValueError): self.b.start(k, None, one, T)


if __name__ == "__main__": unittest.main()
