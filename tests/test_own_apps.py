"""Own apps in the cloud, on devices and through the API (build section 11). Every expected figure is worked by hand beside it."""
import copy, json, unittest

from core import studio as S
from services.studio import OwnApps
from tests.test_api_routes import Base, T
from tools import studio_vectors as V


class Shop(Base):
    def setUp(self):
        super().setUp(); self.o = self.p.own_apps
        for m in ("m1", "m2"): self.p.billing.set_plan(m, "lynkops", "max")
        for w, r in (("grace", "owner"), ("ana", "manager"), ("lin", "staff"), ("sam", "staff")): self.p.shared.set_role("m1", w, r, "boss")
        self.app_id = self.live("Repairs")
    def do(self, who, what, /, **a): return self.o.do("m1", who, what, a, T)
    def live(self, name, plan=None):
        i = self.do("ana", "make", name=name, plan=plan or V.PLAN)["app"]["id"]
        for who, step in (("ana", "try_out"), ("ana", "send"), ("grace", "approve")): self.assertTrue(self.do(who, step, app=i)["ok"], step)
        return i
    def job(self, who="ana", **v): r = self.do(who, "add", app=self.app_id, table="jobs", values={"what": "Pump", **v}); self.assertTrue(r["ok"], r); return r["row"]["id"]
    def events(self, t="OwnRecordChanged"): return [e["payload"] for e in self.p.c.store.of("m1", t)]


