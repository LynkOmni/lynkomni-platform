"""Tests of two adverts and the guess of the results (LynkAds; build section 12). Every expected figure is worked out by hand."""
import os, random, unittest
from math import exp

from core import ad_learn as L
from services.ad_outside import AdOutside
from services.ad_platforms import SandboxAdPlatform
from services.platform import Platform
from tests.test_ad_automations import ran

D0 = 20_000; DAY = 86400


def brief(text="Bread at 500", head="Fresh bread"): return {"files": [], "words": {"text": [text], "headline": [head], "description": ["Baked at six"]}, "products": []}
def steady(spent, got, days, first=0, k="meta"): return {first + d: {k: [spent * (d + 1), got * (d + 1)]} for d in range(days)}


def poisson(r, mean):
    n, p, e = 0, 1.0, exp(-mean)
    while (p := p * r.random()) >= e: n += 1
    return n


class Sums(unittest.TestCase):
    def test_the_line_between_luck_and_a_winner(self):
        # the same money, 160 results: 80 expected, spread 160/4 = 40; 13 away gives 12.5 x 12.5 = 156.25 over 3.8415 x 40 = 153.66; 12 away gives 132.25
        self.assertEqual(L.verdict({"meta": [5000, 67, 5000, 93]}, True), "b"); self.assertEqual(L.verdict({"meta": [5000, 93, 5000, 67]}, True), "a")
        self.assertEqual(L.verdict({"meta": [5000, 68, 5000, 92]}, True), "same"); self.assertEqual(L.verdict({"meta": [5000, 67, 5000, 93]}, False), "running")
        self.assertEqual(L.verdict({"meta": [5000, 1, 5000, 18]}, True), "few"); self.assertEqual(L.verdict({}, True), "few")

    def test_more_money_on_the_cheaper_platform_is_not_a_win(self):
        # Meta gives 2 results for each dollar to both, Google one half to both; A had four fifths of its money on Meta: 170 against 80, and still no difference
        self.assertEqual(L.verdict({"google": [2000, 10, 8000, 40], "meta": [8000, 160, 2000, 40]}, True), "same")

    def test_only_days_on_which_both_spent(self):
        a, b = steady(100, 2, 10), steady(100, 3, 4)
        self.assertEqual(L.pairs(a, b, 0, 9), {"meta": [400, 8, 400, 12]})
        self.assertEqual(L.pairs(steady(100, 1, 4, k="lynkomni"), steady(100, 9, 4, k="lynkomni"), 0, 9), {})       # 4 results in LynkOmni's own places stay hidden

    def test_exactly_one_difference(self):
        a = {"words": 1, "headline": 2}; self.assertEqual(L.differs(a, {**a, "words": 5}), ["words"]); self.assertEqual(len(L.differs(a, {"words": 5, "headline": 5})), 2)

    def test_two_equal_adverts_seldom_get_a_winner(self):
        r = random.Random(7); n = 1500; wrong = 0
        for _ in range(n):
            rows = {k: [sa := r.randrange(500, 9000), poisson(r, sa * q), sb := r.randrange(500, 9000), poisson(r, sb * q)] for k, q in (("meta", .006), ("google", .002))}
            wrong += L.verdict(rows, True) in "ab"
        self.assertLess(wrong * 100, 6 * n)

    def test_the_guess(self):
        # ten days of $10 and 5 results: $40 likely brings 20; spread 20 x (1 + 4,000/10,000) = 28, times 1.6424 = 45.99, root rounded up 7
        k = L.base([{"id": "c", "days": steady(1000, 5, 10, D0 - 10)}], D0); self.assertEqual(k, {"meta": [10_000, 50, 1000, 1000]})
        self.assertEqual(L.guess(k, {"meta": 4000, "google": 100}, 4), {"low": 13, "likely": 20, "high": 27, "unknown": ["google"], "beyond": False})
        self.assertTrue(L.guess(k, {"meta": 4000}, 1)["beyond"])                             # $40 in one day, where $10 was the most ever tried
        self.assertIsNone(L.guess(k, {"google": 100})); self.assertEqual(L.base([{"id": "c", "days": steady(1000, 5, 6, D0 - 6)}], D0), {})      # six days say too little
        # $20 spent: 10 likely, spread 12, times 1.6424 = 19.7, root rounded up 5
        self.assertEqual(L.check(k, {"meta": 2000}, {"meta": 14}), {"low": 5, "likely": 10, "high": 15, "got": 14, "inside": True, "off": 40})
        self.assertFalse(L.check(k, {"meta": 2000}, {"meta": 16})["inside"])


