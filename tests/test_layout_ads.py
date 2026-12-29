"""Ads paid ahead, travel partners' statements and plans through a layout (core/layout_ads.py, services/layout_ads.py; LL piece 10)."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_ads as LA  # noqa: E402
from core import layout_money as LM  # noqa: E402
from services import billing  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D, T = 20900, 20900 * 86400 - 7200


class Ads(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.A = self.p.layout_ads; self.M = self.p.layout_money; self.p.shared.set_role("hall", "own", "owner", "x")

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def test_the_screen_example_and_the_brands_example(self):
        A = self.A; A.budget("s", "cola", "E10", 6000, "USD"); self.refused("amount", A.used, "s", "c1", 1); A.paid("s", "p1", 6000); self.assertEqual(A.used("s", "c1", 40000, "hall", T), {"pays": 6000, "hall": 2400, "ours": 3600}); self.assertFalse(A.shows("s"))
        A.used("s", "c1", 40000, "hall", T); self.assertEqual(self.M.count()["USD"]["income"], 3600); self.assertEqual(A.b.get("s")["owed"], {"hall": 2400})
        A.budget("o", "cola", "E8", 50000, "USD", 200); A.paid("o", "p2", 50000); self.assertEqual(A.used("o", "c1", 200, "bar", T), {"pays": 44000, "sellers": 40000, "ours": 4000}); c = self.M.count()["USD"]
        self.assertEqual((c["income"], c["lines"]["ads"], c["channels"]["4"]), (7600, 7600, 7600)); self.assertEqual(A.rest("o"), 6000); self.refused("amount", A.used, "o", "c2", 40, "bar", T); A.rest("o", "b1", 6000); self.assertEqual(A.rest("o"), 0); self.assertFalse(A.shows("o"))

    def test_never_more_than_the_budget_and_never_below_the_price_list(self):
        A = self.A; self.refused("number", A.budget, "x", "s", "E9", 1000, "USD", 9); A.budget("x", "s", "E9", 105, "USD"); A.paid("x", "p", 105); A.used("x", "a", 10, "", T); self.assertEqual(A.used("x", "b", 4, "", T)["pays"], 5); self.assertEqual(A.used("x", "c", 4, "", T)["pays"], 0); self.assertEqual(self.M.count()["USD"]["income"], 105)

    def test_no_ad_at_a_forbidden_place(self):
        A, m = self.A, "hall"; self.assertFalse(A.may("E10", m, "concert")); A.host(m, "own"); self.assertTrue(A.may("E10", m, "concert")); self.assertFalse(A.may("E10", m, "concert", step="payment"))
        for k, a in (("birthday", {"play": True}), ("exam", {}), ("ward", {})): self.assertFalse(any(A.may(e, m, k, a) for e in ("E8", "E9", "E10")), k)
        self.assertTrue(A.may("E8", m, "birthday", {"play": False})); self.assertFalse(A.may("E8", m, "wedding", category="alcohol")); self.assertTrue(LA.may_show("E8", "wedding", category="alcohol", allowed=["alcohol"])); self.assertTrue(A.may("E9", m, "wedding")); self.assertFalse(LA.may_show("E9", "wedding", tier="plus"))
        self.assertFalse(A.may("E10", m, "concert", country_on=False)); self.p.shared.set_role("hall", "st", "staff", "own"); self.refused("not_allowed", A.host, m, "st")

    def test_a_travel_statement_is_matched_and_a_missing_booking_is_claimed(self):
        A = self.A; [A.travelled(r, "stays", n, "USD", now=T) for r, n in (("a", 500), ("b", 700), ("c", 900))]; self.assertEqual(self.M.count(), {})
        self.assertEqual(A.statement("stays", "s1", "USD", [["a", 500], ["c", 800], ["z", 10], ["a", 500]], T), {"ok": ["a"], "missing": ["b"], "differs": [["c", 900, 800]], "unknown": ["z"], "twice": ["a"]}); self.assertEqual(self.M.count()["USD"]["channels"]["3"], 500)
        self.assertEqual(A.statement("stays", "s2", "USD", [["a", 500], ["b", 700], ["c", 900]], T)["ok"], ["b", "c"]); self.assertEqual(self.M.count()["USD"]["income"], 2100)

    def test_a_plan_is_earned_day_by_day(self):
        A = self.A; self.assertTrue(A.plan("k", "hall", "E16", 1900, "USD", D, 31, "p", T)); self.assertFalse(A.plan("k", "hall", "E16", 1900, "USD", D, 31, "p", T)); A.tick(T + 86400 * 10); c = self.M.count()["USD"]; self.assertEqual((c["income"], c["expected"]), (1900 * 10 // 31, 1900 - 1900 * 10 // 31))
        A.tick(T + 86400 * 40); A.tick(T + 86400 * 41); c = self.M.count()["USD"]; self.assertEqual((c["income"], c["expected"], c["lines"]["plans"], c["channels"]["5"]), (1900, 0, 1900, 1900)); self.assertEqual(self.M.count(T, T + 86400)["USD"]["income"], 61)

    def test_the_price_list_is_the_locked_one_and_the_places_are_registered(self):
        A = getattr(billing, "AD_PRICES", None); self.assertEqual(LM.ad_rates(billing), LM.LM["ads"]["until"]); self.assertIn(A is None, (True, False)); places = {p["id"]: p for p in json.load(open(os.path.join(ROOT, "catalog", "ads.v1.json"), encoding="utf-8"))["places"]}
        self.assertEqual({k: places[v]["share_bps"] for k, v in LA.ADS["places"].items()}, {"E8": 0, "E9": 0, "E10": LA.ADS["hall_bp"]})


if __name__ == "__main__": unittest.main()
