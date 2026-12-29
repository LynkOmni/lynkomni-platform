"""Johnny's tasks for the four office services together (once LynkOps), OPS-13 to OPS-20 (catalog/requirements.v1.json; the first twelve are in ts/test/johnny_ops.test.ts): their bill,
its own apps in the cloud, outside apps, AI agents, phones that were offline and other businesses. Every expected figure is worked by hand beside it."""
import json, os, random, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import studio as S
from services.studio import OwnApps
from tests.test_api_routes import Base, T
from tests.test_own_apps import Shop
from tools import studio_vectors as V

FOUR = ("lynkacc", "lynkinv", "lynkcrm", "lynkstat")
ASKS = ["accounting:books.read", "invoicing:invoices.read", "crm:contacts.read", "analytics:reports.read", "ops:records.read", "ops:records.write", "ops:apps.read", "invoicing:invoices.write"]


class Bill(Base):
    def bill(self, m="us"): b = self.p.billing.bill(m); return b["total_minor"], sorted((l["family"], l["amount_minor"]) for l in b["lines"])
    def test_ops_13_a_year_of_changing_plans_and_nothing_paid_twice(self):
        """US list prices a month: LynkAcc Plus 6, Pro 19; LynkInv Plus 7, Pro 19; LynkCRM Plus 6, Pro 19; LynkStat Plus 12, Pro 29; LynkPOS Pro 35."""
        self.p.register("us", "US"); plan = lambda f, t: self.p.billing.set_plan("us", f, t); total = lambda: self.bill()[0]; [plan(f, "plus") for f in FOUR]
        self.assertEqual(self.bill(), (2480, [("lynkacc", 480), ("lynkcrm", 480), ("lynkinv", 560), ("lynkstat", 960)]))                     # 6 + 7 + 6 + 12 = 31, four plans: LynkSaver, 20% off = 24.80
        plan("lynkcrm", "pro"); self.assertEqual(total(), 3520); plan("lynkpos", "pro"); self.assertEqual(total(), 5990)                     # 44 x 80% = 35.20; the till makes five: 79 x 75% = 59.25, but a plan added costs at least a quarter of its price: (35 + 19 + 12 + 7) x 80% + 6 x 25% = 59.90
        plan("lynkcrm", "free"); self.assertEqual(total(), 4800); plan("lynkpos", "free"); [plan(f, "pro") for f in FOUR]; self.assertEqual(total(), 6880)      # 60 x 80% = 48.00; then 19 + 19 + 19 + 29 = 86 x 80% = 68.80
        self.assertEqual([self.p.billing.tier("us", f) for f in FOUR], ["pro"] * 4)
        self.assertEqual([self.p.billing.invoice("us", "2027-01")["status"] for _ in range(3)], ["invoiced", "already_invoiced", "already_invoiced"]); [plan(f, "free") for f in FOUR]; self.assertEqual(self.bill(), (0, []))

    def test_ops_14_two_hundred_companies_and_forty_add_the_till(self):
        """200 companies hold the four at Plus; every fifth (40) adds LynkPOS Plus. The four cost 24.80 (31 x 80%), the five 34.50 (46 x 75%)."""
        for i in range(200): self.p.register(f"c{i}", "US"); [self.p.billing.set_plan(f"c{i}", f, "plus") for f in FOUR]
        for i in range(0, 200, 5): self.p.billing.set_plan(f"c{i}", "lynkpos", "plus")
        n = self.p.billing.counts(); self.assertEqual([n[f]["plus"] for f in FOUR] + [n["lynkpos"]["plus"]], [200] * 4 + [40]); self.assertEqual(sum(self.p.billing.bill(f"c{i}")["total_minor"] for i in range(200)), 160 * 2480 + 40 * 3450)                # 396,800 + 138,000 = 534,800


