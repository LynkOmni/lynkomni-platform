"""LynkMarket's orders in the cloud (section 7, blueprint 104, 104.7, 104.8): every figure is worked by hand beside it."""
import json, os, unittest, uuid

from core import market as M

T0 = 1_800_000_000
OFFER = [{"id": "rider", "verified": True, "fee": 12000, "minutes": 40, "stars": 45}, {"id": "new", "verified": False, "fee": 1}]


class Steps(unittest.TestCase):
    def test_every_step_is_reachable_and_every_move_has_someone_who_makes_it(self):
        S, by = M.ORDERS["steps"], M.ORDERS["by"]
        for k, v in S.items():
            for to in v["to"]: self.assertTrue(any(to in x for x in by.values()), to)
        seen, todo = set(), ["waiting_payment"]
        while todo:
            x = todo.pop()
            if x not in seen: seen.add(x); todo += S[x]["to"]
        self.assertEqual(seen, set(S)); self.assertLessEqual({v["state"] for v in S.values()}, {"queued", "sent", "accepted", "confirmed", "failed"})

    def test_what_is_owed_back(self):
        self.assertEqual([M.owed_back(500, x) for x in ("placed", "received", "refused", "failed", "lapsed", "cancelled")], [0, 0, 500, 500, 500, 500])


