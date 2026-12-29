"""Johnny's 20 difficult tasks for LynkAPI (catalog/requirements.v1.json API-01 to API-20; the beat the leader rule). Johnny connects the systems of
a company in many countries to LynkOmni. Every expected figure is worked by hand and written beside it."""
import base64, json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import developers as D
from tests.test_api_routes import Base, T

DAY = 86400


class Johnny(Base):
    def lines(self): return [{"quantity_thousandths": 2000, "unit_minor": 1000}, {"quantity_thousandths": 1500, "unit_minor": 333, "discount_minor": 0}]
    def ev(self, ty, x, ts="2026-12-24T09:00:00Z", m="m1"): self.p.c.store.append(m, "till", ty, x, ts=ts)
    def every(self, scope, tail=""):
        out, after = [], None
        while True:
            b = self.ok(scope, tail=f"?{tail}{'&' if tail and after else ''}{'after=' + after if after else ''}"); out += b["records"]
            if not b["next"]: return out
            after = b["next"]
    def test_api_01_a_month_of_sales_into_the_companys_own_books(self):
        for i in range(620): self.sale(f"s{i:04}", "p1", 1000, 100 + i % 5, ts=f"2026-12-{1 + i % 31:02}T10:00:00Z")
        for i in range(0, 620, 31): self.ev("SaleVoided", {"sale_id": f"s{i:04}", "reason_code": "duplicate"})
        l = self.every("pos:sales.read"); self.assertEqual((len(l), sum(x["total_minor"] for x in l if not x["voided"])), (620, 61_200))      # 620 sales of 100 to 104: 124 x 510 = 63,240; the 20 voided are numbers 0, 31, 62 ... whose amounts are 100 to 104 four times: 2,040
    def test_api_02_stock_after_everything_that_can_happen(self):
        q = lambda n: n * 1000
        self.ev("StockReceived", {"stock_receipt_id": "r", "lines": [{"product_id": "p1", "quantity_milli": q(100)}, {"product_id": "p2", "quantity_milli": q(5)}]}); [self.sale(f"s{i}", "p1", q(3), 10) for i in range(10)]; self.sale("t", "p2", q(8), 10); self.ev("SaleVoided", {"sale_id": "s0", "reason_code": "other"}); self.ev("SaleVoided", {"sale_id": "s0", "reason_code": "other"})
        self.ev("ReturnRecorded", {"return_id": "x", "sale_id": "s1", "lines": [{"line_no": 1, "product_id": "p1", "quantity_milli": q(2), "restock": False, "refund_amount": 20}], "refund_total": 20, "reason_code": "other", "currency": "RWF"}); self.ev("StockAdjusted", {"adjustment_id": "a", "product_id": "p1", "delta_milli": -q(1), "reason_code": "damage"}); self.ev("StockCounted", {"count_id": "c", "product_id": "p1", "counted_milli": q(70), "device_view_milli": q(72)})
        got = {x["id"]: (x["quantity_thousandths"], x["below_nothing"]) for x in self.ok("stock:stock.read")["records"]}; self.assertEqual(got, {"p1": (q(70), False), "p2": (-q(3), True)})      # 100 - 30 + 3 - 0 - 1 - 2 = 70; a sale voided twice comes back once; 5 - 8 = -3, shown and never blocked
    def test_api_03_ninety_invoices_and_a_line_that_breaks_every_third_time(self):
        made = set()
        for i in range(90):
            for _ in range(2 if i % 3 == 0 else 1): r = self.d.call(self.key, "invoicing:invoices.write", "m1", "POST", "/v1/invoicing/invoices", {"customer": f"c{i}", "lines": self.lines()}, f"inv-{i}", now=T + i); self.assertEqual(r["status"], 200); made.add(r["body"]["id"])
        l = self.every("invoicing:invoices.read"); self.assertEqual((len(made), len(l), sorted(int(x["number"][1:]) for x in l) == list(range(1, 91))), (90, 90, True))                     # 30 sent twice; numbered 1 to 90 without a gap
    def test_api_04_the_books_stay_balanced_whatever_is_sent(self):
        i = [self.ok("invoicing:invoices.write", "POST", body={"customer": "c", "lines": self.lines()}) for _ in range(5)]; [self.ok("invoicing:credit_notes.write", "POST", body={"invoice": x["id"], "amount_minor": 1000, "reason": "Late"}) for x in i[:3]]
        for bad in ({"lines": [{"account": "1000", "debit_minor": 1, "credit_minor": 0}]}, {"lines": [{"account": "9999", "debit_minor": 1, "credit_minor": 0}, {"account": "1000", "debit_minor": 0, "credit_minor": 1}]}, {"lines": [{"account": "1000", "debit_minor": 1.5, "credit_minor": 0}, {"account": "4000", "debit_minor": 0, "credit_minor": 1.5}]}): self.assertEqual(self.ask("accounting:journal.draft", "POST", body=bad)[0], 422)
        self.assertTrue(self.ok("accounting:reports.read")["balanced"]); e = self.ok("accounting:books.read")["records"]; self.assertEqual(len(e), 8); self.assertTrue(all(sum(l["debit_minor"] for l in x["lines"]) == sum(l["credit_minor"] for l in x["lines"]) for x in e))      # 5 invoices and 3 credit notes
    def test_api_05_what_an_app_drafts_a_person_must_approve(self):
        r = [self.ok("accounting:journal.draft", "POST", body={"lines": [{"account": "1000", "debit_minor": 100, "credit_minor": 0}, {"account": "4000", "debit_minor": 0, "credit_minor": 100}]}) for _ in range(4)]; self.assertEqual(self.ok("accounting:books.read")["records"], [])
        with self.assertRaises(PermissionError): self.p.books.approve_journal("m1", r[0]["id"], "api")
        self.p.books.approve_journal("m1", r[0]["id"], "ama"); self.assertEqual(len(self.ok("accounting:books.read")["records"]), 1)
    def test_api_06_an_auditor_reads_every_answer_for_people(self):
        self.ok("crm:contacts.write", "POST", body={"kind": "customer", "name": "Zanele Quagmire", "email": "zq@example.com", "phone": "+27820001111"}); sid = self.p.hr.add("m1", "boss", "permanent", "2026-01-01", "Yusuf Xylander", salary=777_777); self.p.hr.set_entitlement("m1", sid, "sick", 20); self.p.hr.request_leave("m1", sid, "sick", 2, "2027-02-01", "2027-02-01")
        said = json.dumps([self.ok(s) for s in self.scopes if not D.is_write(s) and not s.startswith("usernames:") and not D.own_only(s)]); self.assertEqual([w for w in ("Zanele", "Quagmire", "zq@", "2782", "Yusuf", "Xylander", "777777", "sick", "pin", "salary") if w.lower() in said.lower()], [])                          # sick leave shows as other
        self.assertEqual(self.ok("hr:leave.read")["records"][0]["kind"], "other")
    def test_api_07_forty_companies_never_see_each_other(self):
        shops = [f"b{i}" for i in range(40)]
        for i, b in enumerate(shops): self.p.register(b, "RW"); self.p.billing.set_plan(b, "lynkpos", "max"); self.d.allow(b, self.app, ["pos:sales.read"], b, now=T); [self.sale(f"{b}-{n}", "p", 1000, 1, m=b) for n in range(i % 4)]
        n = [self.ok("pos:sales.read", m=b)["records"] for b in shops]; self.assertEqual(sum(map(len, n)), 60); self.assertTrue(all(x["id"].startswith(b + "-") for b, l in zip(shops, n) for x in l))      # ten times 0 + 1 + 2 + 3
    def test_api_08_a_slow_line_in_the_mountains(self):
        for i in range(50): self.sale(f"s{i}", "p1", 1000, 5)
        full, small = json.dumps(self.ok("pos:sales.read")), json.dumps(self.ok("pos:sales.read", tail="?only=total_minor")); self.assertLess(len(small) * 5, len(full)); c = lambda have=None: self.d.call(self.key, "pos:sales.read", "m1", "GET", "/v1/pos/sales?only=total_minor", now=T + 900, have=have); mark = c()["headers"]["ETag"]; self.assertEqual([c(mark)["status"] for _ in range(20)], [304] * 20); self.sale("new", "p1", 1000, 5, ts="2026-12-24T10:00:00Z")      # less than a fifth of the size, then nothing at all until something changes
        self.assertEqual(self.d.call(self.key, "pos:sales.read", "m1", "GET", "/v1/pos/sales?after=s49&only=total_minor", now=T + 901, have=mark)["body"]["records"], [{"id": "new", "total_minor": 5}])
    def test_api_09_fields_nobody_knows(self):
        for scope, takes in self.F()["takes"].items(): s, b = self.ask(scope, "POST", body={"state": "paid", "merchant": "m2"} if "state" not in takes else {"merchant": "m2"}); self.assertEqual((s, "merchant" in b["error"]["message"]), (422, True), scope)
        self.assertEqual(len(self.F()["takes"]), 35)
    def F(self): return json.load(open(os.path.join(ROOT, "catalog", "api-fields.v1.json"), encoding="utf-8"))
    def test_api_10_two_hundred_wrong_requests(self):
        bad = [None, [], "x", 5, {"lines": None}, {"customer": "", "lines": []}, {"customer": "c", "lines": "x"}, {"customer": "c", "lines": [[]]}, {"customer": "c", "lines": self.lines(), "due_days": "14"}, {"customer": "c", "lines": self.lines(), "due_days": True}]; got = []
        for i in range(200): r = self.d.call(self.key, "invoicing:invoices.write", "m1", "POST", "/v1/invoicing/invoices", bad[i % 10], f"z{i}", now=T + i); got.append(r["status"]); self.assertNotIn("Traceback", json.dumps(r["body"]))
        self.assertEqual((set(got) <= {400, 422, 500}, got.count(500), len(self.ok("invoicing:invoices.read")["records"])), (True, 0, 0))                                                     # each says what is wrong; none is our fault; nothing was made
    def test_api_11_a_partner_that_suddenly_copies_everything(self):
        kid = self.d.keys(self.app, "dev", T)[0]["key_id"]; put = lambda n, at, st: self.d.db.executemany("insert into dv_log(request_id,app,key_id,env,business,scope,method,status,ms,at) values(?,?,?,?,?,?,?,?,?,?)", [(f"{at}{st}{i}", self.app, kid, "live", "m1", "pos:sales.read", "GET", st, 3, at) for i in range(n)])
        for d in range(1, 8): put(300, T - d * DAY - 5, 200)
        put(1499, T - 9, 200); self.assertEqual(self.d.unusual(T), []); put(1, T - 8, 200); self.assertEqual([(x["why"], x["usual"]) for x in self.d.unusual(T)], [("much_more", 300)])                    # 5 x 300 = 1,500 exactly
        put(1600, T + DAY - 9, 403); self.assertEqual([x["why"] for x in self.d.unusual(T + DAY)], ["mostly_refused"]); self.assertEqual(self.ask("pos:sales.read")[0], 200)                       # pointed out, never stopped
    def test_api_12_files_in_and_out_the_same(self):
        R = json.load(open(os.path.join(ROOT, "catalog", "files.v1.json"), encoding="utf-8")); raw = [b"%PDF-1.4\n" + bytes([65 + i]) * 500 + b"\n%%EOF\n" for i in range(12)]; ids = [self.ok("documents:files.write", "POST", body={"record_kind": sorted(R["record_kinds"])[0], "record": f"r{i}", "kind": sorted(R["kinds"])[0], "data": base64.b64encode(b).decode()})["id"] for i, b in enumerate(raw)]
        self.assertEqual([base64.b64decode(self.ok("documents:files.read", tail=f"/{i}?with=data")["data"]) for i in ids], raw); self.assertNotIn("data", self.ok("documents:files.read", tail=f"/{ids[0]}")); self.assertEqual([self.ask("documents:files.write", "POST", body={"record_kind": sorted(R["record_kinds"])[0], "record": "r", "kind": sorted(R["kinds"])[0], "data": d})[0] for d in ("not base64!", base64.b64encode(b"MZ" + bytes(99)).decode(), base64.b64encode(b"#!/bin/sh\nrm").decode())], [422] * 3)
    def test_api_13_a_project_built_by_another_system(self):
        pr = self.ok("projects:projects.write", "POST", body={"name": "New shop"})["id"]; t = [self.ok("projects:tasks.write", "POST", body={"project": pr, "title": f"Step {i}", "days": i + 1})["id"] for i in range(60)]; [self.ok("projects:tasks.write", "PATCH", f"/{x}", {"state": "doing"}) for x in t[:25]]
        l = self.every("projects:tasks.read", f"project={pr}"); self.assertEqual((len(l), sum(x["state"] == "doing" for x in l), sum(x["days"] for x in l)), (60, 25, 1830)); self.assertEqual(self.ok("projects:tasks.read", tail="?project=other")["records"], [])                    # 60 x 61 / 2
    def test_api_14_leave_beyond_the_balance(self):
        sid = self.p.hr.add("m1", "boss", "permanent", "2026-01-01", "x"); self.p.hr.set_entitlement("m1", sid, "annual", 10); ask = lambda n: self.ask("hr:leave.write", "POST", body={"staff": sid, "kind": "annual", "half_days": n, "first_day": "2027-03-01", "last_day": "2027-03-05"}); s, b = ask(11); self.assertEqual(s, 422); s, b = ask(10); self.assertEqual((s, b["state"]), (200, "asked")); self.assertEqual(self.ask("hr:leave.write", "POST", body={"staff": "nobody", "kind": "annual", "half_days": 1, "first_day": "2027-03-01", "last_day": "2027-03-01"})[0] in (404, 422), True)      # an app only asks: a person decides
    def test_api_15_pay_links_that_are_only_paid_when_the_provider_says_so(self):
        self.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values('m1','RW','RWF')"); a, b = (self.ok("checkout:paylinks.write", "POST", body={"kind": "pay_link", "amount_minor": 7500, "ref": r}) for r in ("o1", "o2")); self.assertTrue(a["url"].startswith("https://") and "#" in a["url"]); self.assertEqual(self.ask("checkout:paylinks.write", "PATCH", f"/{a['id']}", {"paid_minor": 7500})[0], 422); self.assertEqual(self.ask("checkout:paylinks.write", "PATCH", f"/{a['id']}", {"state": "paid"})[0], 422); self.ok("checkout:paylinks.write", "PATCH", f"/{b['id']}", {"state": "stopped"})
        self.assertEqual([(x["paid_minor"], x["state"]) for x in self.ok("checkout:paylinks.read")["records"]], [(0, "open"), (0, "stopped")])
    def test_api_16_a_version_and_the_marks_on_every_answer(self):
        for s in ("pos:sales.read", "crm:contacts.read", "analytics:reports.read"): h = self.d.call(self.key, s, "m1", "GET", f"/v1/{s.split(':')[0]}/x", now=T)["headers"] if s != "crm:contacts.read" else self.d.call(self.key, s, "m1", "GET", "/v1/crm/contacts", now=T)["headers"]; self.assertEqual({"LynkOmni-Version", "Request-Id", "ETag"} <= set(h), True, s)
        self.assertEqual(self.d.call(self.key, "pos:sales.read", "m1", "GET", "/v1/pos/sales", version="2020-01-01", now=T)["body"]["error"]["code"], "unknown_version")
    def test_api_17_one_yes_taken_back_in_the_middle_of_a_long_read(self):
        for i in range(130): self.sale(f"s{i:03}", "p1", 1000, 1)
        b = self.ok("pos:sales.read"); self.d.take_back("m1", self.app, ["pos:sales.read"], now=T + 50); self.assertEqual(self.ask("pos:sales.read", tail=f"?after={b['next']}")[0], 403); self.assertEqual(self.ask("pos:catalog.read")[0], 200); self.assertEqual(self.d.call(self.key, "pos:sales.read", "m1", "GET", "/v1/pos/sales", now=T + 99, have="x")["status"], 403)
    def test_api_18_the_business_sees_who_read_what(self):
        [self.ok("pos:sales.read") for _ in range(7)]; self.ok("crm:contacts.read"); self.ask("cards:limits.write", "POST", body={}); seen = [e["payload"]["scope"] for e in self.p.c.store.of("m1", "api.access")]; self.assertEqual((seen.count("pos:sales.read"), seen.count("crm:contacts.read"), len(seen)), (7, 1, 8))
    def test_api_19_what_is_not_open_yet_is_never_made_up(self):
        left = [f"{a['id']}:{s}" for a in D.APIS.values() for s in a["scopes"] if f"{a['id']}:{s}" not in self.d.routes and s.split(".")[-1] not in ("events", "webhooks") and s != "webhooks"][:40]; app = self.d.create_app("dev", "Later", left, now=T); self.d.allow("m1", app, left, "m1", now=T); k = self.d.new_key(app, "dev", "live", token="x", now=T)["key"]
        got = [self.d.call(k, s, "m1", "POST" if D.is_write(s) else "GET", "/v1/x/y", {} if D.is_write(s) else None, f"q{i}" if D.is_write(s) else None, now=T + i) for i, s in enumerate(left)]; self.assertEqual({r["body"].get("error", {}).get("code") for r in got}, {"coming_soon"}); self.assertEqual(self.d.usage("dev", "2027-01")["days"], {})      # and nothing is counted or charged
    def test_api_20_half_a_million_in_the_log_and_still_quick(self):
        import time
        self.p.c.store.db.executemany("insert into events(id,merchant,device,type,ts,payload,chain) values(?,?,?,?,?,?,'')", ((f"e{i}", f"other{i % 500}", "d", "SaleRecorded", "2026-12-24T10:00:00Z", '{"sale_id":"x"}') for i in range(500_000))); [self.sale(f"s{i}", "p1", 1000, 2) for i in range(200)]; at = time.perf_counter(); l = self.ok("pos:sales.read"); took = time.perf_counter() - at; self.assertEqual(len(l["records"]), 50); self.assertLess(took, 0.5)


if __name__ == "__main__": unittest.main()
