"""Campaign, group, advert, LynkAds Spot, and LynkOmni's own places inside one shared budget (LynkAds; build section 12). Worked by hand."""
import os, unittest

from unittest import mock

from core import ad_campaign as K
from services.ad_outside import AdOutside
from services.ad_platforms import SandboxAdPlatform
from services.platform import Platform
from tests.test_ad_sales import D0, T0

DAY = 86400
WORDS = "Fresh bread every morning"
BRIEF = {"files": [], "words": {"text": [WORDS], "headline": ["Fresh bread"], "description": ["Baked at six"]}, "products": []}


class Rules(unittest.TestCase):
    def test_hours_in_the_week(self):
        late = [[[4, 5], 1320, 120]]                                                  # Friday and Saturday, 22:00 to 02:00
        at = lambda d, h: d * 1440 + h * 60  # noqa: E731
        self.assertEqual([K.on_now(late, at(*x)) for x in ((4, 21), (4, 22), (5, 1), (5, 2), (6, 1), (6, 2), (0, 1))], [False, True, True, False, True, False, False])
        self.assertTrue(K.on_now([[[6], 1320, 120]], at(0, 1)))                       # Sunday night runs on into Monday
        self.assertTrue(K.on_now([], 5)); self.assertTrue(K.hours_wrong([[[], 0, 60]])); self.assertTrue(K.hours_wrong([[[1], 60, 60]]))

    def test_who_sees_it_is_never_about_a_person(self):
        ok = {"countries": ["RW"], "near": {"place": "Huye", "km": 12}, "languages": ["rw"], "adults": True}
        self.assertEqual(K.who_wrong(ok), [])
        for bad in ("phones", "health", "position", "religion"): self.assertEqual(K.who_wrong({**ok, bad: "x"}), [["who", "personal"]])
        for bad in ("age", "gender", "interests"): self.assertEqual(K.who_wrong({**ok, bad: "x"}), [["who", bad]])                    # only what the register knows (catalog/ad-choices.v1.json)
        self.assertEqual(K.who_wrong({"countries": ["RW", "KE"], "near": {"place": "Huye", "km": 81}}), [["who", "near"], ["who", "near_one"]])

    def test_the_budget_over_groups(self):
        g = lambda w, *f: {"formats": f, "weight": w, "hours": [], "who": {"countries": ["RW"]}}  # noqa: E731
        # $100 over 3 to 1: 7,500 and 2,500; the first over two platforms
        self.assertEqual(K.shares(10_000, [g(3, "meta_feed", "meta_cards", "google_search"), g(1, "meta_reels")]), {"meta": 3750, "google": 3750, "meta.2": 2500})
        self.assertEqual(K.shares(250, [g(1, "meta_feed", "google_search"), g(1, "tiktok_feed")]), {"meta": 125, "tiktok.2": 125})        # money for two places, not three
        self.assertEqual(K.shares(250, [g(9, "meta_feed"), g(1, "tiktok_feed")]), {"meta": 125, "tiktok.2": 125})                         # 225 and 25 would leave one too small

    def test_spot_takes_our_own_places_first(self):
        a = lambda have, total, mine=("meta", "google"): K.spot("visits", have, "free", ["meta", "google"], list(mine), total, ["lynk_photo", "lynk_listing", "lynk_words"])  # noqa: E731
        self.assertEqual(K.FORMAT[a(["words", "photo"], 1500)[0]]["platform"], "lynkomni"); self.assertEqual(len(a(["words", "photo"], 1500)), 3)
        self.assertEqual(len(a(["words", "photo"], 999)), 1); self.assertEqual(a(["words"], 500, ()), ["lynk_words"])