class Orders(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.market; self.m, self.other = str(uuid.uuid4()), str(uuid.uuid4())
        self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0); self.p.business.create(self.other, "Other", "shop", "XX", "USD", now=T0)
        from services.deliverers import verify_in_sandbox; verify_in_sandbox(self.p.deliverers, "rider", now=T0)
        self.k.set_shop(self.m, own={"rule": "fixed", "fee": 1500, "by": "own_rider"}, show_offers=True, pays_up_to=5000)
        self.rice = self.k.put(self.m, "Rice", "pantry", 30000, on_hand_milli=5000, now=T0); self.oil = self.k.put(self.m, "Oil", "pantry", 50000, now=T0)
        self.n = 0

    def test_the_shop_says_when_it_is_ready_and_a_late_order_is_said_once_for_each_time(self):
        v = self.buy(60000); oid = v["order"]; self.k.provider_answer(v["payment"], True, now=T0)
        with self.assertRaises(ValueError): self.k.shop_moves(self.m, oid, "accepted", now=T0, minutes=45)                       # only the register's times
        self.k.shop_moves(self.m, oid, "accepted", now=T0, minutes=30); self.assertEqual(self.k.view("b1", oid, T0)["ready_by"], T0 + 1800)
        d = self.k.desk(self.m, T0 + 1799); self.assertFalse(d["orders"][0]["late"]); self.assertEqual((d["waiting"], d["ready_in"]), (0, 30))      # its last answer is offered next time
        self.k.tick(T0 + 1799); self.assertEqual(self.of("MarketOrderLate"), []); self.k.tick(T0 + 1980); self.k.tick(T0 + 2040); self.assertEqual([e["minutes"] for e in self.of("MarketOrderLate")], [3])
        self.assertEqual(self.k.desk(self.m, T0 + 1980)["waiting"], 1)
        with self.assertRaises(ValueError): self.k.new_time(self.m, oid, 15, now=T0 + 600)                                        # 600 + 900 = 1500, earlier than 1800
        self.k.new_time(self.m, oid, 60, now=T0 + 2100); self.assertEqual(self.k.view("b1", oid, T0 + 2100)["ready_by"], T0 + 5700)
        self.k.tick(T0 + 5699); self.assertEqual(len(self.of("MarketOrderLate")), 1); self.k.tick(T0 + 5700); self.assertEqual([e["minutes"] for e in self.of("MarketOrderLate")], [3, 0])
        self.k.shop_moves(self.m, oid, "ready", now=T0 + 5800); self.assertIsNone(self.k.view("b1", oid, T0 + 5800)["ready_by"]); self.k.tick(T0 + 9000); self.assertEqual(len(self.of("MarketOrderLate")), 2)
        with self.assertRaises(ValueError): self.k.new_time(self.m, oid, 60, now=T0 + 9000)

    def of(self, t): return [{k: v for k, v in e["payload"].items() if k not in ("state", "refund_id")} for e in self.p.c.store.of(self.m, t)]
    def buy(self, total, pay="online", way="pickup", items=None, key=None, t=T0, buyer="b1", **k):
        self.n += 1
        return self.k.order(buyer, self.m, items or [{"listing": self.rice, "qty_milli": 2000}], way, pay, total, key or f"k{self.n}", now=t, **k)

    def test_paid_only_on_the_providers_word_and_the_tracking_code_comes_after(self):
        v = self.buy(60000)                                                                      # 2 x 300.00
        self.assertEqual((v["step"], v["shown"], v["paid"], v["code"]), ("waiting_payment", "sent", 0, None)); self.assertEqual(self.k.shop_orders(self.m), [])
        self.k.provider_answer(v["payment"], True, now=T0 + 9); self.k.provider_answer(v["payment"], False, now=T0 + 10)      # a repeat changes nothing
        v = self.k.view("b1", v["order"]); self.assertEqual((v["step"], v["paid"]), ("placed", 60000)); self.assertRegex(v["code"], r"^LOORD-")
        self.assertEqual(self.k.listings[self.rice]["on_hand_milli"], 3000); self.assertEqual(len(self.of("MarketOrderPlaced")), 1)

    def test_only_a_deliverer_who_passed_every_check_is_offered_whatever_the_caller_says(self):
        d = self.p.deliverers; items = [{"listing": self.rice, "qty_milli": 1000}]; ask = lambda **k: self.k.quote(self.m, items, "delivery", choice="rider", offers=[{"id": "rider", "verified": False, "fee": 1000}], now=T0, **k)
        self.assertEqual(ask()["choice"]["by"], "matched")                                     # the checks say yes, not the caller
        self.assertEqual(self.k.quote(self.m, items, "delivery", choice="new", offers=[{"id": "new", "verified": True, "fee": 1}], now=T0)["why"], "no_delivery")
        v = self.buy(37000, pay="cash", way="delivery", offers=OFFER, choice="rider", items=items)   # 300.00 + 70.00
        o = v["order"]; self.k.shop_moves(self.m, o, "accepted", now=T0); self.k.shop_moves(self.m, o, "ready", now=T0); d.remove("rider", "v1", "verifier", "licence ended", now=T0)
        with self.assertRaises(ValueError): self.k.shop_moves(self.m, o, "on_the_way", now=T0)  # a check that ended since the order holds it
        self.assertEqual(ask()["why"], "no_delivery")

    def test_the_distance_comes_from_the_two_places_and_only_the_one_carrying_sees_the_address(self):
        buyer = "ann"; f = self.p.account.follow; f.a._lynkid = lambda person: "LOID-1"; f.a.emit = lambda *a, **k: None
        self.k.set_shop(self.m, own={"rule": "distance", "base": 1000, "per_km": 500, "most_metres": 5000, "by": "own_rider"}, place=[1_950_000, 30_060_000])
        home = f.save_address(buyer, "home", "", T0, {"pin": [1_968_000, 30_060_000], "look_for": "blue gate", "wishes": ["call"]}); street = f.save_address(buyer, "work", "12 Market Street", T0)
        self.assertEqual(self.k.metres(buyer, self.m, home), 1990)                               # 0.018 degrees x 110,574 m (a degree north at the equator) = 1,990.3 m
        items = [{"listing": self.rice, "qty_milli": 1000}]; go = lambda total, a, **k: self.buy(total, pay="cash", way="delivery", items=items, buyer=buyer, address=a, **k)
        self.assertEqual(go(31500, home, metres=1), {"refused": "price_changed", "total": 32000, "currency": "USD"})      # 300.00 + 10.00 + 2 started km x 5.00: the page's own distance is not believed
        self.assertEqual(go(30000, street)["refused"], "no_delivery")                           # no pin, so no distance to price by
        with self.assertRaises(ValueError): self.buy(32000, pay="cash", way="delivery", items=items, buyer="eve", address=home)
        o = go(32000, home)["order"]; self.assertNotIn("gate", json.dumps([e["payload"] for e in self.p.c.store.since(self.m, 0)]))
        self.assertEqual((self.k.where(o, "deliverer"), self.k.where(o, "shop"), self.k.where(o, "buyer")["label"]), ({}, {}, "home"))
        for x in ("accepted", "ready", "on_the_way"): self.k.shop_moves(self.m, o, x, now=T0)
        f.save_address(buyer, "home", "", T0, {"pin": [0, 0], "note": "moved"}, change=home)      # the order on its way keeps its own copy
        self.assertEqual(self.k.where(o, "deliverer"), {"look_for": "blue gate", "pin": [1_968_000, 30_060_000], "wishes": ["call"]}); self.assertEqual(self.k.where(o, "shop"), {})
        self.k.hand_over(self.m, o, self.k.hand_code(buyer, o), now=T0 + 60); self.assertEqual(self.k.where(o, "deliverer"), {})
        self.k.tick(T0 + 60 + 14 * 86_400 - 1); self.assertTrue(self.k.where(o, "buyer")); self.k.tick(T0 + 60 + 14 * 86_400); self.assertEqual(self.k.where(o, "buyer"), {})

    def steps(self, kind, rec): return [x["step"] for x in self.p.c.store.of(self.m, "TrackingStepReached") for x in [x["payload"]] if (x["kind"], x["record"]) == (kind, rec)]

    def test_every_order_and_refund_is_followed_on_the_one_tracker(self):
        v = self.buy(67000, way="delivery", offers=OFFER, choice="rider"); o = v["order"]; self.k.provider_answer(v["payment"], True)
        for to in ("accepted", "ready", "on_the_way"): self.k.shop_moves(self.m, o, to)
        self.assertEqual(self.steps("market_order", o), ["waiting_provider", "placed", "accepted", "prepared", "on_the_way"])       # brought, so never 'collect it'
        seen = self.p.tracking.by_public_id(self.k.view("b1", o)["code"]); self.assertIsNotNone(seen); self.assertNotIn("b1", json.dumps(seen))
        self.k.shop_moves(self.m, o, "failed", "damaged"); r = self.k.orders[o]["refund_id"]; self.k.provider_answer(self.k.refund(self.m, o), False); self.k.provider_answer(self.k.refund(self.m, o), True)
        self.assertEqual(self.steps("refund", r), ["requested", "sent_to_provider", "requested", "sent_to_provider", "refunded"])
        w = self.buy(60000, pay="cash"); [self.k.shop_moves(self.m, w["order"], to) for to in ("accepted", "ready")]; self.assertEqual(self.steps("market_order", w["order"]), ["placed", "accepted", "ready"])

    def test_a_double_tap_is_one_order(self):
        a, b = self.buy(60000, key="tap"), self.buy(60000, key="tap"); self.assertEqual(a["order"], b["order"]); self.assertEqual(len(self.k.orders), 1)
        self.assertNotEqual(self.buy(60000, key="tap", buyer="b2")["order"], a["order"])            # another buyer's tap is their own

    def test_a_changed_price_is_asked_again_and_never_charged(self):
        self.k.put(self.m, "Rice", "pantry", 31000, on_hand_milli=5000, listing=self.rice)
        self.assertEqual(self.buy(60000), {"refused": "price_changed", "total": 62000, "currency": "USD"}); self.assertEqual(self.k.pays, {})

    def test_two_buyers_never_pay_for_the_last_items(self):
        self.buy(120000, items=[{"listing": self.rice, "qty_milli": 4000}])                       # 5 on the shelf, 4 held
        r = self.buy(60000, buyer="b2"); self.assertEqual((r["refused"], r["left_milli"]), ("out_of_stock", 1000))
        self.k.tick(T0 + 901); self.assertEqual(self.buy(60000, buyer="b2", t=T0 + 902)["step"], "waiting_payment")   # the 15 minutes ran out

    def test_money_that_comes_too_late_is_owed_back(self):
        v = self.buy(150000, items=[{"listing": self.rice, "qty_milli": 5000}])
        w = self.buy(60000, buyer="b2", t=T0 + 1000); self.k.provider_answer(w["payment"], True, now=T0 + 1001)   # 5 - 2 = 3 left, the first needs 5
        self.k.provider_answer(v["payment"], True, now=T0 + 1100); v = self.k.view("b1", v["order"])
        self.assertEqual((v["step"], v["why"], v["refund"], v["owed_back"]), ("lapsed", "out_of_stock", "due", 150000)); self.assertEqual(self.k.listings[self.rice]["on_hand_milli"], 3000)
        x = self.buy(60000, buyer="b3", t=T0 + 1200); self.k.cancel("b3", x["order"], T0 + 1201); self.k.provider_answer(x["payment"], True, now=T0 + 1202)
        self.assertEqual(self.k.view("b3", x["order"])["owed_back"], 60000)                         # cancelled while the provider decided

    def test_a_refusal_is_owed_back_in_full_and_returned_only_by_the_provider(self):
        v = self.buy(67000, way="delivery", offers=OFFER, choice="rider")                         # 600.00 + (120.00 - 50.00 the shop pays) = 670.00
        self.k.provider_answer(v["payment"], True, now=T0 + 5)
        with self.assertRaises(ValueError): self.k.shop_moves(self.m, v["order"], "refused")       # a reason is needed
        self.k.shop_moves(self.m, v["order"], "refused", "out_of_stock", T0 + 60)
        self.assertEqual(self.of("MarketRefundDue"), [{"order_id": v["order"], "amount": 67000, "currency": "USD", "reason": "refused"}])   # delivery included
        self.assertEqual(self.k.listings[self.rice]["on_hand_milli"], 5000)
        r = self.k.refund(self.m, v["order"]); self.assertEqual(self.k.view("b1", v["order"])["refund"], "asked")
        with self.assertRaises(ValueError): self.k.refund(self.m, v["order"])                       # never asked twice
        self.k.provider_answer(r, False); self.assertEqual(self.k.view("b1", v["order"])["owed_back"], 67000)      # failed: still owed
        self.k.provider_answer(self.k.refund(self.m, v["order"]), True); self.assertEqual((self.k.view("b1", v["order"])["refund"], self.k.view("b1", v["order"])["owed_back"]), ("returned", 0))

    def test_an_order_the_shop_never_answers_ends_by_itself(self):
        v = self.buy(60000); self.k.provider_answer(v["payment"], True, now=T0)
        self.assertEqual(self.k.tick(T0 + 3599), []); self.assertEqual(self.k.tick(T0 + 3600), [v["order"]]); self.assertEqual(self.k.tick(T0 + 3700), [])
        self.assertEqual(self.k.view("b1", v["order"])["owed_back"], 60000)

    def test_received_only_on_the_buyers_code_and_the_share_only_then(self):
        v = self.buy(67000, pay="cash", way="delivery", offers=OFFER, choice="rider"); o = v["order"]; self.assertEqual(v["step"], "placed")
        with self.assertRaises(ValueError): self.k.hand_code("b1", o)                              # nothing to hand over yet
        for to in ("accepted", "ready"): self.k.shop_moves(self.m, o, to)
        with self.assertRaises(ValueError): self.k.hand_over(self.m, o, "000000")                   # a delivery is not received before it left
        self.k.shop_moves(self.m, o, "on_the_way"); self.assertEqual(self.k.hand_over(self.m, o, "123456")["why"], "no_code")
        code = self.k.hand_code("b1", o); bad = "%06d" % ((int(code) + 1) % 10**6)
        self.assertEqual([self.k.hand_over(self.m, o, bad).get("left") for _ in range(5)], [4, 3, 2, 1, 0]); self.assertEqual(self.k.hand_over(self.m, o, code), {"ok": False, "why": "locked"})
        code = self.k.hand_code("b1", o); self.assertEqual(self.k.hand_over(self.m, o, code), {"ok": True, "cash_taken": 67000})
        self.assertEqual(self.of("MarketOrderReceived"), [{"order_id": o, "currency": "USD", "cash": 67000, "cash_owed_to_shop": True, "delivery_share": 1200}])   # 10% of the 120.00 fee
        with self.assertRaises(ValueError): self.k.hand_over(self.m, o, code)
        loose = rf"(?<![0-9a-f]){code}(?![0-9a-f])"        # six digits can also fall inside a random id; the code itself stands alone
        self.assertNotRegex(json.dumps(self.p.c.store.since(self.m)), loose); self.assertNotRegex(json.dumps(self.k.orders[o]), loose)

    def test_a_delivery_that_fails_earns_lynkomni_nothing(self):
        v = self.buy(67000, way="delivery", offers=OFFER, choice="rider"); self.k.provider_answer(v["payment"], True)
        for to in ("accepted", "ready", "on_the_way"): self.k.shop_moves(self.m, v["order"], to)
        self.k.shop_moves(self.m, v["order"], "failed", "damaged"); self.assertEqual((self.k.orders[v["order"]]["share"], self.k.view("b1", v["order"])["owed_back"]), (0, 67000))

    def test_the_buyer_cancels_only_before_the_shop_accepts(self):
        v = self.buy(60000, pay="cash"); self.assertTrue(v["may_cancel"]); self.k.shop_moves(self.m, v["order"], "accepted")
        with self.assertRaises(ValueError): self.k.cancel("b1", v["order"])
        w = self.buy(60000, pay="cash"); self.k.cancel("b1", w["order"]); self.assertEqual(self.of("MarketRefundDue"), [])   # nothing was paid, nothing is owed

    def test_nobody_reaches_anyone_elses_order(self):
        v = self.buy(60000, pay="cash"); self.buy(60000, pay="cash", buyer="buyer-zz-only")
        for f in (lambda: self.k.view("b2", v["order"]), lambda: self.k.cancel("b2", v["order"]), lambda: self.k.hand_code("b2", v["order"]), lambda: self.k.shop_moves(self.other, v["order"], "accepted"), lambda: self.k.put(self.other, "x", "pantry", 1, listing=self.rice)):
            with self.assertRaises(ValueError): f()
        self.assertNotIn("buyer-zz-only", json.dumps(self.p.c.store.since(self.m)))                           # no event names the buyer

    def test_cash_only_where_someone_takes_it_and_online_only_where_a_partner_is_signed(self):
        book = self.k.put(self.m, "Book", "ebooks_and_guides", 6000); one = [{"listing": book, "qty_milli": 1000}]
        self.assertEqual(self.buy(6000, pay="cash", way="online", items=one)["refused"], "cash_not_here")
        v = self.buy(6000, way="online", items=one); self.k.provider_answer(v["payment"], True)
        for to in ("accepted", "ready"): self.k.shop_moves(self.m, v["order"], to)
        self.assertTrue(self.k.done_online(self.m, v["order"])["ok"])
        os.environ.pop("LYNK_MODE"); self.assertEqual(self.buy(60000)["refused"], "coming_soon"); self.assertEqual(self.buy(60000, pay="cash")["step"], "placed")

    def test_closed_categories_and_items_taken_down_are_not_sold(self):
        with self.assertRaises(ValueError): self.k.put(self.m, "Wine", "alcohol", 1000)
        self.k.take_down(self.m, self.oil); self.assertEqual(self.buy(50000, items=[{"listing": self.oil, "qty_milli": 1000}])["refused"], "unknown_item")

    def test_buying_again_shows_todays_price_first(self):
        v = self.buy(110000, pay="cash", items=[{"listing": self.rice, "qty_milli": 2000}, {"listing": self.oil, "qty_milli": 1000}])      # 600.00 + 500.00
        self.k.put(self.m, "Rice", "pantry", 28000, on_hand_milli=5000, listing=self.rice); self.k.take_down(self.m, self.oil)
        self.assertEqual([(x["state"], x["then"], x["price"]) for x in self.k.buy_again("b1", v["order"])], [("lower", 30000, 28000), ("gone", 50000, None)])

    def test_a_shared_list_shows_the_items_and_never_whose_it_is(self):
        l = self.k.new_list("b1", "Party"); self.k.save("b1", l, self.rice); self.k.save("b1", l, self.oil); self.k.save("b1", l, self.oil); code = self.k.share_list("b1", l)
        self.k.take_down(self.m, self.oil); self.assertEqual(self.k.shared_list(code), {"name": "Party", "items": [self.rice], "adds": False, "got": [], "mine": []}); self.assertNotIn(code, json.dumps(self.k.lists, default=sorted))
        with self.assertRaises(ValueError): self.k.save("b2", l, self.rice)
        self.k.share_list("b1", l, on=False); self.assertIsNone(self.k.shared_list(code)); self.assertIsNone(self.k.shared_list(None))

    def told(self, who): return [(l["kind"], l["facts"]["price"], l["lang"]) for l in self.p.notifier.lines.values() if l["person"] == who]

    def test_a_price_message_goes_only_to_who_asked_and_once_for_each_lower_price(self):
        D, price = 86400, lambda n: self.k.put(self.m, "Rice", "pantry", n, on_hand_milli=5000, listing=self.rice)
        self.k.alert("b1", self.rice, "price_drop", lang="fr", now=T0); day = lambda n: self.p.flow.tick("daily", [self.m, self.other], now=T0 + n * D)
        day(0); self.assertEqual(self.told("b1"), [])
        price(27000); day(1); day(2); self.assertEqual(self.told("b1"), [("item_price_drop", 27000, "fr")])
        price(29000); day(3); price(26000); day(4); self.assertEqual(sorted(x[1] for x in self.told("b1")), [26000, 27000])    # up, then below what they were told
        self.k.alert("b1", self.rice, "price_drop", on=False); price(100); day(5); self.assertEqual(len(self.told("b1")), 2); self.assertEqual(self.told("b2"), [])
        self.assertEqual([e["price"] for e in self.of("MarketPriceDropped")], [27000, 26000]); self.assertTrue(all("buyer" not in e and "b1" not in e.values() for e in self.of("MarketPriceDropped")))

    def test_goods_received_reach_the_listing_and_those_who_asked_hear_once(self):
        pid = str(uuid.uuid4()); soap = self.k.put(self.m, "Soap", "household_supplies", 900, on_hand_milli=0, product=pid, now=T0); self.k.alert("b1", soap, "back_in_stock", now=T0)
        got = lambda pr, n: self.p.cloud.device_event(self.m, {"event_id": str(uuid.uuid4()), "device_id": "till", "type": "StockReceived", "payload": {"stock_receipt_id": str(uuid.uuid4()), "lines": [{"product_id": pr, "quantity_milli": n}]}}, now=T0 + 60)
        got(str(uuid.uuid4()), 9000); self.assertEqual((self.k.listings[soap]["on_hand_milli"], self.told("b1")), (0, []))        # another product
        got(pid, 12000); self.assertEqual(self.k.listings[soap]["on_hand_milli"], 12000); got(pid, 1000)
        self.assertEqual(self.told("b1"), [("item_back", 900, "en")]); self.assertEqual(len(self.of("MarketItemBack")), 1)


class PageRuns(unittest.TestCase):
    def test_the_pages_runs_are_todays(self):
        """ts/src/marketorders.ts is proven against these runs, so they must be this service's own."""
        from tools import market_order_vectors as V
        with open(os.path.join(os.path.dirname(V.__file__), "..", "contract", "vectors", "market-orders.v1.json"), encoding="utf-8") as f: self.assertEqual(json.load(f), json.loads(json.dumps(V.build())))


if __name__ == "__main__":
    unittest.main()
