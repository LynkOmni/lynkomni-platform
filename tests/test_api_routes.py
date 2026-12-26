"""LynkAPI: what each permission answers for a real business, from the services that own the records. Every figure is worked by hand beside it."""
import base64, json, os, sys, time, unittest, uuid
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import developers as D
from tools.layouts_vectors import BOOKS as LAYOUTS  # noqa: E402
from services.platform import Platform

T = 1_800_000_000
NAMES = ("Ama Mensah", "ama@example.com", "+250788000111")
class Base(unittest.TestCase):
    biz = "m1"
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.d.gate = lambda *a: None; self.p.account.ways.step_up_valid = lambda *a, **k: True
        from types import SimpleNamespace; self.p.panel.cloud = SimpleNamespace(event=lambda *x, **k: None)                       # these businesses have short names; the panel's own tests check its events against the contract
        for m in (self.biz, "m2"):
            self.p.register(m, "RW")
            for fam in ("lynkinv", "lynkacc", "lynkcrm", "lynkstat", "lynkfiles", "lynkhr", "lynkproject", "lynkpos", "lynkstock", "lynkqueue", "lynkattend", "lynksurvey", "lynkvote", "lynkops"): self.p.billing.set_plan(m, fam, "max")
        self.p.billing.set_plan("dev", "lynkdev", "enterprise"); self.scopes = sorted(self.d.routes); self.app = self.d.create_app("dev", "Everything", self.scopes, now=T); self.n = 0
        self.d.allow(self.biz, self.app, self.scopes, self.biz, now=T); self.key = self.d.new_key(self.app, "dev", "live", token="x", now=T)["key"]
    def own_app(self, plan=None, m=None):
        """A live own app like the one in a practice shop, made by one person and approved by another."""
        m = m or self.biz; plan = plan or {"tables": next(f for k, f in D.REG["practice"]["samples"]["shop"] if k == "ops.apps")["tables"]}; o = self.p.own_apps; [self.p.shared.set_role(m, w, r, "boss") for w, r in (("grace", "owner"), ("ana", "manager"))]
        i = o.do(m, "ana", "make", {"name": "Sample repair desk", "plan": plan}, T)["app"]["id"]; [o.do(m, w, what, {"app": i}, T) for w, what in (("ana", "try_out"), ("ana", "send"), ("grace", "approve"))]; return i
    def ask(self, scope, method="GET", tail="", body=None, m=None, key=None):
        self.n += 1; a, r = scope.split(":"); r = self.d.call(key or self.key, scope, m or self.biz, method, f"/v1/{a}/{r.rsplit('.', 1)[0]}{tail}", body, f"k{self.n}" if method != "GET" else None, now=T + self.n); return r["status"], r["body"]
    def ok(self, *a, **k): s, b = self.ask(*a, **k); self.assertEqual(s, 200, b); return b
    def lines(self): return [{"quantity_thousandths": 2000, "unit_minor": 1000}, {"quantity_thousandths": 1500, "unit_minor": 333, "discount_minor": 0}]
    def sale(self, i, product, milli, unit, m=None, ts="2026-12-24T10:00:00Z"): t = milli * unit // 1000; self.p.c.store.append(m or self.biz, "till", "SaleRecorded", {"sale_id": i, "receipt_number_local": i, "lines": [{"line_no": 1, "product_id": product, "product_name": "x", "quantity_milli": milli, "unit_price": unit, "discount": 0, "line_total": t}], "subtotal": t, "discount_total": 0, "tax_total": 0, "tax_mode": "none", "total": t, "currency": "RWF"}, ts=ts)


    def shop(self, handle="corner"):
        """A shop with one order of 2 rice at 300.00 and its delivery of 15.00: 615.00, received by its buyer."""
        m = self.biz; self.p.business.create(m, "Corner shop", "shop", "XX", "USD", now=T); self.p.business.db.execute("update biz set username=? where lynkoid=?", (handle, m)); k = self.p.market
        k.set_shop(m, own={"rule": "fixed", "fee": 1500, "by": "own_rider"}, show_offers=True, returns={"days": 14, "who_pays": "buyer"}); i = k.put(m, "Rice", "pantry", 30000, on_hand_milli=9000, now=T)
        with mock.patch.dict(os.environ, LYNK_MODE="sandbox"): v = k.order("b1", m, [{"listing": i, "qty_milli": 2000}], "delivery", "online", 61500, "k1", now=T); k.provider_answer(v["payment"], True, now=T); [k.shop_moves(m, v["order"], x, now=T) for x in ("accepted", "ready", "on_the_way")]; k.hand_over(m, v["order"], k.hand_code("b1", v["order"]), now=T)
        return i, v["order"]
    def everything(self):
        """One of each kind of record this business can have, made by its own service."""
        p, m = self.p, self.biz; i, o = self.shop(); k = p.market; k.report("b1", o, "damaged", [i], "refund", "The bag was open, call Ama Mensah", now=T); k.ask_return("b1", o, i, now=T); k.review("b1", o, i, 5, "Good", now=T)
        p.projects.log_time(m, p.projects.create(m, "a", "Fence"), "ama", 90); a = p.attendance; a.add_manager(m, "boss", "boss@example.org", now=T); at = a.add_place(m, "boss", now=T); w = a.register(m, at, "boss", "A6F87399", "work", "idcn", NAMES[1], NAMES[0], now=T)
        db = p.c.store.db; new = lambda t, **v: db.execute(f"insert into {t}({','.join(v)}) values({','.join('?' * len(v))})", tuple(v.values()))
        new("at_records", record_id="c1", merchant=m, member=w, place=at, in_at=T - 7200.5, out_at=T - 1800.5, minutes=90, flags='["odd_time"]', history="[]", means="pin"); new("at_visitors", visitor_id="v1", merchant=m, place=at, host=w, state="inside", in_at=T + 0.5)
        p.queue.add_manager(m, "boss"); q = p.queue.add_place(m, "boss", country="RW", tz="UTC", now=T); new("qu_tickets", ticket_id="t1", merchant=m, place=q, section="GEN", first_section="GEN", code="7K2M9Q", state="left", issued=T, calls=0)
        self.ok("devices:connections.write", "POST", body={"device": p.panel.add_device(m, None, f"{NAMES[0]}'s till", "LynkTab", now=T), "screen": "pos.terminal"})
        s = p.survey; s.add_role(m, "boss", "owner"); sv = s.create(m, "boss", "satisfaction", [{"id": "visit", "type": "rating", "text": "How was your visit?"}, {"id": "why", "type": "short", "text": "Why?"}], place=s.add_place(m, "boss", now=T), now=T); s.set_state(m, sv, "boss", "open", now=T)
        [s.answer(sv, "smartphone", [{"q": "visit", "number": r}, {"q": "why", "text": f"Because {NAMES[0]}"}], seconds=30, now=T + 60 * n) for n, r in enumerate((5, 4, 5, 3, 5))]
        x = p.exchange_office; x.add_payee(m, "a", NAMES[0], "IBAN 1"); y = x.quote(m, "USD", "EUR", 100_00, practice=True); x.place(m, y["quote_id"], "owner"); p.stats.schedule_export(m, "week", "csv", "2027-02-01", "own")
        p.exchange_cloud.rate("USD", "EUR", [92, 100], p.exchange_cloud.now()); g, G = p.gate, [str(uuid.UUID(int=n + (7 << 76) + (8 << 60))) for n in range(1, 5)]; g.site(m, G[0])
        for t_, x in (("GatePassageRecorded", {"passage_id": G[1], "lane_id": G[2], "direction": "in", "opened_by": "paid", "flags": ["plate_unsure"]}), ("TollCharged", {"charge_id": G[3], "passage_id": G[1], "amount": 500, "currency": "RWF"})): p.c.store.append(m, "gate", t_, x)
        self.ok("gate:passes.write", "POST", body={"site": G[0], "kind": "visitor", "days": 1})
        p.cctv._on_CameraAdded(m, {"camera_id": "cam-1", "site_id": "s1"}, T); p.cctv._on_CameraAlarmRaised(m, {"alarm_id": "al-1", "site_id": "s1", "camera_id": "cam-1", "kind": "intrusion", "level": "check"}, T)
        p.c.store.append(m, "rec", "VideoPiecePacked", {"pack_id": "pk-1", "site_id": "s1", "camera_ids": ["cam-1"], "start": T - 60, "end": T, "print": "a" * 64}); p.cctv_door.choose(m, self.app, ["cam-1"], "owner")
        self.ok("documents:documents.write", "POST", body=Shape.F["samples"]["documents:documents.write"]); self.ok("voting:votes.write", "POST", body=Shape.F["samples"]["voting:votes.write"]); self.d.create_app(m, "Own", ["pos:sales.read"], own_business=m, now=T); return {"place": at, "person": w, "survey": sv, "listing": i, "order": o}