class Cloud(Shop):
    def test_the_two_engines_tell_the_same_stories(self): self.assertEqual(json.load(open(V.OUT, encoding="utf-8")), json.loads(json.dumps(V.data())))
    def test_everything_is_there_after_a_restart(self):
        j = self.job(hours=25, rate=4333); self.do("ana", "add", app=self.app_id, table="parts", values={"name": "Seal", "job": j, "cost": 1250}); self.do("ana", "change", record=j, values={"hours": 20}, version=1); self.do("lin", "change", record=j, values={"hours": 30}, version=1)
        self.do("ana", "save_space", space={"name": "Floor", "items": [{"kind": "own", "id": self.app_id}], "roles": ["manager"], "teams": [], "people": [], "note": ""}); a = self.o.of("m1"); b = OwnApps(self.p).of("m1")
        for k in ("apps", "rows", "notes", "clashes", "spaces"): self.assertEqual(json.loads(json.dumps(getattr(a, k))), getattr(b, k), k)
        # 2.0 h x 4,333 = 8,666 and 1,250 of parts: (8,666 + 1,250) x 1.18 = 11,700.88, less 2.0 / 3 = 0.67, is 11,700.21, so 11,700
        self.assertEqual(b.list(self.app_id, "jobs", "ana")[0]["v"]["total"], 11_700)
    def test_an_event_never_holds_a_word_or_a_person(self):
        self.do("ana", "move", record=self.job(hours=10), to="check"); self.assertEqual([(e["change"], e["step"], e["table"]) for e in self.events()], [("added", "new", "jobs"), ("moved", "check", "jobs")]); text = json.dumps(self.events() + self.events("OwnAppWentLive"))
        self.assertEqual([x in text for x in ("Pump", "ana", "grace", "Repairs")], [False] * 4); self.assertEqual(self.events("OwnAppWentLive"), [{"app_id": self.app_id, "version": 1}])
    def test_a_person_acts_only_with_their_own_role(self):
        with self.assertRaises(PermissionError): self.do("nobody", "make", name="x")
        with self.assertRaises(PermissionError): self.do("app", "make", name="x")
        self.assertEqual(self.do("lin", "make", name="x")["why"], "role"); self.assertEqual(self.o.apps("m2"), [])
        for name, a in (("list", {"app": "x"}), ("make", {"name": 5}), ("make", {"name": "x", "plan": {"tables": [{"id": "a"}]}}), ("add", {"app": self.app_id, "table": "jobs", "values": {"what": [1]}}), ("change", {"record": "x", "values": {}, "version": True}), ("make", {"name": "x", "who": "grace"}), ("save_space", {"space": {"name": "x"}})):
            with self.assertRaises(ValueError): self.o.do("m1", "ana", name, a, T)
        p = copy.deepcopy(V.PLAN); p["tables"][0]["fields"][0]["run"] = "x"
        with self.assertRaises(ValueError): self.do("ana", "make", name="y", plan=p)
    def test_work_done_offline_comes_in_once_and_in_its_order(self):
        w = [{"key": "k1", "do": "add", "args": {"app": self.app_id, "table": "jobs", "values": {"what": "Fan", "hours": 10}}}, {"key": "k2", "do": "add", "args": {"app": self.app_id, "table": "parts", "values": {"name": "Blade", "job": "$k1", "cost": 500}}}, {"key": "k3", "do": "add", "args": {"app": self.app_id, "table": "jobs", "values": {"what": "fan "}}}, {"key": "k4", "do": "move", "args": {"record": "$k1", "to": "check"}}, {"key": "k5", "do": "fly", "args": {}}]
        a = self.o.take("m1", "lin", w, T); self.assertEqual([x["answer"]["ok"] for x in a], [True, True, False, True, False]); self.assertEqual((a[2]["answer"]["bad"][0]["why"], a[4]["answer"]["why"]), ("double", "refused")); n = len(self.events())
        b = self.o.take("m1", "lin", w, T + 60); self.assertEqual([x["again"] for x in b], [True] * 5); self.assertEqual([x["answer"] for x in b], [x["answer"] for x in a]); self.assertEqual((len(self.events()), len(self.o.of("m1").rows)), (n, 2))
        self.assertEqual(self.o.of("m1").list(self.app_id, "jobs", "ana")[0]["v"]["parts"], 500)
    def test_a_device_gets_only_what_changed_and_only_what_its_person_may_see(self):
        a, b = self.job(what="Secret pump", rate=7777), self.job("lin", what="Fan"); x = self.o.exchange("m1", "lin", now=T); self.assertEqual((x["full"], [r["id"] for r in x["rows"]]), (True, [b])); self.assertEqual([w in json.dumps(x) for w in ("Secret pump", "7777", '"rate"')], [False] * 3)
        g = self.o.exchange("m1", "grace", now=T); self.assertEqual({r["id"] for r in g["rows"]}, {a, b}); w = [{"key": "k1", "do": "add", "args": {"app": self.app_id, "table": "jobs", "values": {"what": "Lamp", "hours": 10}}}, {"key": "k2", "do": "move", "args": {"record": "$k1", "to": "check"}}]
        for again in (False, True):
            y = self.o.exchange("m1", "lin", w, x["mark"], T); self.assertEqual(([d["again"] for d in y["done"]], y["full"], [(r["v"]["what"], r["step"]) for r in y["rows"]]), ([again] * 2, False, [("Lamp", "check")]))
        z = self.o.exchange("m1", "lin", mark=y["mark"], now=T); self.assertEqual((z["rows"], z["notes"], z["gone"]), ([], [], [])); self.assertEqual(len(self.o.exchange("m1", "grace", mark=g["mark"], now=T)["rows"]), 1)
        with self.assertRaises(PermissionError): self.o.exchange("m1", "nobody")
        with self.assertRaises(PermissionError): self.o.exchange("m1", "app")
        self.assertTrue(self.o.exchange("m1", "lin", mark="made up~3")["full"])
    def test_a_field_points_to_a_real_customer_of_this_business_only(self):
        c = self.p.crm.create("m1", "ana", "customer", name="Ama Mensah"); d = self.p.crm.create("m2", "x", "customer", name="Bo"); self.job(customer=c); self.assertEqual(self.do("ana", "add", app=self.app_id, table="jobs", values={"what": "x", "customer": d})["bad"][0]["why"], "link")
    def test_thirty_thousand_records_stay_quick(self):
        import time
        x = S.Studio(); x.people = copy.deepcopy(V.PEOPLE); i = x.make("ana", "Big", "", V.PLAN)["app"]["id"]; x.try_out(i, "ana"); x.send(i, "ana"); x.approve(i, "grace"); base = {"app": i, "by": "ana", "at": 0, "rev": 1, "gone": False, "revs": {}}
        x.rows = [{**base, "id": f"j{n}", "table": "jobs", "no": n, "step": "new", "v": {"what": f"Job {n}"}} for n in range(5000)] + [{**base, "id": f"p{n}", "table": "parts", "no": n, "step": "", "v": {"name": "x", "job": f"j{n % 5000}", "cost": 3}} for n in range(25000)]
        t = time.perf_counter(); l = x.list(i, "jobs", "ana"); self.assertLess(time.perf_counter() - t, 5); self.assertEqual({(r["v"]["parts"], r["v"]["count"]) for r in l}, {(15, 5)})      # 25,000 parts over 5,000 jobs is 5 each, at 3


