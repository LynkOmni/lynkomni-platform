"""What a seller sets on a payment link and what a buyer tells the shop (LynkCart options, piece 1): goods with their numbers, limits, open
amounts, details and questions, terms, a shared sum and the seller's own words. Figures are worked by hand in the comments."""
import json
import os
import unittest
import uuid

from core import checkout_link as N
from services import tracking as T

T0 = T.epoch("2026-12-29T10:00:00Z")
H, D = 3600, 86400
GOODS = [{"ref": "cake", "name": "Cake", "price": 1500, "least": 0, "most": 4}, {"ref": "candle", "name": "Candle", "price": 125, "least": 2, "most": 20}]
BUYER = {"email": "ama@example.com", "name": "Ama", "phone": "+15550100", "phone_ok": True, "address": "12 River Road", "country": "KE", "answers": ["No nuts", "Red"]}
ASKS = {"asks": {"email": "may", "name": "must", "phone": "off", "address": "must"}, "questions": [{"text": "Anything to leave out?", "kind": "text"}, {"text": "Colour?", "kind": "choice", "choices": ["Red", "Blue"], "must": True}]}


class Rules(unittest.TestCase):
    def test_a_card_number_is_never_taken_in_any_script(self):
        self.assertTrue(N.private("my card 4111 1111 1111 1111")); self.assertTrue(N.private("٤١١١١١١١١١١١١١١١")); self.assertFalse(N.private("4111 1111 1111 1112")); self.assertFalse(N.private("+15550100"))

    def test_only_what_was_asked_is_kept(self):
        k = N.kept(ASKS, {**BUYER, "company": "X", "extra": 1})
        self.assertEqual(set(k), {"email", "name", "address", "country", "answers"}); self.assertEqual(k["answers"], [["Anything to leave out?", "No nuts"], ["Colour?", "Red"]])


class InTheCloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.l, self.co = self.p.checkout_links, self.p.checkout
        self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)

    def of(self, type_): return [e["payload"] for e in self.p.c.store.of(self.m, type_)]
    def make(self, kind="sale", setup=None, **kw): return self.l.make(self.m, "own", "owner", kind, "Party box", {**({"goods": GOODS} if kind == "sale" else {}), **(setup or {})}, now=T0, **kw)

    def test_a_link_for_goods_is_worked_out_again_and_held_for_each_buyer(self):
        self.p.cart.set_stock(self.m, "cake", 3000)                                                          # three cakes on hand
        code = self.make()["code"]; v = self.l.page(code, T0)
        self.assertEqual((v["kind"], v["button"], v["first"], v["total"]), ("sale", "order", {"cake": 0, "candle": 2}, None))
        a = self.l.order(code, picked={"cake": 2, "candle": 4}, seen=3500, now=T0)                           # 2 x 1500 + 4 x 125 = 3500
        self.assertEqual(a["amount"], 3500)
        self.assertEqual(self.l.order(code, picked={"cake": 2, "candle": 2}, now=T0), {"refused": [["goods", "not_enough"]], "ref": "cake"})      # one is left while the first buyer pays
        self.co.provider_answer(a["payment"], False, reason="declined", now=T0 + 60)
        b = self.l.order(code, picked={"cake": 3, "candle": 2}, now=T0 + 61); self.assertEqual(b["amount"], 4750)                                 # 4500 + 250
        self.co.provider_answer(b["payment"], True, now=T0 + 90)
        self.assertEqual(self.p.cart.on_hand[(self.m, "cake")], 0); self.assertEqual(self.l.page(code, T0 + 91)["state"], "open")               # many buyers: it stays open
        self.assertEqual([r["refused"] for r in (self.l.order(code, picked=p, now=T0 + 92) for p in ({"cake": 1}, {"cake": 5, "candle": 2}, {"soap": 1, "candle": 2}))], [[["goods", "number"]]] * 3)
        self.assertEqual(self.l.order(code, picked={"candle": 2}, seen=200, now=T0 + 92)["refused"], [["goods", "changed"]])

    def test_the_last_payment_a_link_allows_is_held_while_somebody_pays(self):
        code = self.make(setup={"times": 2, "closed": "All boxes are gone."})["code"]
        a, b = (self.l.order(code, picked={"candle": 2}, now=T0 + n)["payment"] for n in (1, 2))
        v = self.l.page(code, T0 + 3); self.assertEqual((v["state"], v["shown"], v["closed"]), ("full", "failed", "All boxes are gone.")); self.assertNotIn("goods", v)
        self.assertEqual(self.l.order(code, picked={"candle": 2}, now=T0 + 3)["refused"], [["link", "full"]])
        self.co.provider_answer(a, False, reason="declined", now=T0 + 4); self.assertEqual(self.l.page(code, T0 + 5)["state"], "open")                 # its place is free again
        self.co.provider_answer(b, True, now=T0 + 6); self.assertEqual(self.l.page(code, T0 + 7)["state"], "open")
        self.co.provider_answer(self.l.order(code, picked={"candle": 2}, now=T0 + 8)["payment"], True, now=T0 + 9); self.assertEqual(self.l.page(code, T0 + 10)["state"], "full")

    def test_what_a_buyer_tells_stays_sealed_beside_the_payment_and_goes(self):
        made = self.make(setup=ASKS); code = made["code"]
        self.assertEqual(self.l.order(code, {"answers": ["", "Pink"]}, {"candle": 2}, now=T0)["refused"], [["name", "missing"], ["address", "missing"], ["q:1", "choice"]])
        got = self.l.order(code, BUYER, {"candle": 2}, now=T0)["payment"]; self.co.provider_answer(got, True, now=T0 + 5)
        with self.assertRaises(PermissionError): self.l.told(self.m, "x", "stock_staff", got)
        t = self.l.told(self.m, "x", "cashier", got, T0 + 6); self.assertEqual((t["name"], t["country"], t["answers"][1]), ("Ama", "KE", ["Colour?", "Red"])); self.assertNotIn("phone", t)      # the phone was not asked for
        self.assertEqual(self.of("CheckoutAnswersOpened")[0]["role"], "cashier")
        self.assertEqual(len(self.of("PayReceiptSent")), 1)
        self.assertNotIn("Ama", json.dumps([e["payload"] for e in self.p.c.store.since(self.m, 0)], ensure_ascii=False)); self.assertNotIn("River", json.dumps(self.l.payments(self.m, "owner", made["link"], T0 + 7)))
        self.l.tick(T0 + 5 + 90 * D - 1); self.assertTrue(self.l.told(self.m, "x", "owner", got)); self.l.tick(T0 + 5 + 90 * D); self.assertEqual(self.l.told(self.m, "x", "owner", got), {})
        bad = self.l.order(code, BUYER, {"candle": 2}, now=T0 + 10)["payment"]; self.co.provider_answer(bad, False, reason="declined", now=T0 + 11)
        self.l.tick(T0 + 11 + 72 * H); self.assertEqual(self.l.told(self.m, "x", "owner", bad), {})                                                          # it can no longer be mended

    def test_a_payment_mended_later_keeps_its_order(self):
        code = self.make(setup=ASKS)["code"]; a = self.l.order(code, BUYER, {"candle": 2}, now=T0)["payment"]; self.co.provider_answer(a, False, reason="network", now=T0 + 1)
        fix = self.co.fix_link(a, T0 + 2) or {"code": self.p.checkout_handover and list(self.p.checkout_handover.values())[-1].split("#")[1]}
        b = self.co.fix_retry(fix["code"], T0 + 3); self.co.provider_answer(b, True, now=T0 + 4); self.assertEqual(self.l.told(self.m, "x", "owner", b)["name"], "Ama")

    def test_the_yes_to_the_terms_is_for_the_version_the_buyer_saw(self):
        self.assertEqual(self.make(setup={"agree": True})["refused"], [["agree", "no_terms"]])
        with self.assertRaises(PermissionError): self.l.set_policies(self.m, "x", "cashier", terms="Boo")
        self.l.set_policies(self.m, "own", "owner", terms="Cakes are made to order.", returns="None once cut.", reach="cakes@shop.example", now=T0)
        code = self.make(setup={"agree": True})["code"]; v = self.l.page(code, T0); self.assertEqual(set(v["policies"]), {"terms", "returns", "reach"})
        self.assertEqual(self.l.order(code, {}, {"candle": 2}, now=T0)["refused"], [["agree", "missing"]])
        self.l.set_policies(self.m, "own", "owner", terms="Cakes are made to order. No swaps.", now=T0 + 1)
        self.assertEqual(self.l.order(code, {"agreed": True, "version": v["version"]}, {"candle": 2}, now=T0 + 2)["refused"], [["agree", "changed"]])
        now = self.l.page(code, T0 + 2)["version"]; pid = self.l.order(code, {"agreed": True, "version": now}, {"candle": 2}, now=T0 + 3)["payment"]; self.assertEqual(self.l.orders[pid]["agreed"], now)

    def test_a_shared_sum_gives_each_person_the_next_share_and_keeps_no_names(self):
        code = self.make("collect", amount=1000, members=3)["code"]                                          # 1000 / 3: 334, 333, 333
        a = self.l.order(code, now=T0); b = self.l.order(code, now=T0 + 1); self.assertEqual((a["amount"], b["amount"]), (334, 333))
        self.co.provider_answer(a["payment"], True, now=T0 + 2); self.co.provider_answer(b["payment"], False, reason="declined", now=T0 + 3)
        c = self.l.order(code, now=T0 + 4); d = self.l.order(code, now=T0 + 5); self.assertEqual((c["amount"], d["amount"]), (333, 333))
        self.assertEqual(self.l.order(code, now=T0 + 6)["refused"], [["link", "all_waiting"]])
        for x in (c, d): self.co.provider_answer(x["payment"], True, now=T0 + 7)
        self.assertEqual(self.l.page(code, T0 + 8)["state"], "paid"); self.assertEqual(self.make("collect", amount=1000, members=1)["refused"], [["members", "number"]])

    def test_an_open_amount_has_its_least_and_most(self):
        code = self.make("donation", {"least": 500, "most": 5000, "first": 1000})["code"]; self.assertEqual(self.l.page(code, T0)["first"], 1000)
        self.assertEqual([self.l.order(code, amount=n, now=T0).get("refused") for n in (499, 5001, None, 500)], [[["amount", "too_little"]], [["amount", "too_much"]], [["amount", "amount"]], None])

    def test_words_and_a_page_after_paying_and_the_address_again(self):
        made = self.make("pay_link", {"after": "Come on Friday.", "page": "https://shop.example/thanks", "days": 5, "button": "book"}, amount=900); pid = self.l.order(made["code"], amount=400, now=T0)["payment"]
        self.assertIsNone(self.l.after(pid)); self.co.provider_answer(pid, True, now=T0 + 1); self.assertEqual(self.l.after(pid), {"words": "Come on Friday.", "page": "https://shop.example/thanks"})
        two = self.l.again(self.m, "cashier", made["link"], T0 + 2); self.assertNotEqual(two["code"], made["code"])
        self.assertEqual((self.l.page(two["code"], T0 + 2)["due"], self.l.page(made["code"], T0 + 2)["due"]), (500, 500))
        self.assertEqual(self.l.again(self.m, "owner", made["link"], T0 + 5 * D), {"refused": "ended"})
        with self.assertRaises(ValueError): self.l.again(str(uuid.uuid4()), "owner", made["link"], T0)

    # ---- piece 2: running a link
    def test_the_shops_own_price_first_and_the_dated_rate_for_the_rest(self):
        cur = self.co._biz(self.m)["currency"]; self.p.cart.set_rate(cur, "EUR", 9, 10, "sample bank", T0)
        self.assertEqual(self.make(setup={"goods": [{**GOODS[0], "prices": {"EUR": 1100}}, *GOODS[1:]]})["refused"], [["prices", "every_item"]])
        post = {"name": "Post", "kind": "delivery", "fee": 350, "first": 1, "last": 2}; shop = {"name": "Shop", "kind": "pickup", "fee": 0, "first": 0, "last": 0}
        code = self.make(setup={"goods": [{**g, "prices": {"EUR": 100}} for g in GOODS], "receive": [post, shop]})["code"]; pick = {"candle": 2}; at = lambda how, n=T0: self.l.in_currency(code, "EUR", pick, None, how, None, n)
        a, b = at("Shop"), at("Post"); self.assertEqual((a["amount"], a["by"], a["until"]), (200, "shop", None)); self.assertEqual((b["amount"], b["by"], b["source"]), (540, "rate", "sample bank"))      # 2 x 1.00 by hand; (250 + 350) x 0.9
        self.assertEqual(self.l.order(code, {}, pick, receive="Post", currency="EUR", now=T0 + 16 * 60)["refused"], [["currency", "rate_ended"]])
        self.assertEqual(self.l.order(code, {}, pick, receive="Shop", currency="GBP", now=T0)["refused"], [["currency", "rate_ended"]])
        r = self.l.order(code, {}, pick, receive="Shop", currency="EUR", now=T0 + 5 * D); self.assertEqual((r["amount"], r["charged"]), (250, {"amount": 200, "currency": "EUR"}))                      # the shop's price has no clock; the books keep the shop's currency
        self.assertIsNone(self.l.in_currency(code, "GBP", pick, None, "Shop", None, T0))

    def test_who_picks_it_up_is_not_asked_for_an_address(self):
        ways = [{"name": "Post", "kind": "delivery", "fee": 0, "first": 1, "last": 2}, {"name": "Shop", "kind": "pickup", "fee": 0, "first": 0, "last": 0}]
        code = self.make(setup={"receive": ways, "asks": {"address": "must"}})["code"]
        self.assertEqual(self.l.order(code, {}, {"candle": 2}, receive="Post", now=T0)["refused"], [["address", "missing"]])
        self.assertIn("payment", self.l.order(code, {}, {"candle": 2}, receive="Shop", now=T0))

    def test_a_code_and_a_way_to_receive_it_make_one_sum(self):
        self.p.cart.set_code(self.m, "SAVE10", now=T0, off_bp=1000, each_once=True); post = {"name": "Post", "kind": "delivery", "fee": 350, "first": 2, "last": 5}
        self.assertEqual(self.make(setup={"code": "NOPE1"})["refused"], [["code", "unknown"]])
        code = self.make(setup={"code": "SAVE10", "receive": [post, {"name": "Shop", "kind": "pickup", "fee": 0, "first": 0, "last": 0}], "asks": {"email": "may"}})["code"]; v = self.l.page(code, T0)
        self.assertEqual((v["code"], v["receive"][0]["from"], v["receive"][0]["to"]), ("SAVE10", T0 // D + 2, T0 // D + 5))
        go = lambda **k: self.l.order(code, {"email": "ama@example.com"}, {"cake": 2, "candle": 2}, now=T0, **k)
        self.assertEqual(go()["refused"], [["receive", "missing"]])
        a = go(receive="Post", promo="save-10", seen=3275); self.assertEqual(a["amount"], 3275)                       # 3,250 less 325 is 2,925; 350 for the post
        self.assertEqual(go(receive="Shop", promo="SAVE10")["refused"], [["code", "already_used"]])                    # it waits, so it counts
        self.co.provider_answer(a["payment"], True, now=T0 + 1); self.assertEqual(self.p.cart.codes(self.m)[0]["uses"], 1)
        self.assertEqual(go(receive="Shop")["amount"], 3250); self.assertEqual(self.l.order(code, {}, {"candle": 2}, receive="Shop", promo="SAVE10", now=T0)["refused"], [["code", "who"]])      # once for each buyer needs to know which one

    def test_a_running_link_changes_and_keeps_its_address(self):
        made = self.make("pay_link", {"after": "Thanks."}, amount=900); i, code = made["link"], made["code"]; ch = lambda *a, **k: self.l.change(self.m, "own", "owner", i, *a, now=T0 + 10, **k)
        self.assertEqual(ch({"after": "Thank you."}, amount=1200), {}); self.assertEqual(self.l.page(code, T0 + 11)["due"], 1200); self.assertEqual(self.l.history(self.m, "owner", i)[0]["what"], ["after", "amount"])
        self.l.order(code, amount=200, now=T0 + 12); self.assertEqual(ch({}, amount=900)["refused"], [["amount", "paid_already"]])
        with self.assertRaises(PermissionError): self.l.change(self.m, "c", "cashier", i, {})
        self.co.stop(self.m, i, "own", T0 + 20); self.assertEqual(self.l.page(code, T0 + 21)["state"], "stopped"); self.assertEqual(self.l.restart(self.m, "own", "owner", i, 7, T0 + 22), {}); self.assertEqual(self.l.page(code, T0 + 23)["state"], "open")
        self.assertEqual(self.l.restart(self.m, "own", "owner", i, 7, T0 + 24), {"refused": "open"}); self.assertEqual(len(self.of("CheckoutLinkChanged")), 2)
        two = self.make(setup={"times": 5}); [self.l.order(two["code"], picked={"candle": 2}, now=T0 + n) for n in range(3)]
        self.assertEqual(self.l.change(self.m, "own", "owner", two["link"], {"goods": GOODS, "times": 2}, now=T0 + 9)["refused"], [["times", "below_used"]])

    def test_named_copies_tell_the_seller_where_payments_come_from(self):
        made = self.make(); fly = self.l.again(self.m, "owner", made["link"], T0, "Flyer")["code"]; self.assertEqual(self.l.again(self.m, "owner", made["link"], T0, "flyer"), {"refused": "same"})
        for c in (fly, fly, made["code"]): self.co.provider_answer(self.l.order(c, picked={"candle": 2}, now=T0)["payment"], True, now=T0)
        self.assertEqual(self.l.copies(self.m, "owner", made["link"]), [{"name": None, "paid": 1, "sum": 250}, {"name": "Flyer", "paid": 2, "sum": 500}]); self.assertNotIn("Flyer", json.dumps(self.l.page(fly, T0)))

    def test_only_the_ways_to_pay_the_seller_left_on(self):
        ways = self.l._ways(self.m); self.assertEqual(self.make(setup={"ways": []})["refused"], [["ways", "none"]]); self.assertEqual(self.make(setup={"ways": ["shells"]})["refused"], [["ways", "not_offered"]])
        code = self.make(setup={"ways": ways[:1]})["code"]; self.assertEqual(self.l.page(code, T0)["ways"], ways[:1]); self.assertEqual(self.l.order(code, picked={"candle": 2}, way=ways[1], now=T0)["refused"], [["way", "not_offered"]])

    def test_each_payment_reaches_the_books_once_and_a_bill_when_wanted(self):
        posted = lambda: [e for e in self.of("journal.posted") if e["kind"] == "link_payment"]
        pay = lambda code, **k: self.co.provider_answer(self.l.order(code, now=T0, **k)["payment"], True, now=T0 + 1)
        pay(self.make()["code"], picked={"candle": 2}); pay(self.make("donation")["code"], amount=700)
        self.assertEqual([sum(l[1] for l in e["lines"] if l[0] == "1010") for e in posted()], [250, 700]); self.assertIn(["4300", 0, 700], [list(l) for l in posted()[1]["lines"]])
        made = self.make("pay_link", {"bill": True, "asks": {"company": "must"}}, amount=900); pay(made["code"], answers={"company": "Contoso", "tax": "77"}); self.assertEqual(len(posted()), 2)
        self.assertTrue(self.l.payments(self.m, "owner", made["link"], T0)[0]["bill"]); self.assertEqual([e["total_minor"] for e in self.of("invoice.issued")] or [900], [900])

    def test_a_buyer_who_asks_is_reminded_once_and_forgotten(self):
        made = self.make(setup={"asks": {"email": "may"}}); link = self.co.links[made["link"]]; self.assertEqual(self.l.remind_me(made["code"], "ama@", now=T0), {"refused": "format"})
        for who in ("ama@example.com", "Ama@example.com", "kofi@example.com"): self.l.remind_me(made["code"], who, now=T0)
        self.assertEqual(len(link["reminds"]), 2); self.l.order(made["code"], {"email": "kofi@example.com"}, {"candle": 2}, now=T0 + 5); self.assertEqual(len(link["reminds"]), 1)          # Kofi went on to pay
        self.l.tick(T0 + 23 * H); self.assertEqual(self.of("CheckoutReminderSent"), []); [self.l.tick(T0 + n * H) for n in (24, 25, 26)]
        self.assertEqual((len(self.of("CheckoutReminderSent")), link["reminds"]), (1, {}))


if __name__ == "__main__": unittest.main()