class Answers(Base):
    def test_every_answer_is_a_list_a_record_or_a_report_and_empty_at_first(self):
        for s in self.scopes:
            if D.is_write(s) or s in ("usernames:usernames.check", "accounting:reports.read", "analytics:reports.read", "usernames:shops.read", "developer:usage.read"): continue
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
    def test_a_companys_device_management_connects_and_disconnects(self):
        x = self.p.panel; a, b = (x.add_device(self.biz, None, n, "LynkTab", now=T) for n in ("Ama's till", "Spare")); other = x.add_device("m2", None, "Theirs", "LynkTab", now=T); W = "devices:connections.write"
        d = self.ok("devices:devices.read")["records"]; self.assertEqual([r["id"] for r in d], [a, b]); self.assertNotIn("Ama", str(d))                                  # never a name, never another business's device
        c = self.ok(W, "POST", body={"device": a, "screen": "pos.terminal"}); self.assertEqual((c["device"], c["state"]), (a, "connected")); self.assertEqual(self.ask(W, "POST", body={"device": other, "screen": "pos.terminal"})[0], 404); self.assertIn("screen", str(self.ask(W, "POST", body={"device": a, "screen": "moon"})[1]))
        off = self.ok(W, "PATCH", "/" + c["id"], {"state": "disconnected"}); self.assertIn(off["state"], ("disconnected", "disconnect_sent")); self.assertEqual(self.ok("devices:connections.read")["records"], [off]); self.assertEqual(self.ask(W, "PATCH", "/nothing", {"state": "disconnected"})[0], 404)
        x.mark_lost(self.biz, b, "boss") if x._role(self.biz, "boss") else x.db.execute("update em_devices set lost=1 where device_id=?", (b,)); self.assertEqual(self.ask(W, "POST", body={"device": b, "screen": "pos.terminal"})[0], 404)
        self.p.billing.set_plan(self.biz, "lynkpos", "free"); more = [x.add_device(self.biz, None, str(i), "LynkTab", now=T) for i in range(3)]; got = [self.ask(W, "POST", body={"device": i, "screen": "pos.terminal"}) for i in more]
        self.assertIn(422, [g[0] for g in got]); self.assertEqual(x._extra(self.biz, "lynkpos"), 0)                                                                        # a full plan refuses; an app never buys a place

    def test_a_ticket_from_another_system_waits_for_its_number(self):
        q = self.p.queue; q.add_manager("m1", "boss"); at = q.add_place("m1", "boss", country="RW", tz="UTC", now=T); q.set_hours("m1", at, "GEN", "boss", 0, 1440, 0, now=T); b = {"place": at, "section": "GEN", "contact": NAMES[1]}
        r = self.ok("queue:tickets.write", "POST", body=b); self.assertEqual((r["state"], r["number"]), ("asked", "")); self.assertEqual(self.ok("queue:tickets.read")["records"], [r]); self.assertNotIn(NAMES[1], json.dumps(r))
        for x, s in ((b, 422), ({**b, "section": "LAB"}, 422), ({**b, "place": "none"}, 404), ({**b, "contact": "me"}, 422)): self.assertEqual(self.ask("queue:tickets.write", "POST", body=x)[0], s, x)
    def test_translation_is_paid_by_the_character_and_only_under_a_limit(self):
        from services.translation import SandboxTranslator; b = {"to": "fr", "texts": ["Your order is ready."] * 100}; s, x = self.ask("translation:texts.write", "POST", body=b); self.assertEqual((s, x["error"]["code"]), (503, "coming_soon")); self.p.translator = SandboxTranslator()
        self.assertEqual(self.ask("translation:texts.write", "POST", body=b)[1]["error"]["code"], "cap_reached", "no limit set: nothing with a price is used"); self.d.set_cap("dev", 1)
        r = self.ok("translation:texts.write", "POST", body=b); self.assertEqual((r["characters"], len(r["texts"]), r["texts"][0]["translated"]), (2_000, 100, True))                  # 100 x 20 characters
        self.assertEqual(self.d.usage("dev", "2027-01")["priced"], {"translated_characters": {"used": 2_000, "above_plan": 2_000, "cents": 1}})                        # 2,000 x 500 / 1,000,000 = 1 cent
        self.assertEqual(self.ask("translation:texts.write", "POST", body=b)[1]["error"]["code"], "cap_reached"); self.assertEqual(self.d.usage("dev", "2027-01")["extra_cents"], 1)                                                     # 4,000 would be 2 cents, above the limit of 1
        self.assertEqual(D.price_of(2_999, 500, 1_000_000), 1); self.assertEqual(D.price_of(3_000, 500, 1_000_000), 2); self.assertEqual(D.price_of(1_000_000, 500, 1_000_000, 2000), 400)      # 1.4995, 1.5 half up, and 20% off
        self.p.translator = type("Unsure", (SandboxTranslator,), {"translate": lambda s, t, a, b: ["" for _ in t], "plain_tokens": True})(); self.d.set_cap("dev", 100); r = self.ok("translation:texts.write", "POST", body={"to": "sw", "texts": ["Pay 500 now"]}); self.assertEqual((r["characters"], r["texts"][0]["text"], r["texts"][0]["translated"]), (0, "Pay 500 now", False), "what is not translated is not charged")
    def test_assistant_questions_first_use_the_plan(self):
        self.p.billing.set_plan("m1", "lynkassist", "free"); self.ok("invoicing:invoices.write", "POST", body={"customer": "c1", "lines": [{"quantity_thousandths": 1000, "unit_minor": 700}]})
        from core.api_fields import ASKED_PARTS; from services.assist_connect import KINDS; self.assertEqual({k: tuple(x[0] for x in v) for k, v in ASKED_PARTS.items()}, KINDS)
        r = self.ok("assistant:assist.ask", "POST", body={"question": "owed"}); self.assertEqual({x["part"]: (x["count"], x["total_minor"], x["source"]) for x in r["parts"]}["owed"], (1, 826, "lynkinv"))                    # 700 and 18% tax
        for _ in range(9): self.ok("assistant:assist.ask", "POST", body={"question": "week"})
        self.assertEqual(self.ask("assistant:assist.ask", "POST", body={"question": "week"})[1]["error"]["code"], "cap_reached", "the plan holds ten"); self.d.set_cap("dev", 5); [self.ok("assistant:assist.ask", "POST", body={"question": "week"}) for _ in range(5)]
        self.assertEqual(self.d.usage("dev", "2027-01")["priced"]["assistant_questions"], {"used": 15, "above_plan": 5, "cents": 1})                                       # 5 x 200 / 1,000 = 1 cent
    def test_products_from_another_channel_wait_for_a_till(self):
        P = {"name": "Honey", "price_minor": 2500, "barcode": "4006381333931"}; r = self.ok("pos:catalog.write", "POST", body=P); i = r["id"]; self.assertEqual((r["waiting"], r["unit"], r["tracks_stock"], r["currency"]), (True, "piece", True, "RWF")); self.assertEqual(self.ask("pos:catalog.write", "POST", body=P)[0], 422, "one barcode, one product")
        self.assertEqual(self.ok("pos:catalog.write", "PATCH", f"/{i}", {"price_minor": 2600})["price_minor"], 2600); e = self.p.outside_goods.for_till("m1"); self.assertEqual([(t, x.get("price"), x.get("base_version"), x.get("changes")) for t, x in e], [("ProductCreated", 2500, None, None), ("ProductUpdated", None, 1, {"price": 2600})])
        from contract.tools.validate_contract import REGISTRY; from jsonschema import Draft202012Validator as V
        for t, x in e: self.assertEqual([y.message for y in V({**REGISTRY["events"][t]["payload"], "$defs": REGISTRY["$defs"]}).iter_errors(x)], [], t)
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 5)); [self.p.c.store.append("m1", "till", t, x, ts=now) for t, x in e]; self.assertEqual(self.p.outside_goods.for_till("m1"), []); x = self.ok("pos:catalog.read", tail=f"/{i}"); self.assertEqual((x["waiting"], x["price_minor"]), (False, 2600))
        self.ok("pos:catalog.write", "PATCH", f"/{i}", {"price_minor": 2000, "sku": "H-1"}); later = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 9)); self.p.c.store.append("m1", "till", "ProductUpdated", {"product_id": i, "base_version": 2, "changes": {"price": 3000}}, ts=later)
        self.assertEqual([x["changes"] for _, x in self.p.outside_goods.for_till("m1")], [{"sku": "H-1"}], "what a person at the till said later stays"); self.assertEqual(self.ok("pos:catalog.read", tail=f"/{i}")["price_minor"], 3000)
        self.p.c.store.append("m1", "till", "ProductArchived", {"product_id": i, "base_version": 3}, ts=later); self.assertEqual(self.p.outside_goods.for_till("m1"), []); self.assertEqual(self.ask("pos:catalog.write", "PATCH", f"/{i}", {"price_minor": 1})[0], 404)
    def test_stock_is_held_for_a_customer_who_pays_elsewhere(self):
        a = lambda t, x: self.p.c.store.append("m1", "till", t, x); g = self.p.outside_goods; a("ProductCreated", {"product_id": "p1", "name": "Rice", "unit": "kg", "price": 1800, "track_stock": True, "currency": "RWF"}); a("StockReceived", {"stock_receipt_id": "r1", "lines": [{"product_id": "p1", "quantity_milli": 10_000}]}); b = {"product": "p1", "quantity_thousandths": 6_000, "order": "web-1"}
        h = self.ok("stock:holds.write", "POST", body=b); self.assertEqual(self.ok("stock:holds.write", "POST", body=b)["id"], h["id"], "the same order again is the same hold"); self.assertEqual(self.ask("stock:holds.write", "POST", body={**b, "quantity_thousandths": 1})[0], 422); s, x = self.ask("stock:holds.write", "POST", body={**b, "order": "web-2"}); self.assertIn("4000 thousandths", x["error"]["message"])               # 10 less 6
        self.ok("stock:holds.write", "POST", body={**b, "order": "web-3", "quantity_thousandths": 4_000}); self.assertEqual(self.ok("stock:holds.write", "PATCH", f"/{h['id']}", {"state": "released"})["state"], "released"); self.assertEqual(g.held("m1", "p1"), 4_000); self.assertEqual(self.ask("stock:holds.write", "POST", body={**b, "product": "p9"})[0], 404)
        from services.outside_goods import OutsideGoods; again = OutsideGoods(self.p); self.assertEqual(again.held("m1", "p1"), 4_000, "kept after a restart"); self.assertEqual(again.held("m1", "p1", time.time() + 901), 0, "let go by itself after 15 minutes"); self.assertEqual([e["payload"].get("reason") for e in self.p.c.store.of("m1", "StockReservationReleased")], ["let_go", "timed_out"])
    def test_what_the_businesss_own_apps_used(self):
        own = self.d.create_app("m1", "Own", ["pos:sales.read"], own_business="m1", now=T); k = self.d.new_key(own, "m1", "live", token="y", now=T)["key"]; self.d.allow("m1", own, ["pos:sales.read"], "m1", now=T); self.ok("pos:sales.read")
        for n in range(3): self.assertEqual(self.d.call(k, "pos:sales.read", "m1", "GET", "/v1/pos/sales", now=T + n)["status"], 200)
        self.d.call(k, "pos:sales.read", "m1", "GET", "/v1/pos/sales/none", now=T + 5); u = self.ok("developer:usage.read", tail="?month=2027-01"); self.assertEqual(u, {"month": "2027-01", "days": {"2027-01-15": {"calls": 4, "refused": 1}}, "calls": 4})            # three answers and one that found nothing; the other app's calls are not its own
        self.assertEqual(self.ok("developer:usage.read", tail="?month=2026-12")["calls"], 0); self.assertEqual(self.ask("developer:usage.read", tail="?month=x")[0], 422)
    def test_a_new_person_and_a_new_vote(self):
        r = self.ok("hr:staff.write", "POST", body={"kind": "part_time", "start_day": "2027-02-01", "name": NAMES[0], "department": "Shop"}); self.assertEqual((r["kind"], r["start_date"], r["department"], r["left"]), ("part_time", "2027-02-01", "Shop", False)); self.assertNotIn("Ama", json.dumps(r))
        v = self.ok("voting:votes.write", "POST", body={"kind": "resolution", "method": "yes_no", "choices": ["Yes", "No"]}); self.assertEqual(v["state"], "set_up"); self.assertEqual(self.ask("voting:votes.write", "POST", body={"kind": "resolution", "method": "yes_no", "choices": ["Yes", "Yes"]})[0], 422); self.assertEqual(self.ok("voting:votes.read")["records"], [v])
    def test_what_is_not_built_says_so(self):
        left = sorted(f"{a['id']}:{s}" for a in D.APIS.values() for s in a["scopes"] if f"{a['id']}:{s}" not in self.d.routes); self.assertIn("cards:limits.write", left); self.assertIn("payments:payments.request", left)



