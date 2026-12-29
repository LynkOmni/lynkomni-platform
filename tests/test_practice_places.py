"""Practice places and the record page (build section 11, LynkDev). Every expected figure is worked by hand beside it. Sample data only."""
import json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import practice as P
from services.platform import Platform

T = 1_800_000_000                      # 15 January 2027, 08:00 UTC
SALES, CAT, CATW, INV, INVW = "pos:sales.read", "pos:catalog.read", "pos:catalog.write", "invoicing:invoices.read", "invoicing:invoices.write"
URL = "https://hooks.example.com/lynk"

BILL = {"customer": "c", "lines": [{"quantity_thousandths": 1000, "unit_minor": 900}]}

class Places(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.d.gate = lambda *a: None; self.pl = self.d.places; self.dev = "dev-1"
        self.p.billing.set_plan(self.dev, "lynkdev", "starter")
        self.app = self.d.create_app(self.dev, "Till Reports", [SALES, CAT, CATW, INV, INVW], now=T)
        self.a = self.pl.make(self.app, self.dev, "Shop A", now=T); self.b = self.pl.make(self.app, self.dev, "Shop B", "empty", now=T)
        self.ka = self.d.new_key(self.app, self.dev, "test", now=T, place=self.a)["key"]; self.kb = self.d.new_key(self.app, self.dev, "test", now=T, place=self.b)["key"]
        self.n = 0
    def call(self, key, scope, method="GET", path="/v1/x", body=None, now=T, rep=None):
        self.n += 1; return self.d.call(key, scope, "any", method, path, body, rep or f"r{self.n}", now=now)

    def test_register_is_sound(self): self.assertEqual(P.problems(), [])

    def test_two_places_never_see_each_other(self):
        self.assertEqual(len(self.call(self.ka, CAT)["body"]["records"]), 2)                    # the shop sample holds two products
        self.assertEqual(self.call(self.kb, CAT)["body"], {"records": [], "next": None})
        self.assertEqual(self.call(self.kb, CATW, "POST", body={"name": "Rice", "price_minor": 900})["body"]["id"], "sample-1")
        self.assertEqual(len(self.call(self.ka, CAT)["body"]["records"]), 2); self.assertEqual(len(self.call(self.kb, CAT)["body"]["records"]), 1)

    def test_what_is_made_is_read_changed_and_told(self):
        hook = self.d.add_endpoint(self.app, self.dev, "test", URL, ["ProductCreated", "ProductUpdated"], now=T)["hook"]
        made = self.call(self.kb, CATW, "POST", body={"name": "Rice", "price_minor": 1200})["body"]
        self.assertEqual((made["id"], made["price_minor"], made["changed_at"]), ("sample-1", 1200, T))
        self.assertEqual(self.call(self.kb, CATW, "PATCH", "/v1/catalog/sample-1", {"price_minor": 1300}, T + 60)["body"]["price_minor"], 1300)
        self.assertEqual(self.call(self.kb, CATW, "PATCH", "/v1/catalog/sample-1", {"price_minor": 1300}, T + 61)["status"], 200)     # nothing differs: nothing is written or told
        self.assertEqual(self.d.deliver(now=T + 61), {"confirmed": 2, "failed": 0})
        first, second = (json.loads(b) for _, _, b in self.d.web.got)
        self.assertEqual((first["type"], second["type"], first["live"], first["record"]), ("ProductCreated", "ProductUpdated", False, {"field": "product_id", "id": "sample-1"}))
        r = self.pl.record(self.b, self.dev, "sample-1")
        self.assertEqual([(h["did"], h["fields"]) for h in r["history"]], [("made", ["name", "price_minor"]), ("changed", ["price_minor"])])
        self.assertEqual([(q["method"], q["status"]) for q in r["requests"]], [("POST", 200), ("PATCH", 200), ("PATCH", 200)])
        self.assertEqual([(n["type"], n["state"]) for n in r["notices"]], [("ProductCreated", "confirmed"), ("ProductUpdated", "confirmed")])
        self.assertEqual(self.d.sends(hook, self.dev)[0]["sequence"], 1)

    def test_a_repeat_makes_one_record_and_the_rules_of_real_records_hold(self):
        for _ in range(2): r = self.call(self.kb, INVW, "POST", body=BILL, rep="same"); self.assertEqual(r["body"]["id"], "sample-1")
        self.assertEqual(r["headers"].get("Idempotent-Replayed"), "true"); self.assertEqual(len(self.call(self.kb, INV)["body"]["records"]), 1)
        self.assertEqual(self.call(self.ka, INVW, "POST", body=BILL, rep="same")["body"]["id"], "sample-17")            # the same repeat key in another place is another request; the sample made 9
        self.assertEqual(self.call(self.kb, INVW, "PATCH", "/v1/invoices/sample-1", {"total_minor": 1})["body"]["error"]["code"], "never_changes")
        self.assertEqual(self.call(self.kb, CATW, "POST", body={"card": "4111 1111 1111 1111"})["body"]["error"]["code"], "practice_only")
        self.assertEqual(self.call(self.kb, INV, path="/v1/invoices/sample-9")["body"]["error"]["code"], "not_found")
        self.assertEqual(self.call(self.kb, INV, path="/v1/invoices/none")["body"]["error"]["code"], "not_found", "a wrong number never becomes the whole list")
        for m, path in (("DELETE", "/v1/invoices/sample-1"), ("PATCH", "/v1/invoices"), ("POST", "/v1/invoices/sample-1")): self.assertEqual(self.call(self.kb, INVW, m, path, BILL, rep="w" + m)["status"], 409 if m == "PATCH" and "sample" in path else 405, m)
        self.assertEqual(self.call(self.kb, CAT, path="/v1/catalog/sample-1")["status"], 404)                                        # an invoice is not found among products

    def test_related_records_both_ways(self):
        r = self.pl.record(self.a, self.dev, "sample-5")                                       # the first sale of the sample
        self.assertEqual(r["related"], [{"id": "sample-1", "kind": "pos.catalog", "how": "names"}, {"id": "sample-7", "kind": "invoicing.invoices", "how": "named_by"}])

    def test_the_clock_moves_a_place_and_its_waiting_notices_alone(self):
        self.d.add_endpoint(self.app, self.dev, "test", URL, ["SaleRecorded"], now=T); self.d.web.answers[URL] = [503, 503, 200]
        self.pl.happen(self.a, self.dev, "pos.sales", {"total_minor": 100}, now=T)
        self.assertEqual(self.d.deliver(now=T)["failed"], 1); self.assertEqual(self.d.deliver(now=T + 1), {"confirmed": 0, "failed": 0})      # its next turn is a minute away
        self.pl.forward(self.a, self.dev, 60, now=T + 1); self.assertEqual(self.d.deliver(now=T + 1)["failed"], 1)
        self.pl.forward(self.a, self.dev, 3600, now=T + 2); self.assertEqual(self.d.deliver(now=T + 2)["confirmed"], 1)
        made = self.pl.happen(self.a, self.dev, "pos.sales", {"total_minor": 100}, now=T + 2)
        self.assertEqual(self.pl.record(self.a, self.dev, made)["history"][0]["at"], T + 2 + 3660)                                       # 60 + 3,600 seconds ahead
        self.assertEqual([x["ahead"] for x in self.pl.of(self.app, self.dev)], [3660, 0])
        with self.assertRaises(ValueError): self.pl.forward(self.a, self.dev, -1, now=T)

    def test_fill_is_all_or_none(self):
        r = self.pl.fill(self.b, self.dev, [["pos.catalog", {"name": "A"}], ["pos.nothing", {}], ["pos.catalog", {"n": "5555555555554444"}]], now=T)
        self.assertEqual(r, {"added": 0, "problems": [{"row": 2, "why": "unknown_scope"}, {"row": 3, "why": "practice_only"}]})
        self.assertEqual(self.pl.fill(self.b, self.dev, [["pos.catalog", {"name": str(i)}] for i in range(120)], now=T)["added"], 120)
        seen, after = [], ""
        while after is not None: x = self.call(self.kb, CAT, path="/v1/catalog?after=" + after if after else "/v1/catalog")["body"]; seen += x["records"]; after = x["next"]
        self.assertEqual((len(seen), len({r["id"] for r in seen})), (120, 120))                                                        # 50 + 50 + 20
        self.assertEqual(self.pl.fill(self.b, self.dev, [["pos.catalog", {"name": "x"}]] * 881, now=T)["problems"], [{"row": 881, "why": "too_big"}])   # 1,000 less 120 is 880

    def test_copy_reset_and_delete(self):
        c = self.pl.make(self.app, self.dev, "Copy", copy_of=self.a, now=T); self.pl.reset(self.a, self.dev, now=T)
        self.assertEqual({x["name"]: x["records"] for x in self.pl.of(self.app, self.dev)}, {"Shop A": 0, "Shop B": 0, "Copy": 16})
        self.pl.delete(self.a, self.dev, now=T); self.assertEqual(self.call(self.ka, CAT)["body"]["error"]["code"], "key_stopped")
        with self.assertRaises(ValueError): self.pl.make(self.app, self.dev, "COPY", now=T)
        for n in range(3): self.pl.make(self.app, self.dev, f"P{n}", now=T)
        with self.assertRaises(ValueError): self.pl.make(self.app, self.dev, "One too many", now=T)                                    # five at most

    def test_who_may(self):
        self.d.set_role(self.app, self.dev, "ana", "viewer")
        self.assertEqual(len(self.pl.of(self.app, "ana")), 2); self.pl.record(self.a, "ana", "sample-1")
        for f in (lambda: self.pl.reset(self.a, "ana"), lambda: self.pl.delete(self.a, "ana"), lambda: self.pl.of(self.app, "bo"), lambda: self.pl.record(self.a, "bo", "sample-1")):
            with self.assertRaises(PermissionError): f()
        self.p.billing.set_plan("dev-2", "lynkdev", "starter"); other = self.d.create_app("dev-2", "Other", [CAT], now=T)
        with self.assertRaises(Exception): self.d.new_key(other, "dev-2", "test", now=T, place=self.a)

    def test_a_place_left_alone_goes_away(self):
        self.call(self.ka, CAT, now=T + 80 * 86400); self.d.tidy(T + 91 * 86400)
        self.assertEqual([x["name"] for x in self.pl.of(self.app, self.dev)], ["Shop A"])

    def test_a_real_record_shows_only_what_the_app_is_allowed(self):
        shop = "shop-1"; self.p.c.store.append(shop, "pos-1", "ReturnRecorded", {"return_id": "r1", "sale_id": "s1"}, ts="2027-01-15T07:00:00Z")
        self.p.c.store.append(shop, "pos-1", "InvoiceIssued", {"invoice_id": "i1", "sale_id": "s1"}, ts="2027-01-15T07:30:00Z")
        self.d.allow(shop, self.app, [SALES], "owner", now=T)
        r = self.d.record(self.app, self.dev, shop, "pos", "s1", now=T)
        self.assertEqual(([h["event"] for h in r["history"]], r["related"]), (["ReturnRecorded"], [{"field": "return_id", "id": "r1"}]))       # the invoice needs a permission the shop never gave
        with self.assertRaises(Exception): self.d.record(self.app, self.dev, "shop-2", "pos", "s1", now=T)

    def test_a_practice_shop_answers_and_refuses_exactly_like_a_real_business(self):
        """The same requests to a real business and to a practice shop: the same fields come back, the same ones are refused, in the same words."""
        from core import api_fields as F
        from tests.test_api_routes import Base
        M = "0197a000-0000-7000-8000-000000000001"; real = Base("setUp"); real.biz = M; real.setUp(); real.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values(?,'RW','RWF')", (M,)); real.p.business.take_username(M, "cornershop", now=T); d = real.d; place = d.places.make(real.app, "dev", "Same", "shop", now=T); key = d.new_key(real.app, "dev", "test", now=T, place=place)["key"]; n = 0; compared = 0
        real.p.billing.set_plan(M, "lynksupport", "max"); real.p.shared.set_role(M, "ama", "owner", "boss"); real.p.own_help.start(M, "ama", "Ama", ["en"], "Help", "Shop", 0, T)
        from tests.test_api_routes import Full; applied = Full.hiring(real)[2]               # a practice shop has a job with somebody who applied; the real one gets its own
        its = lambda scope, b: {**b, "application": applied} if scope == "jobs:offers.write" and isinstance(b, dict) and b.get("application") == "sample-7" else b
        real.p.queue.add_manager(M, "boss"); line = real.p.queue.add_place(M, "boss", country="RW", tz="UTC", now=T); real.p.queue.set_hours(M, line, "GEN", "boss", 0, 1440, 0, now=T)
        from services.translation import SandboxTranslator; real.p.translator = SandboxTranslator(); d.set_cap("dev", 100_000); [real.p.billing.set_plan(M, x, "max") for x in ("lynkassist", "lynksurvey")]; real.p.survey.ask_after = lambda m, service, contact_ref=None: {"survey_id": "s", "code": "c"}
        rice = "01a00000-0000-7000-8000-000000000001"; [real.p.c.store.append(M, "till", t_, x) for t_, x in (("ProductCreated", {"product_id": rice, "name": "Rice", "unit": "kg", "price": 900, "track_stock": True, "currency": "RWF"}), ("StockReceived", {"stock_receipt_id": "r", "lines": [{"product_id": rice, "quantity_milli": 40_000}]}))]
        from tests.test_api_more import PROG; real.p.billing.set_plan(M, "lynkrewards", "max"); real.p.rewards.set_programme(M, "owner", PROG); member = real.p.rewards.join("person@example.com", M, True, now=T)
        call = lambda op, **a: real.p.bookings.call(M, M, op, a, T); at = call("place", name="Shop", zone="Africa/Kigali")["id"]; ann = call("unit", place=at, name="Ann", kind="person", hours=[[[480, 720]]] * 7)["id"]; cut = call("service", place=at, name="Cut", way="time", kind="appointment", price=5000, currency="RWF", more={"minutes": 60, "needs": [[ann]]})["id"]; real_call = real.p.bookings.call; real.p.bookings.call = lambda q, m, op, a=None, now=None: real_call(q, m, op, a, T)
        staff = real.p.hr.add(M, "boss", "permanent", "2026-01-01", "x"); real.p.hr.set_entitlement(M, staff, "annual", 10); bill = real.ok("invoicing:invoices.write", "POST", body=F.F["samples"]["invoicing:invoices.write"])["id"]; pr = real.ok("projects:projects.write", "POST", body={"name": "x"})["id"]
        mine = {"sample-7": bill, "sample-8": pr, "sample-9": staff, "sample-10": real.ok("chat:conversations.write", "POST", body={"channel": "chat", "customer": "c", "text": "Hello"})["id"], "sample-11": real.own_app(), "sample-12": line, "sample-13": real.p.panel.add_device(M, None, "Till", "LynkTab", now=T), "sample-1": rice, "practice-member": member, "sample-16": cut}; real.p.contact.of(M).add_agent(staff, "x"); swap = lambda b: {k: swap(v) for k, v in b.items()} if isinstance(b, dict) else [swap(v) for v in b] if isinstance(b, list) else mine.get(b, b) if isinstance(b, str) else b
        kind = lambda v: {k: None if k in ("known",) or k == "record" and isinstance(x, dict) else kind(x) for k, x in v.items()} if isinstance(v, dict) else [kind(x) for x in v] if isinstance(v, list) else type(v).__name__ if v is not None else None
        real.p.billing.set_plan(M, "lynksupport", "max"); real.p.shared.set_role(M, "ama", "owner", "boss"); real.p.own_help.start(M, "ama", "Ama", ["en"], "Help", "Shop", 0, T)      # a practice shop always has a help desk; the real one opens its own
        from unittest import mock; from tests.test_exchange_office import ON; on = mock.patch("providers.availability", return_value=ON); on.start(); self.addCleanup(on.stop)
        for scope in [x for x in F.F["takes"] if x != "check:helpers.ask"]:          # a helper's proof is signed on the person's phone: practice has its own sample proofs (tests/test_helper_proof.py)
            good = F.F["samples"][scope]; first = next(iter(good)); tries = [good, None, {}, [], {first: good[first]}, {**good, "nobody": 1}, {**good, first: 7.5}, {**good, first: ""}, {k: v for k, v in good.items() if k != first}, {**good, first: "\u00e9" if isinstance(good[first], str) else []}]
            for b in tries:
                n += 1; a = real.d.call(real.key, scope, M, "POST", f"/v1/{scope.replace(':', '/').rsplit('.', 1)[0]}", swap(its(scope, b)), f"r{n}", now=T + n); p = d.call(key, scope, "", "POST", f"/v1/{scope.replace(':', '/').rsplit('.', 1)[0]}", b, f"p{n}", now=T + n); compared += 1
                self.assertEqual(a["status"], p["status"], (scope, b, a["body"], p["body"]))
                if a["status"] == 200: self.assertEqual(kind(a["body"]), kind(p["body"]), scope)
                else: self.assertEqual((a["body"]["error"]["code"], a["body"]["error"].get("fields")), (p["body"]["error"]["code"], p["body"]["error"].get("fields")), (scope, b))
        self.assertEqual(compared, 470)                                                # 47 scopes, ten requests each
        for at, scope in enumerate(F.F["gives"]):
            r = d.call(key, scope, "", "GET", f"/v1/{scope.replace(':', '/').rsplit('.', 1)[0]}", now=T + 500 + at)["body"]["records"] if scope.split(":")[1] in real.d._app(real.app)["scopes"] or scope in real.scopes else []
            for x in r: self.assertEqual(set(x), set(F.F["gives"][scope]), scope)


if __name__ == "__main__": unittest.main()
