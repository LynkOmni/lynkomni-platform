"""The last small parts of LynkAds (ADS piece 13; core/ad_rest.py, services/ad_rest.py), worked by hand; practice platforms."""
import json, os, unittest

from core import ad_rest as Z
from services.platform import Platform
from tests import test_ad_files as F, test_ad_open as T, test_ad_sales as S

D0, T0 = S.D0, S.T0


class Rules(unittest.TestCase):
    def test_a_right_ends_the_day_after_its_last_day(self):
        self.assertEqual([Z.right(u, 100) for u in (None, 99, 100, 113, 114)], ["ok", "over", "soon", "soon", "ok"])      # 14 days ahead counts from the day itself
    def test_the_book_puts_what_needs_a_person_first(self):
        r = Z.book([{"name": "b", "until": None}, {"name": "a", "until": 200}, {"name": "c", "until": 90}, {"name": "d", "until": 105}], 100); self.assertEqual([x["name"] for x in r], ["c", "d", "a", "b"])
    def test_shops_that_go_without_are_the_same_every_time_and_about_the_share_asked(self):
        shops = [f"m{n}" for n in range(2000)]; a = {m for m in shops if Z.rests("ad1", m, 20)}; self.assertEqual(a, {m for m in shops if Z.rests("ad1", m, 20)}); self.assertTrue(340 <= len(a) <= 460); self.assertFalse(any(Z.rests("ad1", m, 0) for m in shops))
        self.assertTrue(a < {m for m in shops if Z.rests("ad1", m, 50)})
    def test_two_groups_of_five_at_least(self):
        o = {f"m{n}": n for n in range(12)}; self.assertEqual(Z.compared(o, {"m0", "m1", "m2", "m3", "m4"}), {"with": [7, 56], "without": [5, 10]}); self.assertIsNone(Z.compared(o, {"m0", "m1", "m2", "m3"}))      # 5+6+...+11 = 56; 0+1+2+3+4 = 10