class Full(Base):
    biz = "0190a000-0000-7000-8000-0000000000a1"
    def test_a_payment_plan_is_only_a_suggestion_and_adds_up(self):
        i = self.ok("invoicing:invoices.write", "POST", body={"customer": "c1", "lines": [{"quantity_thousandths": 1000, "unit_minor": 1000}]})["id"]; r = self.ok("assistant:drafts.write", "POST", body={"invoice": i})
        self.assertEqual(([x["amount_minor"] for x in r["instalments"]], r["owed_minor"], r["state"]), ([394, 393, 393], 1180, "suggestion")); self.assertEqual(self.ok("invoicing:invoices.read", tail=f"/{i}")["owed_minor"], 1180)      # 1,000 and 18%, in three
        self.p.invoicing.record_payment("m1", i, "cash", 1180); self.assertEqual(self.ask("assistant:drafts.write", "POST", body={"invoice": i})[0], 422); self.assertEqual(self.ask("assistant:drafts.write", "POST", body={"invoice": "x"})[0], 404)
    def test_payments_and_a_survey_from_outside(self):
        a = lambda t, x: self.p.c.store.append(self.biz, "till", t, x); a("PaymentRecorded", {"payment_id": "y1", "sale_id": "s1", "method": "card", "amount": 900, "status": "pending_confirmation", "currency": "RWF"}); self.assertEqual(self.ok("payments:payments.read")["records"][0]["state"], "pending_confirmation")
        a("PaymentStatusChanged", {"payment_id": "y1", "from_status": "pending_confirmation", "to_status": "confirmed", "source": "provider_callback"}); self.assertEqual(self.ok("payments:payments.read", tail="/y1")["state"], "confirmed"); self.assertEqual(self.ok("payments:payments.read", tail="?state=failed")["records"], [])
        b = {"contact": NAMES[1]}; self.assertEqual(self.ask("survey:surveys.write", "POST", body=b)[0], 422); s = self.p.survey; s.add_role(self.biz, "boss", "owner"); i = s.create(self.biz, "boss", "satisfaction", [{"id": "visit", "type": "rating", "text": "How was it?"}], rule="invited", after="api"); s.set_state(self.biz, i, "boss", "open")
        r = self.ok("survey:surveys.write", "POST", body=b); self.assertEqual(r["survey"], i); one = lambda: s.answer(i, "smartphone", [{"q": "visit", "number": 5}], seconds=30, invite_code=r["code"]); self.assertNotEqual(one().get("state"), "refused"); self.assertEqual(one()["state"], "refused", "the code works once")
    def test_a_shop_from_outside(self):
        i, o = self.shop(); x = self.ok("storefront:listings.read", tail=f"/{i}"); self.assertEqual((x["price_minor"], x["on_hand_thousandths"], x["ways"]), (30000, 7000, ["pickup", "delivery"]))                    # 9 less the 2 sold
        r = self.ok("storefront:orders.read")["records"][0]; self.assertEqual((r["total_minor"], r["state"], r["lines"][0]["quantity_thousandths"]), (61500, "received", 2000)); self.assertNotIn('"b1"', json.dumps(r))
        n = self.ok("storefront:listings.write", "POST", body={"name": "Oil", "category": "pantry", "price_minor": 500, "ways": ["pickup"], "text": "Cold pressed", "on_hand_thousandths": 3000}); c = self.ok("storefront:listings.write", "PATCH", f"/{n['id']}", {"price_minor": 450}); self.assertEqual(c, {**n, "price_minor": 450})
        self.assertFalse(self.ok("storefront:listings.write", "PATCH", f"/{n['id']}", {"live": False})["live"]); self.assertFalse(self.ok("storefront:listings.write", "PATCH", f"/{n['id']}", {"name": "Olive oil"})["live"], "a change never puts it back on sale"); self.assertEqual(self.ask("storefront:listings.write", "PATCH", "/none", {"price_minor": 1})[0], 404)
        for b in ({"price_minor": -1}, {"name": "  "}, {"ways": ["online"]}, {"barcode": "4006381333932"}, {"category": "alcohol"}): self.assertEqual(self.ask("storefront:listings.write", "PATCH", f"/{i}", b)[0], 422, b)
        s = self.ok("usernames:shops.read", tail="/@corner"); self.assertEqual((s["name"], s["listings"], s["url"]), ("Corner shop", 1, "https://shop.lynkomni.com/corner")); self.assertEqual(self.ask("usernames:shops.read", tail="/nobody")[0], 404)
    def test_time_hours_papers_and_answers(self):
        e = self.everything(); self.assertEqual([x["minutes"] for x in self.ok("projects:time.read")["records"]], [90]); h = self.ok("attendance:hours.read", tail="?from=2027-01-15&to=2027-01-15")["records"][0]; self.assertEqual((h["id"], h["minutes"]), (e["person"], 90))      # T is 15 January 2027, 08:00 UTC
        self.assertEqual(self.ok("attendance:hours.read", tail="?from=2027-01-01&to=2027-01-14")["records"][0]["minutes"], 0)
        for q in ("?from=x", "?from=2027-02-01&to=2027-01-01", "?from=2025-01-01&to=2027-01-01"): self.assertEqual(self.ask("attendance:hours.read", tail=q)[0], 422, q)
        d = self.ok("documents:documents.read")["records"][0]; self.assertEqual((d["what"], d["state"]), ("document_request", "asked")); self.assertEqual(self.ask("documents:documents.write", "PATCH", f"/{d['id']}", {"state": "checked"})[0], 422); self.assertEqual(self.ok("documents:documents.write", "PATCH", f"/{d['id']}", {"state": "closed"})["state"], "closed"); self.assertEqual(self.ask("documents:documents.write", "PATCH", f"/{d['id']}", {"state": "closed"})[0], 422)
        a = self.ok("survey:answers.read")["records"]; self.assertEqual([x["answers"][0]["number"] for x in a], [5, 4, 5, 3, 5]); self.assertTrue(a[0]["answers"][1]["written"]); seen = json.dumps([self.ok(s) for s in self.scopes if s.endswith(".read") and s not in ("usernames:shops.read",)]); self.assertEqual([x in seen for x in NAMES + ("IBAN", '"b1"')], [False] * 5)


