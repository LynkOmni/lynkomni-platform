"""One advert paid by several, and whether adverts really helped (LynkAds; build section 12). Worked by hand."""
import itertools, random, unittest
from fractions import Fraction as Fr

from core import ad_lift as L, ad_share as S
from tests import test_ad_plan as T
from tests.test_ad_plan import D


class Shared(unittest.TestCase):
    def test_1200_shops_and_no_cent_lost(self):
        # the head office pays 40 of 100: 1,200 shops with 1 part each are 60, so it has 800 parts of 2,000. $12,345.67: it owes 493,826 and each shop 617.28
        parts = {"head": 800, **{f"s{n:04}": 1 for n in range(1_200)}}; o = S.owed([[1_234_567, parts]], "head", {})
        self.assertEqual(len(o), 1_201); self.assertEqual(sum(o.values()), 1_234_567); self.assertIn(o["head"], (493_826, 493_827)); self.assertEqual({n for k, n in o.items() if k != "head"}, {617, 618})

    def test_nobody_owes_more_than_they_said(self):
        self.assertEqual(S.owed([[10_000, {"h": 1, "a": 1, "b": 2}]], "h", {"b": 3_000}), {"h": 4_500, "a": 2_500, "b": 3_000})
        self.assertEqual(S.owed([[10_000, {"h": 1, "a": 1}], [3_000, {"h": 1}]], "h", {}), {"h": 8_000, "a": 5_000})                         # a left after the first $100

    def test_a_figure_that_fell_waits(self):
        self.assertEqual(S.bills({"h": 5, "a": 900, "b": 90}, {"a": 700, "b": 100}, "h", False), {"a": 200}); self.assertEqual(S.bills({"h": 5, "a": 900, "b": 90}, {"a": 700, "b": 100}, "h", True), {"a": 200, "b": -10})
        self.assertEqual(S.wrong("h", {"a": 0}, {"z": 1}), ["payer", "alone", "part", "most"])


class Lift(unittest.TestCase):
    def test_the_chance_is_counted_like_with_paper(self):
        d = [9, 8, -1, 7, 5, 3, -2, 6]                                                 # ranks 8, 7, (1), 6, 4, 3, (2), 5: the two against add up to 3
        ways = sum(sum(r for r, s in zip(range(1, 9), signs) if s) <= 3 for signs in itertools.product((0, 1), repeat=8)); self.assertEqual(ways, 5)      # {}, 1, 2, 3, 1+2
        self.assertEqual(L.luck(d), [10, 256]); self.assertEqual(L.ranked([2, -2, 5]), [3, 3, 6])
        r = random.Random(1)
        for _ in range(20):
            d = [r.choice([-1, 1]) * r.randrange(1, 5) for _ in range(9)]; k = L.ranked(d); w = sum(a for a, x in zip(k, d) if x > 0); w = min(w, sum(k) - w)
            self.assertEqual(L.luck(d)[0], min(512, 2 * sum(sum(a for a, s in zip(k, signs) if s) <= w for signs in itertools.product((0, 1), repeat=9))))

    def test_eight_pairs_by_hand(self):
        # 28 days before, 14 during: 40 orders before are 20 during. With adverts they became 26, without 20: 6 more in each of 8 pairs, 48 in all
        rows = [[40, 26, 40, 20]] * 8; r = L.result(rows, 28, 14, 9_600); self.assertEqual((r["verdict"], r["luck"], r["extra"], r["each"]), ("helped", [2, 256], [48, 48, 48], 200))
        self.assertEqual(L.result(rows[:7], 28, 14, 1)["verdict"], "few"); self.assertEqual(L.result([[40, 20, 40, 26]] * 8, 28, 14, 1)["verdict"], "hurt")
        self.assertEqual(L.result([[40, 26, 40, 20]] * 4 + [[40, 20, 40, 26]] * 4, 28, 14, 1)["verdict"], "unsure")

    def test_equal_places_are_rarely_called_helped(self):
        r, bad, inside = random.Random(7), 0, 0
        for _ in range(600):                                                           # 20 pairs, about 20 orders each side, 3 truly brought by the adverts in half of the runs
            up = r.choice([0, 3]); draw = lambda m: sum(r.random() < m / 100 for _ in range(100)); rows = [[draw(40), draw(20 + up), draw(40), draw(20)] for _ in range(20)]  # noqa: E731,B023
            x = L.result(rows, 28, 14, 1); bad += up == 0 and x["verdict"] in ("helped", "hurt"); inside += x["extra"][0] <= up * 20 <= x["extra"][2]
        self.assertLess(bad, 25); self.assertGreater(inside, 552)                      # of about 300 equal runs under 25 (5% are 15); the truth is inside at least 92 in 100

    def test_chance_picks_the_side(self):
        p = {f"c{n}": n for n in range(9)}; a = L.pairs(p, "x"); self.assertEqual([sorted(x) for x in a], [["c7", "c8"], ["c5", "c6"], ["c3", "c4"], ["c1", "c2"]]); self.assertEqual(a, L.pairs(p, "x"))
        firsts = sum(L.pairs({"a": 2, "b": 1}, str(n))[0][0] == "a" for n in range(1_000)); self.assertTrue(440 < firsts < 560, firsts)


