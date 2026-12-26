"""LynkSaver on a client's subscriptions in LynkInv (SAVER everywhere, area lynkinv.contracts). Every figure is worked by hand beside it."""
import os, unittest
from unittest import mock

from core import saver_areas, saver_tool as R

T0, D, AREA = 1_800_000_000, 86400, "lynkinv.contracts"


class Subs(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.p.business.create("m1", "Shop", "shop", "XX", "USD", now=T0); self.p.shared.set_role("m1", "ana", "manager", "boss"); self.iv, self.s, self.t = self.p.invoicing, self.p.saver_tool, T0; self.iv.now = lambda: self.t
        self.p.billing.set_plan("m1", "lynkinv", "pro"); q = mock.patch.dict(saver_areas.REGISTER["law_checked"], {self.p.c.profile("m1")["country"]: [AREA]}); q.start(); self.addCleanup(q.stop)
        self.a, self.b, self.c = (self.iv.subscribe("m1", "fab", n, text=t) for n, t in ((10000, "Care"), (6000, "Backup"), (4000, "Desk")))

    def on(self):
        self.assertEqual(self.s.keep("m1", "ana", R.start(AREA, "r1", "Two or more"), T0), []); self.s.effect("m1", "ana", "r1", [])          # 2 = 5%, 3 = 10%
        self.assertEqual(self.s.switch_on("m1", "ana", "r1", 50, self.s.day("m1", T0), T0), "")                                                # Pro, regular payments: 0.5%
    def nets(self, ids): return [self.iv.inv[i]["net_minor"] for i in ids]
    def pay(self, i, method="cash"): self.iv.record_payment("m1", i, method, self.iv.outstanding(i), provider_confirmed=True)

    def test_without_a_rule_each_costs_its_own_price_once_a_period(self):
        self.assertEqual(self.nets(self.iv.run_subscriptions("m1")), [10000, 6000, 4000]); self.assertEqual(self.iv.run_subscriptions("m1"), [])
        self.t += 60 * D; self.assertEqual(len(self.iv.run_subscriptions("m1")), 6)

    def test_three_together_then_one_ends(self):
        """10% off three: 90.00, 54.00, 36.00. The dearest ends: two at 5% are 57.00 and 38.00."""
        self.on(); ids = self.iv.run_subscriptions("m1"); self.assertEqual(self.nets(ids), [9000, 5400, 3600]); l = self.iv.inv[ids[0]]["lines"][0]; self.assertEqual((l["unit_minor"], l["discount_minor"], l["saver"]), (10000, 1000, {"count": 3, "percent": 10}))
        self.iv.change_subscription("m1", self.a, "cancel"); self.t += 30 * D; self.assertEqual(self.nets(self.iv.run_subscriptions("m1")), [5700, 3800])
        self.iv.change_subscription("m1", self.b, "pause"); self.t += 30 * D; self.assertEqual(self.nets(self.iv.run_subscriptions("m1")), [4000])

    def test_another_client_never_counts(self):
        self.on(); self.iv.subscribe("m1", "other", 5000, text="Care"); self.assertEqual(self.nets(self.iv.run_subscriptions("m1")), [9000, 5400, 3600, 5000])

    def test_the_share_counts_when_it_is_paid_and_its_parts_add_up(self):
        """After the free days: 0.5% of 90.00 (180.00 less the dearest at 90.00) = 0.45, in parts of 0.22, 0.14 and 0.09."""
        self.on(); self.t += 60 * D; ids = self.iv.run_subscriptions("m1")[-3:]; said = lambda: [e["payload"] for e in self.p.c.store.of("m1", "SaverGiven")]; ids = [i for i in ids]
        last = [i for i, v in self.iv.inv.items() if v.get("saver") and v["saver"]["share"]]; self.assertEqual(said(), []); by = {self.iv.inv[i]["net_minor"]: self.iv.inv[i]["saver"]["share"] for i in last}
        self.assertEqual(by, {9000: 22, 5400: 14, 3600: 9}); three = last[-3:] if len(last) > 3 else last
        self.pay(three[0]); self.pay(three[1], "mobile_money"); self.assertEqual([x["taken_by"] for x in said()], ["bill", "partner"]); m = self.s.month("m1", self.s.day("m1", self.t)[:7])
        self.assertEqual((m["bill"] + m["partner"]), sum(self.iv.inv[i]["saver"]["share"] for i in three[:2])); self.assertNotIn("fab", str(said()))


if __name__ == "__main__": unittest.main()
