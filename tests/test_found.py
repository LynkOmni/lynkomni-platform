"""How people find you (SEO UPDATE, blueprint 97; build table 97.6): totals only, small groups never shown, never worked out, each plan its part."""
import json
import os
import subprocess
import sys
import unittest
import uuid

from core import found as F

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAY = 20_800


def row(n, way="search", page="", country="RW", lang="en", what="open", day=DAY - 1): return {"day": day, "what": what, "way": way, "page": page, "country": country, "lang": lang, "n": n}


class Rules(unittest.TestCase):
    def test_a_small_group_is_never_shown_and_cannot_be_worked_out(self):
        self.assertEqual(F.groups({"a": 20, "b": 9, "c": 3}), {"shown": [["a", 20]], "rest": 12, "hidden": True})        # 32 - 20 - 9 would give the 3 away, so b hides too
        self.assertEqual(F.groups({"a": 20, "b": 4, "c": 3}), {"shown": [["a", 20]], "rest": 7, "hidden": True})
        self.assertEqual(F.groups({"a": 20, "b": 1, "c": 1}), {"shown": [], "rest": 22, "hidden": True})                 # two together are still below five
        self.assertEqual(F.groups({"a": 6, "b": 5}), {"shown": [["a", 6], ["b", 5]], "rest": 0, "hidden": False})

    def test_fewer_than_five_openings_say_nothing_more(self):
        r = F.report([row(4)], "max", "month", DAY); self.assertIsNone(r["total"]); self.assertEqual(set(r), {"from", "to", "total"})
        self.assertEqual(F.report([], "max", "month", DAY)["total"], 0)

    def test_each_plan_shows_its_own_part(self):
        rows = [row(30), row(20, "code", "i1", "KE", "sw"), row(10, what="order", way="", page="i1", country="", lang="")]
        self.assertEqual(set(F.report(rows, "free", "month", DAY)), {"from", "to", "total"}); self.assertEqual(F.report(rows, "free", "month", DAY)["total"], 50)
        self.assertEqual(set(F.report(rows, "plus", "month", DAY)) - {"from", "to", "total"}, {"ways", "pages", "acts"})
        self.assertIn("countries", F.report(rows, "pro", "week", DAY)); self.assertNotIn("days", F.report(rows, "pro", "week", DAY)); self.assertIn("days", F.report(rows, "max", "week", DAY))
        for tier, period in (("free", "week"), ("plus", "day"), ("pro", "day")):
            with self.assertRaises(ValueError): F.report(rows, tier, period, DAY)
        from services import billing
        self.assertEqual([t["found_report"] for t in billing.FEATURES["lynkgrow"]], ["month_total", "monthly", "weekly", "daily"])

    def test_a_change_is_shown_only_when_both_times_have_enough(self):
        # by hand: 60 now against 48 before is 12 more, 12/48 = 25 %; 30 against 45 is 15 less, 15/45 = 33.33 %
        self.assertEqual((F.change(60, 48), F.change(30, 45), F.change(60, 4), F.change(3, 60)), (2500, -3333, None, None))

    def test_the_tips_come_from_the_business_s_own_figures(self):
        rows = [row(60), row(12, "market", lang="sw"), row(6, "map", lang="fr")]            # Swahili 12 of 78 is 15.4 %, French 6 of 78 is 7.7 %
        r = F.report(rows, "pro", "month", DAY, {"languages": ["en"], "search_on": False, "no_picture": 2})
        self.assertEqual(r["tips"], [{"tip": "language", "lang": "sw", "n": 12}, {"tip": "search"}, {"tip": "pictures", "n": 2}])
        self.assertEqual(F.report(rows, "pro", "month", DAY, {"languages": ["en", "sw", "fr"], "search_on": True})["tips"], [{"tip": "code"}])

    def test_the_vectors_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "found_vectors.py"), "--check"], cwd=ROOT, capture_output=True, text=True).returncode, 0)


class Cloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Mama's Kitchen", "shop", "XX", "USD", now=DAY * 86400); self.t = DAY * 86400
        self.p.business.db.execute("update biz set username=? where lynkoid=?", ("mamas.kitchen", self.m))

    def test_an_opening_is_a_total_and_a_robot_is_not_counted(self):
        f = self.p.found; browser = "Mozilla/5.0"
        for i in range(6): self.assertTrue(f.opened(self.m, tag="code", referrer="https://x.example/?q=ana@mail.example", country="RW", lang="en", agent=browser, now=self.t - 3600))
        self.assertFalse(f.opened(self.m, agent="Googlebot/2.1", now=self.t)); self.assertFalse(f.opened(self.m, agent="", now=self.t))
        self.assertEqual(f.report(self.m, "owner", now=self.t)["total"], 6); self.assertNotIn("ana@", json.dumps([list(k) for k in f.rows[self.m]]))
        with self.assertRaises(PermissionError): f.report(self.m, "cashier", now=self.t)
        with self.assertRaises(ValueError): f.report(self.m, "owner", "week", now=self.t)             # LynkGrow Free shows the month
        with self.assertRaises(ValueError): f.acted(self.m, "stole")
        f.acted(self.m, "order", now=self.t); f.tick(self.t + F.RULES["keep_days"] * 86400 + 86400); self.assertEqual(f.report(self.m, "owner", now=self.t)["total"], 0)

    def test_the_shop_page_says_what_it_is_and_where_only_when_the_shop_shows_it(self):
        g = self.p.market_pages; d = json.loads(g.shop_data(self.m)); self.assertEqual((d["@type"], d["name"], d["url"]), ("OnlineStore", "Mama's Kitchen", "https://shop.lynkomni.com/mamas.kitchen")); self.assertNotIn("geo", d)
        self.p.market.set_shop(self.m, place=(-1_944_100, 30_061_900)); self.assertEqual(json.loads(g.shop_data(self.m))["geo"], {"@type": "GeoCoordinates", "latitude": "-1.944100", "longitude": "30.061900"})


if __name__ == "__main__": unittest.main()
