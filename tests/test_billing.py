import os, unittest
from core.money import to_minor
from services.billing import FAMILIES, ENGINES, SUITE_MEMBERS, OPS_MEMBERS, bundle_price
from services.devplatform import RateLimited
from services.platform import Platform

def usd_rwf(usd): return Platform().c.fx.convert(to_minor(usd, "USD"), "USD", "RWF")   # RW price index is applied by the caller

class T(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None); self.p = Platform(); self.b = self.p.billing
        for a in ("a", "b", "c", "dev1"): self.p.register(a, "RW")
    def tearDown(self): os.environ.pop("LYNK_MODE", None)
    def rwf(self, usd): return self.p.c.fx.convert(to_minor(usd * .35, "USD"), "USD", "RWF")   # Rwanda price index 0.35

    def test_families_names_and_tiers(self):
        self.assertEqual(len(FAMILIES), 39); self.assertEqual(len(ENGINES), 3);   # PAYMENTS INTERNAL (2026-11-29): LynkMPay, LynkCart and LynkRecover became internal engines
        self.assertEqual(len(SUITE_MEMBERS), 9)   # 24 + the eight of section 4 part 1b + LynkAcademy (2026-11-19) + LynkBet (2026-11-24) + the LOCATION, CCTV and GATE UPDATES (2026-11-26: LynkMotion three ladders for one, LynkTrace, LynkSentry, LynkCCTV, LynkGate); self.assertEqual(OPS_MEMBERS, ["lynkacc", "lynkinv", "lynkcrm", "lynkstat"])
        self.assertEqual(ENGINES["lynkmpay"][:2], ("LynkOmni Merchant Payments", "LynkMPay")); self.assertNotIn("lynkmpay", FAMILIES)
        self.assertEqual(FAMILIES["lynksuite"][2:4], (("free", "plus", "pro", "max"), (0, 32, 81, 205)))
        self.assertEqual(FAMILIES["lynkdev"][2], ("free", "starter", "business", "enterprise"))
        self.assertNotIn("lynkmpay", SUITE_MEMBERS); self.assertNotIn("lynkassist", SUITE_MEMBERS)     # add-on families are never inside LynkSuite
        with self.assertRaises(ValueError): self.b.set_plan("a", "lynkdev", "plus")                        # developers use their own plan names
        self.b.set_plan("a", "lynkbooking", "max"); self.assertEqual(self.b.entitlement("a", "lynkbooking")["dedicated_concierge"], True)      # consumer families have Max too
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(7.99))

    def test_suite_stays_a_real_bundle_discount_and_tiers_never_get_cheaper(self):
        # A bundle must cost less than its parts (the point of a bundle) but not give them away. LynkSuite is compared with
        # its products bought with the LynkOps tier; LynkOps with its three services bought one by one.
        for i, tier in enumerate(("plus", "pro", "max"), start=1):
            for bundle in ("lynksuite", "lynkops"):
                parts, price = bundle_price(bundle, tier), FAMILIES[bundle][3][i]
                self.assertLess(price, parts, (bundle, tier)); self.assertGreaterEqual(price, parts * 0.59, (bundle, tier))   # LynkSuite kept at $29/$75/$195 when LynkStat joined (2026-11-08): about 37% below; OFFICE UPDATE (owner 2026-11-18) kept LynkOps at $49/$129 after the top-up: about 40% below its four services
        for k, v in FAMILIES.items():
            self.assertEqual(v[3][0], 0, k)                                           # Free is always free
            self.assertEqual(list(v[3]), sorted(v[3]), k)                             # a higher tier never costs less

    def test_lynkops_replaces_its_four_services_and_suite_replaces_lynkops(self):
        self.assertEqual([bundle_price("lynkops", t) for t in ("plus", "pro", "max")], [31, 86, 225])
        self.assertEqual([bundle_price("lynksuite", t) for t in ("plus", "pro", "max")], [50, 127, 325])
        self.b.set_plan("a", "lynkinv", "plus"); self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(7))      # one service on its own
        self.b.set_plan("a", "lynkops", "plus"); self.b.set_plan("a", "lynkacc", "plus")
        bill = self.b.bill("a"); self.assertEqual([l["family"] for l in bill["lines"]], ["lynkops"]); self.assertEqual(set(bill["credited"]), {"lynkinv", "lynkacc"})
        self.assertEqual(self.b.effective("a")["lynkcrm"], {"tier": "plus", "source": "bundle"})
        self.b.set_plan("a", "lynkacc", "pro")                                                              # one service above the tier: only its difference
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(21) + self.rwf(19 - 6))
        self.b.set_plan("a", "lynksuite", "pro")                                                            # LynkSuite replaces LynkOps and its services
        bill = self.b.bill("a"); self.assertEqual([l["family"] for l in bill["lines"]], ["lynksuite"]); self.assertIn("lynkops", bill["credited"])
        self.assertEqual(self.b.tier("a", "lynkcrm"), "pro")

    def test_pos_pro_and_max_include_rewards_without_billing_twice(self):
        self.b.set_plan("a", "lynkpos", "pro"); self.b.set_plan("a", "lynkrewards", "plus")
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(35)); self.assertEqual(self.b.tier("a", "lynkrewards"), "plus")
        self.b.set_plan("a", "lynkrewards", "max")                                                          # above what POS includes: only the difference
        bill = self.b.bill("a"); self.assertEqual(bill["saver"]["count"], 2)       # two plans: LynkSaver, 10% off what is paid
        self.assertEqual(bill["total_minor"], ((self.rwf(35) + self.rwf(22) - self.rwf(3)) * 90 + 50) // 100)

    def test_each_school_tier_includes_the_same_academy_tier_without_billing_twice(self):
        """Blueprint 78.17: a LynkSchool tier includes the same LynkAcademy tier, at no extra price."""
        for t in ("plus", "pro", "max"):
            self.b.set_plan("a", "lynkschool", t)
            self.assertEqual(self.b.tier("a", "lynkacademy"), t)
        self.b.set_plan("a", "lynkschool", "pro"); self.b.set_plan("a", "lynkacademy", "pro")
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(55))                                    # Academy Pro comes with School Pro
        self.b.set_plan("a", "lynkacademy", "max")                                                          # above what the school includes: only the difference
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(55) + self.rwf(129 - 49))
        self.assertEqual(self.b.entitlement("a", "lynkacademy")["learners_included"], 1000)

    def test_every_partner_service_and_unlimited_sales_at_every_pos_tier(self):
        for t in ("free", "plus", "pro", "max"):
            self.b.set_plan("a", "lynkpos", t); e = self.b.entitlement("a", "lynkpos")
            self.assertTrue(e["agent_services"]); self.assertIsNone(e["sales_per_month"])

    def test_regional_price_and_single_product(self):
        self.b.set_plan("a", "lynkpos", "pro")
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(35))
        self.assertEqual(self.b.bill("b")["total_minor"], 0)                                                # Free costs nothing

    def test_suite_replaces_products_without_double_billing(self):
        self.b.set_plan("a", "lynksuite", "pro"); self.b.set_plan("a", "lynkpos", "pro"); self.b.set_plan("a", "lynkchat", "plus")
        bill = self.b.bill("a")
        self.assertEqual([l["family"] for l in bill["lines"]], ["lynksuite"]); self.assertEqual(bill["total_minor"], self.rwf(81))
        self.assertEqual(set(bill["credited"]), {"lynkpos", "lynkchat"})
        self.assertEqual(self.b.effective("a")["lynkchat"], {"tier": "pro", "source": "bundle"})              # the higher tier wins, tiers never stack
        self.b.set_plan("a", "lynkpos", "max")                                                              # above the Suite tier: only the difference
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(81) + self.rwf(89 - 35))

    def test_addons_are_separate_and_suite_free_costs_nothing(self):
        self.b.set_plan("a", "lynksuite", "plus"); self.b.set_plan("a", "lynkvcard", "plus"); self.b.set_plan("a", "lynkassist", "pro")
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(32) + self.rwf(4) + self.rwf(15))
        with self.assertRaises(ValueError): self.b.set_plan("a", "lynkmpay", "plus")                         # an internal engine has no plan
        self.assertEqual(self.b.tier("a", "lynkmpay", "lynkpos"), "plus")                                  # engines follow the tier of the service using them
        self.assertEqual(self.b.tier("a", "lynkmpay"), "plus")                                             # assist is not a payment service
        self.b.set_plan("a", "lynkschool", "max")
        self.assertEqual(self.b.tier("a", "lynkcheckout", "lynkschool"), "max"); self.assertEqual(self.b.tier("a", "lynkcheckout", "lynkpos"), "plus")
        with self.assertRaises(ValueError): self.b.tier("a", "lynkcheckout", "lynkbet")                     # LynkBet takes no pay links
        self.b.set_plan("b", "lynksuite", "free"); self.b.set_plan("b", "lynkpos", "pro")
        self.assertEqual(self.b.bill("b")["total_minor"], self.rwf(35))                                     # Suite Free replaces nothing
        self.assertEqual(self.b.tier("b", "lynkchat"), "free")

    def test_one_invoice_per_period_and_counted_once(self):
        self.b.set_plan("a", "lynksuite", "pro"); self.b.set_plan("a", "lynkpos", "pro"); self.b.set_plan("b", "lynksuite", "free"); self.b.set_plan("c", "lynkpos", "plus")
        self.assertEqual(self.b.invoice("a", "2026-11")["status"], "invoiced"); self.assertEqual(self.b.invoice("a", "2026-11")["status"], "already_invoiced")
        self.b.invoice("c", "2026-11")
        streams = [e["payload"]["stream"] for e in self.p.c.store.of("_company", "revenue.earned")]
        self.assertEqual(sorted(streams), ["subscription:lynkpos", "subscription:lynksuite"])             # one revenue line per paid subscription
        self.assertEqual(self.b.counts(), {"lynksuite": {"pro": 1}, "lynkpos": {"plus": 1}})            # Suite Free and credited POS are not counted
        self.assertEqual(self.p.control.funnel("2026-11-30T00:00:00Z")["paid"], 2)

    def test_entitlements_accumulate(self):
        self.assertEqual((self.b.entitlement("a", "lynkpos")["devices"], self.b.entitlement("a", "lynkpos")["ads"]), (1, True))
        self.b.set_plan("a", "lynksuite", "pro"); e = self.b.entitlement("a", "lynkchat")
        self.assertEqual((e["seats"], e["customer_messaging"], e["shared_inbox"], e["team_inbox"]), (5, True, True, True))
        self.assertEqual(self.b.entitlement("a", "lynkpos")["ads"], False); self.assertEqual(self.b.entitlement("a", "lynkpos")["devices"], 5)

    def test_ads_depend_on_each_products_tier(self):
        os.environ["LYNK_MODE"] = "sandbox"; a = self.p.ads
        cid = a.create_campaign("TelcoX", "telecom", {"en": "Bonus"}, ["RW"], "cpm", 1000, 100000, "RWF"); a.review(cid)
        self.assertIsNone(a.select("a", "receipt_footer"))                                                      # receipts wait for the merchant's yes (ADS UPDATE)
        a.set_hosting("a", "receipt_footer")
        self.assertIsNotNone(a.select("a", "receipt_footer")); self.assertIsNotNone(a.select("a", "dashboard_card"))
        self.b.set_plan("a", "lynkpos", "plus")
        self.assertIsNone(a.select("a", "receipt_footer")); self.assertIsNotNone(a.select("a", "dashboard_card"))    # only POS surfaces lose ads
        self.b.set_plan("b", "lynksuite", "plus")
        self.assertIsNone(a.select("b", "pos_idle")); self.assertIsNone(a.select("b", "dashboard_card")); self.assertIsNone(a.select("b", "reorder_promoted"))
        self.b.set_plan("c", "lynksuite", "free"); self.assertIsNotNone(a.select("c", "pos_idle"))             # LynkSuite Free still shows ads

    def test_developer_platform_consent_scopes_quota_and_audit(self):
        d = self.p.dev; app = d.create_app("dev1", "Ledger sync", ["sales.read"])
        with self.assertRaises(ValueError): d.create_app("dev1", "Bad", ["admin.all"])
        with self.assertRaises(PermissionError): d.authorize(app["api_key"], "a", "sales.read")               # the merchant has not approved
        d.grant("a", app["app_id"], "sales.read"); self.assertTrue(d.authorize(app["api_key"], "a", "sales.read")["ok"])
        with self.assertRaises(PermissionError): d.authorize(app["api_key"], "a", "stock.read")               # scope not declared
        with self.assertRaises(PermissionError): d.authorize("lk_wrong", "a", "sales.read")
        self.assertEqual(d.usage(app["app_id"]), 1); self.assertTrue(self.p.c.store.of("a", "api.access"))      # metered, and visible to the merchant
        self.assertNotIn(app["api_key"], str(self.p.c.store.of("_company", "dev.app.created")))                # only the hash is stored
        d.revoke("a", app["app_id"], "sales.read")
        with self.assertRaises(PermissionError): d.authorize(app["api_key"], "a", "sales.read")
        d.grant("a", app["app_id"], "sales.read"); self.b.set_plan("dev1", "lynkdev", "free")
        from services import billing; old = billing.FEATURES["lynkdev"][0]["api_calls_per_day"]; billing.FEATURES["lynkdev"][0]["api_calls_per_day"] = 2
        try:
            d.authorize(app["api_key"], "a", "sales.read")
            with self.assertRaises(RateLimited): d.authorize(app["api_key"], "a", "sales.read")
        finally: billing.FEATURES["lynkdev"][0]["api_calls_per_day"] = old

    def test_exchange_needs_terms_and_step_up(self):
        os.environ["LYNK_MODE"] = "sandbox"; s = self.p.services; q = s.exchange_quote("a", "USD", 145000)
        with self.assertRaises(PermissionError): s.buy("a", "currency_exchange", q, "mobile_money", "x1", stepup=self.p.identity.issue("a", verified=True))   # no terms yet
        s.accept_terms("a", "currency_exchange")
        with self.assertRaises(PermissionError): s.buy("a", "currency_exchange", q, "mobile_money", "x1")                                                 # no step-up
        with self.assertRaises(PermissionError): self.p.identity.issue("a", verified=False)
        self.assertTrue(s.buy("a", "currency_exchange", q, "mobile_money", "x1", stepup=self.p.identity.issue("a", verified=True))["ok"])
        self.p.register("k", "KE"); s.accept_terms("k", "insurance_payments")
        self.assertEqual([e["payload"]["country"] for e in self.p.c.store.of("k", "terms.accepted")], ["KE"])                                          # terms are per country

if __name__ == "__main__":
    unittest.main()
