"""LynkCart's basket before paying (section 7): one summary that adds up exactly, codes, items beside the order, two ways for one order,
this country's ways, saved ways, the buyer's currency, subscriptions, a seller's own domain, figures and a fair test. Every figure is
worked by hand in the comment beside it."""
import json
import os
import unittest
import uuid
from unittest import mock

from core import cart as K
from services import tracking as T

T0 = T.epoch("2026-11-09T10:00:00Z")
D = 86400
RICE = {"ref": "rice", "price": 1999, "qty": 1500, "tax_bp": 1800}      # 1.5 x 19.99 = 29.985 -> 2999
BREAD = {"ref": "bread", "price": 250, "qty": 3000, "tax_bp": 0}        # 750
TEA = {"ref": "tea", "price": 1000, "qty": 1000, "tax_bp": 500}         # 1000


class Rules(unittest.TestCase):
    def test_the_summary_adds_up_exactly_with_tax_on_top(self):
        # goods 4749; 10% off = 474.9 -> 475, shared 299.96/75.02/100.02 -> 300, 75, 100; nets 2699, 675, 900
        # tax 18% of 2699 = 485.82 -> 486; 5% of 900 = 45; total 4274 + 531 + 350 = 5155
        r = K.summary([RICE, BREAD, TEA], False, {"off_bp": 1000}, 350)
        self.assertEqual((r["goods"], r["discount"], r["tax"], r["delivery"], r["total"]), (4749, 475, 531, 350, 5155))
        self.assertEqual([x["discount"] for x in r["lines"]], [300, 75, 100])
        self.assertEqual(r["goods"] - r["discount"] + r["tax"] + r["delivery"], r["total"])

    def test_tax_inside_the_price_is_shown_and_never_added(self):
        # 2699 / 1.18 = 2287.29 -> tax 412; 900 / 1.05 = 857.14 -> tax 43; total 4274 + 350
        r = K.summary([RICE, BREAD, TEA], True, {"off_bp": 1000}, 350)
        self.assertEqual((r["tax"], r["total"]), (455, 4624))

    def test_a_discount_never_goes_below_nothing(self):
        self.assertEqual(K.summary([TEA], False, {"off": 5000}, 350)["total"], 350)

    def test_a_winner_only_when_chance_is_unlikely(self):
        # 12.0% against 14.9% of 1000 each: z^2 = 3.61, below 3.84; against 15.0%: 3.85, above
        self.assertEqual(K.compare({"n": 1000, "paid": 120}, {"n": 1000, "paid": 149}), "no_difference")
        self.assertEqual(K.compare({"n": 1000, "paid": 120}, {"n": 1000, "paid": 150}), "b")
        self.assertEqual(K.compare({"n": 99, "paid": 1}, {"n": 5000, "paid": 4000}), "too_few")


class InTheCloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.c = self.p.cart; self.co = self.p.checkout
        self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)

    def basket(self, **kw): return self.c.make(self.m, "owner", [RICE, BREAD, TEA], delivery=350, now=T0, **kw)["code"]

    def card(self, amount):
        i = str(uuid.uuid4()); self.p.c.store.append(self.m, "dev-1", "GiftCardSold", {"card_id": i, "amount": amount, "currency": "KES", "method": "cash", "top_up": False}); return i

    def plan(self, tier):
        old = self.p.billing.entitlement; fs = {}
        from services.billing import FEATURES
        for d in FEATURES["lynkcheckout"][:tier + 1]: fs.update(d)
        x = mock.patch.object(self.p.billing, "entitlement", lambda a, f, service=None: fs if f == "lynkcheckout" else old(a, f, service)); x.start(); self.addCleanup(x.stop)

    def of(self, type_): return [e["payload"] for e in self.p.c.store.of(self.m, type_)]

    def test_items_beside_the_order_are_never_already_in_it(self):
        jam = {"ref": "jam", "price": 400, "qty": 1000}
        code = self.basket(offers=[jam, TEA])
        v = self.c.view(code, T0); self.assertEqual([o["ref"] for o in v["offers"]], ["jam"])      # tea is in the basket already
        self.assertEqual(v["total"], 4749 + 540 + 50 + 350)                                       # 18% of 2999 = 539.82 -> 540; 5% of 1000 = 50
        w = self.c.add_offer(code, "jam", True, T0); self.assertEqual((w["total"], w["offers"]), (v["total"] + 400, []))
        self.assertEqual(self.c.add_offer(code, "jam", False, T0)["total"], v["total"])
        with self.assertRaises(ValueError): self.c.add_offer(code, "gold", True, T0)              # only what the seller offers here

    def test_codes_say_why_and_guessing_ends(self):
        self.c.set_code(self.m, "SAVE-10", off_bp=1000, least=4000, most_uses=1)
        code = self.basket(); self.assertEqual(self.c.use_code(code, "save 10", now=T0)["total"], 5155)
        self.assertEqual(self.c.use_code(code, "", now=T0)["discount"], 0)
        for _ in range(10): self.assertEqual(self.c.use_code(code, "WRONG1", now=T0), {"refused": "unknown"})
        self.assertEqual(self.c.use_code(code, "SAVE10", now=T0), {"refused": "too_many_tries"})
        self.assertEqual([(x["text"], x["uses"]) for x in self.c.codes(self.m)], [("SAVE10", 0)]); self.assertEqual(self.c.codes("other"), [])
        with self.assertRaises(ValueError): self.c.set_code(self.m, "save10", off=1)
        self.c.end_code(self.m, "SAVE10", T0 + 1); self.assertEqual(self.c.use_code(self.basket(), "SAVE10", now=T0 + 1), {"refused": "ended"})

    def test_a_code_for_one_use_is_not_used_by_two_waiting_payments(self):
        self.c.set_code(self.m, "ONCE1", off=500, most_uses=1)
        a, b = self.basket(), self.basket(); x = self.c.use_code(a, "ONCE1", now=T0); y = self.c.use_code(b, "ONCE1", now=T0)
        pid = self.c.pay(a, x["total"], "mpesa", now=T0)["payment"]
        r = self.c.pay(b, y["total"], "mpesa", now=T0); self.assertEqual(r["refused"], "price_changed"); self.assertGreater(r["total"], y["total"])
        self.co.provider_answer(pid, False, "declined", now=T0 + 5)                                # it failed: the code is free again
        self.assertEqual(self.c.use_code(b, "ONCE1", now=T0 + 6)["total"], y["total"])

    def test_a_gift_card_and_another_way_pay_one_order(self):
        card = self.card(2000); code = self.basket(); total = 5689                                 # 4749 + 590 + 350
        v = self.c.use_cards(code, [card], T0); self.assertEqual((v["total"], v["parts"], v["rest"]), (total, [{"id": card, "amount": 2000}], 3689))
        pid = self.c.pay(code, total, "mpesa", now=T0)["payment"]; self.assertEqual(self.co.payment(pid)["amount"], 3689)
        self.assertEqual(self.p.office_money.balance(self.m, card), 2000)                          # held, not used, while the provider decides
        other = self.basket(); self.assertEqual(self.c.use_cards(other, [card], T0)["rest"], total)    # and never held twice
        self.co.provider_answer(pid, False, "declined", now=T0 + 5)
        self.assertEqual((self.p.office_money.balance(self.m, card), self.c.view(code, T0 + 6)["rest"]), (2000, 3689))
        pid = self.c.pay(code, total, "mpesa", now=T0 + 7)["payment"]; self.co.provider_answer(pid, True, now=T0 + 9); self.co.provider_answer(pid, True, now=T0 + 9)
        self.assertEqual(self.p.office_money.balance(self.m, card), 0); self.assertEqual(self.co.open(code, T0 + 10)["state"], "paid")
        self.assertEqual([x["amount"] for x in self.of("VoucherRedeemed")], [2000])                # once, however often the provider repeats itself
        self.assertEqual([(x["total"], x["by_cards"]) for x in self.of("CartPaid")], [(total, 2000)])

    def test_a_card_is_found_by_its_printed_code_and_guessing_ends(self):
        card = self.card(1000); code = self.basket(); typed = K.card_code(card); self.assertEqual(typed.replace("-", "").lower(), card[-12:])
        self.assertEqual(self.c.add_card(code, typed[:-1], T0), {"refused": "unknown"}); self.assertEqual(self.c.add_card(code, typed.lower(), T0)["rest"], 4689)      # 5689 - 1000
        for _ in range(9): self.assertEqual(self.c.add_card(code, "0000-0000-0000", T0), {"refused": "unknown"})
        self.assertEqual(self.c.add_card(code, typed, T0), {"refused": "too_many_tries"})

    def test_a_card_that_covers_it_all_needs_no_provider(self):
        card = self.card(10000); code = self.basket(); self.c.use_cards(code, [card], T0)
        self.assertEqual(self.c.pay(code, 5689, now=T0), {"paid": True})
        self.assertEqual((self.p.office_money.balance(self.m, card), self.co.open(code, T0)["state"]), (4311, "paid"))
        with self.assertRaises(ValueError): self.c.pay(code, 5689, now=T0)

    def test_the_country_s_ways_come_first_as_this_buyer_used_them(self):
        code = self.basket(); all_ = self.c.ways(code, "buyer-one", T0)["ways"]; self.assertIn("mpesa", all_); self.assertNotEqual(all_[0], "mpesa")
        self.co.provider_answer(self.c.pay(code, 5689, "mpesa", "buyer-one", now=T0)["payment"], True, now=T0 + 1)
        self.assertEqual(self.c.ways(self.basket(), "buyer-one", T0)["ways"][0], "mpesa"); self.assertEqual(self.c.ways(self.basket(), "b2", T0)["ways"], all_)
        self.c.signed = lambda m, country: ["mpesa"]; self.assertEqual(self.c.ways(self.basket(), None, T0)["ways"], ["mpesa"])
        self.assertEqual(self.c.pay(self.basket(), 5689, "visa", now=T0), {"refused": "way"})

    def test_a_saved_way_only_on_a_yes_and_proves_it_is_them_first(self):
        self.assertIsNone(self.c.keep_way("buyer-one", "visa", "prv_x1", "4242", False, T0))
        with self.assertRaises(ValueError): self.c.keep_way("buyer-one", "visa", "4242424242424242", "4242", True, T0)      # never a card number
        i = self.c.keep_way("buyer-one", "visa", "prv_x1", "4242", True, T0); code = self.basket()
        self.assertEqual(self.c.pay(code, 5689, buyer="buyer-one", saved=i, now=T0), {"refused": "step_up"})
        with mock.patch.object(self.p.account.ways, "step_up_valid", lambda tok, act, now=None, person=None: (tok, act, person) == ("ok", "large_payment", "buyer-one")):
            pid = self.c.pay(code, 5689, buyer="buyer-one", saved=i, stepup_token="ok", now=T0)["payment"]
        self.co.provider_answer(pid, True, now=T0 + 1); self.assertIn("payment", self.c.pay(self.basket(), 5689, buyer="buyer-one", saved=i, now=T0 + 2))      # next time one tap
        with self.assertRaises(ValueError): self.c.pay(self.basket(), 5689, buyer="b2", saved=i, now=T0)
        with self.assertRaises(ValueError): self.c.forget_way("b2", i)
        self.c.forget_way("buyer-one", i); self.assertEqual(self.c.ways(self.basket(), "buyer-one", T0)["saved"], [])

    def test_the_buyer_s_currency_only_from_a_known_rate_and_for_a_short_time(self):
        code = self.basket(); self.assertIsNone(self.c.in_currency(code, "USD", T0))
        self.c.set_rate("KES", "USD", 77, 10000, "sample source", T0)
        q = self.c.in_currency(code, "USD", T0); self.assertEqual((q["amount"], q["until"]), (44, T0 + 900))               # 5689 x 0.0077 = 43.8 -> 44
        self.assertEqual(self.c.pay(code, 5689, "visa", quoted="USD", now=T0 + 900), {"refused": "rate_ended"})
        self.assertEqual(self.c.pay(code, 5689, "visa", quoted="USD", now=T0 + 899)["charged"], {"amount": 44, "currency": "USD"})

    def test_a_subscription_tells_first_and_never_takes_more_than_agreed(self):
        self.assertEqual(self.c.start_plan(self.m, "buyer-one", 1000, "month", 14, 1200, "tea-box", T0), {"refused": "plan"}); self.plan(2)
        r = self.c.start_plan(self.m, "buyer-one", 1000, "month", 14, 1200, "tea-box", T0); i, first = r["plan"], r["first"]
        self.assertEqual(first, int(T0 // D) + 14); day = lambda n: n * D + 3600                                          # 14 days free
        self.assertEqual(self.c.plans_day(self.m, day(first)), []); self.c.instruction_answer(i, True, T0)                # nothing before the instruction is held
        self.assertEqual(self.c.plans_day(self.m, day(first - 4)), []); self.assertEqual(self.c.plans_day(self.m, day(first - 3))[0]["what"], "tell")
        self.assertEqual(self.c.plans_day(self.m, day(first - 2)), [])                                                     # told once
        self.assertEqual([(x["what"], x["amount"]) for x in self.c.plans_day(self.m, day(first))], [("pay", 1000)]); self.assertEqual(self.c.plans_day(self.m, day(first)), [])
        second = K.plan_day(int(T0 // D), 14, "month", 1); self.c.plans_day(self.m, day(second - 3)); self.c.set_plan_price(self.m, i, 1100)
        self.assertEqual([(x["what"], x["why"]) for x in self.c.plans_day(self.m, day(second))], [("hold", "not_told")])   # the price rose after the notice
        third = K.plan_day(int(T0 // D), 14, "month", 2); self.c.set_plan_price(self.m, i, 1300)
        self.assertEqual(self.c.plans_day(self.m, day(third - 3))[0]["why"], "over_most"); self.assertEqual(self.c.plans_day(self.m, day(third))[0]["what"], "hold")
        with self.assertRaises(ValueError): self.c.stop_plan("b2", i, T0)
        self.c.stop_plan("buyer-one", i, T0); self.assertEqual(self.c.plans_day(self.m, day(third + 30)), [])

    def test_a_seller_offers_a_subscription_and_a_rise_waits_for_the_buyer(self):
        self.assertEqual(self.c.make_plan(self.m, "owner", "Tea box", 1000, "month", 0, 1200, T0), {"refused": "plan"}); self.plan(2)
        made = self.c.make_plan(self.m, "owner", "Tea box", 1000, "month", 0, 1200, T0); code = made["code"]; self.assertEqual(self.c.plan_page(code)["most"], 1200)
        self.assertEqual(self.c.join_plan(code, "buyer-one", False, T0), {"refused": "not_agreed"}); a = self.c.join_plan(code, "buyer-one", True, T0)["plan"]; self.c.instruction_answer(a, True, T0)
        self.assertEqual(self.c.join_plan(code, "buyer-one", True, T0), {"refused": "already_on", "plan": a})
        x = self.c.sold_plans(self.m, T0)[0]; self.assertEqual((x["buyers"], x["next"], x["over"]), (1, int(T0 // D), 0)); self.assertNotIn("buyer-one", json.dumps(x))
        self.c.price_plan(self.m, x["id"], 1300); self.assertEqual(self.c.sold_plans(self.m, T0)[0]["over"], 1)              # 1300 is above the 1200 agreed: held until they agree again
        with self.assertRaises(ValueError): self.c.agree_more("b2", a, 1300)
        self.c.agree_more("buyer-one", a, 1300); self.assertEqual(self.c.sold_plans(self.m, T0)[0]["over"], 0)
        self.c.close_plan(self.m, x["id"]); self.assertIsNone(self.c.plan_page(code)); self.assertEqual(self.c.join_plan(code, "b2", True, T0), {"refused": "ended"})

    def test_a_month_or_a_year_beside_each_other(self):
        self.plan(2); other = {"every": "year", "amount": 15000, "most": 16000}
        self.assertEqual(self.c.make_plan(self.m, "owner", "Tea box", 1500, "week", 0, 1500, T0, other=other), {"refused": "every"})
        code = self.c.make_plan(self.m, "owner", "Tea box", 1500, "month", 0, 1500, T0, other=other)["code"]
        self.assertEqual(self.c.plan_page(code)["compare"], {"this": 18000, "other": 15000, "less": 3000})             # 12 x 15.00 against 150.00
        self.assertEqual(self.c.join_plan(code, "b1", True, T0), {"refused": "choose"}); r = self.c.join_plan(code, "b1", True, T0, every="year")
        self.c.instruction_answer(r["plan"], True, T0); self.assertEqual(self.c.plans_day(self.m, T0)[0]["amount"], 15000); self.assertEqual(K.plan_day(int(T0 // D), 0, "year", 1) - int(T0 // D), 365)
        i = self.c.sold_plans(self.m, T0)[0]["id"]; self.c.price_plan(self.m, i, 1600); self.assertEqual(self.c.plans[r["plan"]]["amount"], 15000); self.c.price_plan(self.m, i, 15500, "year"); self.assertEqual(self.c.plans[r["plan"]]["amount"], 15500)

    def test_free_days_without_a_way_to_pay_end_by_themselves(self):
        self.plan(2); self.assertEqual(self.c.make_plan(self.m, "owner", "Tea box", 1000, "month", 0, 1000, T0, no_way=True), {"refused": "trial"})
        code = self.c.make_plan(self.m, "owner", "Tea box", 1000, "month", 14, 1000, T0, no_way=True)["code"]; day = lambda n: T0 + n * D
        a, b = (self.c.join_plan(code, who, None, T0)["plan"] for who in ("b1", "b2")); self.assertEqual(self.c.plans[a]["state"], "free"); self.assertEqual(self.c.plans_day(self.m, day(10)), [])
        self.assertEqual([(x["why"], x["day"]) for x in self.c.plans_day(self.m, day(11))], [("free_ends", int(T0 // D) + 14)] * 2); self.assertEqual(self.c.plans_day(self.m, day(12)), [])
        self.assertEqual(self.c.go_on("b1", a, False, day(12)), {"refused": "not_agreed"}); self.assertIn("first", self.c.go_on("b1", a, True, day(12))); self.c.instruction_answer(a, True, day(12))
        self.assertEqual([(x["what"], x["plan"]) for x in self.c.plans_day(self.m, day(14))], [("pay", a)]); self.assertEqual(self.c.plans[b]["state"], "stopped")      # nothing was ever taken from b2
        self.assertEqual(self.c.go_on("b2", b, True, day(15)), {"refused": "ended"}); self.assertEqual(self.c.plan_page(code, "b2")["trial"], 0)                      # free days once
        self.assertEqual(self.c.join_plan(code, "b2", None, day(15)), {"refused": "not_agreed"}); self.assertEqual(self.c.join_plan(code, "b2", True, day(15)), {"refused": "free_used"}); self.assertIn("plan", self.c.join_plan(code, "b2", True, day(15), trial=0))

    def test_items_once_and_a_subscription_in_one_go(self):
        self.plan(2); code = self.c.make_plan(self.m, "owner", "Coffee", 1200, "month", 0, 1200, T0, once=[{"ref": "mill", "name": "Mill", "price": 8900}, {"ref": "cup", "name": "Cup", "price": 450, "qty": 2000}])["code"]
        self.assertEqual(self.c.plan_page(code)["today"], 9800); r = self.c.join_plan(code, "b1", True, T0)                # 8,900 + 2 x 450
        with self.assertRaises(ValueError): self.c.instruction_answer(r["plan"], True, T0)                               # nothing begins before today's part is paid
        pay = self.c.pay(r["today"], 9800, "mobile_money" if "mobile_money" in self.c.ways(r["today"], None, T0)["ways"] else self.c.ways(r["today"], None, T0)["ways"][0], now=T0); self.co.provider_answer(pay["payment"], True, now=T0 + 1)
        self.c.instruction_answer(r["plan"], True, T0 + 2); self.assertEqual(self.c.plans[r["plan"]]["state"], "on")
        self.assertEqual(self.c.join_plan(code, "b1", True, T0 + 3), {"refused": "already_on", "plan": r["plan"]}); self.assertEqual(self.c.plan_page(code, "b1")["have"], r["plan"])

    def test_the_subscription_automation_tells_then_asks_the_provider(self):
        self.plan(2); r = self.c.start_plan(self.m, "buyer-one", 1000, "week", 0, 1000, "tea-box", T0 - D); self.c.instruction_answer(r["plan"], True, T0 - D)
        run = self.p.flow.handlers["subscription-payment"] if hasattr(self.p.flow, "handlers") else None
        self.assertIsNotNone(run); nxt = r["first"] + 7
        run(self.p.flow, self.m, {}, (nxt - 3) * D); run(self.p.flow, self.m, {}, nxt * D)
        self.assertEqual([x["amount"] for x in self.of("CartPlanTold")], [1000]); self.assertEqual([(x["day"], x["amount"]) for x in self.of("CartPlanAsked")], [(nxt, 1000)])
        self.assertNotIn("buyer-one", json.dumps(self.of("CartPlanTold") + self.of("CartPlanAsked")))

    def test_a_domain_counts_only_while_its_record_is_found(self):
        with self.assertRaises(PermissionError): self.c.ask_domain(self.m, "pay.shop.example")
        self.plan(3); r = self.c.ask_domain(self.m, "Pay.Shop.example"); self.assertEqual(r["name"], "_lynkomni-pay.pay.shop.example")
        self.assertIn("https://pay.lynkomni.com/link#", self.c.address(self.m, "x")); self.assertFalse(self.c.check_domain(self.m, ["other"]))
        self.assertTrue(self.c.check_domain(self.m, [r["value"]])); self.assertEqual(self.c.address(self.m, "x"), "https://pay.shop.example/link#x")
        with self.assertRaises(ValueError): self.c.ask_domain(str(uuid.uuid4()), "pay.shop.example")
        self.assertFalse(self.c.check_domain(self.m, [])); self.assertIn("pay.lynkomni.com", self.c.address(self.m, "x"))

    def test_figures_never_say_who_and_small_groups_are_hidden(self):
        for n in range(6):
            code = self.basket(); self.c.opened(code, f"v{n}", T0); self.c.opened(code, f"v{n}", T0)
            if n < 5: self.c.went_on(code, f"v{n}", T0)
            if n < 4: self.co.provider_answer(self.c.pay(code, 5689, "mpesa" if n else "visa", now=T0)["payment"], n != 3, "declined", now=T0 + 1)
        f = self.c.figures(self.m, T0); r = f["page"]["rows"][0]
        self.assertEqual((r["opened"], r["went_on"], r["asked"], r["paid"], r["paid_of_100"]), (6, 5, 4, 3, 500))          # 3 of 6 = 50.0
        self.assertEqual((f["ways"]["rows"], f["ways"]["hidden"]), ([], 4)); self.assertNotIn("v1", json.dumps(list(self.c.today), default=str))

    def test_a_fair_test_of_two_layouts(self):
        self.c.start_test(self.m); code = self.basket(); a = self.c.opened(code, "v", T0); self.assertEqual(self.c.opened(code, "v", T0), a)
        self.co.provider_answer(self.c.pay(code, 5689, "mpesa", now=T0)["payment"], True, now=T0)
        r = self.c.test_result(self.m); self.assertEqual((r[a], r["result"]), ({"n": 1, "paid": 1}, "too_few"))


if __name__ == "__main__": unittest.main()
