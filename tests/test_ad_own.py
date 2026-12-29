"""Products by a rule, files of products and sales, a figure of its own, the details on the invoice, and the owner's locks (LynkAds, EVERY OPTION piece 3).
Worked by hand."""
import json

from core import ad_own as O
from tests.test_ad_steady import Steady as Base
from tests.test_ad_change import PIC

FILE = [["SKU", "Title", "Price", "Stock", "Customer email"], ["a", "Black shoes", "40.00", "3", "x@y.example"], ["b", "Brown shoes", "45,50", "in stock", ""], ["c", "Red shoes", "49.00", "9", ""], ["d", "Gold shoes", "90.00", "2", ""], ["e", "Hat", "9.00", "4", ""], ["f", "Shoes", "12.345", "1", ""]]


class Own(Base):
    def setUp(self): super().setUp(); self.o = self.x.brought; self.x._row(self.x._org("una"))["country"] = "US"
    def ad(self): return self.x.campaign("una", {"name": "Shoes", "goal": "visits", "total": 60_000, "start": 100, "end": 106, "groups": [{"formats": ["meta_feed"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}, PIC, "https://bakery.example/shoes", today=100)[0]

    def test_a_file_of_products_is_shown_first_and_an_ad_follows_its_rule(self):
        r = self.o.goods("una", FILE); self.assertEqual(([g["id"] for g in r["good"]], r["bad"]), (list("abcde"), [[7, "price"]])); self.assertEqual(self.o.shelf, {})
        self.o.goods("una", FILE, go=True); i = self.ad(); rule = {"word": "shoes", "least": None, "most": 5_000}
        # under 50 dollars: 40.00, 45.50 and 49.00; the gold ones cost 90 and the hat is no shoe
        self.assertEqual(self.o.rule("una", i, rule), (["a", "b", "c"], 3)); self.assertEqual(self.x.camps[i]["brief"]["products"], ["a", "b", "c"])
        new = [FILE[0], ["a", "Black shoes", "40.00", "0", ""], *FILE[2:4], ["d", "Gold shoes", "30.00", "2", ""]]; self.o.goods("una", new, go=True); self.assertEqual(self.x.camps[i]["brief"]["products"], ["b", "c", "d"])
        self.o.goods("una", new[:3], go=True); self.assertEqual(self.x.camps[i]["brief"]["products"], ["b", "c", "d"])                    # one is too few for an ad with products: it keeps its own
        self.assertRaises(ValueError, self.o.rule, "una", i, {"word": " ", "least": None, "most": None}); self.o.rule("una", i, None); self.assertEqual(self.o.rules, {})
        g = self.x.stock(self.x._org("una"), "meta"); self.assertEqual((g.there["b"], "d" in g.there), ((4_550, True), False)); self.assertNotIn("x@y", repr(self.o.shelf))

    def test_sales_from_a_file_count_once(self):
        i = self.ad(); self.x.codes.make("una", i, "Flyer"); day = 20_800; rows = [["Order", "Date", "Amount", "Ad"], ["p1", "2026-12-10", "25.00", "flyer"], ["p2", "2026-12-11", "10", f"{i}.meta"], ["p1", "2026-12-10", "25.00", "flyer"], ["p3", "2026-12-11", "10", "nobody"]]
        r = self.o.sales("una", rows, today=day); self.assertEqual((len(r["good"]), r["bad"]), (2, [[4, "twice"], [5, "code"]])); self.assertEqual(self.x.kinds("una", i)["sale"], 0)
        self.o.sales("una", rows, go=True, today=day); self.assertEqual(self.x.kinds("una", i)["sale"], 2); again = self.o.sales("una", rows, go=True, today=day); self.assertEqual((again["good"], again["bad"]), ([], [[2, "had"], [3, "had"], [4, "had"], [5, "code"]]))
        self.assertEqual(self.x.orders[self.x._org("una")]["p1"]["value"], 2_500); self.assertEqual(self.x.codes.rows("una", i)[0]["orders"], 1)

    def test_an_amount_without_a_rate_is_left_out_and_said(self):
        i = self.ad(); org = self.x._org("una"); self.x._row(org)["country"] = "RW"; has = self.x.p.c.fx.try_convert; self.x.p.c.fx.try_convert = lambda *a: None
        r = self.o.sales("una", [["9", "2026-12-10", "5000", f"{i}.meta"]], go=True, today=20_800); self.x.p.c.fx.try_convert = has; self.assertEqual((len(r["good"]), r["unsaid"]), (1, 1)); self.assertNotIn("value", self.x.orders[org]["9"])

    def test_a_figure_of_its_own(self):
        i = self.ad(); f = {"name": "Clicks for a result", "a": "clicks", "how": "per", "b": "results"}; self.assertEqual([self.o.figure("una", f), self.o.figure("una", f)], ["", "twice"])
        self.there(i, "meta").update(spent=5_000, results=8, seen=20_000, clicks=300); self.x.day(i, 101); self.assertEqual(self.o.table("una", "platform", 100, 101), {"meta": {"Clicks for a result": 3_750}})                 # 300 / 8 = 37.50
        self.o.drop("una", f["name"]); self.assertEqual(self.o.table("una", "platform", 100, 101), {"meta": {}}); self.assertEqual(O.made("clicks", "per", "results", {"clicks": None, "results": 5}), None)

    def test_the_invoice_keeps_the_details_of_its_day_and_the_log_never_holds_them(self):
        a = {"name": "Bakery Ltd", "address": "1 Main Street, Boston", "country": "US", "tax": "12-3456789"}; self.assertIsNone(self.o.bill("una")); self.assertEqual(self.o.bill("una", {**a, "address": ""}), ["address"]); self.assertEqual(self.o.bill("una", a), []); self.assertEqual(self.o.bill("una"), a)
        org = self.x._org("una"); was = self.o.on_bill(org); self.o.bill("una", {**a, "name": "Bakery Group"}); v = self.x.p.vault; self.assertEqual((v.get(was["name"]), self.o.bill("una")["name"]), ("Bakery Ltd", "Bakery Group"))
        self.assertNotIn("Boston", json.dumps([e for e in self.logged()], default=str))

    def logged(self): s = self.x.p.c.store; return list(s.since(0)) if not isinstance(getattr(s, "events", None), list) else s.events

    def test_only_an_owner_or_manager(self):
        org = self.x._org("una"); self.x.p.ad_sales.team("mia", org); self.x.control.roles["mia"] = "maker"
        for f in (lambda: self.o.bill("mia", {}), lambda: self.o.goods("mia", FILE), lambda: self.o.sales("mia", []), lambda: self.o.figure("mia", {})): self.assertRaises(PermissionError, f)
