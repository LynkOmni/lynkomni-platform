import os, unittest
from core.money import to_minor
from services.billing import FAMILIES, ENGINES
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
        self.assertEqual(len(FAMILIES), 38); self.assertEqual(len(ENGINES), 3);   # PAYMENTS INTERNAL (2026-11-29): LynkMPay, LynkCart and LynkRecover became internal engines
        self.assertEqual(ENGINES["lynkmpay"][:2], ("LynkOmni Merchant Payments", "LynkMPay")); self.assertNotIn("lynkmpay", FAMILIES)
        self.assertNotIn("lynksuite", FAMILIES); self.assertNotIn("lynkops", FAMILIES)                      # SAVER (owner 2026-12-26): the two bundles are gone, LynkSaver takes their place
        self.assertEqual(FAMILIES["lynkdev"][2], ("free", "starter", "business", "enterprise"))
        for gone in ("lynksuite", "lynkops"):
            with self.assertRaises(ValueError): self.b.set_plan("a", gone, "plus")
        with self.assertRaises(ValueError): self.b.set_plan("a", "lynkdev", "plus")                        # developers use their own plan names
        self.b.set_plan("a", "lynkbooking", "max"); self.assertEqual(self.b.entitlement("a", "lynkbooking")["dedicated_concierge"], True)      # consumer families have Max too
        self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(7.99))

    def test_a_higher_tier_never_costs_less(self):
        for k, v in FAMILIES.items():
            self.assertEqual(v[3][0], 0, k)                                           # Free is always free
            self.assertEqual(list(v[3]), sorted(v[3]), k)                             # a higher tier never costs less

    def test_the_four_office_services_are_priced_by_lynksaver(self):
        self.b.set_plan("a", "lynkinv", "plus"); self.assertEqual(self.b.bill("a")["total_minor"], self.rwf(7))      # one service on its own
        for f in ("lynkacc", "lynkcrm", "lynkstat"): self.b.set_plan("a", f, "plus")
        bill = self.b.bill("a"); whole = self.rwf(6) + self.rwf(7) + self.rwf(6) + self.rwf(12)              # four plans: 20% off
        self.assertEqual((bill["saver"]["count"], bill["total_minor"]), (4, (whole * 80 + 50) // 100)); self.assertEqual(sum(l["amount_minor"] for l in bill["lines"]), bill["total_minor"])
        self.b.set_plan("a", "lynkpos", "pro")                                                              # the till makes five: 25% off all of them
        self.assertEqual(self.b.bill("a")["total_minor"], ((whole + self.rwf(35)) * 75 + 50) // 100)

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

    def test_free_plans_and_engines_are_never_on_the_bill(self):
        for f, t in (("lynkpos", "plus"), ("lynkvcard", "plus"), ("lynkassist", "pro"), ("lynkchat", "free")): self.b.set_plan("a", f, t)
        self.assertEqual(self.b.bill("a")["total_minor"], ((self.rwf(15) + self.rwf(4) + self.rwf(15)) * 85 + 50) // 100)     # three paid plans: 15% off
        with self.assertRaises(ValueError): self.b.set_plan("a", "lynkmpay", "plus")                         # an internal engine has no plan
        self.assertEqual(self.b.tier("a", "lynkmpay", "lynkpos"), "plus")                                  # engines follow the tier of the service using them
        self.assertEqual(self.b.tier("a", "lynkmpay"), "plus")                                             # assist is not a payment service
        self.b.set_plan("a", "lynkschool", "max")
        self.assertEqual(self.b.tier("a", "lynkcheckout", "lynkschool"), "max"); self.assertEqual(self.b.tier("a", "lynkcheckout", "lynkpos"), "plus")
        with self.assertRaises(ValueError): self.b.tier("a", "lynkcheckout", "lynkbet")                     # LynkBet takes no pay links

    def test_one_invoice_per_period_and_counted_once(self):
        self.b.set_plan("a", "lynkrewards", "plus"); self.b.set_plan("a", "lynkpos", "pro"); self.b.set_plan("b", "lynkacc", "free"); self.b.set_plan("c", "lynkpos", "plus")
        self.assertEqual(self.b.invoice("a", "2026-11")["status"], "invoiced"); self.assertEqual(self.b.invoice("a", "2026-11")["status"], "already_invoiced")
        self.b.invoice("c", "2026-11")
        streams = [e["payload"]["stream"] for e in self.p.c.store.of("_company", "revenue.earned")]
        self.assertEqual(sorted(streams), ["subscription:lynkpos", "subscription:lynkpos"])             # one revenue line per paid subscription
        self.assertEqual(self.b.counts(), {"lynkpos": {"pro": 1, "plus": 1}})            # a free plan and LynkRewards inside LynkPOS Pro are not counted
        self.assertEqual(self.p.control.funnel("2026-11-30T00:00:00Z")["paid"], 2)

    def test_entitlements_accumulate(self):
        self.assertEqual((self.b.entitlement("a", "lynkpos")["devices"], self.b.entitlement("a", "lynkpos")["ads"]), (1, True))
        self.b.set_plan("a", "lynkpos", "pro"); self.b.set_plan("a", "lynkchat", "pro"); e = self.b.entitlement("a", "lynkchat")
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
        for f in ("lynkpos", "lynkstat", "lynkstock", "lynkacc", "lynkinv", "lynkcrm"): self.b.set_plan("b", f, "plus")
        self.assertIsNone(a.select("b", "pos_idle")); self.assertIsNone(a.select("b", "dashboard_card")); self.assertIsNone(a.select("b", "reorder_promoted"))
        self.b.set_plan("c", "lynkpos", "free"); self.assertIsNotNone(a.select("c", "pos_idle"))             # LynkPOS Free still shows ads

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