class World(T.World):
    test_the_platforms_get_only_what_is_due = test_why_it_does_not_show_and_a_new_budget = test_a_most_for_the_month_over_all = test_lowering_takes_only_what_is_not_spent = test_no_day_and_no_month_is_ever_passed = test_the_calendar = None

    def setUp(self):
        super().setUp(); self.p.register("m2", "RW"); self.p.register("m3", "RW")
        for k, o in (("bo", "m2"), ("cy", "m3")): self.p.ad_sales.team(k, o); self.x.control.roles[k] = "owner"

    def test_each_one_says_yes_pays_its_part_and_may_leave(self):
        s = self.x.shares; i, bad = s.propose("una", "Street sale", {"m1": 2, "m2": 1, "m3": 1}, {"m3": 700}); self.assertEqual(bad, []); c = self.go(10_000, places=("google_search",))[0]
        self.assertEqual(s.use("una", i, c), "waiting"); s.say("bo", i, True); s.say("cy", i, True); self.assertEqual(s.use("una", i, c), ""); self.assertEqual(s.use("una", i, c), "used")
        self.w["google"].spend(4_000); self.x.look(c); self.assertEqual(s.owes("una", i)["owes"], {"m1": 2_300, "m2": 1_000, "m3": 700}); self.assertEqual(s.owes("cy", i), {"spent": 4_000, "owes": {"m3": 700}, "billed": {"m3": 0}})
        self.assertEqual(s.bills("m1")[0]["bills"], {"m2": 1_000, "m3": 700}); r = s.send("una", i, {"m2": {"name": "Shop 2"}}, (1451, 100)); inv = self.p.invoicing.inv[r["m2"]]; self.assertEqual(inv["net_minor"], 14_510); self.assertEqual(s.bills("m1")[0]["bills"], {"m3": 700})
        self.assertEqual(s.say("bo", i, False), ""); self.w["google"].spend(3_000); self.x.look(c); self.assertEqual(s.owes("una", i)["owes"], {"m1": 5_300, "m2": 1_000, "m3": 700})      # the last $30: 2 to 1, and m3 is at its most
        self.assertEqual(s.end("una", i)[0]["bills"], {"m3": 700}); self.assertEqual(list(s.send("una", i, {"m3": {"name": "Shop 3"}})), ["m3"]); self.assertEqual(s.bills("m1"), [])
        with self.assertRaises(PermissionError): s.say("una", i, True)
        with self.assertRaises(PermissionError): s.send("bo", i, {})

    def cities(self, up=6):
        t = self.x.lifts
        for n in range(16):
            for d in range(28): t.sold("m1", f"City {n}", D - 1 - d, 1 + (d < 12))                                                              # 40 before
        i, bad = t.plan("una", "Bread", [f"City {n}" for n in range(16)], "RW", D, 14, 28, D); self.assertEqual(bad, []); on = t.places("una", i)["with"]
        for n in range(16): t.sold("m1", f"City {n}", D + 3, 20 + (up if f"city {n}" in on else 0))
        return i, on

    def advert(self, places):
        g = [{"formats": ["google_search"], "weight": 1, "hours": [], "who": {"countries": ["RW"], "near": {"place": p.title(), "km": 10}}} for p in places]
        from tests.test_ad_campaign import BRIEF
        c, bad, _ = self.x.campaign("una", {"name": "Bread", "goal": "visits", "total": 9_600, "start": D, "end": D + 13, "groups": g}, BRIEF, "https://bakery.example/", today=D); self.assertEqual(bad, []); return c

    def test_with_and_without(self):
        t = self.x.lifts; i, on = self.cities(); c = self.advert(on); self.assertEqual(t.use("una", i, c), ""); self.w["google"].spend(9_999); self.x.look(c)
        self.assertEqual(t.says("una", i, D + 13)["verdict"], "running"); r = t.says("una", i, D + 14); self.assertEqual((r["verdict"], r["extra"], r["spent"], r["each"]), ("helped", [48, 48, 48], 9_600, 200))
        self.assertEqual(t.use("una", i, self.advert(t.places("una", i)["without"][:1])), "places"); self.w["google"].spend(10); [self.x.look(k) for k in self.x.camps]; self.assertEqual(t.says("una", i, D + 14)["verdict"], "spoiled")
        self.assertEqual(t.plan("una", "x", ["a", "b"], "RW", D - 1, 7, 28, D)[1], ["places", "days", "few", "past"])

    def test_a_place_that_never_got_its_advert_spoils_it(self):
        t = self.x.lifts; i, on = self.cities(); c = self.advert(on[:7]); t.use("una", i, c); self.w["google"].spend(9_999); self.x.look(c); self.assertEqual(t.says("una", i, D + 14)["verdict"], "spoiled")


del T
if __name__ == "__main__": unittest.main()
