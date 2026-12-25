"""The shop's own automations (services/shop_automations.py, catalog/shop-automations.v1.json; section 14). Every figure is worked by hand."""
import os, time, unittest, uuid

os.environ["LYNK_MODE"] = "sandbox"
from contract.tools.validate_contract import uuid7
from services.shop_automations import RULES

T0, H, D = 1_794_200_000, 3600, 86400
def iso(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
def sale(product, n, price, sid=None): return {"sale_id": sid or uuid7(), "currency": "USD", "total": price * n // 1000, "lines": [{"line_no": 1, "product_id": product, "product_name": "x", "quantity_milli": n, "unit_price": price, "discount": 0, "line_total": price * n // 1000}]}


class Shop(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.register(self.m, "DE"); self.s = self.p.shop_auto
        for f in ("lynkpos", "lynkstock", "lynkgrow"): self.p.billing.set_plan(self.m, f, "max")

    def ev(self, type_, t=T0, **p):
        self.p.c.store.append(self.m, "device", type_, p, ts=iso(t)); return self.p.flow.on_event(self.m, {"id": uuid7(), "type": type_, "payload": p}, now=t)
    def got(self, stock, t, cost=None): return self.ev("StockReceived", t, stock_receipt_id=uuid7(), lines=[{"product_id": q, "quantity_milli": n, **({} if cost is None else {"unit_cost": cost})} for q, n in stock.items()])
    def tick(self, kind, t): return self.p.flow.tick(kind, [self.m], now=t)
    def ran(self, out, aid): return [x for x in out if x["automation"] == aid]
    def lines(self, kind): return [l for l in self.p.notifier.lines.values() if l["kind"] == kind]
    def alerts(self, kind): return [e["payload"]["detail"] for e in self.p.c.store.of(self.m, "AlertSent") if e["payload"]["kind"] == kind]

    def test_a_promotion_starts_and_ends_to_the_minute_and_the_old_price_comes_back(self):
        with self.assertRaises(PermissionError): self.s.plan_promotion(self.m, {"tea": 300}, T0 + H, T0 + 2 * H, "cashier", now=T0)
        i = self.s.plan_promotion(self.m, {"tea": 300}, T0 + H, T0 + 2 * H, "owner", now=T0)
        with self.assertRaises(ValueError): self.s.plan_promotion(self.m, {"tea": 280}, T0 + H, T0 + 3 * H, "owner", now=T0)     # one price at a time
        j = self.s.plan_promotion(self.m, {"tea": 250, "milk": 90}, T0 + 2 * H, T0 + 3 * H, "manager", now=T0)                   # straight after it
        self.tick("minutely", T0 + H - 60); self.assertEqual(self.s.price(self.m, "tea", 400), 400)
        self.tick("minutely", T0 + H); self.assertEqual(self.s.price(self.m, "tea", 400), 300); self.assertEqual(self.s.price(self.m, "milk", 120), 120)
        self.tick("minutely", T0 + 2 * H); self.assertEqual((self.s.price(self.m, "tea", 400), self.s.price(self.m, "milk", 120)), (250, 90))
        self.s.stop_promotion(self.m, j, "owner"); self.assertEqual(self.s.price(self.m, "tea", 400), 400); self.assertEqual(self.tick("minutely", T0 + 3 * H), [])
        k = self.s.plan_promotion(self.m, {"tea": 1}, T0 + 4 * H, T0 + 5 * H, "owner", now=T0); self.tick("minutely", T0 + 9 * H)   # nobody was there: it is over, never started late
        self.assertEqual(self.s.promos[k]["state"], "over"); self.assertEqual(self.s.price(self.m, "tea", 400), 400); self.assertEqual(self.s.promos[i]["state"], "over")

    def test_a_held_item_is_reminded_twice_and_its_end_goes_to_a_person(self):
        i = self.s.hold(self.m, "phone", 20_000, T0 + 10 * D, who="v-ama", lang="fr", now=T0); self.assertEqual(self.s.paid_on_hold(self.m, i, 5_000), 15_000)
        for bad in (15_001, 0):
            with self.assertRaises(ValueError): self.s.paid_on_hold(self.m, i, bad)
        for n in range(1, 11): self.tick("daily", T0 + n * D)
        self.assertEqual([l["facts"]["left_minor"] for l in self.lines("hold_balance_due")], [15_000, 15_000]); self.assertEqual([l["at"] for l in self.lines("hold_balance_due")], [T0 + 7 * D, T0 + 9 * D])
        self.assertEqual(self.alerts("hold_lapsed"), [{"held": [i]}]); self.assertEqual(self.s.holds[i]["state"], "lapsed"); self.assertEqual(self.s.holds[i]["paid"], 5_000)
        j = self.s.hold(self.m, "lamp", 900, T0 + 12 * D, who="v-kofi", now=T0 + 10 * D); self.assertEqual(self.s.paid_on_hold(self.m, j, 900), 0); self.tick("daily", T0 + 11 * D); self.assertEqual(len(self.lines("hold_balance_due")), 2)

    def test_the_till_says_so_once_when_it_holds_too_much(self):
        self.s.till_line(self.m, 50_000, "owner"); self.ev("ShiftOpened", T0, shift_id=uuid7(), float_amount=10_000, currency="EUR")
        pay = lambda n, t, how="cash_received": self.ev("PaymentRecorded", t, payment_id=uuid7(), sale_id=uuid7(), method="cash", amount=n, status=how, currency="EUR")
        pay(30_000, T0 + 60); pay(90_000, T0 + 90, "pending_confirmation"); pay(10_000, T0 + 120); self.assertEqual(self.s.in_till(self.m), 50_000); self.assertEqual(self.alerts("cash_to_safe"), [])
        pay(1_500, T0 + 180); pay(2_000, T0 + 240); self.assertEqual(self.alerts("cash_to_safe"), [{"over_minor": 1_500}])            # 51,500 is 1,500 over; told once
        with self.assertRaises(ValueError): self.s.to_safe(self.m, 53_501)
        self.s.to_safe(self.m, 40_000, now=T0 + 300); self.assertEqual(self.s.in_till(self.m), 13_500); pay(40_000, T0 + 360); self.assertEqual(len(self.alerts("cash_to_safe")), 2)
        self.ev("ShiftClosed", T0 + 400, shift_id=uuid7(), counted_cash=1, expected_cash=1, currency="EUR"); self.ev("ShiftOpened", T0 + 500, shift_id=uuid7(), float_amount=7_000, currency="EUR"); self.assertEqual(self.s.in_till(self.m), 7_000)

    def test_a_recall_finds_every_sale_of_the_batch(self):
        self.s.lot_in(self.m, "yog", "B7", 24_000)
        for n, sid, who in ((2_000, "s1", "v-ama"), (1_000, "s2", None), (3_000, "s3", "v-ama"), (1_000, "s4", "v-kofi")): self.s.lot_sold(self.m, "yog", "B7", n, sid, who)
        with self.assertRaises(PermissionError): self.s.recall(self.m, "yog", "B7", "Glass", "cashier")
        with self.assertRaises(KeyError): self.s.recall(self.m, "yog", "B8", "Glass", "owner")
        r = self.s.recall(self.m, "yog", "B7", "Glass", "owner", now=T0)[0]
        self.assertEqual((r["sold"], r["on_the_shelf"], r["to_tell"], r["sales_without_a_customer"]), (7_000, 17_000, ["v-ama", "v-kofi"], ["s2"]))   # 2 + 1 + 3 + 1 = 7; 24 - 7 = 17
        self.assertEqual([d["did"]["lot"] for d in self.p.flow.drafts(self.m) if d["automation"] == "recall-list"], ["B7"]); self.assertEqual(self.p.notifier.lines, {})                             # nobody was written to

    def test_the_planned_count_starts_with_what_is_below_nothing_then_the_oldest(self):
        for shelf, items in (("A", ["a1"]), ("B", ["b1", "b2"]), ("C", ["c1"]), ("D", ["d1"])): self.s.set_shelf(self.m, shelf, items, "manager")
        count = lambda q, t: self.ev("StockCounted", t, count_id=uuid7(), product_id=q, counted_milli=5_000, device_view_milli=5_000)
        count("a1", T0 - 5 * D); count("b1", T0 - 40 * D); count("b2", T0 - 2 * D); count("c1", T0 - 50 * D); count("d1", T0 - D); self.ev("SaleRecorded", T0 - 60, **sale("d1", 9_000, 100))
        self.assertEqual(self.ran(self.tick("daily", T0), "planned-count")[0]["shelves"], ["D", "C"]); count("d1", T0 + 60); self.ev("StockReceived", T0 + 61, stock_receipt_id=uuid7(), lines=[{"product_id": "d1", "quantity_milli": 9_000}]); count("c1", T0 + 90)
        self.assertEqual(self.ran(self.tick("daily", T0 + D), "planned-count")[0]["shelves"], ["B"]); count("b1", T0 + D + 60); self.assertEqual(self.ran(self.tick("daily", T0 + 2 * D), "planned-count"), [])

    def test_slow_stock_gets_a_suggested_price_never_under_its_cost(self):
        self.got({"coat": 4_000}, T0 - 200 * D, cost=6_500); self.got({"hat": 9_000, "belt": 1_000}, T0 - 95 * D, cost=100); self.got({"new": 5_000}, T0 - 10 * D, cost=100)
        self.ev("SaleRecorded", T0 - 190 * D, **sale("coat", 1_000, 9_000)); self.ev("SaleRecorded", T0 - 92 * D, **sale("hat", 1_000, 1_999)); self.ev("SaleRecorded", T0 - 90 * D, **sale("belt", 1_000, 500))
        items = {x["product"]: x for x in self.ran(self.tick("weekly", T0), "slow-stock-price-cut")[0]["items"]}; self.assertEqual(set(items), {"coat", "hat"})            # the belt is sold out, the new one is new
        self.assertEqual((items["coat"]["suggested"], items["coat"]["left"]), (6_500, 3_000))                                        # 9,000 less 30% is 6,300, under its cost of 6,500
        self.assertEqual((items["hat"]["days_still"], items["hat"]["suggested"]), (92, 1_600))                                       # 20% of 1,999 is 399 (rounded down): 1,600

    def test_back_orders_are_filled_oldest_first_and_never_jumped(self):
        a = self.s.back_order(self.m, "fan", 4_000, now=T0); b = self.s.back_order(self.m, "fan", 5_000, now=T0 + 1); self.s.back_order(self.m, "fan", 1_000, now=T0 + 2)
        r = self.ran(self.got({"fan": 8_000}, T0 + H), "back-order-fill")[0]["fill"]; self.assertEqual([x["order"] for x in r], [a])           # 8 - 4 = 4 left: the 5 waits, and the 1 behind it too
        self.s.order_filled(self.m, a); self.ev("SaleRecorded", T0 + 2 * H, **sale("fan", 4_000, 100)); r = self.ran(self.got({"fan": 2_000}, T0 + 3 * H), "back-order-fill")[0]["fill"]; self.assertEqual([x["quantity"] for x in r], [5_000, 1_000])   # 8 - 4 + 2 = 6
        self.assertEqual(self.s.orders[b]["state"], "waiting")                                                                         # a draft fills nothing by itself

    def test_win_back_writes_only_to_who_agreed_and_only_the_owners_words(self):
        def person(at, yes):
            r = self.p.crm.create(self.m, "owner", "customer", name=f"P{at}{yes}"); rid = r["id"] if isinstance(r, dict) else r
            self.p.crm.recs[rid]["timeline"] = [{"source": "sale", "at": at, "id": "x"}]; return rid
        old, quiet, new = person(T0 - 100 * D, True), person(T0 - 100 * D, False), person(T0 - 20 * D, True)
        self.assertEqual(self.ran(self.tick("weekly", T0), "win-back"), []); self.s.win_back_message(self.m, "a" * 64, "owner"); self.p.crm.may_message = lambda m, r, c, k=False: r != quiet and c == "email"
        self.tick("weekly", T0 + 7 * D); self.assertEqual({l["person"] for l in self.lines("win_back")}, {old}); self.tick("weekly", T0 + 14 * D); self.assertEqual(len(self.lines("win_back")), 1)
        self.tick("weekly", T0 + 77 * D); self.assertEqual({l["person"] for l in self.lines("win_back")}, {old, new}); self.tick("weekly", T0 + 187 * D); self.assertEqual(len(self.lines("win_back")), 3)   # half a year later, once more

    def test_a_post_goes_at_its_time_only_after_somebody_else_said_yes(self):
        sha = "b" * 64; i = self.s.plan_post(self.m, "our-page", "LODOC-1", sha, T0 + H, "ana", now=T0); late = self.s.plan_post(self.m, "our-page", "LODOC-2", sha, T0 + H, "ana", now=T0)
        for who, code, err in (("ana", sha, PermissionError), ("maya", "c" * 64, ValueError)):
            with self.assertRaises(err): self.s.approve_post(self.m, i, code, "manager", who)
        self.s.approve_post(self.m, i, sha, "manager", "maya"); self.tick("minutely", T0 + H - 60); self.assertEqual(self.s.posts[i]["state"], "approved"); self.tick("minutely", T0 + H)
        self.assertEqual((self.s.posts[i]["state"], self.s.posts[late]["state"]), ("asked", "waiting")); self.assertEqual(self.s.post_answer(self.m, i, "posted"), "posted"); self.assertEqual(self.s.post_answer(self.m, i, "failed"), "posted")
        self.assertEqual(self.s.take_down(self.m, i, "owner"), "taking_down"); self.assertEqual(self.s.post_answer(self.m, i, "taken_down"), "taken_down")
        w = self.s.plan_post(self.m, "WhatsApp", "LODOC-3", sha, T0 + 2 * H, "ana", now=T0); self.s.approve_post(self.m, w, sha, "owner", "maya"); self.tick("minutely", T0 + 2 * H); self.assertEqual(self.s.posts[w]["state"], "failed")

    def test_changed_hours_go_to_the_listings_and_can_be_undone(self):
        self.s.details_changed(self.m, {"hours": "9-17"}, now=T0); self.s.join_listing(self.m, ["map-a", "map-b"], "owner"); self.s.details_changed(self.m, {"hours": "9-17"}, now=T0 + 1); self.s.details_changed(self.m, {"hours": "9-19"}, now=T0 + 2)
        self.assertEqual(self.s.listings[self.m]["state"], {"map-a": "pending", "map-b": "pending"}); self.assertNotIn("9-19", str([e["payload"] for e in self.p.c.store.of(self.m, "BusinessDetailsChanged", "AutomationRan")]))
        self.s.undo_listing(self.m, "owner"); self.assertEqual(self.s.listings[self.m]["now"], {"hours": "9-17"})
        with self.assertRaises(ValueError): self.s.details_changed(self.m, {"owner_phone": "1"})

    def test_ideas_come_from_the_countrys_own_holidays_once(self):
        t = 1_796_083_200                                                                                                              # 1 December 2026: Christmas is 24 days away, New Year 31
        r = self.ran(self.tick("weekly", t), "campaign-ideas")[0]; self.assertEqual([x["days_left"] for x in r["ideas"]], [24, 25, 31]); self.assertFalse(r["days_confirmed"])
        self.assertEqual(self.ran(self.tick("weekly", t + 7 * D), "campaign-ideas"), [])

    def test_another_business_sees_nothing_and_a_switched_off_one_does_nothing(self):
        i = self.s.hold(self.m, "phone", 100, T0 + D, who="v", now=T0)
        with self.assertRaises(KeyError): self.s.paid_on_hold(str(uuid.uuid4()), i, 10)
        self.p.flow.set_off(self.m, "hold-balance-reminder"); self.tick("daily", T0 + H); self.assertEqual(self.lines("hold_balance_due"), []); self.assertEqual(RULES["version"], 1)


if __name__ == "__main__":
    unittest.main()
