"""The shop's cards, a reward and a company's bill on a LynkMarket order (services/market_pay.py)."""
import os
import unittest
import uuid

from core.cart import card_code

T0 = 1_800_000_000


class Paying(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.x = self.p.market, self.p.market_pay; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)
        self.k.set_shop(self.m, own={"rule": "fixed", "fee": 300, "by": "own_rider"}, returns={"days": 7, "who_pays": "buyer"}); self.tea = self.k.put(self.m, "Tea", "pantry", 1000, on_hand_milli=9000, now=T0); self.n = 0

    def card(self, amount, person=None):
        c = str(uuid.uuid4()); self.p.c.store.append(self.m, "device", "GiftCardSold", {"card_id": c, "amount": amount, "currency": "KES", "method": "cash", "top_up": False})
        if person: self.p.wallet.cards[(self.m, c)] = {"person": person, "secret": "s"}
        return c

    def order(self, q=2, pay="cash", total=None, **a):
        self.n += 1; return self.k.order("ana", self.m, [{"listing": self.tea, "qty_milli": q * 1000}], "pickup", pay, total or q * 1000, f"k{self.n}", now=T0, **a)

    def hand(self, o):
        for s in ("accepted", "ready"): self.k.shop_moves(self.m, o, s, now=T0)
        return self.k.hand_over(self.m, o, self.k.hand_code("ana", o), now=T0)

    def books(self, *kinds):
        out = {}
        for e in self.p.c.store.of(self.m, "journal.posted"):
            if e["payload"]["kind"] in kinds:
                for a, d, c in e["payload"]["lines"]: out[a] = out.get(a, 0) + d - c
        return out

    def test_a_card_pays_its_part_and_is_used_only_when_the_order_is_received(self):
        c = self.card(1500, "ana"); self.assertEqual([(x["card"], x["held"]) for x in self.x.mine("ana", self.m)], [(c, 1500)]); v = self.order(cards=[{"card": c}]); self.assertEqual((v["by_cards"], v["rest"]), (1500, 500))
        self.assertEqual((self.p.office_money.balance(self.m, c), self.x.mine("ana", self.m)), (1500, [])); self.assertEqual(self.hand(v["order"])["cash_taken"], 500); self.assertEqual(self.p.office_money.balance(self.m, c), 0)
        b = self.books("market_sale"); self.assertEqual((b["1000"], b["4000"] + b.get("2100", 0)), (500, -500))

    def test_a_card_that_covers_it_all_needs_nobody_and_an_order_that_ends_leaves_it_whole(self):
        c = self.card(5000); v = self.order(pay="online", cards=[{"code": card_code(c)}]); self.assertEqual((v["pay"], v["step"], v["rest"]), ("cards", "placed", 0))
        self.assertEqual(self.order(cards=[{"code": card_code(c)}], q=4)["by_cards"], 3000); self.k.cancel("ana", v["order"], now=T0); self.assertEqual(self.x._held(self.m, c), 2000); self.assertEqual(self.p.office_money.balance(self.m, c), 5000)

    def test_a_card_is_nobody_elses_and_guessing_ends(self):
        c = self.card(900, "ben"); self.assertEqual(self.x.mine("ana", self.m), []); self.assertEqual(self.order(cards=[{"card": c}]), {"refused": "unknown"})
        for _ in range(9): self.x.try_code("ana", self.m, "0000-0000-0000", T0)
        self.assertEqual(self.x.try_code("ana", self.m, card_code(c), T0), {"refused": "too_many_tries"}); self.assertEqual(self.x.try_code("ana", self.m, card_code(c), T0 + 86400)["held"], 900)

    def test_money_goes_back_first_and_the_rest_as_store_credit(self):
        c = self.card(1500, "ana"); v = self.order(cards=[{"card": c}]); self.hand(v["order"]); o = self.k.orders[v["order"]]; b = self.k._give(o, 2000, "returned", T0, {self.tea}); self.assertEqual(self.k.backs[b]["amount"], 500)
        got = self.x.mine("ana", self.m); self.assertEqual([x["held"] for x in got], [1500]); self.k.got_back("ana", b, now=T0); self.assertEqual(self.books("market_refund"), {"6400": 500, "1000": -500})

    def test_a_reward_is_used_once_and_free_again_when_the_order_ends(self):
        self.p.rewards.set_programme(self.m, "owner", {"points": {"every": 100, "give": 1}, "rewards": [{"id": "tea", "name": "Free tea", "cost": 5}]}); self.p.rewards.join("ana", self.m, True, now=T0); self.p.rewards.sale(self.m, "s1", "ana", 100000, now=T0)
        r = self.p.rewards.redeem("ana", self.m, "tea", now=T0); self.assertEqual([x["what"] for x in self.x.rewards("ana", self.m, T0)], ["Free tea"]); v = self.order(reward=r); self.assertEqual(v["reward"], "Free tea"); self.assertEqual(self.k.desk(self.m, T0)["orders"][0]["reward"], "Free tea")
        with self.assertRaises(ValueError): self.order(reward=r)
        self.k.cancel("ana", v["order"], now=T0); self.assertEqual(len(self.x.rewards("ana", self.m, T0)), 1)

    def test_a_reward_that_takes_money_off_an_order(self):
        R = self.p.rewards; R.set_programme(self.m, "owner", {"points": {"every": 100, "give": 1}, "rewards": [{"id": "five", "name": "Five off", "cost": 5, "kind": "amount", "off": 500, "basket": 1500}]}); R.join("ana", self.m, True, now=T0); R.sale(self.m, "s1", "ana", 100000, now=T0); r = R.redeem("ana", self.m, "five", now=T0)
        self.assertEqual(self.order(q=1, reward=r)["refused"], "reward_basket"); self.assertIsNone(R.vouchers[r]["used"])                                   # 10.00 of goods, 15.00 are asked for
        v = self.order(reward=r, total=1500); o = self.k.orders[v["order"]]; self.assertEqual([o["goods"], o["total"], o["reward_off"]], [1500, 1500, 500]); self.assertIsNone(v["reward"], "nothing for the shop to add"); self.assertEqual(R.vouchers[r]["used"], v["order"])
        with self.assertRaises(ValueError): self.order(reward=r)
        self.k.cancel("ana", v["order"], now=T0); self.assertIsNone(R.vouchers[r]["used"], "free again when the order ends")

    def test_an_order_gives_its_points_once_received_and_joining_needs_a_yes(self):
        R = self.p.rewards; self.assertIsNone(self.x.would_give("ana", self.m, 2000, now=T0)); R.set_programme(self.m, "owner", {"points": {"every": 100, "give": 1}, "visit": 5, "none": ["Stamps"], "hello": {"points": 10}})
        self.assertEqual(self.x.would_give("ana", self.m, 2000, now=T0), {"points": 25, "member": False, "word": None}); v = self.order(); self.hand(v["order"]); self.assertIsNone(self.k.view("ana", v["order"], T0)["points"]); self.assertEqual(R.mine("ana", T0), [])
        v = self.order(join=True); self.assertEqual(R.mine("ana", T0), [], "nothing before it was received"); self.hand(v["order"]); self.assertEqual(self.k.view("ana", v["order"], T0)["points"], 35, "20 for 20.00, the visit 5, the present 10"); self.assertEqual(R.balance("ana", self.m, T0), 35)
        self.assertEqual(self.x.would_give("ana", self.m, 2000, now=T0)["points"], 20, "the visit of today was counted"); o = self.k.orders[v["order"]]; self.k._give(o, 1000, "returned", T0, {self.tea}); self.assertEqual(R.balance("ana", self.m, T0), 18, "half of 35 goes back: 17")

    def test_a_company_gets_its_bill_once_the_order_is_received(self):
        with self.assertRaises(ValueError): self.order(company={"name": "K"})
        v = self.order(company={"name": "Kilimo Foods Ltd", "number": "P051234567X"}); o = v["order"]; self.assertEqual((v["company"]["number"], v["bill"]), ("P051234567X", None)); self.assertNotIn("Kilimo", str(self.k.orders[o])); self.hand(o); bill = self.k.view("ana", o)["bill"]
        self.assertEqual((self.p.invoicing.inv[bill["id"]]["state"], bill["total"]), ("paid", 2000)); self.assertIn("P051234567X", self.p.invoicing.inv[bill["id"]]["customer"]); self.assertEqual(self.books("market_sale"), {})
        self.k.tick(T0 + 5); self.k.tick(T0 + 15 * 86400); self.assertIsNone(self.k.view("ana", o)["company"])

    def test_a_changed_order_keeps_its_card_and_gives_money_back_whole(self):
        import unittest.mock as mock
        c = self.card(500, "ana")
        with mock.patch("services.market.regions.enabled", return_value=True): v = self.order(q=3, pay="online", cards=[{"card": c}])
        self.k.provider_answer(v["payment"], True, now=T0); o = v["order"]; self.assertEqual(self.k.orders[o]["paid"], 2500); w = self.p.market_wishes.change("ana", o, [{"listing": self.tea, "qty_milli": 1000}], "pickup", 1000, now=T0)
        self.assertEqual(w["back"], 2000); self.assertEqual((next(iter(self.k.backs.values()))["amount"], self.k.orders[o]["paid"], self.k.orders[o]["rest"]), (2000, 500, 500))


    def test_the_order_goes_to_the_expenses_of_the_buyers_own_business_only_when_they_say_so(self):
        b2 = str(uuid.uuid4()); far = str(uuid.uuid4()); self.p.business.create(b2, "Kilimo", "shop", "KE", "KES", now=T0); self.p.business.create(far, "Far", "shop", "US", "USD", now=T0)
        self.p.account.memberships = lambda who: [{"internal": x, "name": x, "role": "manager", "lynkoid": x} for x in (b2, far, self.m)] if who == "ana" else []
        self.assertEqual([f["id"] for f in self.x.firms("ana", "KES", self.m)], [b2]); firm = {"name": "Kilimo", "books": b2}
        with self.assertRaises(ValueError): self.order(company={**firm, "books": far})
        o = self.order(company={"name": "Kilimo"})["order"]; self.hand(o); self.assertIsNone(self.k.view("ana", o)["expense"])
        v = self.order(company=firm); o = v["order"]; self.assertIsNone(v["expense"]); self.hand(o); x = self.k.view("ana", o)["expense"]; c = self.p.books.claims[x["claim"]]
        self.assertEqual((c["merchant"], c["by"], c["total"], c["state"]), (b2, "ana", 2000, "submitted")); self.assertRaises(PermissionError, self.p.books.approve_claim, b2, x["claim"], "ana", "owner")
        self.x.went_back(self.k.orders[o], 500, True); self.assertEqual(self.p.books.claims[x["claim"]]["total"], 1500); self.p.books.approve_claim(b2, x["claim"], "ben", "owner")
        self.x.went_back(self.k.orders[o], 300, True); self.assertEqual((self.p.books.claims[x["claim"]]["total"], self.k.view("ana", o)["expense"]["over"]), (1500, 300))
        o2 = self.order(company=firm)["order"]; self.hand(o2); self.x.went_back(self.k.orders[o2], 2000, True); self.assertEqual(self.p.books.claims[self.k.view("ana", o2)["expense"]["claim"]]["state"], "withdrawn")

    def test_the_shops_part_of_a_matched_delivery_is_a_cost_in_its_books(self):
        from core import market_pay as MP
        o = self.order(pay="cash")["order"]; x = self.k.orders[o]; x.update({"way": "delivery", "delivery": 200, "choice": {"by": "matched", "id": "r", "seller_pays": 100, "share": 0}})
        x.update({"pay": "online", "paid": 2200, "rest": 2200}); self.x.received(x, 0, T0); b = self.books("market_delivery"); self.assertEqual((b["6000"], b["1010"], b.get("2000", 0)), (100, -100, 0))
        x.update({"pay": "cards", "paid": 0, "rest": 0}); self.x.received(x, 0, T0); b = self.books("market_delivery"); self.assertEqual((b["6000"], b["2000"]), (400, -300))
        self.assertEqual(MP.fee_for_shop(500, 200, 100, False), {"cost": 0, "taken": 0})

    def test_a_payout_leads_to_its_orders_and_adds_up(self):
        import unittest.mock as mock
        with mock.patch("services.market.regions.enabled", return_value=True): a, b = self.order(q=3, pay="online"), self.order(q=2, pay="online")
        self.k.provider_answer(a["payment"], True, "PSP-1", now=T0); self.k.provider_answer(b["payment"], True, "PSP-2", now=T0); self.hand(self.order()["order"]); om = self.p.office_money
        got = self.x.payouts(self.m); self.assertEqual((got["payouts"], sorted(w["order"] for w in got["waiting"])), ([], sorted([a["order"], b["order"]])))         # cash is never here
        paid = self.k.orders[a["order"]]["paid"]; om.provider_report(self.m, [{"provider_reference": "PSP-1", "amount": paid, "currency": "KES", "provider_fee": 45, "lynkomni_part": 240, "settled_on": "2026-12-01", "payout_id": "PO-1"}])
        om.payout_scheduled(self.m, "PO-1", "2026-12-02", paid - 285 + 100, "KES"); got = self.x.payouts(self.m, "2026-12-09"); p = got["payouts"][0]
        self.assertEqual((p["state"], [(r["order"], r["left"]) for r in p["rows"]], p["other"], [w["order"] for w in got["waiting"]]), ("late", [(a["order"], paid - 285)], 100, [b["order"]]))
        self.assertEqual(sum(r["left"] for r in p["rows"]) + p["other"], p["amount"]); self.assertEqual(p["rows"][0]["code"], self.k.orders[a["order"]]["code"]); self.assertEqual(self.x.payouts("nobody")["payouts"], [])


if __name__ == "__main__":
    unittest.main()
