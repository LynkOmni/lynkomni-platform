"""Many countries by wave, and what the head office locks (LynkAds; build section 12). Worked by hand."""
import unittest

from core import ad_world as W
from tests.test_ad_campaign import BRIEF
from tests import test_ad_plan as T
from tests.test_ad_plan import D


class Rules(unittest.TestCase):
    def test_what_is_wrong_with_waves(self):
        w = lambda c, a, n=1: {"countries": c, "after": a, "weight": n}  # noqa: E731
        self.assertEqual(W.waves_wrong([w(["RW"], 0, 3), w(["KE", "UG"], 7)], 10_000, 14), []); self.assertEqual(W.money(10_000, [w(["RW"], 0, 3), w(["KE"], 7)]), {0: 7_500, 1: 2_500})
        self.assertEqual(W.waves_wrong([w(["RW"], 1), w(["RW", "KE"], 14), w([], 14)], 10_000, 14), [[0, "order"], [1, "twice"], [1, "late"], [2, "countries"], [2, "order"], [2, "late"]])
        self.assertEqual(W.waves_wrong([w(["RW"], 0, 99), w(["KE"], 1)], 9_000, 9), [[-1, "least"]]); self.assertEqual(W.waves_wrong([], 100, 9), [[-1, "many"]])      # 1 part of 100 of $90 is 90 cents

    def test_how_a_wave_went(self):
        x = lambda s, r, st=("confirmed",), off=False: {"spent": s, "results": r, "states": list(st), "stopped": off}  # noqa: E731
        self.assertEqual([W.went(*a) for a in ((x(500, 5), 100), (x(501, 5), 100), (x(9_000, 0), None), (x(0, 0), None), (x(0, 0, ("failed",)), None), (x(0, 0, ("failed", "sent")), None), (x(9, 9, off=True), None))], ["", "dear", "", "silent", "refused", "silent", "stopped"])

    def test_the_website_a_link_really_opens(self):
        self.assertEqual([W.host(u) for u in ("https://Shop.Bread.example/a?b", "https://bread.example:443", "http://bread.example", "https://bread.example@evil.example/", "https://evilbread.example")], ["shop.bread.example", "bread.example", "", "", "evilbread.example"])

    def test_what_the_head_office_locks(self):
        b = {"must": ["Bakery Ltd"], "never": ["best", "CHEAP"], "sites": ["bread.example"], "most": {"KE": 5_000}}; go = lambda t, l="", c=("RW",), n=600, r=None: W.brand_wrong(b, t, l, list(c), n, r or {})  # noqa: E731,E741
        self.assertEqual(go(["Fresh", "bakery ltd"], "https://shop.bread.example/x"), []); self.assertEqual(go(["The Best and cheapest"], "https://evilbread.example"), [["must", "Bakery Ltd"], ["never", "best"], ["never", "CHEAP"], ["site", "evilbread.example"]])
        self.assertEqual(go(["Bakery Ltd"], "", ("RW", "KE"), 1_000, {"KE": 4_000}), []); self.assertEqual(go(["Bakery Ltd"], "", ("RW", "KE"), 1_001, {"KE": 4_000}), [["most", "KE"]])


