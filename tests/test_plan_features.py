"""What each plan gives (build section 5 step 2): the plan cards and Compare every feature on the website show billing FEATURES
for every tier, in billing's order, each feature by its own words in web/plans. A product's details appear only once every one of
its features and word values has words; the products covered so far are listed here so a covered product never falls back."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
from services import billing  # noqa: E402
import build_data  # noqa: E402

COVERED = ("lynkpos", "lynkstock", "lynkrewards", "lynkgrow", "lynkbooking", "lynkessential", "lynkbet",   # Sell
           "lynkvcard", "lynkexchange", "lynkchat", "lynkattend", "lynkqueue", "lynkhr", "lynkdev",   # Cards and Exchange, People, Build (v0.136.0)
           "lynkacc", "lynkinv", "lynkcrm", "lynkstat", "lynkops", "lynkproperty", "lynkfiles",   # Run the Office and the rest (v0.138.4)
           "lynkassist", "lynkmotion_land", "lynkmotion_sea", "lynkmotion_air", "lynktrace", "lynkguard", "lynksentry", "lynkcctv", "lynkgate",
           "lynksurvey", "lynkvote", "lynkproject", "lynkschool", "lynkacademy", "lynkjobs", "lynkcheck", "lynkmap", "lynksupport", "lynkmedix_care", "lynkmedix_cover", "lynkmedix_supply")   # every product with features (v0.138.8)


class PlanFeatures(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT, "web", "plans", "strings.en.json"), encoding="utf-8") as f:
            self.words = json.load(f)

    def test_covered_products_have_every_word(self):
        for fam in COVERED:
            self.assertIsNotNone(build_data.plan_features(fam), f"{fam}: a feature or word value has no words in web/plans")

    def test_every_product_is_covered(self):
        """Every product with features shows what each plan gives (v0.138.8); the internal payment engines have no page."""
        products = {f for f in billing.FAMILIES if f in billing.FEATURES}
        self.assertEqual(products - set(COVERED), set())

    def test_same_as_billing_in_billing_order(self):
        for fam in billing.FEATURES:
            got = build_data.plan_features(fam)
            if got is None:
                continue
            self.assertEqual(len(got), len(billing.FEATURES[fam]))
            for row, d in zip(got, billing.FEATURES[fam]):
                self.assertEqual([k for k, _ in row], list(d), fam)
                self.assertEqual([v for _, v in row], [list(v) if isinstance(v, tuple) else v for v in d.values()], fam)

    def test_every_tier_resolves_like_entitlement(self):
        for fam in COVERED:
            acc = {}
            for i, row in enumerate(build_data.plan_features(fam)):
                acc.update({k: tuple(v) if isinstance(v, list) else v for k, v in row})
                want = {}
                for d in billing.FEATURES[fam][: i + 1]:
                    want.update(d)
                self.assertEqual(acc, want, f"{fam} tier {i}")

    def test_no_word_is_left_unused(self):
        keys = {k for d in (x for f in billing.FEATURES.values() for x in f) for k in d}
        vals = {x for d in (x for f in billing.FEATURES.values() for x in f) for v in d.values() for x in (v if isinstance(v, tuple) else [v]) if isinstance(x, str)}
        for k in self.words:
            if k.startswith("pf_no_"):
                self.assertIn(k[6:], keys, k)
            elif k.startswith("pf_"):
                self.assertIn(k[3:], keys, k)
            elif k.startswith("pv_"):
                self.assertIn(k[3:], vals, k)

    def test_website_data_carries_them(self):
        site = build_data.site()["site"]
        have = {p["family"] for p in site["products"] if "features" in p}
        self.assertTrue(set(COVERED) <= have, set(COVERED) - have)


if __name__ == "__main__":
    unittest.main()
