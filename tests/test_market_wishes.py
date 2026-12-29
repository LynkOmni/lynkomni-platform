"""A day and time, a gift, a note, a shop away and changing an order on LynkMarket."""
import json
import os
import unittest
import uuid

T0 = 1_800_000_000                          # Friday 15 January 2027, 08:00 in UTC
D = 86400


class Wishes(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.w = self.p.market, self.p.market_wishes; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0)
        self.p.business.db.execute("update biz set username='shop' where lynkoid=?", (self.m,)); self.k.set_shop(self.m, own={"rule": "fixed", "fee": 300, "by": "own_rider"})
        self.tea, self.cup = [self.k.put(self.m, n, "pantry", p, on_hand_milli=5000, now=T0) for n, p in (("Tea", 1000), ("Cup", 3000))]; self.day, self.minute = self.w.clock(self.m, T0)
        self.w.set_times(self.m, {"hours": {str(d): [[600, 1200]] for d in range(1, 8)}, "slot": 60, "ahead": 3, "lead": 30, "most": 1}, now=T0)

    def items(self, tea=0, cup=0): return [{"listing": i, "qty_milli": n * 1000} for i, n in ((self.tea, tea), (self.cup, cup)) if n]

    def order(self, key="k", pay="cash", total=5000, **m): return self.k.order("ana", self.m, self.items(tea=2, cup=1), "pickup", pay, total, key, now=T0, **m)

    def hand(self): return [self.k.listings[i]["on_hand_milli"] for i in (self.tea, self.cup)]

    def test_a_time_is_only_one_the_shop_offers_and_is_full_when_it_is_full(self):
        s = [self.day + 1, 600, 660]; self.assertIn(s, self.w.slots(self.m, T0)); o = self.order(slot=s)["order"]; self.assertNotIn(s, self.w.slots(self.m, T0)); self.assertEqual(self.order("b", slot=s), {"refused": "time"})
        self.k.shop_moves(self.m, o, "accepted", now=T0); self.assertEqual(self.w.clock(self.m, self.k.orders[o]["ready_by"]), (self.day + 1, 600)); self.assertEqual(self.k.desk(self.m, T0)["orders"][0]["slot"], s)

    def test_a_shop_away_takes_no_order_for_now_but_one_for_the_day_it_is_back(self):
        self.w.set_away(self.m, {"from": self.day, "to": self.day + 1}, now=T0); self.assertEqual(self.order(), {"refused": "away", "back_on": self.day + 2}); self.assertTrue(all(x[0] >= self.day + 2 for x in self.w.slots(self.m, T0)))
        self.assertIn("order", self.order(slot=[self.day + 2, 600, 660]))
        with self.assertRaises(ValueError): self.w.set_away(self.m, {"from": self.day, "to": self.day + 120}, now=T0)
        with self.assertRaises(ValueError): self.w.set_away(self.m, None, role="cashier", now=T0)

    def test_a_gift_is_wrapped_at_the_shops_price_and_its_words_go_after_the_order(self):
        with self.assertRaises(ValueError): self.order(gift={"words": "Enjoy", "wrap": True})
        self.w.set_wrap(self.m, 200, now=T0); o = self.order(total=5200, gift={"words": "Enjoy!", "wrap": True}, note="Ring twice")["order"]; seen = self.k.desk(self.m, T0)["orders"][0]
        self.assertEqual((seen["gift"], seen["note"], seen["wrap"]), ({"wrap": True, "words": "Enjoy!"}, "Ring twice", 200)); self.assertNotIn("Enjoy", json.dumps(self.k.orders[o], default=str))
        self.k.cancel("ana", o, now=T0); self.k.tick(T0 + 1); self.assertEqual(self.k.view("ana", o)["note"], "Ring twice"); self.k.tick(T0 + 15 * D); self.assertEqual(self.k.view("ana", o)["note"], "")

    def test_an_order_changes_until_the_shop_accepts_it_and_only_when_the_buyer_saw_the_amount(self):
        o = self.order()["order"]; self.assertEqual(self.hand(), [3000, 4000])
        self.assertEqual(self.w.change("ana", o, self.items(tea=1, cup=1), "pickup", 1, now=T0), {"refused": "price_changed", "total": 4000, "currency": "USD"}); self.assertEqual(self.hand(), [3000, 4000])
        self.assertEqual(self.w.change("ana", o, self.items(tea=9), "pickup", 9000, now=T0)["refused"], "out_of_stock"); self.assertEqual(self.hand(), [3000, 4000])
        self.assertEqual(self.w.change("ana", o, self.items(tea=3), "delivery", 3300, metres=500, now=T0), {"order": o, "total": 3300, "back": 0}); self.assertEqual(self.hand(), [2000, 5000]); self.assertEqual(self.k.view("ana", o)["way"], "delivery")
        with self.assertRaises(ValueError): self.w.change("ben", o, self.items(tea=1), "pickup", 1000, now=T0)
        self.k.shop_moves(self.m, o, "accepted", now=T0); self.assertEqual(self.w.change("ana", o, self.items(tea=1), "pickup", 1000, now=T0), {"refused": "not_now"})

    def test_one_paid_online_never_becomes_dearer_and_what_is_less_goes_back_once(self):
        import unittest.mock as mock
        with mock.patch("services.market.regions.enabled", return_value=True): v = self.order(pay="online")
        self.k.provider_answer(v["payment"], True, now=T0); o = v["order"]; self.assertEqual(self.w.change("ana", o, self.items(tea=3, cup=1), "pickup", 6000, now=T0), {"refused": "dearer"})
        self.assertEqual(self.w.change("ana", o, self.items(cup=1), "pickup", 3000, now=T0)["back"], 2000); b = next(iter(self.k.backs)); self.assertEqual((self.k.backs[b]["amount"], self.hand()), (2000, [5000, 4000]))
        self.k.provider_answer(self.k.give_back(self.m, b, now=T0), True, now=T0); self.assertEqual(self.k.backs[b]["state"], "returned"); self.k.cancel("ana", o, now=T0); self.assertEqual((self.k.view("ana", o)["owed_back"], self.hand()), (3000, [5000, 5000]))