class Sold(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.x = self.p.ad_sales; self.s = self.x.studio; self.r = self.p.ad_outside.rest_
        for m in ("m1", "m2"): self.p.register(m, "RW")
        self.x.team("una", "acme"); self.x.team("kai", "zeta"); self.x.team("nia", "staff")
        for o in ("acme", "zeta"): self.x.agreement("nia", o, 10_000_000)
    def tearDown(self): os.environ.pop("LYNK_MODE", None)
    def ad(self, who, media=None, **kw):
        i = self.x.draft(who, S.plan(media=media, **kw)); self.assertEqual(self.x.check(i, T0), []); return i
    def go(self, who, i): self.assertEqual((self.x.send(who, i, T0), self.x.look("nia", i, "approved", now=T0)), ("", "")); return i

    def test_a_photo_another_shop_used_first_and_a_borrowed_name_are_only_signs(self):
        a = self.ad("una", F.block("photo", self.s.photo("acme", F.PHOTO))); b = self.ad("kai", F.block("photo", self.s.photo("zeta", F.PHOTO)))
        self.assertEqual((self.r.signs(a), self.r.signs(b)), ([], ["copied"])); self.r.called("acme", "Kofare Bakery"); self.r.called("zeta", "K0fare  bakery"); self.assertEqual((self.r.signs(a), self.r.signs(b)), (["alike"], ["copied", "alike"]))
        self.x.send("kai", b, T0); self.assertEqual(self.x.waiting()[0]["signs"], ["alike", "copied"]); self.assertEqual(self.x.look("nia", b, "approved", now=T0), "")              # a sign decides nothing
    def test_a_photo_whose_right_is_over_stops_by_itself(self):
        f = self.s.photo("acme", F.PHOTO); i = self.go("una", self.ad("una", F.block("photo", f))); cid = self.x.camp[i]; self.r.write("una", f["id"], "Bread", "bought", "Ana", D0 + 2)
        self.assertEqual([self.x.serves(cid, T0 + d * 86400) for d in (0, 2, 3)], [True, True, False]); self.r.write("una", f["id"], "Bread", "bought", "Ana", D0 + 8); self.assertTrue(self.x.serves(cid, T0 + 3 * 86400))
        with self.assertRaises(ValueError): self.r.write("kai", f["id"], "Bread", "own")
        with self.assertRaises(ValueError): self.r.write("una", f["id"], "Bread", "bought")                # bought from nobody, for ever
        self.assertEqual([(r["name"], r["state"]) for r in self.r.book("una", T0)], [("Bread", "soon")]); self.assertNotIn("Ana", str(self.p.c.store.all_of("adfile.right")))
    def test_the_public_list_says_what_and_where_and_never_money(self):
        i = self.go("una", self.ad("una")); self.ad("kai"); self.r.called("acme", "Kofare"); rows = self.r.public("RW", "bread", T0); self.assertEqual([(r["ad"], r["who"], r["now"]) for r in rows], [(i, "Kofare", True)])
        self.assertEqual(set(rows[0]), {"ad", "who", "words", "countries", "from", "to", "now", "stopped"}); self.assertEqual((self.r.public("KE", now=T0), self.r.public(now=T0 + 400 * 86400)), ([], [])); self.assertFalse(self.r.public(now=T0 + 40 * 86400)[0]["now"])
    def test_some_shops_go_without_it_from_the_first_day(self):
        i = self.ad("una"); self.assertEqual(self.r.without("una", i, 50), "")
        with self.assertRaises(ValueError): self.r.without("una", i, 33)
        with self.assertRaises(PermissionError): self.r.without("kai", i, 10)
        self.go("una", i); self.assertEqual(self.r.without("una", i, 10), "begun"); shops = [f"s{n}" for n in range(40)]; off = [m for m in shops if self.r.rests(i, m)]; on = [m for m in shops if m not in off]
        for m in (off[0], on[0]): self.p.register(m, "RW")
        self.assertIsNone(self.p.ads.select(off[0], "shop_search_sponsored", now=T0, today=S.DAY)); self.assertIsNotNone(self.p.ads.select(on[0], "shop_search_sponsored", now=T0, today=S.DAY)); self.assertEqual(self.r.measured("una", i, {m: 1 for m in shops}), {"with": [len(on)] * 2, "without": [len(off)] * 2})
    def test_kinds_of_shops_left_out_and_a_countdown_travel_with_the_ad(self):
        i = self.go("una", self.ad("una", leave=["food"], count=True)); s = self.p.ads.select
        self.assertIsNone(s("m1", "shop_search_sponsored", merchant_type="food", now=T0, today=S.DAY)); self.assertEqual([s("m1", "shop_search_sponsored", merchant_type="fashion", now=T0 + d * 86400, today=S.DAY)["left"] for d in (0, 9)], [9, 0])


class Learning(T.Base):
    def test_who_practises_never_touches_the_real_ads(self):
        i, _ = self.one(["meta_feed"]); r = self.x.rest_; org = self.x._org("una"); self.assertIs(r.desk("una"), self.x); n = len(self.p.c.store.all_of("adreach.started")); r.practise("una", "una"); s = r.desk("una"); self.assertIsNot(s, self.x)
        self.assertEqual((s.camps, list(s._row(org)["accounts"])), ({}, list(self.x._row(org)["accounts"]))); s._log("adreach.started", campaign="x", platforms=[], total=1); self.assertEqual(len(self.p.c.store.all_of("adreach.started")), n)
        r.practise("una", "una", False); self.assertIs(r.desk("una"), self.x); self.assertIn(i, self.x.camps)
    def test_visits_and_returns_stand_beside_the_orders(self):
        i, _ = self.one(["meta_feed"]); org = self.x._org("una"); k = next(iter(self.x.camps[i]["by"]))
        for n, (kind, state) in enumerate((("sale", "confirmed"), ("sale", "returned"), ("visit", "confirmed"), ("call", "confirmed"))): self.x.order(org, f"o{n}", f"{i}.{k}", state=state, kind=kind)
        self.assertEqual(self.x.kinds("una", i), {"sale": 1, "booking": 0, "call": 1, "visit": 1, "sign_up": 0, "basket": 0, "form": 0, "returned": 1})


if __name__ == "__main__": unittest.main()
