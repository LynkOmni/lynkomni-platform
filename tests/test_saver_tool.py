"""LynkSaver for a business's own customers in the cloud, and in LynkCart's basket (SAVER everywhere, parts 4, 7, 8, 10 and 11). Every expected
figure is worked by hand beside it."""
import json
import unittest
from unittest import mock

from core import cart as K, saver_areas, saver_tool as R
from tests import test_cart
from tests.test_cart import T0

D, AREA = 86400, "lynkcheckout.basket"


def rule(**x): return {**R.start(AREA, "r1", "Take three"), "steps": [[2, 500], [3, 1000]], **x}


class Shop(test_cart.InTheCloud):
    def setUp(self):
        super().setUp(); p = mock.patch.dict(saver_areas.REGISTER["law_checked"], {self.p.c.profile(self.m)["country"]: [AREA]}); p.start(); self.addCleanup(p.stop)
        self.s = self.p.saver_tool; self.p.shared.set_role(self.m, "ana", "manager", "boss"); self.p.shared.set_role(self.m, "cy", "staff", "boss")

    def on(self, now=T0, **x):
        r = rule(**x); self.assertEqual(self.s.keep(self.m, "ana", r, now), []); self.s.effect(self.m, "ana", "r1", [self.three()])
        self.assertEqual(self.s.switch_on(self.m, "ana", "r1", R.full_rate(AREA, self.s.tier(self.m, AREA)), self.s.day(self.m, now), now), "")

    def three(self): return [{"id": x, "price": 2000, "cost": 1000} for x in "abc"]
    def link(self, ids="abc", **more):
        got = self.c.make(self.m, "boss", [{"ref": x, "price": 2000, "qty": 1000, **more} for x in ids], now=T0); return got["code"]
    def said(self, t): return [e["payload"] for e in self.p.c.store.of(self.m, t)]

    def test_two_discounts_take_turns_by_day(self):
        pro = mock.patch.object(self.s, "tier", return_value="pro"); pro.start(); self.addCleanup(pro.stop); s, m = self.s, self.m; self.on(); r2 = {**rule(), "id": "r2", "steps": [[2, 2000]]}; self.assertEqual(s.keep(m, "ana", r2, T0), []); s.effect(m, "ana", "r2", [self.three()]); s.switch_on(m, "ana", "r2", R.full_rate(AREA, s.tier(m, AREA)), "2027-03-01", T0)
        with mock.patch.object(s, "tier", return_value="plus"): self.assertEqual(s.compare(m, "ana", "r1", "r2", 14, "2027-03-01"), "plan_trials")
        self.assertEqual([s.compare(m, w, "r1", b, d, "2027-03-01") for w, b, d in (("cy", "r2", 14), ("ana", "r1", 14), ("ana", "r2", 15), ("ana", "r2", 14), ("ana", "r2", 14))], ["not_allowed", "two_on", "not_whole", "", "running"])
        self.assertEqual([R.turn(s.trials[m], d) for d in ("2027-02-28", "2027-03-01", "2027-03-02", "2027-03-14", "2027-03-15")], ["", "a", "b", "b", ""])
        self.assertEqual([s.quote(m, AREA, self.three(), d)["rule"] for d in ("2027-03-01", "2027-03-02")], ["r1", "r2"]); self.assertFalse(s.end_compare(m, "cy")); self.assertTrue(s.end_compare(m, "ana")); self.assertEqual(s.trials, {})

    def test_nothing_starts_by_itself(self):
        s, r = self.s, rule(); self.assertEqual(s.keep(self.m, "cy", r), ["not_allowed"]); self.assertEqual(s.keep(self.m, "ana", r), []); full = R.full_rate(AREA, s.tier(self.m, AREA))
        self.assertEqual(self.c.view(self.link(), T0)["total"], 6000); self.assertEqual(s.switch_on(self.m, "ana", "r1", full, "2027-01-01"), "see_effect"); x = s.effect(self.m, "ana", "r1", [self.three()])
        self.assertEqual((x["given"], x["profit_before"], x["profit_after"]), (600, 3000, 3000 - 600 - 3600 * full // 10000))          # 60.00 at 10% off = 54.00; the share is on 36.00
        self.assertEqual(s.switch_on(self.m, "ana", "r1", 0, "2027-01-01"), "see_cut"); self.assertEqual(s.switch_on(self.m, "cy", "r1", full, "2027-01-01"), "not_allowed"); self.assertEqual(s.switch_on(self.m, "ana", "r1", full, "2027-01-01"), "")
        s.keep(self.m, "ana", rule(steps=[[2, 800]])); self.assertFalse(s.rules[self.m]["r1"]["on"])                                    # a changed rule waits for a new yes

    def test_a_country_the_lawyer_has_not_checked_stays_off(self):
        self.on(); self.assertEqual(self.c.view(self.link(), T0)["total"], 5400)
        with mock.patch.dict(saver_areas.REGISTER["law_checked"], clear=True):
            self.assertEqual(self.c.view(self.link(), T0)["total"], 6000); self.s.keep(self.m, "ana", {**rule(), "id": "r1", "steps": [[2, 700]]}); self.s.effect(self.m, "ana", "r1", []); self.assertEqual(self.s.switch_on(self.m, "ana", "r1", R.full_rate(AREA, "free"), "2027-01-01"), "law")

    def test_the_basket_pays_the_price_shown_and_the_share_is_taken_once(self):
        """Three at 20.00: 54.00. After the 30 free days on Free, 2% of the 36.00 beyond the dearest = 0.72."""
        self.on(); code = self.link(); v = self.c.view(code, T0); self.assertEqual((v["total"], v["discount"], v["saver"]["count"], v["saver"]["percent"]), (5400, 600, 3, 10))
        self.assertEqual([l["discount"] for l in v["lines"]], [200] * 3); self.assertEqual(self.c.pay(code, 6000, "mpesa", now=T0)["refused"], "price_changed")
        r = self.c.pay(code, 5400, "mpesa", now=T0); self.assertEqual(self.said("SaverGiven"), []); self.co.provider_answer(r["payment"], True, now=T0); g = self.said("SaverGiven")
        self.assertEqual([(x["saved"], x["share"], x["count"], x["taken_by"]) for x in g], [(600, 0, 3, "partner")])                      # inside the 30 free days
        t = T0 + 40 * D; late = self.c.make(self.m, "boss", [{"ref": x, "price": 2000, "qty": 1000} for x in "abc"], now=t)["code"]; tier = self.s.tier(self.m, AREA); r = self.c.pay(late, 5400, "mpesa", now=t); self.co.provider_answer(r["payment"], True, now=t)
        self.assertEqual(self.said("SaverGiven")[1]["share"], 3600 * R.full_rate(AREA, tier) // 10000); self.assertNotIn("abc", json.dumps(self.said("SaverGiven")))

    def test_the_bigger_discount_counts_and_never_both(self):
        self.on(); code = self.link(); self.c.set_code(self.m, "FIVE5", off_bp=500); self.c.set_code(self.m, "TWENTY", off_bp=2000)
        v = self.c.use_code(code, "FIVE5", "b1", T0); self.assertEqual((v["total"], v["code_on"], v["code_smaller"]), (5400, False, True))      # 5% is less than 10%
        r = self.c.pay(code, 5400, "mpesa", buyer="b1", now=T0); self.co.provider_answer(r["payment"], True, now=T0); self.assertEqual({x["text"]: x["uses"] for x in self.c.codes(self.m)}, {"FIVE5": 0, "TWENTY": 0})          # a code that was beaten is not used up
        code = self.link(); v = self.c.use_code(code, "TWENTY", "b1", T0); self.assertEqual((v["total"], v["code_on"], v["by_saver"]), (4800, True, False))          # 20% of 60.00
        r = self.c.pay(code, 4800, "mpesa", buyer="b1", now=T0); self.co.provider_answer(r["payment"], True, now=T0); self.assertEqual(len(self.said("SaverGiven")), 1)

    def test_never_below_cost_never_medicine_and_tax_follows_the_price(self):
        self.on(); code = self.link(cost=1950); v = self.c.view(code, T0); tier = self.s.tier(self.m, AREA); self.assertGreaterEqual(v["total"] - 3 * v["total"] * R.full_rate(AREA, tier) // 30000, 5850)
        got = self.c.make(self.m, "boss", [{"ref": "a", "price": 2000, "qty": 1000, "goods": "medicines"}, {"ref": "b", "price": 2000, "qty": 1000}], now=T0)["code"]; self.assertEqual(self.c.view(got, T0)["total"], 4000)
        v = self.c.view(self.link(tax_bp=1600), T0); self.assertEqual((v["tax"], v["total"]), (864, 6264))                                    # 16% of 18.00 = 2.88 on each line, 8.64; 54.00 + 8.64

    def test_what_comes_back_and_the_month(self):
        """54.00 was paid; one comes back, two at 5% off are 38.00: 16.00 back. In cash the share joins the bill: 2% of 36.00 = 0.72, then of 19.00 = 0.38."""
        self.on(); s, day = self.s, self.s.day(self.m, T0 + 40 * D); q = s.quote(self.m, AREA, self.three(), day); x = s.sold(self.m, "s1", AREA, self.three(), q, day, True); self.assertIs(s.sold(self.m, "s1", AREA, [], None, day, True), x)
        f = R.full_rate(AREA, s.tier(self.m, AREA)); self.assertEqual((x["pay"], x["cut"]), (5400, 3600 * f // 10000)); self.assertEqual(s.month(self.m, day[:7])["bill"], x["cut"]); was = x["cut"]
        b = s.give_back(self.m, "s1", self.three()[:2]); self.assertEqual((b["refund"], b["pay"], b["share_back"]), (1600, 3800, was - 1900 * f // 10000)); self.assertEqual(s.give_back(self.m, "s1", [])["refund"], 3800)
        self.assertEqual(s.month(self.m, day[:7]), {"sales": 1, "given": 0, "partner": 0, "bill": 0})
        with self.assertRaises(ValueError): s.give_back(self.m, "s1", self.three())


for _n in [n for n in dir(test_cart.InTheCloud) if n.startswith("test_")]: setattr(Shop, _n, None)                      # only LynkSaver, not the basket's own tests again


class Sum(unittest.TestCase):
    def test_a_discount_is_whole_and_never_above_its_line(self):
        L = [{"price": 1000, "qty": 1000}, {"price": 500, "qty": 1000}]
        self.assertEqual(K.summary(L, True, None, 0, 0, [100, 50])["total"], 1350); self.assertFalse(K.summary(L, True, {"off": 200}, 0, 0, [100, 50])["by_saver"])
        for bad in ([600, 501], [100], [1.5, 0]):
            with self.assertRaises(ValueError): K.summary(L, True, None, 0, 0, bad)


if __name__ == "__main__": unittest.main()