class World(T.World):
    test_the_platforms_get_only_what_is_due = test_why_it_does_not_show_and_a_new_budget = test_a_most_for_the_month_over_all = test_lowering_takes_only_what_is_not_spent = test_no_day_and_no_month_is_ever_passed = test_the_calendar = None

    def launch(self, waves=None, most=100, total=9_000, who="una", **kw):
        c = {"name": "Bread", "goal": "visits", "total": total, "start": D, "end": D + 20, "groups": [{"formats": ["google_search"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}], **kw}
        return self.x.waves.launch(who, c, BRIEF, waves or [{"countries": ["RW"], "after": 0, "weight": 1}, {"countries": ["KE", "UG"], "after": 5, "weight": 1}, {"countries": ["CM"], "after": 10, "weight": 1}], most, "https://bread.example/", D)

    def tick(self, n):
        for i in list(self.x.camps): self.x.day(i, D + n)
        return self.x.waves.run("m1", D + n)

    def test_the_next_countries_start_when_the_ones_before_went_well(self):
        i, bad = self.launch(); self.assertEqual(bad, []); self.assertEqual(self.there(), 3_000); self.w["google"].spend(400, 5); self.assertEqual(self.tick(4), [])      # 80 cents for one result
        r = self.tick(5); self.assertEqual([(x["wave"], x["did"]) for x in r], [(2, "started")]); self.assertEqual(self.there(), 6_000); self.assertEqual(self.tick(5), [])
        c = self.x.camps[self.x.waves.runs[i]["camps"][1]]; self.assertEqual((c["whole"], [g["who"]["countries"] for g in c["of"].values()], c["name"]), (3_000, [["KE", "UG"]], "Bread 2"))
        for w in list(self.w["google"].camps.values())[1:]: w.update(spent=300, results=3)
        self.tick(10); s = self.x.waves.state("una", i, D + 10); self.assertEqual(s["step"], "done"); self.assertEqual(sum(w["cents"] for w in s["waves"]), 9_000); self.assertEqual(self.there(), 9_000)

    def test_one_that_went_wrong_holds_the_rest(self):
        i, _ = self.launch(); self.w["google"].spend(400, 3); r = self.tick(5); self.assertEqual([(x["did"], x["why"]) for x in r], [("held", "dear")]); self.assertEqual(self.there(), 3_000); self.assertEqual(self.tick(6), [])      # $1.33 for one
        self.assertEqual(self.x.waves.state("una", i, D + 6)["step"], "held"); self.assertEqual(self.x.waves.go_on("una", i, D + 6), ""); self.assertEqual(self.there(), 6_000)
        self.assertEqual([(x["did"], x["why"]) for x in self.tick(10)], [("held", "silent")]); self.assertEqual(self.x.waves.call_off("una", i), {}); self.assertEqual(self.x.waves.state("una", i, D + 11)["step"], "off"); self.assertEqual(self.tick(12), []); self.assertEqual(self.x.waves.go_on("una", i, D + 12), "over")

    def test_everything_is_checked_before_the_first_country(self):
        self.x.waves.lock("una", must=["Baked at six"], never=["Organic"], sites=["bread.example"], most={"CM": 2_000}); i, bad = self.launch(); self.assertEqual((i, bad), (None, [[-1, "brand", "most", "CM"]])); self.assertEqual(len(self.x.camps), 0)
        self.assertEqual(self.launch(total=6_000)[1], []); self.assertEqual(self.go(1_000)[1][0][:3], [-1, "brand", "site"])                                    # bakery.example is not theirs
        self.assertEqual(self.launch([{"countries": ["RW"], "after": 0, "weight": 1}, {"countries": ["CM"], "after": 30, "weight": 1}])[1], [[1, "waves", "late"]])
        with self.assertRaises(PermissionError): self.x.waves.lock("max")
        with self.assertRaises(ValueError): self.x.waves.lock("una", sites=["bread.example/a"])

    def test_a_ceiling_holds_a_wave_and_a_person_stays_in_their_countries(self):
        i, _ = self.launch(); self.x.business("m1", "max", limit=5_000); self.w["google"].spend(400, 5); self.assertEqual([(x["did"], x["why"]) for x in self.tick(5)], [("held", "ceiling")])
        self.x.business("m1", "max"); self.assertEqual(self.x.waves.go_on("una", i, D + 6), ""); self.x.waves.place("una", "max", ["KE", "UG"]); a, b = self.x.waves.runs[i]["camps"]
        self.assertEqual(self.x.control.pause("max", b), "")
        for do in (self.x.control.pause, self.x.control.stop, lambda w, k: self.x.control.budget(w, k, 9_999)):
            with self.assertRaises(PermissionError): do("max", a)
        self.assertEqual(self.launch(who="max")[1], [[-1, "who", "country"]]); self.x.waves.place("una", "max", None); self.assertEqual(self.x.control.pause("max", a), "")


del T
if __name__ == "__main__": unittest.main()