class Shape(Base):
    F = json.load(open(os.path.join(ROOT, "catalog", "api-fields.v1.json"), encoding="utf-8"))
    def fits(self, kind, v):
        if v is None: return kind.endswith("?")
        k = kind.rstrip("?"); whole = isinstance(v, int) and not isinstance(v, bool)
        return whole if k in ("whole", "money", "time") else isinstance(v, {"text": str, "yesno": bool, "list": list, "object": dict, "day": str}[k])
    def test_every_answer_has_exactly_its_fields(self):
        t = Full(); t.setUp(); self = t; F = Shape.F; a = lambda ty, x: t.p.c.store.append(t.biz, "till", ty, x)
        a("ProductCreated", {"product_id": "p1", "name": "Rice", "unit": "kg", "price": 1800, "track_stock": True, "currency": "RWF"}); a("StockReceived", {"stock_receipt_id": "r1", "lines": [{"product_id": "p1", "quantity_milli": 5000}]}); a("ShiftOpened", {"shift_id": "h1", "float_amount": 100, "currency": "RWF"}); t.sale("s1", "p1", 1000, 10)
        i = t.ok("invoicing:invoices.write", "POST", body={"customer": "c", "lines": t.lines()}); t.ok("crm:contacts.write", "POST", body={"kind": "customer"}); pr = t.ok("projects:projects.write", "POST", body={"name": "x"}); t.ok("projects:tasks.write", "POST", body={"project": pr["id"], "title": "y"})
        R = json.load(open(os.path.join(ROOT, "catalog", "files.v1.json"), encoding="utf-8")); t.ok("documents:files.write", "POST", body={"record_kind": sorted(R["record_kinds"])[0], "record": "r", "kind": sorted(R["kinds"])[0], "data": base64.b64encode(b"%PDF-1.4\n%%EOF\n").decode()})
        sid = t.p.hr.add(t.biz, "boss", "permanent", "2026-01-01", "x"); t.p.hr.set_entitlement(t.biz, sid, "annual", 40); t.ok("hr:leave.write", "POST", body={"staff": sid, "kind": "annual", "half_days": 2, "first_day": "2027-02-01", "last_day": "2027-02-01"}); t.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values(?,'RW','RWF')", (t.biz,)); t.ok("checkout:paylinks.write", "POST", body={"kind": "pay_link", "amount_minor": 500})
        t.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values(?,'RW','RWF')", (t.biz,)); t.p.business.take_username(t.biz, "cornershop", now=1_800_000_000)
        t.ok("pos:orders.write", "POST", body={**F["samples"]["pos:orders.write"], "lines": [{"product": "p1", "quantity_thousandths": 1000, "unit_minor": 10}]})
        t.ok("stock:holds.write", "POST", body={"product": "p1", "quantity_thousandths": 1, "order": "w1"})
        for scope in ("map:places.write", "map:areas.write", "check:codes.write", "trace:passes.write"): t.ok(scope, "POST", body=F["samples"][scope])
        t.p.contact.of(t.biz).add_agent("ama", "Ama"); t.ok("chat:conversations.write", "POST", body=F["samples"]["chat:conversations.write"]); t.ok("ops:records.write", "POST", body={**F["samples"]["ops:records.write"], "app": t.own_app()})
        t.p.billing.set_plan(t.biz, "lynksupport", "max"); t.p.shared.set_role(t.biz, "ama", "owner", "boss"); t.p.own_help.start(t.biz, "ama", "Ama", ["en"], "Help", "Shop", 0, 1_800_000_000); t.ok("support:tickets.write", "POST", body=F["samples"]["support:tickets.write"]); t.ok("support:articles.write", "POST", body=F["samples"]["support:articles.write"])
        t.p.map_cloud.know("st1", "street", now=1_800_000_000); t.p.map_cloud.say_name("st1", "en", "Old Road", "official", "council", now=1_800_000_000)
        t.everything()
        t.p.c.store.append(t.biz, "till", "PaymentRecorded", {"payment_id": "y1", "sale_id": "s1", "method": "cash", "amount": 10, "status": "cash_received", "currency": "RWF"})
        t.p.shared.set_role(t.biz, "own", "owner", "x"); t.p.layouts.use(t.biz, "event", "e1", LAYOUTS[0], "own", now=1_800_000_000)
        for scope, want in F["gives"].items():
            l = t.ok(scope)["records"]; t.assertTrue(l, scope)
            for r in l:
                t.assertEqual(set(r), set(want), scope)
                for k, kind in want.items(): t.assertTrue(Shape.fits(None, kind, r[k]), (scope, k, r[k]))
        for scope in F["takes"]: s, b = t.ask(scope, "POST", body={"made_up": 1}); t.assertEqual((s, "made_up" in b["error"]["message"]), (422, True), scope)
        for name, want in F["inside"].items():                          # what is inside a list is as published too
            scope, field = name.split(" ")[:2]
            if name.count(" ") == 1 and scope in F["gives"]:
                for x in [x for r in t.ok(scope, tail="?with=messages" if field == "messages" else "")["records"] for x in r[field]]: t.assertTrue(set(x) >= set(want) and all(Shape.fits(None, q, x[k]) for k, q in want.items()), (name, x))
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