class World(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = p = Platform(); p.register("m1", "RW"); self.w = {k: SandboxAdPlatform(k) for k in ("meta", "google")}
        self.x = p.ad_outside; self.x.world.update(self.w); self.x.business("m1", "max"); p.ad_sales.team("una", "m1"); p.ad_sales.team("bo", "m2")
        for k in self.w: self.assertEqual(self.x.connect("una", k, f"a-{k}"), "")
        self.c = {"name": "Bread", "goal": "visits", "total": 20_001, "start": D0, "end": D0 + 29, "groups": [{"formats": ["google_search"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def test_a_test_from_start_to_the_choice(self):
        x = self.x; t, bad = x.test("una", self.c, {"brief": brief()}, {"brief": brief("Warm bread, 500")}, 14, D0); self.assertEqual(bad, [])
        a, b = x.tests[t]["arms"]; self.assertEqual((x.camps[a]["reach"].total + x.camps[b]["reach"].total, x.tests[t]["part"]), (20_001, "words"))
        ca, cb = self.w["google"].camps.values()
        for d in range(14):
            ca.update(spent=ca["spent"] + 300, results=ca["results"] + 4, claimed=ca["claimed"] + 4); cb.update(spent=cb["spent"] + 300, results=cb["results"] + 8, claimed=cb["claimed"] + 8)
            self.assertIsNone(x.day(a, D0 + d)); self.assertIsNone(x.day(b, D0 + d))
            self.assertEqual(x.test_says(t, D0 + d)["verdict"], "running")                     # B looks far better from the first days on, and nobody says so yet
        self.assertEqual(x.choose("una", t, 1, D0 + 13), "early"); s = x.test_says(t, D0 + 14)
        self.assertEqual((s["verdict"], s["sum"]), ("b", [4200, 56, 4200, 112]))               # 168: 84 expected, 27.5 x 27.5 = 756 over 3.8415 x 42 = 161
        r = ran(self.p.flow.tick("daily", ["m1"], now=(D0 + 14) * DAY), "ads-test-finished"); self.assertEqual((r["drafts"][0]["says"], r["drafts"][0]["b"]), ("b", [4200, 112]))
        self.assertIsNone(ran(self.p.flow.tick("daily", ["m1"], now=(D0 + 15) * DAY), "ads-test-finished"))
        self.assertFalse(x.camps[a]["over"])                                                   # the automation only tells: both still run
        with self.assertRaises(PermissionError): x.choose("bo", t, 1, D0 + 14)
        self.assertEqual(x.choose("una", t, 1, D0 + 14), ""); self.assertTrue(x.camps[a]["over"]); self.assertFalse(x.camps[b]["over"]); self.assertEqual(x.choose("una", t, 0, D0 + 14), "done")

    def test_nothing_starts_when_it_would_not_be_fair_or_would_not_fit(self):
        x = self.x; go = lambda a, b, days=14, **c: [w[2] for w in x.test("una", {**self.c, **c}, a, b, days, D0)[1]]  # noqa: E731
        A = {"brief": brief()}
        self.assertEqual(go(A, A), ["one"]); self.assertEqual(go(A, {"brief": brief("Other", "Other")}), ["one"])
        self.assertEqual(go(A, {"brief": brief("Other")}, 6), ["days"]); self.assertEqual(go(A, {"brief": brief("Other")}, 31), ["days"]); self.assertEqual(go(A, {"brief": brief("Other")}, total=199), ["least"])
        self.assertEqual(go(A, {"brief": brief(head="")}), ["fit"] if x.plan("una", brief(head=""))["ready"].get("google_search") else [])
        x.business("m1", "free"); x.start("una", "1", brief(), ["google_search"], 500); before = len(x.camps); x.start("una", "2", brief(), ["google_search"], 500)
        self.assertEqual(go(A, {"brief": brief("Other")}), ["plan"]); self.assertEqual(len(x.camps), before + 1)
        x.business("m1", "max", limit=11_500)
        with self.assertRaises(ValueError): go(A, {"brief": brief("Other")})
        self.assertFalse(x.tests); self.assertFalse([c for c in x.camps.values() if c["name"].startswith("Bread") and not c["over"]])       # never half a test

    def test_a_guess_and_the_truth(self):
        x = self.x; i, _, _ = x.campaign("una", self.c, brief(), today=D0); self.assertIsNone(x.camps[i]["guess"]); g = next(iter(self.w["google"].camps.values()))
        for d in range(10): g.update(spent=1000 * (d + 1), results=5 * (d + 1)); x.day(i, D0 + d)
        self.assertEqual(x.guess("una", {"google": 4000}, 4, D0 + 10)["likely"], 20)
        j, _, _ = x.campaign("una", {**self.c, "name": "Rolls", "total": 4000, "start": D0 + 10, "end": D0 + 13}, brief(), today=D0 + 10); self.assertEqual((x.camps[j]["guess"]["low"], x.camps[j]["guess"]["high"]), (13, 27))
        h = list(self.w["google"].camps.values())[1]; h.update(spent=2000, results=14); x.day(j, D0 + 13)
        week = lambda d: ran(self.p.flow.tick("weekly", ["m1"], now=(D0 + d) * DAY), "ads-forecast-checked")  # noqa: E731
        self.assertIsNone(week(6)); r = week(14)["campaigns"][0]; self.assertEqual((r["campaign"], r["likely"], r["got"], r["inside"]), (j, 10, 14, True)); self.assertIsNone(week(21))


if __name__ == "__main__": unittest.main()
