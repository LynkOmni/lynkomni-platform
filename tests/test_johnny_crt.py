"""Johnny's CRT-01 to CRT-32 (section 7, beat the leader for LynkCart): thirty-two difficult days at a checkout, on LynkCart's real engine used
on its own. Johnny works at Microsoft; the shops, buyers and figures are invented samples in US cents. Every expected figure is worked by
hand beside it (TST-001)."""
import json, os, unittest, uuid
from unittest import mock
from core import cart as K, checkout as C

T0, MIN, H, D = 1_800_000_000, 60, 3600, 86400          # 15 January 2027, 08:00 UTC
DAY0 = T0 // D


class Crt(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.c, self.co = self.p.cart, self.p.checkout; self.m = self.shop()

    def shop(self, country="XX", cur="USD"):
        m = str(uuid.uuid4()); self.p.business.create(m, "Contoso Shop", "shop", country, cur, now=T0); return m
    def tier(self, n):
        from services.billing import FEATURES
        fs, old = {}, self.p.billing.entitlement
        for d in FEATURES["lynkcheckout"][:n + 1]: fs.update(d)
        x = mock.patch.object(self.p.billing, "entitlement", lambda a, f, service=None: fs if f == "lynkcheckout" else old(a, f, service)); x.start(); self.addCleanup(x.stop)
    def line(self, ref, price, qty=1000, bp=0): return {"ref": ref, "price": price, "qty": qty, "tax_bp": bp}
    def basket(self, *lines, m=None, now=T0, **k): return self.c.make(m or self.m, "owner", list(lines), now=now, **k)["code"]
    def card(self, amount, m=None):
        i = str(uuid.uuid4()); self.p.c.store.append(m or self.m, "dev-1", "GiftCardSold", {"card_id": i, "amount": amount, "currency": "USD", "method": "cash", "top_up": False}); return i
    def yes(self, code, total, way="visa", now=T0, **k):
        r = self.c.pay(code, total, way, now=now, **k); self.assertIn("payment", r, r); self.assertEqual(self.co.provider_answer(r["payment"], True, now=now), "confirmed"); return r["payment"]
    def of(self, kind, m=None): return [e["payload"] for e in self.p.c.store.of(m or self.m, kind)]
    def no(self, f, *a, **k):
        with self.assertRaises(ValueError) as e: f(*a, **k)
        return str(e.exception)

    def test_crt_01_an_order_of_two_hundred_lines_adds_up_to_the_cent(self):
        """200 lines of 1 item at 9.99 with 8.88% tax and 7% off the order."""
        r = K.summary([self.line(f"i{n}", 999, 1000, 888) for n in range(200)], False, {"off_bp": 700}, 1500, 250)
        # goods 200 x 999 = 199,800; 7% = 13,986, which is 69.93 a line: 69 each and 186 lines carry one more (13,986 - 13,800)
        self.assertEqual((r["goods"], r["discount"], [x["discount"] for x in r["lines"]].count(70)), (199800, 13986, 186))
        # a line of 929 (999 - 70): tax 8.88% = 82.50 -> 82; of 930: 82.58 -> 83. 186 x 82 + 14 x 83 = 15,252 + 1,162 = 16,414
        self.assertEqual(929 * 888, 824952); self.assertEqual(r["tax"], 16414)
        self.assertEqual(r["total"], 199800 - 13986 + 16414 + 1500 + 250)                       # 203,978
        self.assertEqual(r["total"], 203978); self.no(K.summary, [self.line("x", 1)] * 201, False)

    def test_crt_02_two_tax_rates_inside_the_price_and_a_free_item(self):
        """A laptop at 1,180.00 with 18% inside, a book at 105.00 with 5% inside and a free cable."""
        r = K.summary([self.line("laptop", 118000, 1000, 1800), self.line("book", 10500, 1000, 500), self.line("cable", 0, 1000, 1800)], True)
        self.assertEqual([x["tax"] for x in r["lines"]], [18000, 500, 0])                        # 118,000 / 1.18 = 100,000; 10,500 / 1.05 = 10,000
        self.assertEqual(r["total"], 128500)

    def test_crt_03_the_price_changes_while_the_buyer_reads(self):
        """The buyer saw 100.00; a code ended before they pressed Pay. Nothing is charged at a price they did not see."""
        self.c.set_code(self.m, "FLASH", off_bp=2000, ends_at=T0 + 10 * MIN); code = self.basket(self.line("chair", 12500))
        self.assertEqual(self.c.use_code(code, "flash", now=T0)["total"], 10000)                 # 12,500 - 2,500
        self.assertEqual(self.c.pay(code, 10000, "visa", now=T0 + 10 * MIN), {"refused": "price_changed", "total": 12500}); self.assertEqual(self.of("CheckoutPaymentAsked"), [])
        self.yes(code, 12500, now=T0 + 11 * MIN)

    def test_crt_04_the_last_hundred_uses_of_a_code_in_a_rush(self):
        """120 buyers press Pay in the same minute with a code good for 100."""
        self.c.set_code(self.m, "FIRST100", off=1000, most_uses=100); got = []
        codes = [self.basket(self.line("lamp", 5000)) for _ in range(120)]
        for x in codes: self.c.use_code(x, "FIRST100", now=T0)
        for n, x in enumerate(codes): got.append(self.c.pay(x, 4000, "visa", f"b{n}", now=T0))
        self.assertEqual((sum("payment" in g for g in got), sum(g.get("refused") == "price_changed" for g in got)), (100, 20))
        for g in got[:7]: self.co.provider_answer(g["payment"], False, "declined", now=T0 + 5)   # 7 declined: 7 uses are free again
        again = [self.c.use_code(x, "FIRST100", now=T0 + 6).get("total") for x in codes[100:]]; self.assertEqual(again, [4000] * 20)
        self.assertEqual(sum("payment" in self.c.pay(x, 4000, "visa", f"c{n}", now=T0 + 6) for n, x in enumerate(codes[100:])), 7)

    def test_crt_05_one_gift_card_in_two_browsers(self):
        """The same 50.00 card is typed in two windows for two orders of 80.00. It is spent once."""
        card = self.card(5000); a, b = self.basket(self.line("bag", 8000)), self.basket(self.line("bag", 8000)); typed = K.card_code(card)
        self.assertEqual(self.c.add_card(a, typed, T0)["rest"], 3000); self.assertEqual(self.c.add_card(b, typed, T0)["rest"], 3000)
        pid = self.c.pay(a, 8000, "visa", now=T0)["payment"]
        r = self.c.pay(b, 8000, "visa", now=T0 + 1); self.assertEqual(r["rest"], 8000)           # the card is held for the first order
        self.co.provider_answer(pid, True, now=T0 + 2); self.co.provider_answer(r["payment"], True, now=T0 + 3)
        self.assertEqual(self.p.office_money.balance(self.m, card), 0); self.assertEqual([x["amount"] for x in self.of("VoucherRedeemed")], [5000]); self.assertEqual(self.of("StoredValueConflictFlagged"), [])

    def test_crt_06_five_cards_then_a_declined_card(self):
        """Cards of 10, 20, 30, 40 and 50.00 on an order of 200.00; the bank declines the other 50.00."""
        cards = [self.card(n * 1000) for n in (1, 2, 3, 4, 5)]; code = self.basket(self.line("desk", 20000)); self.assertEqual(self.c.use_cards(code, cards, T0)["rest"], 5000)   # 20,000 - 15,000
        pid = self.c.pay(code, 20000, "visa", now=T0)["payment"]; self.co.provider_answer(pid, False, "insufficient_funds", now=T0 + 4)
        self.assertEqual([self.p.office_money.balance(self.m, x) for x in cards], [1000, 2000, 3000, 4000, 5000]); self.assertEqual(self.co.open(code, T0 + 5)["paid"], 0)
        self.no(self.c.use_cards, code, cards + [self.card(1)], T0); self.yes(code, 20000, now=T0 + 9); self.assertEqual(sum(self.p.office_money.balance(self.m, x) for x in cards), 0)

    def test_crt_07_the_button_is_pressed_twice(self):
        """A double tap never asks the bank twice, and the provider's repeated answer counts once."""
        code = self.basket(self.line("tv", 40000)); r = self.c.pay(code, 40000, "visa", now=T0); self.assertEqual(self.no(self.c.pay, code, 40000, "visa", now=T0), "already_waiting")
        for _ in range(3): self.co.provider_answer(r["payment"], True, now=T0 + 3)
        self.assertEqual(self.co.open(code, T0 + 4)["paid"], 40000); self.assertEqual(len(self.of("CartPaid")), 1); self.assertEqual(self.no(self.c.pay, code, 40000, "visa", now=T0 + 5), "paid")

    def test_crt_08_the_last_item_and_a_late_yes(self):
        """One coat left. A second buyer waits; the first one's bank answers after the hold ended and the coat was sold."""
        self.c.set_stock(self.m, "coat", 1000); a, b = self.basket(self.line("coat", 9000)), self.basket(self.line("coat", 9000))
        pid = self.c.pay(a, 9000, "visa", now=T0)["payment"]; self.assertEqual(self.c.pay(b, 9000, "visa", now=T0 + 60), {"refused": "not_enough_stock", "ref": "coat"})
        late = T0 + 16 * MIN; self.yes(b, 9000, now=late); self.assertEqual(self.c.on_hand[(self.m, "coat")], 0)          # a hold lasts 15 minutes
        self.co.provider_answer(pid, True, now=late + 1)                                       # money taken is served: the owner is told one coat is missing
        self.assertEqual([(x["product_id"], x["short_milli"]) for x in self.of("StockConflictFlagged")], [("coat", 1000)])

    def test_crt_09_three_items_and_one_is_short(self):
        """Nothing is half held: with 2 of 3 items there, no item is kept from other buyers."""
        for r, q in (("a", 5000), ("b", 5000), ("c", 1000)): self.c.set_stock(self.m, r, q)
        code = self.basket(self.line("a", 100, 2000), self.line("b", 100, 2000), self.line("c", 100, 2000)); self.assertEqual(self.c.pay(code, 600, "visa", now=T0)["ref"], "c")
        self.assertEqual([self.c._holds(self.m).held(r, T0) for r in "abc"], [0, 0, 0])

    def test_crt_10_a_saved_card_in_the_wrong_hands(self):
        """A thief has the buyer's phone. A first use, a much larger amount and a long pause all ask for proof."""
        i = self.c.keep_way("ana", "visa", "prv_1", "4242", True, T0); pay = lambda amount, now, tok=None: self.c.pay(self.basket(self.line("x", amount), now=now), amount, buyer="ana", saved=i, stepup_token=tok, now=now)
        self.assertEqual(pay(5000, T0), {"refused": "step_up"})
        with mock.patch.object(self.p.account.ways, "step_up_valid", lambda tok, act, now=None, person=None: tok == "ok" and person == "ana"): r = pay(5000, T0, "ok")
        self.co.provider_answer(r["payment"], True, now=T0)
        self.assertIn("payment", pay(10000, T0 + D)); self.assertEqual(pay(10001, T0 + D), {"refused": "step_up"})        # at most twice the most ever paid with it: 2 x 5,000
        self.assertEqual(pay(100, T0 + 90 * D), {"refused": "step_up"})                         # unused for 90 days
        self.assertEqual(self.no(self.c.pay, self.basket(self.line("x", 5)), 5, buyer="bob", saved=i, now=T0), "unknown way")
        self.assertNotIn("prv_1", json.dumps(self.c.ways(self.basket(self.line("x", 5)), "ana", T0)))                 # the page never gets the provider's reference

    def test_crt_11_a_buyer_in_euros_and_a_rate_that_moves(self):
        """An order of 199.99 shown in euros at 0.9137. The buyer goes for lunch."""
        code = self.basket(self.line("phone", 19999)); self.c.set_rate("USD", "EUR", 9137, 10000, "sample bank", T0); q = self.c.in_currency(code, "EUR", T0)
        self.assertEqual((q["amount"], q["until"] - T0), (18273, 15 * MIN))                      # 19,999 x 0.9137 = 18,273.09
        self.assertEqual(self.c.pay(code, 19999, "visa", quoted="EUR", now=T0 + H), {"refused": "rate_ended"}); self.c.set_rate("USD", "EUR", 9200, 10000, "sample bank", T0 + H)
        self.assertEqual(self.c.in_currency(code, "EUR", T0 + H)["amount"], 18399)               # 18,399.08
        self.assertEqual(self.c.pay(code, 19999, "visa", quoted="EUR", now=T0 + H + 1)["charged"], {"amount": 18399, "currency": "EUR"})
        self.assertIsNone(self.c.in_currency(self.basket(self.line("x", 1), now=T0 + 3 * D), "EUR", T0 + 3 * D)); self.assertIsNone(self.c.in_currency(self.basket(self.line("x", 1)), "JPY", T0))      # too old, and never known: not shown

    def test_crt_12_the_quote_was_for_another_total(self):
        """The buyer adds an item after seeing the price in euros. The old euro price is not used."""
        self.c.set_rate("USD", "EUR", 9000, 10000, "sample bank", T0); code = self.basket(self.line("cup", 1000), offers=[self.line("tray", 500)]); self.assertEqual(self.c.in_currency(code, "EUR", T0)["amount"], 900)
        self.assertEqual(self.c.add_offer(code, "tray", True, T0)["total"], 1500); self.assertEqual(self.c.pay(code, 1500, "visa", quoted="EUR", now=T0), {"refused": "rate_ended"})
        self.assertEqual(self.c.in_currency(code, "EUR", T0)["amount"], 1350); self.assertIn("charged", self.c.pay(code, 1500, "visa", quoted="EUR", now=T0))

    def test_crt_13_a_year_of_payments_from_the_thirty_first(self):
        """A monthly plan that starts on 31 January 2027: months without a 31st pay on their last day, and nothing drifts."""
        import datetime as dt
        start = (dt.date(2027, 1, 31) - dt.date(1970, 1, 1)).days; days = [dt.date(1970, 1, 1) + dt.timedelta(K.plan_day(start, 0, "month", n)) for n in range(13)]
        self.assertEqual([d.day for d in days], [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31, 31]); self.assertEqual(days[12], dt.date(2028, 1, 31))

    def test_crt_14_five_hundred_subscribers_and_a_price_rise(self):
        """500 buyers at 10.00, each agreed to 12.00. The price goes to 11.00, then to 13.00."""
        self.tier(2); code = self.c.make_plan(self.m, "owner", "Newsletter", 1000, "month", 0, 1200, T0)["code"]
        ids = [self.c.join_plan(code, f"b{n}", True, T0)["plan"] for n in range(500)]
        for i in ids: self.c.instruction_answer(i, True, T0)
        x = self.c.sold_plans(self.m, T0)[0]["id"]; at = lambda n: K.plan_day(DAY0, 0, "month", n) * D
        first = self.c.plans_day(self.m, at(0)); self.assertEqual(sum(y["amount"] for y in first if y["what"] == "pay"), 500000)        # 500 x 1,000: no free days, and the page they agreed on named today and the amount
        self.c.price_plan(self.m, x, 1100); self.c.plans_day(self.m, at(1) - 3 * D); due = self.c.plans_day(self.m, at(1)); self.assertEqual((len(due), sum(y["amount"] for y in due if y["what"] == "pay")), (500, 550000))   # 500 x 1,100
        self.c.price_plan(self.m, x, 1300); self.assertEqual(self.c.sold_plans(self.m, at(1))[0]["over"], 500)
        for i in ids[:200]: self.c.agree_more(self.c.plans[i]["buyer"], i, 1300)
        self.c.plans_day(self.m, at(2) - 3 * D); due = self.c.plans_day(self.m, at(2)); self.assertEqual((sum(y["what"] == "pay" for y in due), sum(y["why"] == "over_most" for y in due)), (200, 300))

    def test_crt_15_the_service_was_down_for_two_months(self):
        """Missed payments are never taken all at once when it comes back."""
        self.tier(2); i = self.c.start_plan(self.m, "ana", 1000, "month", 0, 1000, "club", T0)["plan"]; self.c.instruction_answer(i, True, T0)
        back = (K.plan_day(DAY0, 0, "month", 2) + 5) * D; self.assertEqual(self.c.plans_day(self.m, back), []); nxt = K.plan_day(DAY0, 0, "month", 3)
        self.assertEqual([y["what"] for y in self.c.plans_day(self.m, (nxt - 2) * D)], ["tell"]); self.assertEqual([(y["what"], y["amount"]) for y in self.c.plans_day(self.m, nxt * D)], [("pay", 1000)]); self.assertEqual(len(self.c.plans[i]["paid"]), 1)

    def test_crt_16_someone_points_at_a_famous_domain(self):
        """A seller asks for addresses that are not theirs; a record found once is checked again."""
        self.tier(3)
        for bad in ("lynkomni.com", "pay.lynkomni.com", "PAY.LYNKOMNI.COM.", "shop.lynkomni.example", "10.0.0.1", "a..b", "shop/pay.example", "-x.example"): self.assertIn("domain", self.no(self.c.ask_domain, self.m, bad))
        other = self.shop(); rec = self.c.ask_domain(self.m, "pay.contoso.example"); self.assertTrue(self.c.check_domain(self.m, ["v=spf1", rec["value"]])); self.assertIn("another business", self.no(self.c.ask_domain, other, "PAY.Contoso.example"))
        self.assertFalse(self.c.check_domain(self.m, ["v=spf1"])); self.assertTrue(self.c.address(self.m, "z").startswith("https://pay.lynkomni.com/"))      # the record is gone: buyers go to the safe address
        rec2 = self.c.ask_domain(other, "pay.contoso.example"); self.assertNotEqual(rec2["value"], rec["value"]); self.assertTrue(self.c.check_domain(other, [rec2["value"]]))

    def test_crt_17_where_buyers_stop_by_way_to_pay(self):
        """40 buyers by card (32 paid), 25 by bank transfer (10 paid) and 3 by QR."""
        ways = self.c.ways(self.basket(self.line("x", 1)), None, T0)["ways"]; plan = [("visa", 40, 32), ("bank_transfer", 25, 10), ("qr", 3, 3)]; self.assertTrue({w for w, _, _ in plan} <= set(ways)); n = 0
        for way, all_, paid in plan:
            for i in range(all_):
                n += 1; code = self.basket(self.line("x", 100)); self.c.opened(code, f"v{n}", T0); self.c.went_on(code, f"v{n}", T0); self.co.provider_answer(self.c.pay(code, 100, way, now=T0)["payment"], i < paid, "declined", now=T0)
        f = self.c.figures(self.m, T0); self.assertEqual({r["key"]: r["paid_of_100"] for r in f["ways"]["rows"]}, {"visa": 800, "bank_transfer": 400})          # 32/40 = 80.0; 10/25 = 40.0
        self.assertEqual(f["ways"]["hidden"], 3); r = f["page"]["rows"][0]; self.assertEqual((r["opened"], r["paid"], r["paid_of_100"], r["lost_at"]), (68, 45, 662, "paid"))     # 45/68 = 66.2; the 23 lost all stopped at the bank

    def test_crt_18_a_test_is_not_won_by_luck(self):
        """Layout A sold to 52 of 1,000, B to 71 of 1,000. It looks 37% better, and it is still chance."""
        # d = 71,000 - 52,000 = 19,000; pooled 123 of 2,000: z^2 = 19,000^2 x 2,000 / (10^6 x 123 x 1,877) = 3.13, under 3.8416
        self.assertEqual(K.compare({"n": 1000, "paid": 52}, {"n": 1000, "paid": 71}), "no_difference")
        # ten times the visitors: z^2 = 31.3
        self.assertEqual(K.compare({"n": 10000, "paid": 520}, {"n": 10000, "paid": 710}), "b")

    def test_crt_19_nothing_personal_leaves_the_checkout(self):
        """A whole order with a name-like buyer, a card, a code and a saved way: read every event written."""
        self.c.set_code(self.m, "SECRET1", off=100); card = self.card(500); i = self.c.keep_way("maria.gonzalez", "visa", "prv_secret", "4242", True, T0); made = self.c.make(self.m, "owner", [self.line("ring", 5000)], ways={"pickup": 0, "delivery": 700}, now=T0); code = made["code"]
        self.c.use_code(code, "SECRET1", "maria.gonzalez", T0); self.c.add_card(code, K.card_code(card), T0); self.c.opened(code, "browser-77", T0); v = self.c.receive(code, "delivery", T0); self.assertEqual((v["total"], v["rest"]), (5600, 5100))       # 5,000 - 100 + 700; less 500 on the card
        with mock.patch.object(self.p.account.ways, "step_up_valid", lambda *a, **k: True): self.co.provider_answer(self.c.pay(code, 5600, buyer="maria.gonzalez", saved=i, now=T0)["payment"], True, now=T0)
        log = json.dumps(self.p.c.store.since(self.m))
        for secret in ("maria", "prv_secret", "4242\"", "SECRET1", "browser-77", code): self.assertNotIn(secret, log)

    def test_crt_20_a_day_of_sales_adds_up(self):
        """1,000 orders of 12.50 with 3 ways to receive; every tenth is declined, every fifth paid order has a tip of 1.00."""
        m, total, tips, paid = self.m, 0, 0, 0
        for n in range(1000):
            code = self.basket(self.line("meal", 1250), ways={"pickup": 0, "delivery": 300}); v = self.c.receive(code, "delivery" if n % 2 else "pickup", T0)
            if n % 5 == 0: v = self.c.tip(code, 100, T0)
            r = self.c.pay(code, v["total"], "visa", now=T0); self.co.provider_answer(r["payment"], n % 10 != 0, "declined", now=T0)
        got = self.of("CartPaid"); self.assertEqual(len(got), 900)                               # 100 declined
        # goods 900 x 1,250 = 1,125,000; delivery on the 500 odd orders, none declined: 150,000; tips on n = 5, 15, ... (100 orders not declined): 10,000
        self.assertEqual(sum(x["total"] for x in got), 1125000 + 150000 + 10000)

    # ---- LynkCart options, piece 1: what a seller sets on a link, and what a buyer tells the shop
    def link(self, kind, setup=None, **k):
        r = self.p.checkout_links.make(self.m, "own", "owner", kind, "Contoso launch", setup or {}, now=T0, **k); self.assertIn("code", r, r); return r

    def test_crt_21_five_hundred_boxes_and_not_one_more(self):
        """A link limited to 500 payments. Each buyer takes 2 boxes at 18.00 and 1 candle at 4.25; every eighth payment is declined."""
        L = self.p.checkout_links; code = self.link("sale", {"times": 500, "closed": "All gone.", "goods": [{"ref": "box", "name": "Box", "price": 1800, "least": 0, "most": 4}, {"ref": "candle", "name": "Candle", "price": 425, "least": 1, "most": 9}]})["code"]; n = 0
        while True:
            r = L.order(code, picked={"box": 2, "candle": 1}, seen=4025, now=T0 + n)                      # 2 x 1,800 + 425 = 4,025
            if "refused" in r: break
            n += 1; self.co.provider_answer(r["payment"], n % 8 != 0, reason="declined", now=T0 + n)
        # after 571 tries 71 were declined (571 / 8 = 71.4) and 500 paid; the 572nd is told it is over
        self.assertEqual((n, r["refused"], L.page(code, T0 + n)["closed"]), (571, [["link", "full"]], "All gone.")); self.assertEqual(sum(p["amount"] for p in self.co.pays.values() if p["state"] == "confirmed"), 2012500)      # 500 x 4,025

    def test_crt_22_seven_people_share_ten_thousand(self):
        """10,000.00 between 7: 1,000,000 / 7 = 142,857 and 1 left over. All seven tap at once, two are declined and try again."""
        L = self.p.checkout_links; made = self.link("collect", amount=1000000, members=7); code = made["code"]; asked = [L.order(code, now=T0 + i) for i in range(7)]
        self.assertEqual([a["amount"] for a in asked], [142858] + [142857] * 6); self.assertEqual(L.order(code, now=T0 + 8)["refused"], [["link", "all_waiting"]])      # an eighth person pays nothing twice
        for i, a in enumerate(asked): self.co.provider_answer(a["payment"], i not in (0, 4), reason="limit", now=T0 + 20)
        again = [L.order(code, now=T0 + 30 + i) for i in range(2)]; self.assertEqual([a["amount"] for a in again], [142858, 142857])
        for a in again: self.co.provider_answer(a["payment"], True, now=T0 + 40)
        self.assertEqual((L.page(code, T0 + 41)["state"], self.co.links[made["link"]]["paid"]), ("paid", 1000000))

    def test_crt_23_what_a_buyer_tells_is_sealed_logged_and_gone(self):
        """A buyer types a card number in Arabic digits into a question, puts it right, and asks later who saw the address."""
        L = self.p.checkout_links; code = self.link("pay_link", {"asks": {"name": "must", "address": "must"}, "questions": [{"text": "Anything else?", "kind": "text"}]}, amount=9900)["code"]
        me = {"name": "Maria Gonzalez", "address": "One Microsoft Way", "country": "XX"}; bad = L.order(code, {**me, "answers": ["٤١١١ ١١١١ ١١١١ ١١١١"]}, amount=9900, now=T0); self.assertEqual(bad["refused"], [["q:0", "private"]])
        pid = L.order(code, {**me, "answers": ["Ring twice"], "birthday": "1 May"}, amount=9900, now=T0)["payment"]; self.co.provider_answer(pid, True, now=T0 + 1)
        self.assertEqual(L.told(self.m, "c", "cashier", pid, T0 + 2), {"name": "Maria Gonzalez", "address": "One Microsoft Way", "country": "XX", "answers": [["Anything else?", "Ring twice"]]})      # the birthday nobody asked for was never kept
        with self.assertRaises(PermissionError): L.told(self.m, "r", "rider", pid)
        self.assertEqual(len(self.of("CheckoutAnswersOpened")), 1); log = json.dumps(self.p.c.store.since(self.m), ensure_ascii=False)
        for secret in ("Maria", "Microsoft Way", "Ring twice", code): self.assertNotIn(secret, log)
        L.tick(T0 + 1 + 90 * D); self.assertEqual(L.told(self.m, "c", "owner", pid), {})

    def test_crt_24_the_last_one_and_new_terms_in_the_same_minute(self):
        """One chair left, two buyers, and the shop changes its terms while the second is reading."""
        L = self.p.checkout_links; L.set_policies(self.m, "own", "owner", terms="Delivery in 5 days.", now=T0); self.c.set_stock(self.m, "chair", 1000)
        code = self.link("sale", {"agree": True, "goods": [{"ref": "chair", "name": "Chair", "price": 24900, "least": 1, "most": 2}]})["code"]; v1 = L.page(code, T0)["version"]
        a = L.order(code, {"agreed": True, "version": v1}, {"chair": 1}, now=T0 + 5)["payment"]; self.assertEqual(L.order(code, {"agreed": True, "version": v1}, {"chair": 1}, now=T0 + 6), {"refused": [["goods", "not_enough"]], "ref": "chair"})
        L.set_policies(self.m, "own", "owner", terms="Delivery in 9 days.", now=T0 + 10); self.co.provider_answer(a, False, reason="declined", now=T0 + 20)                      # the chair is free again
        self.assertEqual(L.order(code, {"agreed": True, "version": v1}, {"chair": 1}, now=T0 + 21)["refused"], [["agree", "changed"]]); v2 = L.page(code, T0 + 22)["version"]
        b = L.order(code, {"agreed": True, "version": v2}, {"chair": 1}, now=T0 + 23)["payment"]; self.co.provider_answer(b, True, now=T0 + 30); self.assertEqual((self.c.on_hand[(self.m, "chair")], L.orders[b]["agreed"], v1 != v2), (0, v2, True))

    # ---- LynkCart options, piece 2: a link while it runs
    def test_crt_25_one_offer_in_three_places(self):
        """One link as itself, a flyer and a poster: 300 orders at 12.50 less 10 %, every tenth declined, every fifth delivered for 3.50."""
        L = self.p.checkout_links; self.c.set_code(self.m, "SAVE10", now=T0, off_bp=1000)
        ways = [{"name": "Courier", "kind": "delivery", "fee": 350, "first": 1, "last": 3}, {"name": "Counter", "kind": "pickup", "fee": 0, "first": 0, "last": 0}]
        made = self.link("sale", {"code": "SAVE10", "receive": ways, "goods": [{"ref": "mug", "name": "Mug", "price": 1250, "least": 0, "most": 9}]}); i = made["link"]
        codes = [made["code"], *(L.again(self.m, "owner", i, T0, name=n)["code"] for n in ("Flyer", "Poster"))]; self.assertEqual(len(set(codes)), 3)
        for n in range(300):
            r = L.order(codes[n % 3], picked={"mug": 1 + n % 2}, receive="Courier" if n % 5 == 0 else "Counter", promo="SAVE10", now=T0 + n); self.assertIn("payment", r, r); self.co.provider_answer(r["payment"], n % 10 != 0, "declined", now=T0 + n)
        # each copy: 100 orders, 10 declined (all of one mug); 40 of one and 50 of two make 140 mugs at 1,125 = 157,500; 10 deliveries at 350 = 3,500; together 161,000
        self.assertEqual([(c["name"], c["paid"], c["sum"]) for c in L.copies(self.m, "owner", i)], [(None, 90, 161000), ("Flyer", 90, 161000), ("Poster", 90, 161000)])
        self.assertEqual(sum(l[1] for e in self.of("journal.posted") if e["kind"] == "link_payment" for l in e["lines"] if l[0] == "1010"), 483000)      # 3 x 161,000, each once in the books
        self.assertEqual(self.c.codes(self.m)[0]["uses"], 270)

    def test_crt_26_a_course_that_fills_stops_and_grows(self):
        """Five places at 90.00. The seller stops the link while two people are paying, opens it again, and adds three places."""
        L = self.p.checkout_links; seat = {"goods": [{"ref": "seat", "name": "Seat", "price": 9000, "least": 1, "most": 1}]}; made = self.link("sale", {**seat, "times": 5}); i, code = made["link"], made["code"]
        buy = lambda n: L.order(code, picked={"seat": 1}, now=T0 + n); two = [buy(1)["payment"], buy(2)["payment"]]; self.co.stop(self.m, i, "own", T0 + 3); self.assertEqual(buy(4), {"refused": [["link", "stopped"]]})
        for x in two: self.co.provider_answer(x, True, now=T0 + 5)                                     # they had begun: their places are theirs
        self.assertEqual(L.change(self.m, "own", "owner", i, {**seat, "times": 1}, now=T0 + 6)["refused"], [["times", "below_used"]]); self.assertEqual(L.restart(self.m, "own", "owner", i, 7, T0 + 7), {})
        for n in (8, 9, 10): self.co.provider_answer(buy(n)["payment"], True, now=T0 + n)
        self.assertEqual(buy(11), {"refused": [["link", "full"]]}); self.assertEqual(L.change(self.m, "own", "owner", i, {**seat, "times": 8}, now=T0 + 12), {})
        for n in (13, 14, 15): self.co.provider_answer(buy(n)["payment"], True, now=T0 + n)
        self.assertEqual((buy(16), self.co.links[i]["paid"]), ({"refused": [["link", "full"]]}, 72000)); self.assertEqual(len(L.history(self.m, "owner", i)), 2)      # 8 x 9,000; opened again, eight places

    def test_crt_27_forty_companies_want_a_bill(self):
        """40 companies pay 900.00 each by one link that makes a bill, and the provider says every answer twice."""
        L = self.p.checkout_links; made = self.link("pay_link", {"bill": True, "asks": {"company": "must"}}, amount=900 * 100 * 40); before = len(self.of("journal.posted"))
        for n in range(40):
            r = L.order(made["code"], {"company": f"Contoso {n}", "tax": str(1000 + n)}, amount=90000, now=T0 + n); self.assertIn("payment", r, r)
            for _ in range(2): self.co.provider_answer(r["payment"], True, now=T0 + n)
        got = L.payments(self.m, "owner", made["link"], T0 + 50); self.assertEqual((len(got), len({p["bill"] for p in got}), sum(p["amount"] for p in got)), (40, 6, 3600000))      # 40 x 90,000; the free plan makes 5 bills a month, so 5 different numbers and none for the rest
        self.assertEqual((sum(bool(p["bill"]) for p in got), sum(p["no_bill"] for p in got)), (5, 35))                        # the seller is told beside each payment that has none
        self.assertEqual(sum(l[1] for e in self.of("journal.posted")[before:] if e["kind"] == "link_payment" for l in e["lines"] if l[0] == "1010"), 3150000); self.assertEqual(self.co.state(made["link"], T0 + 51), "paid")                  # 35 x 90,000 as sales, once each; the five bills post their own

    def test_crt_28_the_buyer_who_comes_back_tomorrow(self):
        """A buyer leaves, is told once and comes back; another pays the same evening and hears nothing. The one who collects is asked no address."""
        L = self.p.checkout_links; self.c.set_code(self.m, "ONCE", now=T0, off=500, each_once=True); ways = [{"name": "Courier", "kind": "delivery", "fee": 350, "first": 1, "last": 3}, {"name": "Counter", "kind": "pickup", "fee": 0, "first": 0, "last": 0}]
        code = self.link("sale", {"receive": ways, "asks": {"email": "must", "address": "must"}, "goods": [{"ref": "mug", "name": "Mug", "price": 1250, "least": 1, "most": 9}]})["code"]
        for who in ("maria@contoso.com", "Adele@contoso.com", "adele@contoso.com"): L.remind_me(code, who, now=T0)
        go = lambda who, how, promo=None, now=T0, **a: L.order(code, {"email": who, **a}, {"mug": 1}, receive=how, promo=promo, now=now)
        self.assertEqual(go("adele@contoso.com", "Courier")["refused"], [["address", "missing"]]); a = go("Adele@Contoso.com", "Counter", "once", T0 + 60); self.assertEqual(a["amount"], 750); self.co.provider_answer(a["payment"], True, now=T0 + 61)      # 1,250 - 500
        L.tick(T0 + D - 1); self.assertEqual(self.of("CheckoutReminderSent"), []); L.tick(T0 + D); L.tick(T0 + 2 * D); self.assertEqual(len(self.of("CheckoutReminderSent")), 1)      # only Maria, once
        self.assertEqual(go("adele@contoso.com", "Counter", "ONCE", T0 + D)["refused"], [["code", "already_used"]]); self.assertEqual(go("maria@contoso.com", "Courier", "ONCE", T0 + D, address="One Microsoft Way", country="XX")["amount"], 1100)      # 1,250 - 500 + 350
        self.assertNotIn("contoso.com", json.dumps(self.p.c.store.since(self.m)))

    # ---- LynkCart options, piece 3: subscriptions and currencies
    def test_crt_29_sixty_by_the_month_and_forty_by_the_year(self):
        """100 readers join on one day: 60 pay 12.00 a month, 40 pay 120.00 a year. In April the month goes up to 13.00."""
        self.tier(2); code = self.c.make_plan(self.m, "owner", "Newsletter", 1200, "month", 0, 1500, T0, other={"every": "year", "amount": 12000, "most": 12000})["code"]
        self.assertEqual(self.c.plan_page(code)["compare"], {"this": 14400, "other": 12000, "less": 2400})
        for n in range(100): self.c.instruction_answer(self.c.join_plan(code, f"b{n}", True, T0, every="month" if n < 60 else "year")["plan"], True, T0)
        i = self.c.sold_plans(self.m, T0)[0]["id"]; asked = 0
        for d in range(365):
            if d == 162: self.c.price_plan(self.m, i, 1300)                                              # 20 April, between the sixth payment and the seventh
            asked += sum(x["amount"] for x in self.c.plans_day(self.m, T0 + d * D) if x["what"] == "pay")
        self.assertEqual(asked, 60 * (6 * 1200 + 6 * 1300) + 40 * 12000)                                 # 900,000 by the month and 480,000 by the year, which kept its price
        self.assertEqual(sum(x["amount"] for x in self.c.plans_day(self.m, T0 + 365 * D) if x["what"] == "pay"), 60 * 1300 + 40 * 12000)                       # 9 November again: both pay

    def test_crt_30_a_thousand_try_it_and_seven_hundred_go(self):
        """1,000 people start 14 free days without a way to pay; 300 say yes during them, 5 of those with a way the provider refuses."""
        self.tier(2); code = self.c.make_plan(self.m, "owner", "Course", 1000, "month", 14, 1000, T0, no_way=True)["code"]; ids = [self.c.join_plan(code, f"b{n}", None, T0)["plan"] for n in range(1000)]
        for n in range(300): self.c.go_on(f"b{n}", ids[n], True, T0 + (n % 14) * D); self.c.instruction_answer(ids[n], n >= 5, T0 + (n % 14) * D)
        told, asked = [], []
        for d in range(16): done = self.c.plans_day(self.m, T0 + d * D); told += [x["plan"] for x in done if x["why"] == "free_ends"]; asked += [x for x in done if x["what"] == "pay"]
        # those not on by the notice are told once: the 700, the 5 refused, and nobody twice; 295 pay 10.00 on the day the free days end
        self.assertEqual((len(told), len(set(told)), sum(x["amount"] for x in asked)), (705, 705, 295000))
        self.assertEqual(sum(self.c.plans[i]["state"] == "stopped" for i in ids), 705); self.assertEqual(self.c.join_plan(code, "b999", None, T0 + 20 * D), {"refused": "not_agreed"})      # free days are given once

    def test_crt_31_the_machine_and_the_coffee(self):
        """A machine for 349.00 and coffee for 24.50 a month in one go; the first card is declined."""
        self.tier(2); code = self.c.make_plan(self.m, "owner", "Coffee", 2450, "month", 30, 2450, T0, once=[{"ref": "machine", "name": "Machine", "price": 34900}])["code"]
        r = self.c.join_plan(code, "maria", True, T0); way = self.c.ways(r["today"], None, T0)["ways"][0]; ask = lambda n: self.c.pay(r["today"], 34900, way, now=T0 + n)["payment"]
        self.co.provider_answer(ask(1), False, "declined", now=T0 + 2)
        with self.assertRaises(ValueError): self.c.instruction_answer(r["plan"], True, T0 + 3)
        self.assertEqual(self.c.plans_day(self.m, T0 + 30 * D), []); self.co.provider_answer(ask(4), True, now=T0 + 5); self.c.instruction_answer(r["plan"], True, T0 + 6)
        self.c.plans_day(self.m, T0 + 27 * D); self.assertEqual([(x["what"], x["amount"]) for x in self.c.plans_day(self.m, T0 + 30 * D)], [("pay", 2450)]); self.assertEqual(self.c.join_plan(code, "maria", True, T0 + 7)["refused"], "already_on")

    def test_crt_32_a_price_for_paris_and_one_for_nowhere(self):
        """A shop sells at 21.90 and sets 19.99 in euros by hand; with a code of 15 %, with delivery, and with a new price while the buyer reads."""
        L, cur = self.p.checkout_links, self.co._biz(self.m)["currency"]; self.c.set_code(self.m, "SAVE15", now=T0, off_bp=1500); self.c.set_rate(cur, "EUR", 9137, 10000, "sample bank", T0)
        ways = [{"name": "Courier", "kind": "delivery", "fee": 350, "first": 1, "last": 3}, {"name": "Counter", "kind": "pickup", "fee": 0, "first": 0, "last": 0}]; lamp = lambda eur: {"receive": ways, "goods": [{"ref": "lamp", "name": "Lamp", "price": 2190, "least": 1, "most": 9, "prices": {"EUR": eur}}]}
        made = self.link("sale", lamp(1999)); code = made["code"]; see = lambda how, promo=None: L.in_currency(code, "EUR", {"lamp": 3}, None, how, promo, T0); buy = lambda how, promo=None, n=0: L.order(code, {}, {"lamp": 3}, receive=how, promo=promo, currency="EUR", now=T0 + n)
        self.assertEqual((see("Counter")["amount"], see("Counter", "SAVE15")["amount"]), (5997, 5097))                 # 3 x 19.99; 15 % of 59.97 is 8.9955, so 9.00 off
        self.assertEqual((see("Courier")["amount"], see("Courier")["by"]), (6323, "rate"))                              # (6,570 + 350) x 0.9137 = 6,322.8
        r = buy("Counter", "SAVE15"); self.assertEqual((r["amount"], r["charged"]["amount"]), (5584, 5097))               # 65.70 less 9.855 (9.86) stays the shop's own figure in the books
        see("Counter"); self.assertEqual(L.change(self.m, "own", "owner", made["link"], lamp(2099), now=T0 + 5), {}); self.assertEqual(buy("Counter", n=6)["refused"], [["currency", "rate_ended"]])
        self.assertEqual(buy("Courier", n=16 * 60)["refused"], [["currency", "rate_ended"]]); self.assertIsNone(L.in_currency(code, "JPY", {"lamp": 3}, None, "Counter", None, T0))


if __name__ == "__main__": unittest.main()
