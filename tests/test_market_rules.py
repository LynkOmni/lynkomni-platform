"""LynkMarket's categories with their own rules (blueprint 104.6 section 9): every figure is worked by hand beside it."""
import json, os, unittest, uuid
from datetime import date

from core import market as M
from core import market_rules as X

T0 = 1_800_000_000                                       # 15 January 2027, 08:00 in London, 11:00 in Nairobi
DAY = (date(2027, 1, 15) - date(1970, 1, 1)).days
H = 3600


class Rules(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.x = self.p.market, self.p.market_rules; self.m = str(uuid.uuid4()); self.n = 0
        self.p.business.create(self.m, "Corner Shop", "shop", "KE", "KES", now=T0); self.k.set_shop(self.m, own={"rule": "fixed", "fee": 1500, "by": "own_rider"})

    def law(self, c="alcohol", **k): self.x.confirm_law("KE", c, True, "act 12", "Lawyer A", DAY, **{"age": 18 if c == "alcohol" else None, "delivery": True, **k})
    def licence(self, c="alcohol", until=DAY + 30, who=()): self.assertFalse(self.x.saw_licence(self.m, c, "amy", until, who)); self.assertFalse(self.x.saw_licence(self.m, c, "amy", until, who)); self.assertTrue(self.x.saw_licence(self.m, c, "ben", until, who))
    def adult(self, who="b1", age=18): self.p.check_cases.good[(who, "over_age")] = {"check": "c", "at": T0, "until": T0 + 400 * 86400, "age": age}
    def buy(self, lines, total, way="pickup", pay="cash", t=T0, who="b1"): self.n += 1; return self.k.order(who, self.m, [{"listing": a, "qty_milli": q} for a, q in lines], way, pay, total, f"k{self.n}", now=t)
    def of(self, t): return [e["payload"] for e in self.p.c.store.of(self.m, t)]

    def test_a_category_opens_only_with_the_law_and_the_licence(self):
        put = lambda t=T0: self.k.put(self.m, "Red wine", "alcohol", 90000, now=t)
        with self.assertRaisesRegex(ValueError, "law"): put()
        for bad in ({"source": ""}, {"lawyer": " "}):
            with self.assertRaises(ValueError): self.x.confirm_law("KE", "alcohol", True, **{"source": "a", "lawyer": "b", **bad}, day=DAY, age=18)
        with self.assertRaisesRegex(ValueError, "age"): self.x.confirm_law("KE", "alcohol", True, "a", "b", DAY)                 # an age is never guessed
        self.law()
        with self.assertRaisesRegex(ValueError, "licence"): put()
        self.licence(); w = put(); self.assertTrue(M.shown(self.k.listings[w])); self.k.tick(T0 + 30 * 86400); self.assertTrue(M.shown(self.k.listings[w]))
        self.k.tick(T0 + 31 * 86400); self.assertFalse(M.shown(self.k.listings[w]))                                          # the licence ended the day before
        self.assertEqual(self.k.quote(self.m, [{"listing": w, "qty_milli": 1000}], "pickup", now=T0 + 31 * 86400)["why"], "unknown_item")

    def test_the_age_is_a_yes_from_a_passed_check_and_an_id_is_looked_at(self):
        self.law(age=21); self.licence(); w = self.k.put(self.m, "Red wine", "alcohol", 90000, now=T0); two = [(w, 2000)]
        self.assertEqual(self.buy(two, 180000), {"refused": "age_check", "age": 21}); self.adult(age=18); self.assertEqual(self.buy(two, 180000)["refused"], "age_check"); self.adult(age=21)
        v = self.buy(two, 180000); oid = v["order"]; [self.k.shop_moves(self.m, oid, s, now=T0 + 60) for s in ("accepted", "ready")]; code = self.k.hand_code("b1", oid)
        self.assertEqual(self.k.hand_over(self.m, oid, code, T0 + 90), {"ok": False, "why": "look_at_id"}); self.assertEqual(self.k.hand_over(self.m, oid, code, T0 + 90, saw_id=True), {"ok": True, "cash_taken": 180000})
        o2 = self.buy(two, 180000)["order"]; [self.k.shop_moves(self.m, o2, s, now=T0 + 60) for s in ("accepted", "ready")]; self.assertEqual(self.k.shop_moves(self.m, o2, "failed", "no_id", T0 + 99), "failed")
        self.assertNotRegex(json.dumps([e["payload"] for e in self.p.c.store.events] if hasattr(self.p.c.store, "events") else self.of("MarketOrderReceived")), r'"age"|over_age')
        self.assertFalse(M.may_repeat([self.k.listings[w]]))

    def test_hours_and_delivery_follow_the_country(self):
        self.law(delivery=False, hours=(12 * 60, 60)); self.licence(); w = self.k.put(self.m, "Beer", "alcohol", 20000, now=T0); self.adult(); q = lambda way="pickup", t=T0: self.k.quote(self.m, [{"listing": w, "qty_milli": 1000}], way, now=t).get("why")
        self.assertEqual([q(t=T0 + x) for x in (0, H, 14 * H - 60, 14 * H)], ["not_now", None, None, "not_now"])                       # 11:00, 12:00, 00:59 and 01:00 in Nairobi
        self.assertEqual(q("delivery", T0 + H), "pickup_only")

    def test_a_pharmacist_says_yes_and_medicines_never_come_back(self):
        self.law("pharmacy")
        with self.assertRaisesRegex(ValueError, "pharmacists"): self.x.saw_licence(self.m, "pharmacy", "amy", DAY + 9)
        self.licence("pharmacy", who=("lea",)); a = self.k.put(self.m, "Pain relief", "pharmacy", 15000, now=T0); b = self.k.put(self.m, "Strong pain relief", "pharmacy", 25000, facts={"most_each_milli": 1000}, now=T0)
        q = lambda i, n: self.k.quote(self.m, [{"listing": i, "qty_milli": n}], "pickup", now=T0); self.assertEqual((q(a, 3000)["total"], q(a, 4000)["why"], q(b, 2000)), (45000, "too_many", {"why": "too_many", "listing": b, "most_milli": 1000}))
        o = self.buy([(a, 2000)], 30000)["order"]
        for who in (None, "tom"):
            with self.assertRaises(PermissionError): self.k.shop_moves(self.m, o, "accepted", now=T0, staff=who)
        self.assertEqual(self.k.shop_moves(self.m, o, "accepted", now=T0, staff="lea"), "accepted"); self.assertEqual(M.may_return({"days": 14, "who_pays": "shop"}, "pharmacy", T0, T0), "not_this_kind")

    def test_something_sold_by_weight_is_paid_for_what_the_scale_says(self):
        t = self.k.put(self.m, "Tomatoes", "fresh_food", 45000, facts={"by_weight": True, "allergens": []}, now=T0); r = self.k.put(self.m, "Rice", "pantry", 20000, now=T0)
        def go(pay, real):
            o = self.buy([(t, 1500), (r, 1000)], 87500, pay=pay)                                                                      # 1.5 x 450.00 + 200.00 = 875.00
            if pay == "online": self.k.provider_answer(o["payment"], True, now=T0 + 1)
            i = o["order"]; self.k.shop_moves(self.m, i, "accepted", now=T0 + 2)
            with self.assertRaisesRegex(ValueError, "weigh_first"): self.k.shop_moves(self.m, i, "ready", now=T0 + 3)
            w = self.x.weigh(self.m, i, t, real, T0 + 3); self.k.shop_moves(self.m, i, "ready", now=T0 + 4); return w, self.k.hand_over(self.m, i, self.k.hand_code("b1", i), T0 + 5), i
        w, h, i = go("online", 1420); self.assertEqual(w, {"pay": 63900, "back": 3600}); self.assertEqual(h["cash_taken"], 0); self.assertEqual([(e["amount"], e["why"]) for e in self.of("MarketBackDue")], [(3600, "weighed_less")])       # 0.08 x 450.00
        w, h, i = go("cash", 1420); self.assertEqual(h["cash_taken"], 83900); self.assertEqual(len(self.of("MarketBackDue")), 1); self.assertEqual(M.most_back(self.k.orders[i]["lines"], 0, 3600, {t}, self.k.orders[i]["given"]), 63900)      # never more back than was paid
        self.assertEqual(go("cash", 1900)[0], {"pay": 67500, "back": 0}); o = self.buy([(t, 1500)], 67500)["order"]; self.k.shop_moves(self.m, o, "accepted", now=T0); self.assertEqual(self.x.weigh(self.m, o, t, 1349, T0), {"why": "too_light"})

    def test_hot_food_is_never_sent_cold_and_a_dish_says_what_it_holds(self):
        with self.assertRaises(ValueError): self.k.put(self.m, "Soup", "restaurants", 50000, facts={"allergens": ["love"]}, now=T0)
        s = self.k.put(self.m, "Soup", "restaurants", 50000, facts={"allergens": ["celery", "milk"], "hot_minutes": 45}, now=T0); self.assertEqual(self.k.listings[self.k.put(self.m, "Tea", "drinks", 5000, now=T0)]["facts"], {"allergens": "ask"})
        o = self.buy([(s, 1000)], 51500, "delivery")["order"]; self.k.shop_moves(self.m, o, "accepted", now=T0); self.k.shop_moves(self.m, o, "ready", now=T0)
        for x in (34, 35, 36, 50): self.k.tick(T0 + x * 60)
        self.assertEqual([e["minutes"] for e in self.of("MarketFoodWaiting")], [35])                                                 # told once, ten minutes before the end
        with self.assertRaisesRegex(ValueError, "make_again"): self.k.shop_moves(self.m, o, "on_the_way", now=T0 + 45 * 60)
        self.k.made_again(self.m, o, T0 + 50 * 60); self.assertEqual(self.k.shop_moves(self.m, o, "on_the_way", now=T0 + 60 * 60), "on_the_way")


if __name__ == "__main__":
    unittest.main()
