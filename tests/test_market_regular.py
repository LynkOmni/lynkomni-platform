"""Regular orders on LynkMarket (section 7): only what the buyer asked for, told every time. Every figure is worked by hand."""
import os, unittest, uuid
from datetime import date
from core import market as M

DAY0 = (date(2027, 1, 4) - date(1970, 1, 1)).days          # Monday 4 January 2027
at = lambda n: (DAY0 + n) * 86400 + 8 * 3600
iso = lambda d: date.fromordinal(d + date(1970, 1, 1).toordinal()).isoformat()


class Days(unittest.TestCase):
    def test_a_month_keeps_its_day(self):
        jan31 = (date(2027, 1, 31) - date(1970, 1, 1)).days
        self.assertEqual([iso(M.regular_day(jan31, "month", n)) for n in (0, 1, 2, 3, 11, 13)], ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-12-31", "2028-02-29"])
        self.assertEqual([iso(M.regular_day(DAY0, e, 3)) for e in ("week", "two_weeks")], ["2027-01-25", "2027-02-15"])

    def test_the_discount_is_rounded_once(self):
        self.assertEqual([M.regular_price(p, 500) for p in (30000, 333, 10)], [28500, 316, 9])        # 5%: 1500; 16.65 -> 17; 0.5 -> 1
        self.assertEqual([M.regular_most(28500, p) for p in (0, 10, 25)], [28500, 31350, 35625])


class Regular(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.market; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=at(0))
        self.k.set_shop(self.m, own={"rule": "fixed", "fee": 1000, "by": "own_rider"}, regular_off_bps=500); self.rice = self.price(30000)
    def price(self, n, listing=None, stock=90000): return self.k.put(self.m, "Rice", "pantry", n, on_hand_milli=stock, listing=listing, now=at(0))
    def start(self, pay="cash", most=70000, first=7, every="week", buyer="b1", **k): return self.k.start_regular(buyer, self.m, [{"listing": self.rice, "qty_milli": 2000}], "delivery", pay, every, DAY0 + first, most, now=at(0), **k)   # 2 x 285.00 + 10.00 = 580.00
    def day(self, n): self.p.flow.tick("daily", [self.m], now=at(n))
    def told(self, who="b1"): return [(l["kind"][14:], l["facts"]["total"], l["facts"]["day"] - DAY0) for l in self.p.notifier.lines.values() if l["person"] == who and l["kind"].startswith("regular_order_")]
    def orders(self): return [(o["total"], o["step"]) for o in self.k.orders.values()]
    def of(self, t): return [e["payload"] for e in self.p.c.store.of(self.m, t)]

    def test_told_three_days_before_then_placed_then_told_again(self):
        r = self.start(); self.assertEqual((r["total"], r["state"]), (58000, "on"))
        for d in range(1, 8): self.day(d)
        self.assertEqual(self.told(), [("soon", 58000, 7), ("placed", 58000, 7)]); self.assertEqual(self.orders(), [(58000, "placed")])
        for d in range(8, 15): self.day(d)
        self.assertEqual(self.orders(), [(58000, "placed")] * 2)

    def test_dearer_than_told_is_never_ordered(self):
        self.start()
        for d in range(1, 5): self.day(d)
        self.price(31000, self.rice)                                                   # 2 x 294.50 + 10.00 = 599.00, under the most but not what they were told
        for d in range(5, 8): self.day(d)
        self.assertEqual(self.told(), [("soon", 58000, 7), ("held", 59900, 7)]); self.assertEqual(self.orders(), [])
        for d in range(8, 15): self.day(d)
        self.assertEqual(self.orders(), [(59900, "placed")])                           # told 599.00 the week after, so ordered

    def test_cheaper_than_told_is_ordered_at_the_lower_price(self):
        self.start(); [self.day(d) for d in range(1, 5)]; self.price(20000, self.rice); [self.day(d) for d in range(5, 8)]; self.assertEqual(self.orders(), [(39000, "placed")])      # 2 x 190.00 + 10.00

    def test_over_the_buyers_most_is_told_once_and_not_ordered(self):
        self.start(most=58000); self.price(40000, self.rice); [self.day(d) for d in range(1, 9)]
        self.assertEqual(self.told(), [("held", 77000, 7)]); self.assertEqual(self.orders(), [])                                   # 2 x 380.00 + 10.00

    def test_skip_leaves_out_one_and_stop_ends_it_at_once(self):
        r = self.start()["regular"]; [self.day(d) for d in range(1, 5)]; self.assertEqual(self.k.skip_regular("b1", r), DAY0 + 14); [self.day(d) for d in range(5, 15)]; self.assertEqual(len(self.orders()), 1)
        with self.assertRaises(ValueError): self.k.stop_regular("b2", r)
        self.k.stop_regular("b1", r); [self.day(d) for d in range(15, 40)]; self.assertEqual(len(self.orders()), 1)
        with self.assertRaises(ValueError): self.k.skip_regular("b1", r)

    def test_missed_days_are_never_ordered_all_at_once(self):
        self.start(); self.day(1); self.day(40); self.assertEqual(self.orders(), []); [self.day(d) for d in range(41, 43)]; self.assertEqual(len(self.orders()), 1)          # day 42, told on day 40

    def test_online_waits_for_the_partner_and_each_payment_for_its_answer(self):
        r = self.start(pay="online"); self.assertEqual(r["state"], "waiting"); [self.day(d) for d in range(1, 8)]; self.assertEqual(self.orders(), [])
        i = self.of("MarketInstructionAsked")[0]; self.assertEqual((i["most"], i["every"]), (70000, "week")); self.k.provider_answer(i["payment_id"], True, now=at(8)); [self.day(d) for d in range(8, 15)]
        self.assertEqual(self.orders(), [(58000, "waiting_payment")]); pay = self.of("MarketPaymentAsked")[0]; self.assertEqual(pay["regular_id"], r["regular"])
        self.k.provider_answer(pay["payment_id"], True, now=at(14)); self.assertEqual(self.orders(), [(58000, "placed")])
        self.k.stop_regular("b1", r["regular"]); self.assertEqual(self.of("MarketInstructionEnded")[0]["payment_id"], i["payment_id"])

    def test_a_refused_instruction_never_starts(self):
        self.start(pay="online"); self.k.provider_answer(self.of("MarketInstructionAsked")[0]["payment_id"], False); [self.day(d) for d in range(1, 20)]; self.assertEqual((self.orders(), self.told()), ([], []))

    def test_what_cannot_start(self):
        self.assertEqual(self.start(most=57999), {"refused": "over_most", "total": 58000})
        with self.assertRaisesRegex(ValueError, "too_soon"): self.start(first=2)
        les = self.k.put(self.m, "Lesson", "lessons", 900, now=at(0)); self.assertEqual(self.k.start_regular("b1", self.m, [{"listing": les, "qty_milli": 1000}], "at_business", "cash", "week", DAY0 + 7, 900, now=at(0))["refused"], "not_this_kind")
        self.k.set_shop(self.m, own={"rule": "free", "by": "own_rider"})
        with self.assertRaises(ValueError): self.start()
        self.assertNotIn("b1", {v for e in self.p.c.store.since(self.m) for v in map(str, e["payload"].values())})


if __name__ == "__main__":
    unittest.main()