class Johnny(Shop):
    def app_of(self, scopes, who="dev", m="m1"): a = self.d.create_app(who, f"App {len(scopes)}", scopes, now=T); self.d.allow(m, a, scopes, m, now=T); return a, self.d.new_key(a, who, "live", token="x", now=T)["key"]
    def call(self, key, scope, method="GET", tail="", body=None, m="m1", rep=None, t=0): a, r = scope.split(":"); r = self.d.call(key, scope, m, method, f"/v1/{a}/{r.rsplit('.', 1)[0]}{tail}", body, rep, now=T + t); return r["status"], r["body"]

    def test_ops_15_an_outside_app_across_five_services_and_one_yes_taken_back(self):
        a, key = self.app_of(ASKS); inv = self.call(key, "invoicing:invoices.write", "POST", body={"customer": "c1", "lines": [{"quantity_thousandths": 3000, "unit_minor": 10_000}]}, rep="i1")[1]
        job = self.call(key, "ops:records.write", "POST", body={"app": self.app_id, "table": "jobs", "fields": {"what": f"For {inv['number']}", "hours": 15}}, rep="j1")[1]; self.assertEqual((inv["net_minor"], job["fields"]["hours"]), (30_000, 15))      # 3 at 100.00
        again = self.call(key, "ops:records.write", "POST", body={"app": self.app_id, "table": "jobs", "fields": {"what": f"For {inv['number']}", "hours": 15}}, rep="j1")[1]; self.assertEqual(again["id"], job["id"]); self.assertEqual(len(self.o.of("m1").rows), 1)
        self.assertEqual(sum(l["debit_minor"] for e in self.call(key, "accounting:books.read")[1]["records"] for l in e["lines"] if l["account"].startswith("11")), inv["total_minor"]); self.d.take_back("m1", a, ["ops:records.write", "ops:records.read"], now=T + 5)
        self.assertEqual([self.call(key, s, t=9)[0] for s in ("ops:records.read", "ops:apps.read", "invoicing:invoices.read")], [403, 200, 200])

    def test_ops_16_an_agent_asks_and_nothing_moves_before_the_yes(self):
        self.p.billing.set_plan("ana", "lynkdev", "starter"); a, _ = self.app_of(["ops:records.read", "ops:records.write"], "ana"); g = self.d.agents; place = self.d.places.make(a, "ana", "Desk", "shop", now=T); ag = g.make(a, "ana", "Helper", ["ops:records.read", "ops:records.write"], place=place, now=T)
        meta = {"_meta": {"io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}}}; use = lambda name, args, t: g.answer(ag["key"], {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args, **meta}}, now=T + t)[1]["result"]["structuredContent"]
        for i in range(12): self.assertEqual(use("ops_records_make", {"fields": {"app": "sample-11", "table": "jobs", "fields": {"what": f"Job {i}", "hours": i}}}, i)["state"], "waiting")
        self.assertEqual(use("ops_records_list", {}, 20)["data"]["records"], []); [g.decide(ag["agent"], i + 1, "ana", i % 3 == 0, T + 30 + i) for i in range(12)]; got = use("ops_records_list", {}, 60)["data"]["records"]; self.assertEqual([x["fields"]["hours"] for x in got], [0, 3, 6, 9])            # yes to 0, 3, 6 and 9

    def test_ops_17_three_phones_offline_for_three_weeks_send_everything_three_times(self):
        """Each phone wrote 160 jobs and moved the first 100 on: 480 jobs, 300 at the check. Sent three times over a bad line, in pieces of 60."""
        for who in ("lin", "sam", "ana"):
            w = [x for i in range(160) for x in [{"key": f"{who}{i}", "do": "add", "args": {"app": self.app_id, "table": "jobs", "values": {"what": f"{who} {i}", "hours": 10}}}] + ([{"key": f"{who}{i}m", "do": "move", "args": {"record": f"${who}{i}", "to": "check"}}] if i < 100 else [])]; self.assertEqual(len(w), 260)
            for _ in range(3): got = [a for k in range(0, 260, 60) for a in self.o.take("m1", who, w[k:k + 60], T + 21 * 86400)]
            self.assertTrue(all(a["again"] and a["answer"]["ok"] for a in got))
        x = self.o.of("m1"); self.assertEqual((len(x.rows), sum(r["step"] == "check" for r in x.rows), len({r["no"] for r in x.rows})), (480, 300, 480)); self.assertEqual(len(self.events()), 780); self.assertEqual({w: sum(r["by"] == w for r in x.rows) for w in ("lin", "sam", "ana")}, {"lin": 160, "sam": 160, "ana": 160})

    def test_ops_18_the_cloud_stops_and_starts_after_every_step(self):
        r = random.Random(18); ids = []
        for n in range(150):
            self.p.own_apps = self.o = OwnApps(self.p); who = r.choice(["ana", "grace"]); k = r.random(); rows = [x for x in self.o.of("m1").rows if x["table"] == "jobs"]
            if k < .5 or not rows: self.do(who, "add", app=self.app_id, table="jobs", values={"what": f"Job {n}", "hours": 10, "rate": 100 * n})
            elif k < .8: x = r.choice(rows); self.do(who, "change", record=x["id"], values={"hours": n}, version=x["rev"])
            else: x = r.choice(rows); self.do(who, "move", record=x["id"], to="check"); ids.append(x["id"])
        a, b = self.o.of("m1"), OwnApps(self.p).of("m1"); self.assertEqual(json.loads(json.dumps([a.rows, a.notes, a.apps])), [b.rows, b.notes, b.apps]); self.assertEqual(sum(e["change"] == "added" for e in self.events()), len(b.rows)); self.assertGreater(len(b.rows), 60)

    def test_ops_19_another_business_finds_nothing(self):
        j = self.job(hours=10); self.p.shared.set_role("m2", "eve", "owner", "boss"); key2 = self.app_of(["ops:records.read", "ops:records.write", "ops:apps.read"], "dev", "m2")[1]; other = OwnApps(self.p); x = other.of("m2")
        self.assertEqual((x.apps, x.rows, x.my_spaces("eve"), self.call(key2, "ops:apps.read", m="m2")[1]["records"]), ([], [], [], [])); self.assertEqual(self.call(key2, "ops:records.read", m="m1")[0], 403)
        self.assertEqual(self.call(key2, "ops:records.write", "PATCH", f"/{j}", {"version": 1, "fields": {"hours": 1}}, "m2", "x1")[0], 404); self.assertEqual(self.call(key2, "ops:records.write", "POST", "", {"app": self.app_id, "table": "jobs", "fields": {"what": "x"}}, "m2", "x2")[0], 404)
        self.assertEqual([other.do("m2", "eve", n, a, T)["why"] for n, a in (("change", {"record": j, "values": {"hours": 1}, "version": 1}), ("move", {"record": j, "to": "check"}), ("edit", {"app": self.app_id, "plan": V.PLAN}), ("add", {"app": self.app_id, "table": "jobs", "values": {"what": "x"}}))], ["unknown", "unknown", "unknown", "live"]); self.assertEqual(self.o.of("m1").rows[0]["v"]["hours"], 10)

    def test_ops_20_a_manager_becomes_staff_at_noon(self):
        """What Ana may do changes at once, on every door, and what she already did stays hers."""
        j = self.job(hours=10); self.job(who="lin", what="Fan", hours=5); self.assertEqual(len(self.o.of("m1").list(self.app_id, "jobs", "ana")), 2); self.do("lin", "move", record=self.o.of("m1").rows[1]["id"], to="check"); self.assertEqual(len(self.o.of("m1").waiting("ana")), 1); self.assertEqual(self.do("ana", "edit", app=self.app_id, plan=V.PLAN)["ok"], True)
        with self.assertRaises(PermissionError): self.p.shared.change_role("m1", "ana", "ana", "owner", "x", now=T)
        self.assertEqual(self.p.shared.change_role("m1", "grace", "ana", "staff", "x", now=T), "staff"); x = self.o.of("m1"); self.assertEqual([r["row"]["id"] for r in x.list(self.app_id, "jobs", "ana")], [j]); self.assertNotIn("rate", x.list(self.app_id, "jobs", "ana")[0]["v"]); self.assertEqual(x.waiting("ana"), [])
        self.assertEqual([self.do("ana", n, **a)["why"] for n, a in (("try_out", {"app": self.app_id}), ("make", {"name": "x"}), ("save_space", {"space": {"name": "x", "items": [], "roles": [], "teams": [], "people": [], "note": ""}}))], ["role"] * 3); self.assertEqual([n["who"] for n in x.history(j, "grace")], ["ana"])


if __name__ == "__main__": unittest.main()