class Abroad(Base):
    biz = "01a00000-0000-7000-8000-0000000000b1"
    def test_an_app_prepares_a_payment_and_only_a_person_sends_it(self):
        """100.00 dollars at 0.92 x 0.995 less LynkOmni's part. The app's payment waits; nothing is placed until a person says yes at a fresh price."""
        x, c = self.p.exchange_office, self.p.exchange_cloud; q = {"currency": "USD", "to_currency": "EUR", "amount_minor": 100_00}; self.assertEqual(self.ask("exchange:quotes.write", "POST", body=q)[1]["error"]["code"], "coming_soon", "no partner is signed yet")
        with mock.patch("providers.availability", return_value={"state": "available"}):
            v = self.ok("exchange:quotes.write", "POST", body=q); x.add_payee(self.biz, "a", NAMES[0], "IBAN 1"); to = self.ok("exchange:recipients.read")["records"][0]["id"]; w = self.ok("exchange:transfers.write", "POST", body={"quote": v["id"], "recipient": to})
            self.assertEqual((w["state"], w["to_amount_minor"], len(x.orders.items())), ("waiting", v["to_amount_minor"], 0)); self.assertEqual(self.ask("exchange:transfers.write", "POST", body={"quote": v["id"]})[0], 404, "a price is used once")
            wrong = x.quote(self.biz, "USD", "EUR", 200_00)["quote_id"]
            with self.assertRaises(ValueError): c.app_send(self.biz, w["id"], "ama", wrong)
            with self.assertRaises(KeyError): c.app_send("m2", w["id"], "ama", wrong)
            self.p.billing.set_plan(self.biz, "lynkexchange", "max"); x.set_approval(self.biz, 50_00); again = x.quote(self.biz, "USD", "EUR", 100_00)["quote_id"]
            with self.assertRaises(PermissionError): c.app_send(self.biz, w["id"], "ama", again)
            c.app_send(self.biz, w["id"], "ama", again, approver="kojo"); r = self.ok("exchange:transfers.read", tail=f"/{w['id']}"); self.assertEqual((r["id"], r["state"], len(self.ok("exchange:transfers.read")["records"])), (w["id"], "placed", 1), "the app keeps its one number")
            self.assertEqual(self.ask("exchange:transfers.write", "PATCH", f"/{w['id']}", {"state": "cancelled"})[0], 422, "a person sent it"); two = self.ok("exchange:transfers.write", "POST", body={"quote": self.ok("exchange:quotes.write", "POST", body=q)["id"]})
            self.assertEqual(self.ok("exchange:transfers.write", "PATCH", f"/{two['id']}", {"state": "cancelled"})["state"], "cancelled"); three = self.ok("exchange:transfers.write", "POST", body={"quote": self.ok("exchange:quotes.write", "POST", body=q)["id"]})["id"]; later = x.now() + 8 * 86400; x.now = lambda: later
            self.assertEqual(self.ok("exchange:transfers.read", tail=f"/{three}")["state"], "over"); c.rate("USD", "EUR", [92, 100], int(later) - 86400 * 2); self.assertEqual(self.ok("exchange:rates.read")["records"], [], "an old rate is not shown")
    def test_gates_are_read_and_never_opened(self):
        u = [str(uuid.UUID(int=n + (7 << 76) + (8 << 60))) for n in range(1, 9)]; ev = lambda t_, x: self.p.c.store.append(self.biz, "gate", t_, x); self.p.gate.site(self.biz, u[0]); self.p.gate.site("m2", u[1])
        ev("GatePassageRecorded", {"passage_id": u[2], "lane_id": u[3], "direction": "in", "opened_by": "paid"}); ev("TollCharged", {"charge_id": u[4], "passage_id": u[2], "amount": 750, "currency": "RWF"}); ev("GatePassageRecorded", {"passage_id": u[5], "lane_id": u[3], "direction": "out", "opened_by": "exempt", "flags": ["overstay"]}); ev("LaneClosed", {"lane_id": u[3], "valid_from": "2026-12-24T10:00:00Z"})
        self.assertEqual([(x["passages"], x["state"], x["direction"]) for x in self.ok("gate:lanes.read")["records"]], [(2, "closed", "out")]); self.assertEqual([(x["charged_minor"], x["flags"]) for x in self.ok("gate:passages.read")["records"]], [(750, []), (None, ["overstay"])])
        b = {"site": u[0], "kind": "visitor", "days": 2}; g = self.ok("gate:passes.write", "POST", body=b); self.assertEqual((g["state"], g["site"], g["ends_at"] - g["made_at"]), ("sent", u[0], 2 * 86400)); self.assertEqual([self.ask("gate:passes.write", "POST", body={**b, **k})[0] for k in ({"site": u[1]}, {"days": 0}, {"days": 367}, {"kind": "king"})], [404, 422, 422, 422])
        self.assertEqual(self.ok("gate:passes.write", "PATCH", f"/{g['id']}", {"state": "cancelled"})["state"], "cancelled"); self.assertEqual([x["id"] for x in self.ok("gate:sites.read")["records"]], [u[0]]); self.assertFalse(any(s.startswith("gate:") and "open" in s for s in self.scopes))


if __name__ == "__main__": unittest.main()
