"""Paid before it shows (LynkAds, money rule 3; build section 12). Worked by hand: a click on "Bread" costs 10 cents."""
import os, random, time, unittest

from core import ad_prepaid as AP
from services.platform import Platform
from tests.test_ad_sales import T0, plan

DAY = time.strftime("%Y-%m-%d", time.gmtime(T0))


class Rules(unittest.TestCase):
    def test_small_steps_and_the_rest_back(self):
        p = AP.Purse(); self.assertEqual(p.ask("k", 499), "least"); self.assertEqual(p.ask("k", 2_000), ""); self.assertEqual(p.step("a", 1_500, 0), 0)    # asked is not paid
        p.answer("k", True); self.assertEqual(p.answer("k", True), "nothing"); self.assertEqual(p.added, 2_000)
        self.assertEqual([p.step("a", 1_500, u) for u in (0, 399, 400, 900, 1_400)], [500, 500, 1_000, 1_500, 1_500]); self.assertEqual(p.free(), 500)     # the next step at 80% of this one
        self.assertEqual([p.step("b", 9_000, 0), p.step("b", 9_000, 450)], [500, 500]); p.done("a", 1_450); self.assertEqual(p.free(), 50); self.assertEqual(p.step("b", 9_000, 450), 550)
        self.assertEqual(p.back("r", 1), "free"); p.done("b", 460); self.assertEqual((p.free(), p.back("r", 90), p.free()), (90, "", 0)); p.back_answer("r", False); self.assertEqual(p.free(), 90)

    def test_the_fee_is_inside_what_is_held(self):
        self.assertEqual([AP.net(x, True) for x in (115, 1_150, 500)], [100, 1_000, 434])                 # 500 / 1.15 = 434.7
        for n in range(3_000): self.assertLessEqual(AP.gross(AP.net(n, True), True), n)


class Cloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.x = self.p.ad_sales
        for m in ("m1", "m2"): self.p.register(m, "RW")
        self.x.team("una", "acme"); self.x.team("nia", "staff"); self.n = 0
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def live(self, **kw):
        i = self.x.draft("una", plan(**{"day": 5_000, "total": 5_000, **kw})); self.assertEqual(self.x.send("una", i, T0), ""); self.assertEqual(self.x.look("nia", i, "approved", now=T0), ""); return i
    def clicks(self, i, n):
        for _ in range(n):
            self.n += 1; k = self.n; t = f"{DAY}T{8 + k // 3600:02d}:{k // 60 % 60:02d}:{k % 60:02d}Z"
            for ev, more in (("ad.impression", {"visible_pct": 100, "visible_ms": 1500}), ("ad.click", {})): self.p.c.store.append("m2", f"d{k}", ev, {"campaign_id": self.x.camp[i], "surface": "shop_search_sponsored", **more}, ts=t)
    def pay(self, key, cents, ok=True): self.assertEqual(self.x.add_money("una", key, cents), ""); self.x.money_answer("acme", key, ok)
    def shows(self, i): return self.x.serves(self.x.camp[i], T0 + 12 * 3600)

    def test_nothing_shows_before_the_partner_confirms(self):
        i = self.live(); self.assertFalse(self.shows(i)); self.x.add_money("una", "k", 1_000); self.assertFalse(self.shows(i)); self.x.money_answer("acme", "k", False); self.assertFalse(self.shows(i))
        self.pay("k2", 1_000); self.assertTrue(self.shows(i))

    def test_it_stops_when_the_money_is_used_and_goes_on_with_more(self):
        i = self.live(); self.pay("k", 1_000); self.clicks(i, 99); self.assertTrue(self.shows(i)); self.assertEqual(self.x.balance("acme")["left"], 10)
        self.clicks(i, 6); self.assertFalse(self.shows(i)); self.assertEqual((self.x.cents(i), self.x.balance("acme")["left"]), (1_000, 0))     # 105 clicks, 100 paid for: five were free
        self.pay("k2", 500); self.assertTrue(self.shows(i)); self.assertEqual(self.x.cents(i), 1_050)          # shown by a screen without internet, and covered now

    def test_two_adverts_never_cost_more_than_was_paid(self):
        a, b = self.live(), self.live(); self.pay("k", 1_500)
        for _ in range(12): self.clicks(a, 9); self.clicks(b, 9); self.assertLessEqual(self.x.cents(a) + self.x.cents(b), 1_500)
        self.assertEqual(self.x.balance("acme")["left"], 1_500 - self.x.cents(a) - self.x.cents(b))

    def test_the_invoice_is_paid_already_and_the_rest_goes_back(self):
        i = self.live(); self.pay("k", 2_000); self.clicks(i, 30); self.x.end("una", i); d = self.x.close_month("acme", "2026-12", T0 + 86400); self.assertEqual((d["total"], d["paid"] is not None), (300, True))
        self.assertEqual(self.x.balance("acme"), {"left": 1_700, "free": 1_700, "low": False, "owed": 0, "waiting": 0})
        self.assertEqual(self.x.money_back("una", "b", 1_701), "free"); self.assertEqual(self.x.money_back("una", "b", 1_700), ""); self.x.back_answer("acme", "b", True); self.assertEqual(self.x.balance("acme")["left"], 0)

    def test_a_managed_advert_pays_its_fee_ahead_too(self):
        i = self.x.draft("nia", plan(day=5_000, total=5_000, managed=True, advertiser="acme")); self.x.send("una", i, T0); self.x.look("nia" if self.x.desk.ads[i]["maker"] != "nia" else "ola", i, "approved", now=T0) if self.x.team("ola", "staff") is None else None
        self.pay("k", 575); self.clicks(i, 60); d = self.x.close_month("acme", "2026-12", T0 + 86400); self.assertEqual((d["lines"][0]["amount"], d["lines"][0]["fee"], d["total"]), (500, 75, 575))       # 60 clicks, 575 / 1.15 = 500 cents of them paid

    def test_a_sponsor_needs_the_whole_month(self):
        i = self.live(stream="sponsor", how="month", places=["category_sponsor"], price=20_000, day=0, total=20_000); self.pay("k", 19_999); self.assertFalse(self.shows(i)); self.pay("k2", 500); self.assertTrue(self.shows(i))

    def test_an_agreement_has_a_limit(self):
        self.assertEqual(self.x.agreement("una", "acme", 300), "role"); self.assertEqual(self.x.agreement("nia", "acme", 300), ""); i = self.live(); self.assertTrue(self.shows(i)); self.clicks(i, 29); self.assertTrue(self.shows(i)); self.clicks(i, 1); self.assertFalse(self.shows(i))
        d = self.x.close_month("acme", "2026-12", T0 + 86400); self.assertIsNone(d["paid"]); self.assertFalse(self.shows(i)); self.x.paid(d["n"], T0 + 86400); self.assertTrue(self.shows(i))

    def test_a_thousand_steps_and_not_one_cent_short(self):
        r = random.Random(6); ads = [self.live(), self.live()]
        for n in range(120):
            do = r.randrange(6)
            if do == 0: self.pay(f"k{n}", r.choice([500, 900]), r.random() < 0.8)
            elif do == 1: self.x.money_back("una", f"b{n}", r.choice([1, 200])); self.x.back_answer("acme", f"b{n}", r.random() < 0.7)
            else:
                i = r.choice(ads)
                if self.shows(i): self.clicks(i, r.randrange(1, 30))
            p, b = self.x.purse("acme"), self.x.balance("acme"); self.assertGreaterEqual(min(b["left"], b["free"]), 0, n)
            self.assertLessEqual(sum(self.x.cents(i) for i in ads) + sum(c for c, st in p.backs.values() if st != "failed"), p.added, n)


if __name__ == "__main__":
    unittest.main()
