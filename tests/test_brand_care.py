"""Brand protection on LynkMarket (core/brand_care.py, services/brand_care.py): the check at listing, a report, the shop's answer, two people deciding, asking again. Dates are worked by hand beside them."""
import json, unittest, uuid
from core import brand_care as B
from tests.test_market_care import Care, D, H, T0
from tools import brand_care_vectors

TODAY = T0 // D


class BrandCareTest(Care):
    def setUp(self):
        super().setUp(); self.c = self.p.brand_care; self.h = str(uuid.uuid4()); self.p.business.create(self.h, "Kivora Company", "shop", "XX", "USD", now=T0)
        self.b = self.c.add(self.h, "Kivora", "trademark", ["XX"], "file-1", "12", "Sample office", TODAY + 400, T0)

    def confirm(self): self.assertIsNone(self.c.saw("ann", self.b, True)); self.assertTrue(self.c.saw("ben", self.b, True, now=T0))
    def put(self, name, now=T0, **k): return self.k.put(self.m, name, "pantry", 1000, now=now, **k)
    def live(self, i): return self.k.listings[i]["live"]
    def reported(self, i, now=T0, **k): return self.c.report(self.h, self.b, i, "fake", "This is not from us.", True, now=now, **k)

    def test_the_files_are_up_to_date(self): self.assertEqual(brand_care_vectors.main(True), [])

    def test_a_brand_counts_only_after_two_people_and_only_where_it_is_registered(self):
        with self.assertRaises(ValueError): self.c.add(self.h, "Kivora", "trademark", ["XX"], None, "12", "Sample office", TODAY)
        i = self.put("K1vora shoes"); self.assertTrue(self.live(i)); self.c.saw("ann", self.b, True)                                             # one person is not enough
        with self.assertRaises(ValueError): self.c.saw("ann", self.b, True)
        self.assertTrue(self.live(self.put("K1vora shoes"))); self.c.saw("ben", self.b, True, now=T0); self.assertFalse(self.live(self.put("K1vora shoes")))
        o = self.c.add(self.h, "Zelt", "trademark", ["YY"], "file-2", "9", "Sample office", TODAY, T0); [self.c.saw(x, o, True) for x in "ab"]; self.assertTrue(self.live(self.put("Ze1t tent")))     # another country
        self.assertFalse(self.live(self.put("K1vora shoes", now=T0 + 400 * D))); self.assertTrue(self.live(self.put("K1vora shoes", now=T0 + 401 * D)))   # its last day, and the day after

    def test_real_goods_may_be_sold_and_only_a_disguised_name_waits(self):
        self.confirm(); a, b, c = self.put("Kivora shoes"), self.put("Kivoro lamp"), self.put("Kiv0ra shoes")
        self.assertEqual([(self.live(i), (self.k.listings[i]["brand_note"] or {}).get("do")) for i in (a, b, c, self.rice)],
                         [(True, "keep_proof"), (True, "ask"), (False, "wait"), (True, None)])
        self.assertEqual([(q["name"], q["reason"], q["hidden"], q["answer_by"]) for q in self.c.shop_view(self.m, T0)], [("Kiv0ra shoes", "look_alike", True, T0 + 72 * H)])
        self.put("Shoes", listing=c); self.assertTrue(self.live(c)); self.assertEqual(self.c.shop_view(self.m)[0]["step"], "withdrawn")                                                      # the shop wrote it properly
        self.c.allow(self.h, self.b, self.m); self.assertTrue(self.live(self.put("Kiv0ra shoes"))); own = self.k.put(self.h, "Kiv0ra special", "pantry", 1000, now=T0); self.assertTrue(self.live(own))

    def test_the_shop_is_heard_before_anybody_decides(self):
        self.confirm(); i = self.put("Kivora shoes")
        with self.assertRaises(ValueError): self.c.report(self.h, self.b, i, "fake", "Not ours.", False, now=T0)
        with self.assertRaises(ValueError): self.c.report(self.h, self.b, i, "copied_picture", "Our picture.", True, now=T0)                       # a trademark is not a picture
        q = self.reported(i); self.assertTrue(self.live(i))
        with self.assertRaises(ValueError): self.reported(i)
        with self.assertRaises(ValueError): self.c.decide("ann", q, True, "Fake.", T0 + 72 * H - 1)
        self.c.answer(self.m, q, "Bought from the maker, bill 14.", "file-9", T0 + H); self.assertIsNone(self.c.decide("ann", q, False, "The bill is right.", T0 + 2 * H))
        with self.assertRaises(ValueError): self.c.decide("ann", q, False, "Again.", T0 + 2 * H)
        self.assertFalse(self.c.decide("ben", q, False, "The bill is right.", T0 + 2 * H)); self.assertTrue(self.live(i)); self.assertEqual(self.c.holder_view(self.h)["reports"][0]["step"], "kept")
        self.assertNotIn("bill", json.dumps(self.p.c.store.since(self.m))); self.assertNotIn("Kivora", json.dumps(self.of("BrandQuestionAsked") + self.of("BrandQuestionDecided")))

    def test_one_person_can_never_remove_an_item_and_a_third_settles_it(self):
        self.confirm(); q = self.reported(self.put("Kivora shoes")); t = T0 + 72 * H; self.assertIsNone(self.c.decide("a", q, True, "x", t)); self.assertIsNone(self.c.decide("b", q, False, "x", t)); self.assertTrue(self.c.decide("c", q, True, "x", t))

    def test_a_removed_item_can_be_asked_about_once_more_by_other_people(self):
        self.confirm(); i = self.put("Kivora shoes"); q = self.reported(i, bought="file-3"); self.assertFalse(self.live(i)); t = T0 + 72 * H       # a test purchase: out of sight meanwhile
        [self.c.decide(x, q, True, "Not the maker's label.", t) for x in ("ann", "ben")]
        with self.assertRaises(ValueError): self.put("Shoes", listing=i, now=t)
        with self.assertRaises(ValueError): self.c.again(self.m, q, "Look at the bill.", now=t + 14 * D + 1)
        self.c.again(self.m, q, "Look at the bill.", "file-4", t + 14 * D)
        with self.assertRaises(ValueError): self.c.decide("ann", q, False, "x", t + 14 * D)
        self.assertEqual(self.c.staff_view(t + 14 * D + 49 * H)["cases"], [{"id": q, "late": True, "second": True}]); [self.c.decide(x, q, False, "The bill is real.", t + 15 * D) for x in ("cid", "dan")]
        self.assertTrue(self.live(i)); self.assertEqual(self.c.removals, [])
        with self.assertRaises(ValueError): self.c.again(self.m, q, "x", now=t + 15 * D)

    def test_a_shop_that_took_its_item_down_does_not_get_it_back(self):
        self.confirm(); i = self.put("Kiv0ra shoes"); q = self.c.shop_view(self.m)[0]["id"]; self.k.take_down(self.m, i); self.c.answer(self.m, q, "x", now=T0); [self.c.decide(x, q, False, "x", T0) for x in "ab"]; self.assertFalse(self.live(i))

    def test_buyers_are_told_once_and_can_ask_their_money_back(self):
        self.confirm(); i = self.put("Kivora oil"); o = self.bought(items=[{"listing": i, "qty_milli": 1000}], total=2500)                              # 10.00 + 15.00 delivery
        t = T0 + 40 * D; q = self.reported(i, now=t); [self.c.decide(x, q, True, "x", t + 72 * H) for x in "ab"]; d = t + 72 * H
        self.p.flow.tick("daily", [self.m], d + 13 * D); self.assertFalse(self.c.cases[q].get("told")); self.p.flow.tick("daily", [self.m], d + 15 * D); self.assertTrue(self.c.cases[q]["told"]); self.assertEqual(self.c.buyers_to_tell(d + 20 * D), [])
        with self.assertRaises(ValueError): self.k.report("b1", o, "damaged", [i], "refund", now=d + 20 * D)
        p = self.k.report("b1", o, "not_as_described", [i], "refund", now=d + 45 * D - 1); self.assertEqual(self.k.problems[p]["step"], "open")      # told on day 15, 30 days more

    def test_a_shop_with_two_removals_stops_with_this_brand_and_nobody_closes_it(self):
        self.confirm(); t = T0 + 72 * H
        for n in range(4):
            i = self.k.put(self.m, f"Item {n}", "pantry", 1000, now=T0); self.k.listings[i]["name"] = f"Kivora {n}"; q = self.reported(i); [self.c.decide(x, q, True, "x", t) for x in "ab"]; self.assertEqual(self.c.staff_view(t)["shops"], [self.m] if n == 3 else [])
        with self.assertRaises(ValueError): self.put("Kivora shoes", now=t)
        self.assertTrue(self.live(self.put("Kivoro lamp", now=t))); self.assertTrue(self.live(self.put("Kivora shoes", now=t + 180 * D)))              # 180 days later it is past

    def test_a_holder_whose_reports_are_often_refused_waits(self):
        self.confirm()
        for n in range(5): q = self.reported(self.put("Kivora shoes")); [self.c.decide(x, q, False, "x", T0 + 72 * H) for x in "ab"]
        i = self.put("Kivora shoes"); t = T0 + 72 * H
        with self.assertRaises(ValueError): self.reported(i, now=t + 30 * D - 1)
        self.reported(i, now=t + 30 * D)

    def test_ending_a_brand_gives_its_waiting_items_back(self):
        self.confirm(); i = self.put("Kiv0ra shoes"); self.c.end(self.h, self.b); self.assertTrue(self.live(i)); self.assertIsNone(self.k.listings[self.put("Kiv0ra shoes")]["brand_note"])


if __name__ == "__main__": unittest.main()
