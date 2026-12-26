"""Selling adverts (build section 12; blueprint 67.14, 79.10, 93.6), every figure worked by hand."""
import json, os, subprocess, sys, unittest

from core import ad_sales as A
from services.ads import PLACES
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAY, T0 = "2026-12-01", 1_796_083_200                       # 2026-12-01 00:00 UTC, in seconds
D0 = T0 // 86400


def plan(**kw):
    a = {"name": "Bread", "stream": "listings", "how": "cpc", "places": ["shop_search_sponsored"], "countries": ["RW"], "category": "food", "licensed": [], "price": 10, "day": 100, "total": 300,
         "start": D0, "end": D0 + 9, "words": {"en": "Fresh bread every morning"}, "managed": False}
    return {**a, **kw}


class Rules(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "ad_sales_vectors.py"), "--check"]).returncode, 0)

    def test_every_place_is_sold_in_a_stream_or_said_not_to_be(self):
        sold = {p for s in A.S.values() for p in s["places"]}
        self.assertEqual(sold | set(A.R["not_sold"]), set(PLACES)); self.assertFalse(sold & set(A.R["not_sold"]))
        self.assertEqual({(k, h) for k, s in A.S.items() for h in s["how"]}, {(k, h) for k, v in A.P.items() if isinstance(v, dict) for h in v})

    def test_lowest_prices_follow_the_country(self):
        self.assertEqual(A.floor("dashboard", "cpm", [35]), 70)              # $2.00 x 0.35
        self.assertEqual(A.floor("suppliers", "cpc", [35, 50]), 13)          # 25 cents x 0.50 = 12.5, rounded up; the dearer country decides
        self.assertEqual(A.floor("bookings", "share", [35]), 500)            # 5% everywhere

    def test_a_day_and_the_whole_never_cost_more_than_the_budget(self):
        self.assertEqual(A.spent(plan(), {1: [4, 0], 2: [15, 0]}), 140_000)  # 40 cents + 150 cents held at the day's 100
        self.assertEqual(A.spent(plan(), {k: [50, 0] for k in range(5)}), 300_000)
        self.assertEqual(A.spent(plan(how="cpm", price=150), {1: [333, 0]}), 49_950)              # 333 showings at $1.50 for 1,000 = 49.95 cents
        self.assertEqual(A.spent(plan(how="share", price=300, day=10_000, total=10_000), {1: [1, 4999]}), 149_970)   # 3% of $49.99

    def test_the_day_opens_evenly(self):
        a = plan()
        self.assertFalse(A.may_show(a, D0 * 1440, 9_000, 9_000))             # at midnight two hours are open: 100 x 120 / 1,440 = 8.33 cents
        self.assertTrue(A.may_show(a, D0 * 1440 + 600, 49_000, 49_000))      # at 10:00 twelve hours are: 50 cents
        self.assertFalse(A.may_show(a, D0 * 1440 + 600, 50_000, 50_000))
        self.assertFalse(A.may_show(a, (D0 + 10) * 1440, 0, 0))

    def test_a_sponsor_pays_each_started_month_in_each_country(self):
        a = plan(stream="sponsor", how="month", places=["category_sponsor"], price=20_000, countries=["RW", "KE"], end=D0 + 30, day=0)
        self.assertEqual(A.sponsor_cents(a), 80_000)                         # 31 days = 2 months, 2 countries, $200


class Cloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.x = self.p.ad_sales
        for m in ("m1", "m2", "own"): self.p.register(m, "RW")
        self.x.team("una", "acme", ["own"]); self.x.team("kai", "zeta"); self.x.team("nia", "staff"); self.x.team("ola", "staff"); self.x.agreement("nia", "acme", 10_000_000); self.x.agreement("nia", "zeta", 10_000_000)       # invoices are for signed agreements; everyone else pays ahead (test_ad_prepaid.py)
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def live(self, **kw):
        i = self.x.draft("una", plan(**kw)); self.assertEqual(self.x.check(i, T0), []); self.assertEqual(self.x.send("una", i, T0), ""); self.assertEqual(self.x.look("nia", i, "approved", now=T0), ""); return i
    def seen(self, i, m="m1", n=1, clicks=0, day=DAY, dev="d", hour=9):
        cid, place = self.x.camp[i], self.x.desk.ads[i]["places"][0]
        for k in range(n): self.p.c.store.append(m, dev, "ad.impression", {"campaign_id": cid, "surface": place, "visible_pct": 100, "visible_ms": 1500}, ts=f"{day}T{hour:02d}:{k:02d}:00Z")
        for k in range(clicks): self.p.c.store.append(m, dev, "ad.click", {"campaign_id": cid, "surface": place}, ts=f"{day}T{hour:02d}:{k:02d}:30Z")

    def test_from_draft_to_paid_invoice(self):
        i = self.live(); self.assertTrue(self.x.serves(self.x.camp[i], T0 + 3600))
        self.assertEqual(self.p.ads.select("m1", "shop_search_sponsored", now=T0 + 36_000)["text"], "Fresh bread every morning")
        self.seen(i, clicks=4); self.seen(i, "own", clicks=9)                 # the advertiser's own shop never counts
        self.assertEqual(self.x.cents(i), 40)
        d = self.x.close_month("acme", "2026-12", T0 + 30 * 86400)
        self.assertEqual((d["kind"], d["total"], d["lines"]), ("invoice", 40, [{"id": i, "amount": 40, "fee": 0}])); self.assertTrue(d["id"].startswith("LOINV-"))
        self.assertIsNone(self.x.close_month("acme", "2026-12", T0 + 31 * 86400))
        self.assertEqual(self.p.control.revenue("stream", "month")[0]["group"], "advertising")
        self.assertEqual(self.x.paid(d["n"], T0 + 31 * 86400), ""); self.assertEqual(self.x.paid(d["n"], T0), "missing")
        self.assertEqual((len(self.x.documents("una")), len(self.x.documents("kai")), len(self.x.documents("nia"))), (1, 0, 1))

    def test_an_unpaid_invoice_stops_new_showings_until_it_is_paid(self):
        i = self.live(end=D0 + 99); self.seen(i, clicks=1); d = self.x.close_month("acme", "2026-12", T0)
        late = T0 + 21 * 86400                                                # due after 14 days, held 7 days later
        self.assertTrue(self.x.serves(self.x.camp[i], late - 60)); self.assertFalse(self.x.serves(self.x.camp[i], late))
        self.x.paid(d["n"], late); self.assertTrue(self.x.serves(self.x.camp[i], late))

    def test_odd_clicks_are_taken_off_and_paid_back(self):
        i = self.live(total=1000, day=1000); self.seen(i, clicks=6); self.seen(i, "m2", clicks=2)
        f = self.x.odd(i); self.assertEqual([(x["sign"], x["shop"], len(x["clicks"])) for x in f], [("burst", "m1", 6)])
        self.assertEqual(self.x.close_month("acme", "2026-12", T0)["total"], 80)
        self.assertEqual(self.x.odd_decide("nia", i, f[0]["clicks"], "take_off", "One phone", T0), "own")           # she approved it
        self.assertEqual(self.x.odd_decide("una", i, f[0]["clicks"], "take_off", "x", T0), "role")
        self.assertEqual(self.x.odd_decide("ola", i, ["zzz"], "take_off", "x", T0), "missing")
        self.assertEqual(self.x.odd_decide("ola", i, f[0]["clicks"], "take_off", "One phone", T0), "")
        self.assertEqual((self.x.cents(i), self.x.odd(i)), (20, []))
        c = self.x.close_month("acme", "2027-01", T0); self.assertEqual((c["kind"], c["total"], c["due"]), ("credit", 60, None))

    def test_clicks_a_person_lets_count_are_not_asked_about_again(self):
        i = self.live(total=1000, day=1000); self.seen(i, clicks=6); f = self.x.odd(i)
        self.assertEqual(self.x.odd_decide("ola", i, f[0]["clicks"], "keep", "A shared tablet", T0), ""); self.assertEqual((self.x.odd(i), self.x.cents(i)), ([], 60))

    def test_new_words_wait_and_the_old_ones_go_on(self):
        i = self.live(); self.assertEqual(self.x.words("una", i, {"en": "GUARANTEED cheapest!!"}, T0), "")
        self.assertEqual(self.x.waiting(), [{"id": i, "due": T0 // 60 + 1440, "signs": ["marks", "promise"], "changed": ["en"]}])
        self.assertEqual(self.p.ads.select("m1", "shop_search_sponsored", now=T0 + 3600)["text"], "Fresh bread every morning")
        self.assertEqual(self.x.look("nia", i, "refused", "untrue", "Nobody can promise that"), ""); self.assertEqual(self.x.desk.ads[i]["state"], "approved")
        self.x.words("una", i, {"en": "Bread from six"}, T0); self.x.look("nia", i, "approved")
        self.assertEqual(self.p.ads.select("m1", "shop_search_sponsored", now=T0 + 3600)["text"], "Bread from six")

    def test_small_numbers_stay_hidden_and_other_advertisers_see_nothing(self):
        i = self.live(); self.seen(i, clicks=1)
        self.assertEqual(self.x.report("una", i), {"seen": None, "clicks": None, "sales": None, "spent": 10})
        with self.assertRaises(PermissionError): self.x.report("kai", i)

    def test_a_managed_campaign_needs_the_advertisers_own_yes_and_adds_the_fee(self):
        i = self.x.draft("nia", plan(managed=True, advertiser="acme"))
        self.assertEqual(self.x.send("nia", i, T0), "not_yours"); self.assertEqual(self.x.send("una", i, T0), "")
        self.assertEqual(self.x.look("nia", i, "approved"), "own"); self.assertEqual(self.x.look("ola", i, "approved"), "")
        self.seen(i, clicks=5); self.seen(i, "m2", clicks=5)
        d = self.x.close_month("acme", "2026-12", T0); self.assertEqual((d["lines"][0]["amount"], d["lines"][0]["fee"], d["total"]), (100, 15, 115))   # 15% of $1.00

    def test_a_sale_pays_its_share_and_alerts_come_once(self):
        i = self.live(stream="bookings", how="share", places=["booking_listing"], price=500, day=10_000, total=10_000)
        self.seen(i); self.p.ads.conversion("m1", self.x.camp[i], "booking_listing", 170_000); self.assertEqual(self.x.cents(i), 8500)                # 5% of $1,700
        self.assertEqual((self.x.alerts(T0), self.x.alerts(T0)), ([(i, "low")], [])); self.assertEqual(self.x.alerts(T0 + 10 * 86400), [(i, "ended")])
        self.assertFalse(self.x.serves(self.x.camp[i], T0))

    def test_a_sponsor_is_billed_month_by_month(self):
        i = self.live(stream="sponsor", how="month", places=["category_sponsor"], price=20_000, total=40_000, day=0, end=D0 + 59)
        self.assertEqual([self.x.cents(i, D0 + k) for k in (-1, 0, 29, 30, 500)], [0, 20_000, 20_000, 40_000, 40_000])
        self.assertEqual(self.x.close_month("acme", "2026-12", T0)["total"], 20_000); self.assertEqual(self.x.totals()["owed"], 20_000)

    def test_the_log_never_holds_an_adverts_words(self):
        self.live(); log = json.dumps([e["payload"] for e in self.p.c.store.all_of("adsale.sent", "adsale.looked", "adsale.document")]); self.assertNotIn("bread", log)


if __name__ == "__main__": unittest.main()
