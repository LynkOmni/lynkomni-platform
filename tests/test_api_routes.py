"""LynkAPI: what each permission answers for a real business, from the services that own the records. Every figure is worked by hand beside it."""
import base64, json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import developers as D
from services.platform import Platform

T = 1_800_000_000
NAMES = ("Ama Mensah", "ama@example.com", "+250788000111")
class Base(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.d.gate = lambda *a: None; self.p.account.ways.step_up_valid = lambda *a, **k: True
        for m in ("m1", "m2"):
            self.p.register(m, "RW")
            for fam in ("lynkinv", "lynkacc", "lynkcrm", "lynkstat", "lynkfiles", "lynkhr", "lynkproject", "lynkpos", "lynkstock", "lynkqueue", "lynkattend", "lynksurvey", "lynkvote", "lynkops"): self.p.billing.set_plan(m, fam, "max")
        self.p.billing.set_plan("dev", "lynkdev", "enterprise"); self.scopes = sorted(self.d.routes); self.app = self.d.create_app("dev", "Everything", self.scopes, now=T); self.n = 0
        self.d.allow("m1", self.app, self.scopes, "m1", now=T); self.key = self.d.new_key(self.app, "dev", "live", token="x", now=T)["key"]
    def own_app(self, plan=None, m="m1"):
        """A live own app like the one in a practice shop, made by one person and approved by another."""
        plan = plan or {"tables": next(f for k, f in D.REG["practice"]["samples"]["shop"] if k == "ops.apps")["tables"]}; o = self.p.own_apps; [self.p.shared.set_role(m, w, r, "boss") for w, r in (("grace", "owner"), ("ana", "manager"))]
        i = o.do(m, "ana", "make", {"name": "Sample repair desk", "plan": plan}, T)["app"]["id"]; [o.do(m, w, what, {"app": i}, T) for w, what in (("ana", "try_out"), ("ana", "send"), ("grace", "approve"))]; return i
    def ask(self, scope, method="GET", tail="", body=None, m="m1", key=None):
        self.n += 1; a, r = scope.split(":"); r = self.d.call(key or self.key, scope, m, method, f"/v1/{a}/{r.rsplit('.', 1)[0]}{tail}", body, f"k{self.n}" if method != "GET" else None, now=T + self.n); return r["status"], r["body"]
    def ok(self, *a, **k): s, b = self.ask(*a, **k); self.assertEqual(s, 200, b); return b
    def sale(self, i, product, milli, unit, m="m1", ts="2026-12-24T10:00:00Z"): t = milli * unit // 1000; self.p.c.store.append(m, "till", "SaleRecorded", {"sale_id": i, "receipt_number_local": i, "lines": [{"line_no": 1, "product_id": product, "product_name": "x", "quantity_milli": milli, "unit_price": unit, "discount": 0, "line_total": t}], "subtotal": t, "discount_total": 0, "tax_total": 0, "tax_mode": "none", "total": t, "currency": "RWF"}, ts=ts)


class Answers(Base):
    def test_every_answer_is_a_list_a_record_or_a_report_and_empty_at_first(self):
        for s in self.scopes:
            if D.is_write(s) or s in ("usernames:usernames.check", "accounting:reports.read", "analytics:reports.read"): continue
            self.assertEqual(self.ok(s), {"records": [], "next": None}, s)
    def test_the_till_and_the_stock(self):
        a = lambda t, x, ts="2026-12-24T09:00:00Z": self.p.c.store.append("m1", "till", t, x, ts=ts)
        a("ProductCreated", {"product_id": "p1", "name": "Rice", "unit": "kg", "price": 1800, "track_stock": True, "currency": "RWF"}); a("ProductUpdated", {"product_id": "p1", "base_version": 1, "changes": {"price": 2000}}); a("StockReceived", {"stock_receipt_id": "r1", "lines": [{"product_id": "p1", "quantity_milli": 10_000}]})
        self.sale("s1", "p1", 2_500, 2000); self.sale("s2", "p1", 1_000, 2000); a("SaleVoided", {"sale_id": "s2", "reason_code": "duplicate"}, "2026-12-24T11:00:00Z"); a("ReturnRecorded", {"return_id": "x1", "sale_id": "s1", "lines": [{"line_no": 1, "product_id": "p1", "quantity_milli": 500, "restock": True, "refund_amount": 1000}], "refund_total": 1000, "reason_code": "other", "currency": "RWF"}, "2026-12-24T12:00:00Z")
        self.assertEqual(self.ok("pos:catalog.read")["records"][0]["price_minor"], 2000); s = self.ok("pos:sales.read")["records"]; self.assertEqual([(x["id"], x["total_minor"], x["returned_minor"], x["voided"]) for x in s], [("s1", 5000, 1000, False), ("s2", 2000, 0, True)])      # 2.5 x 2,000
        self.assertEqual(self.ok("stock:stock.read")["records"], [{"id": "p1", "quantity_thousandths": 8_000, "below_nothing": False, "changed_at": 1798113600}])      # 10 - 2.5 - 1 + 1 + 0.5 = 8, last at noon UTC on 24 December 2026
        self.assertEqual(len(self.ok("pos:sales.read", tail="?from=2026-12-25")["records"]), 0); self.assertEqual(self.ok("pos:sales.read", tail="/s1")["total_minor"], 5000); self.assertEqual(self.ask("pos:sales.read", tail="/nothing")[0], 404)
    def test_an_invoice_from_outside(self):
        i = self.ok("invoicing:invoices.write", "POST", body={"customer": "c1", "lines": self.lines()}); self.assertEqual((i["state"], i["owed_minor"]), ("issued", i["total_minor"])); self.assertEqual(self.ok("invoicing:invoices.read", tail=f"/{i['id']}"), i)
        c = self.ok("invoicing:credit_notes.write", "POST", body={"invoice": i["id"], "amount_minor": 100, "reason": "Late"}); self.assertEqual(c["owed_minor"], i["total_minor"] - 100); self.assertEqual(self.ask("invoicing:credit_notes.write", "POST", body={"invoice": i["id"], "amount_minor": 10**9, "reason": "x"})[0], 422)
        self.assertTrue(self.ok("accounting:reports.read")["balanced"]); self.assertEqual(len(self.ok("accounting:books.read")["records"]), 2)
    def lines(self): return [{"quantity_thousandths": 2000, "unit_minor": 1000}, {"quantity_thousandths": 1500, "unit_minor": 333, "discount_minor": 0}]
    def test_a_contact_without_its_name(self):
        r = self.ok("crm:contacts.write", "POST", body={"kind": "customer", "name": NAMES[0], "email": NAMES[1], "phone": NAMES[2], "tags": ["vip"]}); self.assertEqual((r["kind"], r["tags"]), ("customer", ["vip"])); self.assertEqual([x in json.dumps([r, self.ok("crm:contacts.read")]) for x in NAMES], [False] * 3)
    def test_a_journal_only_waits(self):
        r = self.ok("accounting:journal.draft", "POST", body={"lines": [{"account": "1000", "debit_minor": 500, "credit_minor": 0}, {"account": "4000", "debit_minor": 0, "credit_minor": 500}]}); self.assertEqual((r["state"], self.ok("accounting:books.read")["records"]), ("awaiting_approval", [])); self.assertEqual(self.ask("accounting:journal.draft", "POST", body={"lines": [{"account": "1000", "debit_minor": 500, "credit_minor": 0}, {"account": "4000", "debit_minor": 0, "credit_minor": 400}]})[0], 422)
    def test_projects_files_leave_and_links(self):
        pr = self.ok("projects:projects.write", "POST", body={"name": "Shop"}); t = self.ok("projects:tasks.write", "POST", body={"project": pr["id"], "title": "Paint"}); self.assertEqual(self.ok("projects:tasks.write", "PATCH", f"/{t['id']}", {"state": "doing"})["state"], "doing"); self.assertEqual(self.ask("projects:tasks.write", "PATCH", f"/{t['id']}", {"state": "nowhere"})[0], 422)
        raw = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n"; R = json.load(open(os.path.join(ROOT, "catalog", "files.v1.json"), encoding="utf-8")); f = self.ok("documents:files.write", "POST", body={"record_kind": sorted(R["record_kinds"])[0], "record": "r1", "kind": sorted(R["kinds"])[0], "data": base64.b64encode(raw).decode()}); self.assertEqual(f["size"], len(raw)); self.assertEqual(self.ask("documents:files.write", "POST", body={"record_kind": sorted(R["record_kinds"])[0], "record": "r1", "kind": sorted(R["kinds"])[0], "data": base64.b64encode(b"MZ" + bytes(60)).decode()})[0], 422)
        sid = self.p.hr.add("m1", "boss", "permanent", "2026-01-01", NAMES[0], salary=99_999); s = self.ok("hr:staff.read")["records"][0]; self.assertEqual(s["id"], sid); self.assertNotIn("99999", json.dumps(s)); self.assertNotIn("Ama", json.dumps(s))
    def test_no_other_business_and_no_other_field(self):
        self.sale("s9", "p1", 1000, 100, m="m2"); self.assertEqual(self.ok("pos:sales.read")["records"], []); self.assertEqual(self.ask("pos:sales.read", m="m2")[0], 403)
        i = self.p.invoicing.issue("m2", "c", [{"qty_milli": 1000, "unit_minor": 500}])["id"]; self.assertEqual(self.ask("invoicing:invoices.read", tail=f"/{i}")[0], 404); self.assertEqual(self.ask("invoicing:credit_notes.write", "POST", body={"invoice": i, "amount_minor": 1, "reason": "x"})[0], 404)
        s, b = self.ask("invoicing:invoices.write", "POST", body={"customer": "c", "lines": self.lines(), "paid": True}); self.assertEqual((s, "paid" in b["error"]["message"]), (422, True)); self.assertEqual(self.ask("pos:sales.read", "POST", body={"x": 1})[0], 405)
    def test_long_lists(self):
        for i in range(120): self.sale(f"s{i:03}", "p1", 1000, i, ts="2026-12-24T10:00:00Z")
        n, after, total = [], "", 0
        while True:
            b = self.ok("pos:sales.read", tail=after); n.append(len(b["records"])); total += sum(x["total_minor"] for x in b["records"])
            if not b["next"]: break
            after = f"?after={b['next']}"
        self.assertEqual((n, total), ([50, 50, 20], 7140))                        # 0 + 1 + ... + 119 = 119 x 120 / 2
    def test_what_is_not_built_says_so(self):
        left = sorted(f"{a['id']}:{s}" for a in D.APIS.values() for s in a["scopes"] if f"{a['id']}:{s}" not in self.d.routes); self.assertIn("cards:limits.write", left); self.assertIn("payments:payments.request", left)



class Shape(Base):
    F = json.load(open(os.path.join(ROOT, "catalog", "api-fields.v1.json"), encoding="utf-8"))
    def fits(self, kind, v):
        if v is None: return kind.endswith("?")
        k = kind.rstrip("?"); whole = isinstance(v, int) and not isinstance(v, bool)
        return whole if k in ("whole", "money", "time") else isinstance(v, {"text": str, "yesno": bool, "list": list, "object": dict, "day": str}[k])
    def test_every_answer_has_exactly_its_fields(self):
        t = Answers(); t.setUp(); self = t; F = Shape.F; a = lambda ty, x: t.p.c.store.append("m1", "till", ty, x)
        a("ProductCreated", {"product_id": "p1", "name": "Rice", "unit": "kg", "price": 1800, "track_stock": True, "currency": "RWF"}); a("StockReceived", {"stock_receipt_id": "r1", "lines": [{"product_id": "p1", "quantity_milli": 1000}]}); a("ShiftOpened", {"shift_id": "h1", "float_amount": 100, "currency": "RWF"}); t.sale("s1", "p1", 1000, 10)
        i = t.ok("invoicing:invoices.write", "POST", body={"customer": "c", "lines": t.lines()}); t.ok("crm:contacts.write", "POST", body={"kind": "customer"}); pr = t.ok("projects:projects.write", "POST", body={"name": "x"}); t.ok("projects:tasks.write", "POST", body={"project": pr["id"], "title": "y"})
        R = json.load(open(os.path.join(ROOT, "catalog", "files.v1.json"), encoding="utf-8")); t.ok("documents:files.write", "POST", body={"record_kind": sorted(R["record_kinds"])[0], "record": "r", "kind": sorted(R["kinds"])[0], "data": base64.b64encode(b"%PDF-1.4\n%%EOF\n").decode()})
        sid = t.p.hr.add("m1", "boss", "permanent", "2026-01-01", "x"); t.p.hr.set_entitlement("m1", sid, "annual", 40); t.ok("hr:leave.write", "POST", body={"staff": sid, "kind": "annual", "half_days": 2, "first_day": "2027-02-01", "last_day": "2027-02-01"}); t.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values('m1','RW','RWF')"); t.ok("checkout:paylinks.write", "POST", body={"kind": "pay_link", "amount_minor": 500})
        t.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values('m1','RW','RWF')"); t.p.business.take_username("m1", "cornershop", now=1_800_000_000)
        for scope in ("map:places.write", "map:areas.write", "check:codes.write", "trace:passes.write"): t.ok(scope, "POST", body=F["samples"][scope])
        t.p.contact.of("m1").add_agent("ama", "Ama"); t.ok("chat:conversations.write", "POST", body=F["samples"]["chat:conversations.write"]); t.ok("ops:records.write", "POST", body={**F["samples"]["ops:records.write"], "app": t.own_app()})
        t.p.map_cloud.know("st1", "street", now=1_800_000_000); t.p.map_cloud.say_name("st1", "en", "Old Road", "official", "council", now=1_800_000_000)
        for scope, want in F["gives"].items():
            l = t.ok(scope)["records"]; t.assertTrue(l, scope)
            for r in l:
                t.assertEqual(set(r), set(want), scope)
                for k, kind in want.items(): t.assertTrue(Shape.fits(None, kind, r[k]), (scope, k, r[k]))
        for scope in F["takes"]: s, b = t.ask(scope, "POST", body={"made_up": 1}); t.assertEqual((s, "made_up" in b["error"]["message"]), (422, True), scope)
        built = {s for s in t.scopes if D.is_write(s)}; t.assertEqual(built, set(F["takes"]))
    def test_small_answers_and_nothing_changed(self):
        self.sale("s1", "p1", 1000, 10); self.assertEqual(self.ok("pos:sales.read", tail="?only=total_minor")["records"], [{"id": "s1", "total_minor": 10}]); call = lambda have=None: self.d.call(self.key, "pos:sales.read", "m1", "GET", "/v1/pos/sales", now=T + 500, have=have)
        a = call(); self.assertEqual((call(a["headers"]["ETag"])["status"], call(a["headers"]["ETag"])["body"]), (304, {})); self.sale("s2", "p1", 1000, 10); self.assertEqual(call(a["headers"]["ETag"])["status"], 200)
    def test_unusual_use_is_pointed_out_once_and_stops_nothing(self):
        log = lambda n, at, st=200: self.d.db.executemany("insert into dv_log(request_id,app,key_id,env,business,scope,method,status,ms,at) values(?,?,?,?,?,?,?,?,?,?)", [(f"r{at}{st}{i}", self.app, kid, "live", "m1", "pos:sales.read", "GET", st, 5, at) for i in range(n)])
        kid = self.d.keys(self.app, "dev", T)[0]["key_id"]; day = 86400
        for i in range(1, 8): log(100, T - i * day - 10)
        log(499, T - 50); self.assertEqual(self.d.unusual(T), []); log(501, T - 40); u = self.d.unusual(T); self.assertEqual((u[0]["why"], u[0]["calls"], u[0]["usual"]), ("much_more", 1000, 100)); self.assertEqual(self.d.unusual(T + 60), [])      # 1,000 is 10 times the usual 100
        self.assertEqual([e["payload"]["kind"] for e in self.p.c.store.of("m1", "AlertSent")], ["dev_unusual_use"]); self.assertEqual(self.ask("pos:sales.read")[0], 200)


if __name__ == "__main__": unittest.main()