class Api(Shop):
    def test_an_app_reads_and_writes_as_a_member_of_staff(self):
        a = self.ok("ops:apps.read")["records"]; self.assertEqual((a[0]["name"], [t["id"] for t in a[0]["tables"]]), ("Repairs", ["jobs", "parts"])); f = {x["id"]: x for x in a[0]["tables"][0]["fields"]}
        self.assertEqual([k in f for k in ("rate", "labour", "total", "share", "hours", "parts")], [False, False, False, False, True, True]); self.assertTrue(f["parts"]["worked_out"]); self.assertEqual([s["waits_for_person"] for s in a[0]["tables"][0]["steps"]], [False, True, False])
        mine = self.job(hours=5); self.assertEqual(self.ok("ops:records.read")["records"], [])                                             # staff see only their own jobs, and an app is no more than staff
        w = lambda **b: self.ask("ops:records.write", "POST", body={"app": self.app_id, "table": "jobs", "fields": b}); s, r = w(what="Fan", hours=25); self.assertEqual((s, r["number"], r["step"], r["version"], r["fields"]["hours"], "rate" in r["fields"]), (200, 2, "new", 1, 25, False))
        self.assertEqual(w(what="Fan 2", rate=5)[1]["error"]["message"], "rate is not known here"); self.assertEqual(w(hours=401)[1]["error"]["message"], "what is needed; hours is above the most allowed"); self.assertEqual(w(what="fan")[1]["error"]["message"], "what is already on another record")
        c = lambda i, **b: self.ask("ops:records.write", "PATCH", f"/{i}", b); self.assertEqual(c(mine, version=1, fields={"hours": 1})[0], 404)
        self.assertEqual(c(r["id"], version=1, fields={"hours": 30})[1]["version"], 2); self.assertEqual(c(r["id"], version=1, fields={"hours": 40})[1]["error"]["message"], "it changed since you last read it"); self.assertEqual(c(r["id"], version=2)[1]["error"]["message"], "send fields or a step, one at a time")
        self.assertEqual(c(r["id"], version=2, step="done")[1]["error"]["message"], "the record cannot go to that step"); self.assertEqual(c(r["id"], version=2, step="check")[1]["step"], "check"); self.assertEqual(c(r["id"], version=3, step="done")[1]["error"]["message"], "this step waits for a person")
        self.assertEqual(self.ok("ops:records.read", tail=f"/{r['id']}")["fields"]["hours"], 30); self.assertEqual(len(self.ok("ops:records.read", tail=f"?app={self.app_id}&table=parts")["records"]), 0); self.assertEqual(self.ask("ops:records.read", m="m2")[0], 403)
    def test_an_app_hears_of_a_change_by_its_id_only(self):
        h = self.d.add_endpoint(self.app, "dev", "live", "https://hooks.example.com/x", ["OwnRecordChanged"], now=T); i = self.job(); self.d.follow("m1", now=T + 5); s = [json.loads(b) for (b,) in self.d.db.execute("select body from dv_sends where hook=?", (h["hook"],))]; self.assertEqual(len(s), 1); self.assertIn(i, json.dumps(s)); self.assertNotIn("Pump", json.dumps(s))
    def test_a_practice_place_answers_the_same(self):
        place = self.d.places.make(self.app, "dev", "Same", "shop", now=T); key = self.d.new_key(self.app, "dev", "test", now=T, place=place)["key"]; n = [0]; plan = {"tables": self.d.places._place(place)["doc"]["records"][10]["fields"]["tables"]}; real = self.live("Sample repair desk", plan)
        def both(method, tail, body):
            n[0] += 1; ask = lambda k, m, t, b: self.d.call(k, "ops:records.write", m, method, "/v1/ops/records" + t, b, f"b{n[0]}{m}", now=T + 100 + n[0]); a, p = ask(self.key, "m1", tail and "/" + ids[0], {**body, "app": real} if "app" in body else body), ask(key, "", tail and "/" + ids[1], body)
            self.assertEqual(a["status"], p["status"], (body, a["body"], p["body"])); x, y = ({k: v for k, v in q["body"].items() if k not in ("id", "app", "made_at", "changed_at")} for q in (a, p))
            if a["status"] != 200: x, y = x["error"]["message"], y["error"]["message"]
            self.assertEqual(x, y, body); return a["body"].get("id"), p["body"].get("id")
        ids = both("POST", "", {"app": "sample-11", "table": "jobs", "fields": {"what": "Fan"}})
        for f in ({}, {"what": ""}, {"what": "a\nb"}, {"what": "x", "hours": 1.5}, {"what": "x", "urgent": 1}, {"what": "x", "nobody": 1}): both("POST", "", {"app": "sample-11", "table": "jobs", "fields": f})
        both("POST", "", {"app": "sample-11", "table": "moon", "fields": {}})
        for b in ({"version": 1, "step": "check"}, {"version": 1, "fields": {"hours": "x"}}, {"version": 1, "fields": {"hours": 25, "urgent": True}}, {"version": 1, "step": "check"}, {"version": 2}, {"version": 2, "step": "done"}, {"version": 2, "step": "check"}, {"version": 3, "step": "new"}, {"version": 3, "fields": {"urgent": False}}): both("PATCH", "x", b)


if __name__ == "__main__": unittest.main()