class World(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.p.register("m1", "RW"); self.p.register("m2", "RW")
        self.w = {k: SandboxAdPlatform(k) for k in ("meta", "google")}; self.x = AdOutside(self.p, self.w); self.s = self.p.ad_sales
        self.s.team("una", "acme"); self.s.team("nia", "staff"); self.x.business("acme", "max"); self.s.add_money("una", "k1", 100_000); self.s.money_answer("acme", "k1", True)
        for k in self.w: self.assertEqual(self.x.connect("una", k, f"acct-{k}"), "")
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def inside(self, total=30_000, groups=None, **kw):
        c = {"name": "Bread", "goal": "visits", "total": total, "start": D0, "end": D0 + 9, "groups": groups or [{"formats": ["lynk_words", "google_search"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}
        return self.x.campaign("una", c, BRIEF, "https://bakery.example/", inside={"category": "food", "words": {"en": WORDS}, "now": T0}, today=D0, **kw)

    def approve(self):
        for w in self.s.waiting(T0): self.assertEqual(self.s.look("nia", w["id"], "approved", now=T0), "")

    def click(self, i, n, day=None, m="m2"):
        import time
        day = day or time.strftime("%Y-%m-%d", time.gmtime(T0))
        for k in range(n):
            self.p.c.store.append(m, f"{m}-d{k}", "ad.impression", {"campaign_id": self.s.camp[i], "surface": "shop_search_sponsored", "visible_pct": 100, "visible_ms": 1500}, ts=f"{day}T08:{k // 60:02d}:{k % 60:02d}Z")
            self.p.c.store.append(m, f"{m}-d{k}", "ad.click", {"campaign_id": self.s.camp[i], "surface": "shop_search_sponsored"}, ts=f"{day}T09:{k // 60:02d}:{k % 60:02d}Z")

    def most(self, i):
        """What could be spent in all, read from each side's own books, never from the campaign's."""
        own = sum(-(-self.s.milli(k)[1] // 1000) if k in self.s.held or a["state"] in ("ended", "refused", "change") else a["total"] for k, a in self.s.desk.ads.items() if k in self.s.shared)
        return own + sum(c["limit"] for k, w in self.w.items() if k != "lynkomni" for c in w.camps.values())

    def test_one_budget_inside_and_outside(self):
        i, bad, left = self.inside(); self.assertEqual((bad, left), ([], {}))
        ad = self.x.world["lynkomni"].camps["lynkomni-1"]["ads"][0]; self.assertEqual((self.s.desk.ads[ad]["total"], self.s.desk.ads[ad]["state"]), (15_000, "checking"))
        self.assertEqual([c["limit"] for c in self.w["google"].camps.values()], [15_000]); self.assertEqual(self.most(i), 30_000)
        self.assertEqual(self.s.budget("una", ad, 20_000, 90_000), "campaign")        # never past the shared budget by another door
        self.approve(); self.assertTrue(self.s.serves(self.s.camp[ad], T0))

    def test_a_refusal_here_gives_its_money_to_the_rest(self):
        i, *_ = self.inside(); ad = self.x.world["lynkomni"].camps["lynkomni-1"]["ads"][0]
        self.assertEqual(self.s.look("nia", ad, "refused", "untrue", "Not baked today", now=T0), ""); self.x.day(i)
        r = self.x.report("una", i); self.assertEqual((r["platforms"]["lynkomni"]["state"], r["platforms"]["lynkomni"]["why"]), ("failed", "untrue"))
        self.assertLessEqual(self.most(i), 30_000)

    def test_rest_and_wake(self):
        i, *_ = self.inside(); self.approve(); ad = next(iter(self.s.camp)); cid = self.s.camp[ad]
        self.click(ad, 4); self.w["google"].spend(1_000, 5); self.x.look(i)
        spent = self.x.report("una", i)["platforms"]["lynkomni"]["spent"]; self.assertGreater(spent, 0)
        self.assertTrue(self.x.rest(i, "sold_out")); self.assertFalse(self.x.rest(i, "sold_out")); self.assertFalse(self.s.serves(cid, T0))
        self.assertEqual([c["limit"] for c in self.w["google"].camps.values()], [1_000]); self.assertEqual(self.x.camps[i]["why"], ["sold_out"])
        self.assertIsNone(self.x.day(i))                                              # nothing moves while it rests
        self.assertTrue(self.x.rest(i, "sold_out", False)); self.assertTrue(self.s.serves(cid, T0)); self.assertEqual([c["limit"] for c in self.w["google"].camps.values()], [15_000])
        self.assertEqual(self.s.desk.ads[ad]["total"], 15_000); self.assertLessEqual(self.most(i), 30_000)

    def test_a_person_pauses_many_at_once(self):
        a, b = self.inside()[0], self.inside(5_000)[0]; self.assertEqual(self.x.pause("una", [a, b]), [a, b]); self.assertEqual(self.x.pause("una", a), [])
        self.x.rest(a, "sold_out"); self.assertEqual(self.x.pause("una", [a, b], False), [a, b]); self.assertEqual((self.x.camps[a]["why"], self.x.camps[b]["why"]), (["sold_out"], []))
        self.s.team("kai", "zeta")
        with self.assertRaises(PermissionError): self.x.pause("kai", [a])
        self.assertEqual(self.x.camps[a]["why"], ["sold_out"])

    def test_one_result_page(self):
        i, *_ = self.inside(); g = self.w["google"]
        for day, (spend, res) in enumerate(((1_000, 4), (2_000, 6), (500, 0), (900, 3)), 100): g.spend(spend, res); self.x.day(i, day)
        r = self.x.results("una", 102, 103); self.assertEqual(r["platform"], [["google", 1_400, 3, 467]]); self.assertEqual(r["day"], [[102, 500, 0, None], [103, 900, 3, 300]])       # 1,400 / 3 = 466.67
        self.assertEqual((r["total"], r["before"]), ([1_400, 3, 467], [3_000, 10, 300])); self.x.order("acme", "o1", f"{i}.google"); self.assertEqual(self.x.results("una", 102, 103)["orders"]["google"], [1, 13])
        self.s.team("kai", "zeta"); self.assertEqual(self.x.results("kai", 1, 999)["platform"], [])

    def test_a_report_link_with_totals_only_that_ends_by_itself(self):
        self.x.business("acme", "max", shop="m1") if self.x.orgs["acme"]["shop"] != "m1" else None
        i, *_ = self.inside(); g = self.w["google"]
        for day, (spend, res) in enumerate(((1_000, 4), (2_005, 6)), 100): g.spend(spend, res); self.x.day(i, day)
        lid, secret, did = self.x.report_link("una", 100, 101, days=3, password="long enough"); f = self.p.files; self.assertEqual(f.open_link(secret)["ok"], False)
        r = f.open_link(secret, "long enough"); text = r["data"].decode(); self.assertIn('"google","30.05","10"', text); self.assertIn('"All together","30.05","10"', text); self.assertNotIn("Bread", text)
        with mock.patch.object(f, "now", lambda t=f.now(): t + 3 * 86_400 + 1): self.assertEqual(f.open_link(secret, "long enough"), {"ok": False, "reason": "expired"})
        with self.assertRaises(ValueError): self.x.report_link("una", 101, 100)
        with self.assertRaises(PermissionError): self.x.report_link("kai", 100, 101)

    def test_stopping_ends_it_everywhere(self):
        i, *_ = self.inside(); self.approve(); ad = next(iter(self.s.camp))
        self.assertEqual(self.x.stop("una", i), []); self.assertTrue(self.x.camps[i]["over"]); self.assertEqual(self.s.desk.ads[ad]["state"], "ended"); self.assertFalse(self.s.serves(self.s.camp[ad], T0))

    def test_hours_in_the_shops_own_time(self):
        import datetime
        d = datetime.datetime.fromtimestamp(T0, datetime.timezone.utc); wd = d.weekday()
        g = [{"formats": ["lynk_words"], "weight": 1, "hours": [[[wd], 480, 1020]], "who": {"countries": ["RW"]}}]       # 08:00 to 17:00 in Kigali, two hours ahead
        i, bad, _ = self.inside(groups=g); self.assertEqual(bad, []); self.approve(); cid = next(iter(self.s.camp.values())); mid = T0 // DAY * DAY
        at = lambda h: self.s.serves(cid, mid + h * 3600)  # noqa: E731
        self.assertEqual([at(h) for h in (5, 6, 14, 15)], [False, True, True, False])

    def test_two_groups_on_one_platform(self):
        g = lambda f, w, h: {"formats": [f], "weight": w, "hours": h, "who": {"countries": ["RW"]}}  # noqa: E731
        i, bad, _ = self.inside(10_000, [g("google_search", 3, []), g("google_search", 1, [[[5, 6], 0, 1440]])]); self.assertEqual(bad, [])
        self.assertEqual(sorted(c["limit"] for c in self.w["google"].camps.values()), [2_500, 7_500])
        self.assertEqual([a["hours"] for c in self.w["google"].camps.values() for a in c["sent"]], [[], [[[5, 6], 0, 1440]]])
        self.x.order("acme", "o1", f"{i}.google.2"); t = self.x.truth("una", i); self.assertEqual(t["orders"], 1)
        self.assertEqual(self.x.stop("una", i), [])

    def test_nothing_starts_while_something_is_wrong(self):
        i, bad, _ = self.inside(99); self.assertIsNone(i); self.assertEqual(bad, [[-1, "total", "least"]]); self.assertEqual(self.x.camps, {})
        i, bad, _ = self.inside(groups=[{"formats": ["google_search"], "weight": 1, "hours": [], "who": {"countries": ["RW"], "interests": ["babies"]}}]); self.assertEqual(bad, [[0, "who", "interests"]])

    def test_spot_from_one_screen(self):
        i, bad, left = self.x.spot("una", WORDS, 1_500, 3, today=int(__import__("time").time()) // DAY, category="food"); self.assertEqual((bad, left), ([], {}))
        self.assertIn("lynkomni", self.x.camps[i]["by"]); self.assertEqual(self.most(i), 1_500)

    def test_a_thousand_steps_never_pass_the_budget(self):
        import random
        r = random.Random(8); i, *_ = self.inside(); self.approve(); ad = next(iter(self.s.camp))
        for n in range(150):
            do = r.randrange(8)
            if do == 0: self.x.rest(i, "sold_out", r.random() < 0.5)
            elif do == 1 and self.s.serves(self.s.camp[ad], T0): self.click(ad, 1, m=f"m{r.randrange(1, 3)}")
            elif do == 2: self.w["google"].spend(r.randrange(400), r.randrange(9))
            elif do == 3: self.w["google"].lose_answers = 1
            else: self.x.day(i)
            self.assertLessEqual(self.most(i), 30_000, n)


if __name__ == "__main__":
    unittest.main()
