"""LynkSaver in LynkMarket and on a Storefront (SAVER everywhere, area market.basket). Every expected figure is worked by hand beside it."""
import os, unittest, uuid
from unittest import mock

from core import market as M, saver_areas, saver_tool as R

T0, D, AREA = 1_800_000_000, 86400, "market.basket"


class Basket(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.s, self.m = self.p.market, self.p.saver_tool, str(uuid.uuid4())
        self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0); self.p.shared.set_role(self.m, "ana", "manager", "boss")
        self.k.set_shop(self.m, own={"rule": "fixed", "fee": 1500, "by": "own_rider"}, returns={"days": 14, "who_pays": "buyer"}, regular_off_bps=800)
        self.a, self.b, self.c = (self.k.put(self.m, n, "pantry", 10000, on_hand_milli=9000, now=T0) for n in ("Rice", "Oil", "Salt"))
        q = mock.patch.dict(saver_areas.REGISTER["law_checked"], {self.p.c.profile(self.m)["country"]: [AREA]}); q.start(); self.addCleanup(q.stop)

    def on(self, steps=((2, 500), (3, 1000)), now=T0):
        self.assertEqual(self.s.keep(self.m, "ana", {**R.start(AREA, "r1", "Take three"), "steps": [list(x) for x in steps]}, now), []); self.s.effect(self.m, "ana", "r1", [])
        self.assertEqual(self.s.switch_on(self.m, "ana", "r1", R.full_rate(AREA, self.s.tier(self.m, AREA)), self.s.day(self.m, now), now), "")
    def items(self, *ids): return [{"listing": x, "qty_milli": 1000} for x in ids or (self.a, self.b, self.c)]
    def of(self, t): return [e["payload"] for e in self.p.c.store.of(self.m, t)]
    def got(self, total, pay="online", way="pickup", t=T0, to=("accepted", "ready"), items=None):
        v = self.k.order("b1", self.m, items or self.items(), way, pay, total, str(uuid.uuid4()), now=t); o = v["order"]
        if pay == "online": self.k.provider_answer(v["payment"], True, now=t)
        for x in to: self.k.shop_moves(self.m, o, x, now=t)
        if to: self.assertTrue(self.k.hand_over(self.m, o, self.k.hand_code("b1", o), now=t)["ok"])
        return o

    def test_the_price_is_shown_before_paying_and_the_delivery_is_never_cut(self):
        """Three at 100.00 with 10% off: 270.00; the delivery stays 15.00."""
        self.assertEqual(self.k.quote(self.m, self.items(), "pickup", now=T0)["total"], 30000); self.assertIsNone(self.k.quote(self.m, self.items(), "pickup", now=T0)["saver"]); self.on()
        q = self.k.quote(self.m, self.items(), "delivery", now=T0); self.assertEqual((q["goods"], q["delivery"], q["total"]), (27000, 1500, 28500)); self.assertEqual([x["off"] for x in q["lines"]], [1000] * 3)
        self.assertEqual({k: q["saver"][k] for k in ("count", "saved", "percent")}, {"count": 3, "saved": 3000, "percent": 10})
        self.assertEqual(self.k.quote(self.m, self.items(self.a), "pickup", now=T0)["saver"]["next"], {"more": 1, "up_to_bps": 500})
        with mock.patch.dict(saver_areas.REGISTER["law_checked"], clear=True): self.assertEqual(self.k.quote(self.m, self.items(), "pickup", now=T0)["total"], 30000)

    def test_medicine_alcohol_books_and_baby_goods_stay_out(self):
        self.on(); book = self.k.put(self.m, "Novel", "books_and_stationery", 10000, now=T0); q = self.k.quote(self.m, self.items(self.a, book), "pickup", now=T0); self.assertEqual((q["total"], q["saver"]["saved"]), (20000, 0))
        q = self.k.quote(self.m, self.items(self.a, self.b, book), "pickup", now=T0); self.assertEqual((q["total"], q["lines"][2].get("off")), (29000, None))      # 5% off two = 190.00, and the book at 100.00
        self.assertLessEqual(set(saver_areas.MARKET_GOODS), set(M.MARKET["categories"])); self.assertLessEqual(set(saver_areas.MARKET_GOODS.values()), set(saver_areas.NEVER_GOODS))

    def test_the_share_counts_once_and_only_when_it_is_paid(self):
        """After the free days on Free: 2% of 180.00 (270.00 less the dearest at 90.00) = 3.60; cash joins the bill, online the partner takes it."""
        self.on(); t = T0 + 40 * D; f = R.full_rate(AREA, self.s.tier(self.m, AREA)); self.k.order("b1", self.m, self.items(), "pickup", "online", 27000, "w", now=t); self.assertEqual(self.of("SaverGiven"), [])
        self.got(27000, t=t); self.got(27000, "cash", t=t); self.assertEqual([(x["saved"], x["share"], x["taken_by"]) for x in self.of("SaverGiven")], [(3000, 18000 * f // 10000, "partner"), (3000, 18000 * f // 10000, "bill")])

    def test_one_item_returned_pays_back_what_was_paid_less_the_price_of_what_is_kept(self):
        """270.00 paid; two kept at 5% off are 190.00, so 80.00 back; then one kept is 100.00, so 90.00; then the last 100.00: 270.00 in all."""
        self.on(); o = self.got(27000, t=T0); back = []
        for x in (self.a, self.b, self.c):
            r = self.k.ask_return("b1", o, x, T0 + 1); self.k.move_return(self.m, r, "accepted", now=T0 + 1); b = self.k.move_return(self.m, r, "back", now=T0 + 1); back.append(self.of("MarketBackDue")[-1]["amount"])
            self.k.provider_answer(self.k.give_back(self.m, b), True)
        self.assertEqual(back, [8000, 9000, 10000]); self.assertEqual(sum(x["refund"] for x in self.of("SaverGivenBack")), 27000); self.assertEqual(self.s.month(self.m, self.s.day(self.m, T0)[:7])["given"], 0)

    def test_an_order_that_never_arrives_costs_the_seller_no_share(self):
        self.on(); t = T0 + 40 * D; o = self.got(27000, "cash", t=t, to=()); self.assertGreater(self.s.month(self.m, self.s.day(self.m, t)[:7])["bill"], 0)
        self.k.shop_moves(self.m, o, "refused", "out_of_stock", now=t); self.assertEqual(self.s.month(self.m, self.s.day(self.m, t)[:7])["bill"], 0)

    def test_the_bill_the_revenue_line_and_a_return_after_the_bill(self):
        """Two sales of 270.00, one in cash. On Free 2% of 180.00 = 3.60 each. The bill asks 3.60; the item that comes back next month leaves two at
        190.00, 2% of 95.00 = 1.90, so 1.70 goes back: with nothing else to pay it waits, and next month it lowers the bill."""
        self.on(); t = T0 + 40 * D; bill, S, C = self.p.billing, self.s, self.p.control; day = lambda x: S.day(self.m, x); self.got(27000, t=t); o = self.got(27000, "cash", t=t); f = R.full_rate(AREA, S.tier(self.m, AREA)); one = 18000 * f // 10000
        self.assertEqual(one, 360); B, A = self.p.seller_bill, self.p.control; B.least = lambda seller, cur: 100
        self.assertEqual(bill.invoice(self.m, day(t)[:7])["lines"], [])                                       # the plans' own bill never holds the share
        row = lambda v="year", by="service": C.saver_line(v, by); y = row(); self.assertEqual(sum(r["earned"] for r in y), 720); self.assertEqual(sum(r["received"] for r in y), 360)      # the partner's at once, the bill's when it is paid
        i, = B.close(day(t)[:7], t + 40 * D); self.assertEqual([(x["source"], x["amount"]) for x in B.b.get(i)["lines"]], [("saver", 360)]); self.assertEqual(B.close(day(t)[:7], t + 40 * D), [])
        B.paid(i, "p1", 360, t + 41 * D); B.paid(i, "p1", 360, t + 42 * D); self.assertEqual(sum(r["received"] for r in row()), 720)
        late = t + 12 * D; r = self.k.ask_return("b1", o, self.a, late); self.k.move_return(self.m, r, "accepted", now=late); self.k.move_return(self.m, r, "back", now=late)
        self.assertEqual([x["amount"] for _, x in B.l.items() if not x["bill"]], [-170]); nxt = day(late)[:7]
        if nxt != day(t)[:7]: self.assertEqual(B.close(nxt, t + 80 * D), [])                                  # below nothing: it waits and lowers the next bill
        self.got(27000, "cash", t=late + 1); self.got(27000, "cash", t=late + 2); n = [i for i in B.close(day(late + 40 * D)[:7], t + 120 * D)]; self.assertEqual([B.b.get(x) and sum(l["amount"] for l in B.b.get(x)["lines"]) for x in n], [720 - 170])
        self.assertEqual(sum(r["earned"] for r in row()), 1440 - 170)
        self.assertEqual(sum(r["earned"] for r in row("day")), sum(r["earned"] for r in row("month"))); self.assertTrue(all(r["suppressed"] and r["earned"] is None for r in row(by="country")))       # one seller in a country is never shown
        self.assertNotIn("saver", str([e["payload"]["stream"] for e in self.p.c.store.of("_company", "revenue.earned") if e["payload"]["stream"].startswith("subscription")]))

    def test_our_own_side_is_shown_and_never_added(self):
        """LynkPOS Plus and LynkStock Plus: what was paid without the dearer one is the own side."""
        for f in ("lynkpos", "lynkstock"): self.p.billing.set_plan(self.m, f, "plus")
        b = self.p.billing.bill(self.m); self.p.billing.invoice(self.m, "2027-03"); rows = self.p.control.saver_line("month"); cheap = min(l["amount_minor"] for l in b["lines"])
        self.assertEqual([(r["group"], r["own"], r["earned"]) for r in rows], [("plans", cheap, 0)]); self.assertEqual(sum(r["usd_minor"] for r in self.p.control.revenue("stream") if r["usd_minor"]), b["total_minor"])
        with self.assertRaises(ValueError): self.p.control.saver_line("quarter")

    def test_a_regular_order_gets_the_bigger_discount_never_both(self):
        """8% off for regular orders beats 5% for two (184.00); 10% for three beats it (270.00)."""
        self.on(); Q = lambda *x: self.k.quote(self.m, self.items(*x), "pickup", now=T0, _off=800)
        two = Q(self.a, self.b); self.assertEqual((two["total"], two["saver"]), (18400, None)); three = Q(self.a, self.b, self.c); self.assertEqual((three["total"], three["saver"]["saved"]), (27000, 3000))

    def test_a_line_never_goes_below_nothing(self):
        for off in (1001, -1, 1.5): self.assertIsNone(M.totals([{"price": 1000, "qty_milli": 1000, "off": off}], "pickup"))
        self.assertEqual(M.totals([{"price": 1000, "qty_milli": 1000, "off": 100}], "pickup")["total"], 900)


if __name__ == "__main__": unittest.main()
