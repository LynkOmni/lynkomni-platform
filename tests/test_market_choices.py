"""Sizes, colours and other choices of an item on LynkMarket: one item in the finding, its own price and stock for each, exchange."""
import os
import unittest
import uuid

T0 = 1_800_000_000
D = 86400


class Choices(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.market; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shirts", "shop", "XX", "USD", now=T0)
        self.p.business.db.execute("update biz set username='shirts' where lynkoid=?", (self.m,)); self.k.set_shop(self.m, returns={"days": 30, "who_pays": "shop"})
        self.g = self.k.put_choices(self.m, "Linen shirt", "fashion", ["size", "colour"], self.rows(), chart={"measures": ["chest"], "rows": {"M": [980], "L": [1040]}}, now=T0)
        self.id = {tuple(x["pick"].values()): x["id"] for x in self.k.listings.values()}

    def rows(self, **more): return [{"pick": {"size": s, "colour": c}, "price": p, "on_hand_milli": n * 1000} for s, c, p, n in (("M", "Blue", 2000, 3), ("L", "Blue", 2200, 1), ("S", "Blue", 2000, 0), ("M", "Red", 1500, 2))]

    def buy(self, listing, qty=1, key="k"):
        q = self.k.quote(self.m, [{"listing": listing, "qty_milli": qty * 1000}], "pickup", now=T0)
        o = self.k.order("ana", self.m, [{"listing": listing, "qty_milli": qty * 1000}], "pickup", "cash", q["total"], key, now=T0)["order"]
        self.k.shop_moves(self.m, o, "accepted", now=T0); self.k.shop_moves(self.m, o, "ready", now=T0); self.k.hand_over(self.m, o, self.k.hand_code("ana", o), now=T0); return o

    def test_the_finding_shows_one_item_and_its_page_every_choice(self):
        from core import market as M
        self.assertEqual(len(M.find(list(self.k.listings.values()), "linen shirt")["ids"]), 1); self.assertEqual(M.find(list(self.k.listings.values()), "shirt red")["ids"], [self.id["M", "Red"]])
        c = self.k.choices(self.id["M", "Blue"]); self.assertEqual([[(v["value"], v["state"]) for v in r["values"]] for r in c["rows"]], [[("S", "out"), ("M", "here"), ("L", "ok")], [("Blue", "here"), ("Red", "ok")]])
        self.assertEqual((c["chart"]["rows"]["L"], c["fit"]), ([1040], None)); self.assertIn("linen-shirt-m-blue", self.k.address(self.id["M", "Blue"]))

    def test_saving_again_changes_adds_and_takes_off_sale(self):
        r = self.rows(); r[0]["listing"], r[0]["price"] = self.id["M", "Blue"], 2100; r[3]["listing"] = self.id["M", "Red"]; r = [r[0], r[3], {"pick": {"size": "XL", "colour": "Red"}, "price": 2500}]
        self.assertEqual(self.k.put_choices(self.m, "Linen shirt", "fashion", ["size", "colour"], r, group=self.g, now=T0), self.g); X = self.k.listings
        self.assertEqual((X[self.id["M", "Blue"]]["price"], X[self.id["L", "Blue"]]["live"], sum(x["live"] for x in X.values())), (2100, False, 3))
        mine = self.k.items_with_choices(self.m); self.assertEqual([(i["id"], i["title"], i["kinds"], len(i["rows"])) for i in mine], [(self.g, "Linen shirt", ["size", "colour"], 3)]); self.assertEqual(self.k.items_with_choices("other"), [])
        for bad, why in (([{**self.rows()[0]}] * 2, "twice"), ([{"pick": {"size": "M"}, "price": 1}], "value"), ([], "rows")):
            with self.assertRaises(ValueError) as e: self.k.put_choices(self.m, "Linen shirt", "fashion", ["size", "colour"], bad, group=self.g, now=T0)
            self.assertEqual(str(e.exception), why)
        with self.assertRaises(ValueError): self.k.put_choices(self.m, "Linen shirt", "fashion", ["size"], [{"pick": {"size": "M"}, "price": 5}, {"pick": {"size": "L"}, "price": 1.5}], now=T0)
        self.assertEqual(len(X), 5)                                                                                                       # nothing was saved by halves
        with self.assertRaises(ValueError): self.k.put_choices("other", "Linen shirt", "fashion", ["size"], [{"pick": {"size": "M"}, "price": 5}], group=self.g, now=T0)

    def test_an_exchange_holds_the_new_one_and_gives_back_the_difference(self):
        blue, red, big = self.id["M", "Blue"], self.id["M", "Red"], self.id["L", "Blue"]; X = self.k.listings; o = self.buy(blue)
        for to, why in ((big, "dearer"), (self.id["S", "Blue"], "out_of_stock"), (blue, "other_item")):
            with self.assertRaises(ValueError) as e: self.k.ask_return("ana", o, blue, now=T0 + D, to=to)
            self.assertEqual(str(e.exception), why)
        r = self.k.ask_return("ana", o, blue, now=T0 + D, to=red); self.assertEqual((X[red]["on_hand_milli"], X[blue]["on_hand_milli"]), (1000, 2000)); self.assertEqual(self.k.desk(self.m, now=T0 + D)["returns"][-1]["instead"], X[red]["name"])          # held at once
        self.k.move_return(self.m, r, "accepted", now=T0 + D); b = self.k.move_return(self.m, r, "back", now=T0 + 2 * D)
        self.assertEqual((self.k.backs[b]["amount"], X[blue]["on_hand_milli"], X[red]["on_hand_milli"]), (500, 3000, 1000))                                     # 20.00 - 15.00
        line = self.k.orders[o]["lines"][0]; self.assertEqual((line["listing"], line["price"]), (red, 1500))
        r2 = self.k.ask_return("ana", o, red, now=T0 + 3 * D); self.k.move_return(self.m, r2, "accepted", now=T0 + 3 * D); self.assertEqual(self.k.backs[self.k.move_return(self.m, r2, "back", now=T0 + 4 * D)]["amount"], 1500)      # never more than was paid

    def test_a_refused_or_cancelled_exchange_frees_what_was_held(self):
        blue, red = self.id["M", "Blue"], self.id["M", "Red"]; o = self.buy(blue)
        for who, to, why in (("ana", "cancelled", None), (self.m, "refused", "used")):
            r = self.k.ask_return("ana", o, blue, now=T0 + D, to=red); self.assertEqual(self.k.listings[red]["on_hand_milli"], 1000); self.k.move_return(who, r, to, why, now=T0 + D); self.assertEqual(self.k.listings[red]["on_hand_milli"], 2000)

    def test_reviews_and_how_it_fits_belong_to_the_item_in_all_sizes(self):
        for n in range(3): self.k.review("ana", self.buy(self.id["M", "Blue"], key=f"k{n}"), self.id["M", "Blue"], 5, now=T0 + D, fit="right")
        for n in range(2): self.k.review("ana", self.buy(self.id["M", "Red"], key=f"r{n}"), self.id["M", "Red"], 4, now=T0 + D, fit="small")
        self.assertEqual((len(self.k.reviews_of(self.id["L", "Blue"])), self.k.listings[self.id["L", "Blue"]]["stars_sum"], self.k.choices(self.id["L", "Blue"])["fit"], self.k.stars_of(self.m)), (5, 23, "right", (5, 23)))
        self.k.remove_review("sup", next(iter(self.k.reviews)), "insult", now=T0 + D); self.assertEqual((self.k.choices(self.id["L", "Blue"])["fit"], self.k.stars_of(self.m)), (None, (4, 18)))


if __name__ == "__main__": unittest.main()
