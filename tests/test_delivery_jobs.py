"""A delivery company's own system takes and moves LynkMarket deliveries (blueprint 104.6; services/delivery_jobs.py). Figures worked by hand beside them."""
import json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import delivery_jobs as J
from tests.test_api_routes import T, Base  # noqa: E402

NOW = int(T) - 100


class Jobs(Base):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); super().setUp(); p = self.p
        from services.deliverers import verify_in_sandbox
        self.shop = "01900000-0000-7000-8000-0000000000aa"; p.business.create(self.shop, "Mama's Kitchen", "shop", "XX", "USD", now=NOW)
        for d, k in (("co", "company"), ("other", "company")): verify_in_sandbox(p.deliverers, d, k, now=NOW)
        p.deliverers.sign_up("company_rider", "RW", "vault:r", True, company="co", did="r1", now=NOW); d = p.deliverers; rides = d.may_ride; d.may_ride = lambda c, r, t=None: (c, r) == ("co", "r1") or rides(c, r, t)
        p.delivery_jobs.link("m1", "co", "verifier"); p.delivery_jobs.link("m2", "other", "verifier_lead")
        self.k = p.market; self.k.set_shop(self.shop, show_offers=True, pays_up_to=500); self.rice = self.k.put(self.shop, "Rice", "pantry", 30000, on_hand_milli=9000, now=NOW)

    def buy(self, who="co", steps=("accepted", "ready")):
        o = self.k.order("ann", self.shop, [{"listing": self.rice, "qty_milli": 1000}], "delivery", "cash", 31500, f"k{who}{self.n}{len(self.k.orders)}", choice=who, offers=[{"id": who, "fee": 2000}], now=NOW)["order"]      # 300.00 + (20.00 - the shop's 5.00)
        for x in steps: self.k.shop_moves(self.shop, o, x, now=NOW)
        return o, self.k.orders[o]["code"]
    def go(self, i, to, **b): return self.ask("storefront:deliveries.write", "PATCH", f"/{i}", {"to": to, **b})
    def jobs(self, **k): return self.ok("storefront:deliveries.read", **k)["records"]

    def test_from_the_shops_yes_to_the_buyers_code(self):
        o, i = self.buy(steps=("accepted",)); [x] = self.jobs()
        self.assertEqual((x["id"], x["state"], x["ready"], x["shop"], x["items"], x["fee_minor"], x["share_minor"], x["cash_minor"]), (i, "offered", False, "Mama's Kitchen", 1, 2000, 200, 31500)); self.assertRegex(i, "^LOORD-")
        self.assertEqual(self.go(i, "taken", arrives_at=NOW + 10**6)[1]["state"], "taken"); s, r = self.go(i, "on_the_way", rider="r1"); self.assertEqual((s, r["error"]["message"]), (422, J.SAYS["not_ready"]))
        self.k.shop_moves(self.shop, o, "ready", now=NOW); self.assertEqual(self.go(i, "on_the_way", rider="r9")[1]["error"]["message"], J.SAYS["rider"]); self.assertEqual(self.k.orders[o]["step"], "ready")
        self.assertEqual(self.go(i, "on_the_way", rider="r1")[1]["rider"], "r1"); self.assertEqual(self.k.orders[o]["step"], "on_the_way"); self.assertEqual(self.go(i, "delivered", code="1")[1]["error"]["message"], J.SAYS["no_code"])
        c = self.k.hand_code("ann", o); bad = str((int(c) + 1) % 10**6).zfill(6); self.assertEqual(self.go(i, "delivered", code=bad)[1]["error"]["message"], J.SAYS["wrong"]); self.assertEqual(self.go(i, "delivered", code=c)[1]["state"], "delivered")
        self.assertEqual((self.k.orders[o]["step"], self.k.orders[o]["share"]), ("received", 200)); self.assertEqual(self.go(i, "failed", reason="other")[1]["error"]["message"], J.SAYS["step"])
        told = [e["payload"]["state"] for e in self.p.c.store.of("m1", "DeliveryJobMoved")]; self.assertEqual(told, ["offered", "taken", "on_the_way", "delivered"]); self.assertNotIn(c, json.dumps([e["payload"] for m in ("m1", self.shop) for e in self.p.c.store.since(m, 0)]))
        self.assertNotIn("ann", json.dumps(self.jobs()))

    def test_each_company_sees_only_its_own_and_an_unjoined_one_nothing(self):
        _, i = self.buy(); _, j = self.buy("other"); self.assertEqual([x["id"] for x in self.jobs()], [i]); s, _ = self.go(j, "taken"); self.assertEqual(s, 404)
        with self.assertRaises(PermissionError): self.p.delivery_jobs.link("m1", "co", "owner")
        with self.assertRaises(ValueError): self.p.delivery_jobs.link("m2", "co", "verifier")
        with self.assertRaises(ValueError): self.p.delivery_jobs.link("m1", "r1", "verifier")

    def test_turned_down_goes_back_to_the_shop_and_the_order_stays(self):
        o, i = self.buy(); self.assertEqual(self.go(i, "turned_down")[1]["error"]["message"], J.SAYS["reason"]); self.assertEqual(self.go(i, "turned_down", reason="no_rider")[1]["reason"], "no_rider")
        self.assertEqual([e["payload"]["reason"] for e in self.p.c.store.of(self.shop, "DeliveryTurnedDown")], ["no_rider"]); self.assertEqual(self.k.orders[o]["step"], "ready"); self.assertEqual(self.go(i, "taken")[0], 422)

    def test_not_handed_over_ends_the_order_with_the_companys_reason(self):
        o, i = self.buy(); self.go(i, "taken"); self.go(i, "on_the_way", rider="r1"); x = self.go(i, "failed", reason="buyer_away")[1]; self.assertEqual((x["state"], x["reason"]), ("failed", "buyer_away")); self.assertEqual((self.k.orders[o]["step"], self.k.orders[o]["why"], self.k.orders[o]["share"]), ("failed", "buyer_away", 0))
        self.assertEqual([e["payload"]["state"] for e in self.p.c.store.of("m1", "DeliveryJobMoved")], ["offered", "taken", "on_the_way", "failed"])

    def test_the_shop_ends_it_and_an_ended_check_holds_it(self):
        o, i = self.buy(); self.k.shop_moves(self.shop, o, "failed", "damaged", now=NOW); self.assertEqual(self.jobs()[0]["state"], "ended")
        o, i = self.buy(); self.p.deliverers.remove("co", "v1", "verifier", "licence ended", now=NOW); self.assertEqual(self.go(i, "taken")[1]["error"]["message"], J.SAYS["checks"])
        self.p.delivery_jobs.tick(now=NOW + 91 * 86400 + 10**9); self.assertEqual([x["state"] for x in self.jobs()], ["offered"], "an open job never disappears")

    def test_the_register(self): self.assertEqual(J.problems(), [])


if __name__ == "__main__": unittest.main()
