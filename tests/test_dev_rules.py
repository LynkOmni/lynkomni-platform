"""An app's own automations (LynkDev, automation app-automations): one thing for each event, only what the business allowed by name, never
money, never a circle, counted and written down like every other request."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import developers as D, dev_rules as U
from services.platform import Platform

T, DAY = 1_800_000_000, 86400
SALES, INV, CAT, CATW, PAY = "pos:sales.read", "invoicing:invoices.write", "pos:catalog.read", "pos:catalog.write", "payments:payments.request"
BILL = {"name": "Bill each sale", "when": "SaleRecorded", "do": INV, "how": "make", "fields": {"customer": "{record}", "lines": [{"quantity_thousandths": 1000, "unit_minor": 100}]}}


class AppAutomations(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.d.gate = lambda *a: None; self.r = self.d.rules; self.made = []; self.broken = None
        self.p.account.ways.step_up_valid = lambda token, action, now=None, person=None: token == "fresh"; self.p.billing.set_plan("dev", "lynkdev", "starter")
        def invoice(b, m, path, body):
            if self.broken: raise self.broken
            self.made.append((b, body)); return {"id": f"inv-{len(self.made)}"}
        self.d.route(INV, invoice); self.d.route(CATW, lambda b, m, path, body: {"id": "p1"})
        self.app = self.d.create_app("dev", "Biller", [SALES, INV, CAT, CATW, PAY], now=T); self.key = self.d.new_key(self.app, "dev", "live", token="fresh", now=T)["key_id"]
        self.d.allow("shop", self.app, [SALES, INV], "owner", now=T); self.rule = self.r.make(self.app, "dev", self.key, BILL, T)
    def sale(self, n, shop="shop"): self.p.c.store.append(shop, "server", "SaleRecorded", {"sale_id": f"s{n}"}, id_=f"ev-{shop}-{n}")
    def tick(self, t=T): self.d.follow("shop", t); return self.r.run(t)
    def states(self): return [(x["state"], x["code"]) for x in reversed(self.r.runs(self.rule, "dev", 1000))]

    def test_nothing_runs_before_the_business_says_yes_to_this_one(self):
        self.sale(1); self.assertEqual((self.tick(), self.made), (0, []))
        self.assertEqual([(x["name"], x["allowed"]) for x in self.r.offered("shop")], [("Bill each sale", False)])
        self.r.allow("shop", self.rule, "owner", T); self.sale(2); self.assertEqual(self.tick(), 1); self.assertEqual(self.made, [("shop", {"customer": "s2", "lines": [{"quantity_thousandths": 1000, "unit_minor": 100}]})])   # nothing from before the yes
        self.assertEqual(self.r.offered("shop")[0]["allowed"], True); self.assertEqual(self.r.offered("other"), [])

    def test_each_event_does_its_one_thing_once_and_is_counted_and_audited(self):
        self.r.allow("shop", self.rule, "owner", T)
        for n in range(5): self.sale(n)
        for _ in range(3): self.tick()
        self.assertEqual([b["customer"] for _, b in self.made], [f"s{n}" for n in range(5)]); self.assertEqual(self.d.usage("dev", "2027-01")["days"], {"2027-01-15": 5})
        self.assertEqual(len(self.p.c.store.of("shop", "api.access")), 5); self.assertEqual([x["state"] for x in self.r.seen_by("shop")], ["done"] * 5)
        for f in self.p.flow.on_tick: f("daily", ["shop"], T + DAY)
        ran = [x for x in self.p.flow.history("shop") if x["automation"] == "app-automations"]; self.assertEqual([x["did"]["automations"] for x in ran], [[{"app": "Biller", "automation_name": "Bill each sale", "do": INV, "done": 5, "failed": 0}]])   # one line a day, never what was in it

    def test_a_permission_taken_back_a_no_or_the_owner_s_switch_stop_it_at_once(self):
        with self.assertRaises(D.ApiError): self.r.allow("nobody", self.rule, "owner", T)
        self.r.allow("shop", self.rule, "owner", T); self.sale(1); self.d.follow("shop", T); self.d.take_back("shop", self.app, [INV]); self.r.run(T); self.assertEqual(self.states(), [("failed", "no_consent")])
        self.d.allow("shop", self.app, [INV], "owner", now=T); self.sale(2); self.d.follow("shop", T); self.r.take_back("shop", self.rule, T); self.r.run(T)
        self.r.allow("shop", self.rule, "owner", T); self.p.flow.set_off("shop", "app-automations"); self.sale(3); self.tick(); self.assertEqual(self.states(), [("failed", "no_consent")] * 3); self.assertEqual(self.made, [])
        self.p.flow.set_off("shop", "app-automations", False); self.sale(4); self.d.set_app(self.app, "dev", False, T); self.tick(); self.assertEqual(self.made, [])

    def test_a_passing_failure_waits_and_a_lasting_one_does_not(self):
        self.r.allow("shop", self.rule, "owner", T); self.broken = RuntimeError("inside"); self.sale(1); self.tick(); self.assertEqual(self.states(), [("waiting", "our_side")])
        self.assertEqual(self.r.run(T + 59), 0); self.broken = None; self.assertEqual(self.r.run(T + 60), 1); self.assertEqual(len(self.made), 1)
        self.broken = RuntimeError("inside"); self.sale(2); self.tick(T + 100)
        for t in (160, 760, 4360): self.r.run(T + t)                                       # 100 + 60, + 600, + 3,600: four tries, then it says it failed
        self.assertEqual(self.states()[1], ("failed", "our_side")); self.broken = ValueError("no such sale"); self.sale(3); self.tick(T + 5000); self.assertEqual(self.states()[2], ("failed", "refused"))

    def test_a_day_has_a_most(self):
        self.r.allow("shop", self.rule, "owner", T);
        for n in range(203): self.sale(n)
        for i in (0, 60, 120): self.tick(T + i)                                               # 100 a second on this plan: the rest wait a minute
        s = self.states(); self.assertEqual((s.count(("failed", "rule_day")), len(self.made)), (3, 200)); self.sale(300); self.tick(T + DAY); self.assertEqual(len(self.made), 201)

    def test_what_may_never_be_made(self):
        for change, why in (({"do": PAY}, "rule_never"), ({"when": "InvoiceIssued"}, "events"), ({"how": "change"}, "rule_same"), ({"fields": {"a": "{phone}"}}, "rule_fields"), ({"name": ""}, "rule_name")):
            with self.assertRaisesRegex(ValueError, why): self.r.make(self.app, "dev", self.key, {**BILL, **change}, T)
        for x in U.R["never"]: self.assertTrue(D.known_scope(x) and D.is_write(x), x)
        self.d.set_role(self.app, "dev", "eye", "viewer", now=T)
        with self.assertRaises(PermissionError): self.r.make(self.app, "eye", self.key, BILL, T)
        test = self.d.new_key(self.app, "dev", "test", now=T)["key_id"]
        with self.assertRaisesRegex(ValueError, "rule_place"): self.r.make(self.app, "dev", test, BILL, T)

    def test_a_circle_is_found_through_other_automations(self):
        key = self.d.new_key(self.app, "dev", "test", now=T, place=self.d.places.make(self.app, "dev", "P", "empty", now=T))["key_id"]
        same = {"name": "Again", "when": "ProductUpdated", "do": CATW, "how": "change", "fields": {"tracks_stock": True}}
        with self.assertRaisesRegex(ValueError, "rule_loop"): self.r.make(self.app, "dev", key, same, T)
        self.r.make(self.app, "dev", key, {**same, "when": "ProductCreated"}, T)
        with self.assertRaisesRegex(ValueError, "rule_loop"): self.r.make(self.app, "dev", key, {**same, "when": "ProductUpdated", "how": "make", "fields": {"name": "x", "price_minor": 1}}, T)      # makes a product, whose change starts it again

    def test_in_a_practice_place_it_needs_nobody_s_yes_and_touches_nothing_real(self):
        a, b = (self.d.places.make(self.app, "dev", n, "empty", now=T) for n in "AB"); key = self.d.new_key(self.app, "dev", "test", now=T, place=a)["key_id"]; rule = self.r.make(self.app, "dev", key, BILL, T)
        for x in (a, b): self.d.places.happen(x, "dev", "pos.sales", {"total_minor": 500}, now=T)
        self.assertEqual(self.r.run(T), 1); self.assertEqual([x["records"] for x in self.d.places.of(self.app, "dev")], [2, 1]); self.assertEqual(self.made, [])
        self.assertEqual(self.r.runs(rule, "dev")[0]["made"], "sample-2"); self.assertEqual([x["rule"] for x in self.r.offered("shop")], [self.rule])
        self.r.set_state(rule, "dev", "removed", T); self.d.places.happen(a, "dev", "pos.sales", {"total_minor": 500}, now=T); self.assertEqual(self.r.run(T), 0)


if __name__ == "__main__": unittest.main()
