"""LynkMarket for buyers (section 7, blueprint 104 and 104.7): every expected figure is worked by hand beside it."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import market as M
from services import billing

FIND_SORTS = M.MARKET["find"]["sorts"]


def item(i, price=1000, category="pantry", **k):
    return {"id": i, "shop": "Shop", "name": "Rice", "text": "", "category": category, "price": price, "currency": "KES", "live": True, "in_stock": True, "listed": 1, **k}


class Market(unittest.TestCase):
    def test_the_typescript_port_and_its_shared_cases_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "market_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_register_is_whole(self):
        R = M.MARKET
        for c, r in R["categories"].items():
            self.assertIn(r["group"], R["groups"], c); self.assertIn(r["kind"], R["kinds"], c)
        for g in R["groups"]:
            self.assertTrue(M.open_categories(g), f"{g}: never an empty group; LynkMarket is never only digital goods")
        self.assertEqual({w for ways in R["kinds"].values() for w in ways}, set(R["ways"]))
        self.assertFalse(R["ways"]["online"]["cash"])                       # cash is only for what is taken or done in person
        self.assertIn(R["delivery"]["share_fee"], billing.SERVICE_FEES)     # LynkOmni's share lives in billing alone

    def test_every_word_the_screens_build_exists_and_none_is_left_over(self):
        import re
        with open(os.path.join(ROOT, "web", "market", "strings.en.json"), encoding="utf-8") as f: words = set(json.load(f))
        src = "".join(open(os.path.join(ROOT, *p), encoding="utf-8").read() for p in (("ts", "src", "marketview.ts"), ("ts", "src", "marketitemsdesk.ts"), ("ts", "src", "marketpayouts.ts"), ("ts", "src", "marketpageview.ts"), ("ts", "src", "marketpagedesk.ts"), ("ts", "src", "marketabroadview.ts"), ("ts", "src", "marketabroaddesk.ts"), ("ts", "src", "marketaroundview.ts"), ("ts", "src", "marketcarryview.ts"), ("ts", "src", "marketchoiceview.ts"), ("ts", "src", "marketchoicedesk.ts"), ("ts", "src", "marketofferview.ts"), ("ts", "src", "markettalkview.ts"), ("ts", "src", "marketwishview.ts"), ("ts", "src", "markethelpsview.ts"), ("ts", "src", "marketpayview.ts"), ("ts", "src", "marketaheadview.ts"), ("ts", "src", "markettimesdesk.ts"), ("ts", "src", "marketofferdesk.ts"), ("ts", "src", "marketcare.ts"), ("ts", "src", "markethelp.ts"), ("ts", "src", "marketrulesview.ts"), ("ts", "src", "marketlook.ts"), ("ts", "src", "marketdesk.ts"), ("ts", "src", "marketpublic.ts"), ("ts", "src", "shoplinks.ts"), ("ts", "src", "brandcareview.ts"), ("ts", "src", "deskdemo.ts"), ("web", "emulators", "shop-page", "app.ts"), ("web", "emulators", "merchant-phone", "app.ts")))
        used = set(re.findall(r'"(mk[bdop]?_[a-z_0-9]+)"', src)) | {f"mk_c_{c}" for c in M.open_categories()} | {f"mk_g_{g}" for g in M.MARKET["groups"]} | {f"mk_w_{w}" for w in M.MARKET["ways"]} \
            | {f"mk_s_{x}" for x in FIND_SORTS} | {f"mk_k_{k}" for k in M.PROBLEMS["kinds"]} | {f"mk_per_{u}" for u in M.MARKET["compare"]["units"]}
        self.assertEqual((sorted(used - words), sorted(words - used)), ([], []))

    def test_a_category_with_its_own_rules_shows_only_what_may_be_sold(self):
        self.assertEqual(M.find([item("a", category="alcohol"), item("b", category="pharmacy"), item("c", category="alcohol", open=True)])["ids"], ["c"])

    def test_money_never_moves_a_result(self):
        plain, paid = item("a", listed=5), item("b", listed=1, sponsored=True, paid=10**9, plan="max")
        self.assertEqual(M.find([paid, plain], "rice")["ids"], ["a", "b"])  # the newer first, whatever the other pays

    def test_a_price_filter_counts_what_it_cannot_compare(self):
        r = M.find([item("a", 500), item("b", 1500), item("c", 5, currency="USD")], "", {"currency": "KES", "price_to": 1000})
        self.assertEqual(r, {"ids": ["a"], "other_currency": 1})

    def test_a_rating_needs_five_reviews(self):
        self.assertIsNone(M.stars_tenths(item("a", stars_sum=20, reviews=4)))
        self.assertEqual(M.stars_tenths(item("a", stars_sum=23, reviews=5)), 46)           # 23 / 5 = 4.6 stars

    def test_unit_prices_side_by_side(self):
        big, small = item("a", 90000, unit={"qty_milli": 5000, "per": "kg"}), item("b", 42000, unit={"qty_milli": 2000, "per": "kg"})
        rows = M.compare([big, small])
        self.assertEqual([r["unit"]["amount"] for r in rows], [18000, 21000])              # 900.00 / 5 kg = 180.00; 420.00 / 2 kg = 210.00
        self.assertEqual([(r["best_price"], r["best_unit"]) for r in rows], [(False, True), (True, False)])   # cheaper to buy, dearer for each kilo

    def test_the_sellers_own_fee(self):
        km = {"rule": "distance", "base": 5000, "per_km": 3000, "most_metres": 10000}
        self.assertEqual(M.own_fee(km, 0, 1000), {"fee": 8000})                             # 50.00 + 1 x 30.00
        self.assertEqual(M.own_fee(km, 0, 1001), {"fee": 11000})                            # the second kilometre is started: 50.00 + 2 x 30.00
        self.assertEqual(M.own_fee(km, 0, 10001), {"why": "too_far"})
        self.assertEqual(M.own_fee(km, 0), {"why": "no_place"})                             # no address yet: ask, never guess
        self.assertEqual(M.own_fee({"rule": "fixed", "fee": 15000, "free_from": 200000}, 199999), {"fee": 15000})
        self.assertEqual(M.own_fee({"rule": "fixed", "fee": 15000, "free_from": 200000}, 200000), {"fee": 0})

    def test_who_pays_a_matched_delivery_and_what_lynkomni_earns(self):
        bps = billing.SERVICE_FEES["delivery_share_bps"]
        shop = {"own": {"rule": "fixed", "fee": 15000, "by": "own_rider"}, "show_offers": True, "pays_up_to": 5000}
        offers = [{"id": "r", "verified": True, "fee": 12000, "minutes": 40}, {"id": "x", "verified": False, "fee": 1}]
        c = {x["id"]: x for x in M.delivery_choices(shop, 100000, offers=offers, share_bps=bps)["choices"]}
        self.assertEqual(set(c), {"own", "r"})                                              # a rider not fully checked is never shown
        self.assertEqual((c["r"]["seller_pays"], c["r"]["buyer_pays"], c["r"]["share"]), (5000, 7000, 1200))   # 120.00: seller 50.00, buyer 70.00; 10% of 120.00 = 12.00
        self.assertEqual((c["own"]["buyer_pays"], c["own"]["share"]), (15000, 0))           # nothing on the seller's own rider
        t = M.totals([{"price": 50000, "qty_milli": 2000}], "delivery", c["r"])
        self.assertEqual(t, {"goods": 100000, "delivery": 7000, "total": 107000, "cash": True})   # the share is inside the fee, never on top

    def test_a_delivery_is_never_priced_without_its_choice(self):
        self.assertIsNone(M.totals([{"price": 1, "qty_milli": 1000}], "delivery"))

    def test_a_price_message_is_sent_once_for_each_lower_price(self):
        a = {"kind": "price_drop", "asked": 0, "price": 1000, "currency": "KES", "told": None}
        self.assertFalse(M.alert_due(a, item("a", 1000), 1)); self.assertTrue(M.alert_due(a, item("a", 900), 1))
        a["told"] = 900
        self.assertFalse(M.alert_due(a, item("a", 900), 2)); self.assertFalse(M.alert_due(a, item("a", 950), 3)); self.assertTrue(M.alert_due(a, item("a", 899), 4))


if __name__ == "__main__":
    unittest.main()
