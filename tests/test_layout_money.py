"""What a layout brings LynkOmni (core/layout_money.py, services/layout_money.py; LL piece 4): the wedding to the cent, the four states, and never twice."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_money as LM  # noqa: E402
from services import billing  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

T, D = 1_800_000_000, 86400
WEDDING = [("hall", "E2", 100000, 6000), ("chairs", "E1h", 60000, 3600), ("cake", "E1g", 15000, 1200), ("rooms", "E3s", 50000, 4000), ("rides", "E3r", 10000, 300)]
MORE = [("van", "E14", 8000, 800), ("crew", "E15", 30000, 2400)]


class Money(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.M = self.p.layout_money
        for m, *_ in WEDDING + MORE: self.p.shared.set_role(m, "own", "owner", "setup"); self.p.shared.set_role(m, "staff", "staff", "own")

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def sell(self, parts, cash=()):
        for m, e, n, share in parts:
            o = self.M.offer(f"w-{m}", m, e, n, "USD", "cash" if m in cash else "online", now=T); self.assertEqual((o["share"], o["gets"], o["mark"]), (share, n - share, "lynklayout")); self.M.yes(f"w-{m}", m, "own", share, T)
            if m in cash: self.M.cash(f"w-{m}", m, "own", T)
            else: self.M.paid(f"w-{m}", f"pay-{m}", n, T)

    def test_the_wedding_gives_151_and_with_delivery_and_workers_183(self):
        self.sell(WEDDING); c = self.M.count()["USD"]; self.assertEqual((c["expected"], c["income"]), (15100, 0))
        for m, *_ in WEDDING: self.M.done(f"w-{m}", T + 9 * D); self.M.done(f"w-{m}", T + 10 * D)
        c = self.M.count()["USD"]; self.assertEqual((c["expected"], c["income"], c["lines"]["booking"], c["lines"]["storefront"], c["channels"]["1"]), (0, 15100, 13900, 1200, 15100))
        self.sell(MORE); [self.M.done(f"w-{m}", T + 9 * D) for m, *_ in MORE]; c = self.M.count()["USD"]; self.assertEqual((c["income"], c["lines"]["storefront"], c["lines"]["delivery"]), (18300, 3600, 800))

    def test_cash_goes_to_the_other_channel_and_needs_receipt_and_hand_over(self):
        self.sell(WEDDING[:1] + WEDDING[2:]); self.M.offer("w-chairs", "chairs", "E1h", 60000, "USD", "cash", now=T); self.M.yes("w-chairs", "chairs", "own", 3600, T); self.M.done("w-chairs", T + D); self.assertEqual(self.M.state("w-chairs"), "waiting")
        self.refused("how", self.M.paid, "w-chairs", "p", 60000); self.refused("not_allowed", self.M.cash, "w-chairs", "chairs", "staff"); self.M.cash("w-chairs", "chairs", "own", T + D); self.assertEqual(self.M.state("w-chairs"), "earned")
        for m, *_ in WEDDING: self.M.done(f"w-{m}", T + D)
        c = self.M.count()["USD"]; self.assertEqual((c["channels"]["1"], c["channels"]["2"]), (11500, 3600))

    def test_a_cancelled_hall_leaves_91_and_nothing_counts_twice(self):
        self.sell(WEDDING); self.M.paid("w-hall", "pay-hall", 100000); self.refused("amount", self.M.paid, "w-hall", "other", 100000); self.M.given_back("w-hall", "back-1", 100000, T + D); self.M.given_back("w-hall", "back-1", 100000, T + D); self.assertEqual(self.M.state("w-hall"), "back")
        for m, *_ in WEDDING: self.M.done(f"w-{m}", T + 9 * D)
        c = self.M.count()["USD"]; self.assertEqual((c["income"], c["back"]), (9100, 6000)); self.refused("number", self.M.given_back, "w-hall", "back-2", 1)
        self.assertEqual(self.M.paid_out("out-1", [["w-chairs", 3600], ["w-cake", 1100], ["w-lost", 5]]), [["w-cake", "differs", 100], ["w-lost", "none"]]); self.assertEqual(self.M.paid_out("out-1", [["w-chairs", 3600]]), []); self.assertEqual(self.M.state("w-chairs"), "received"); self.assertEqual(self.M.count()["USD"]["received"], 4700)

    def test_the_seller_sees_it_first_and_agrees_to_exactly_that(self):
        a = self.M.offer("x", "hall", "E2", 100000, "USD", now=T); self.assertEqual(a, self.M.offer("x", "hall", "E2", 100000, "USD", now=T + 5)); self.refused("used", self.M.offer, "x", "hall", "E2", 90000, "USD")
        self.refused("changed", self.M.yes, "x", "hall", "own", 5999); self.refused("not_allowed", self.M.yes, "x", "hall", "staff", 6000); self.refused("none", self.M.yes, "x", "cake", "own", 6000); self.refused("none", self.M.paid, "x", "p", 100000)
        self.assertEqual(self.M.offer("own", "hall", "E2", 100000, "USD", source="returning")["share"], 0); self.refused("source", self.M.offer, "p", "hall", "E3s", 100, "USD", source="partner"); self.refused("rate", self.M.offer, "c", "hall", "E3p", 100, "USD"); self.refused("fixed", self.M.offer, "t", "hall", "E5e", 100, "ZZZ", tickets=1)
        self.p.billing.set_storefront_plan("cake", "max"); self.assertEqual(self.M.offer("big", "cake", "E1g", 1_000_000, "USD")["share"], 5000)

    def test_no_rate_is_typed_and_both_languages_agree(self):
        t = open(os.path.join(ROOT, "catalog", "layout-money.v1.json"), encoding="utf-8").read(); self.assertNotIn("bps", t); self.assertEqual(LM.rates(billing)["booking"], billing.BOOKING_COMMISSION)
        self.assertEqual({x["line"] for x in json.loads(t)["earnings"]}, set(LM.LM["lines"])); r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "layout_money_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__": unittest.main()
