"""Where an ad shows (ADS piece 2): ADS-42, ADS-43 and ADS-44, and the size of an audience. Every figure worked out by hand first."""
import random

from core import ad_choices as CH, ad_where as W
from core.location import distance_m
from tests.test_ad_automations import BRIEF, World as Base

PIN = lambda name, km, cc="CM", at=None: {"cc": cc, "name": name, "place": name, "km": km, "at": at}  # noqa: E731


class Where(Base):
    def go(self, who, formats=("google_search", "microsoft_search"), aud="", total=20_000, name="Bread"):
        i, bad, left = self.x.campaign("una", {"name": name, "goal": "visits", "total": total, "start": 100, "end": 106, "groups": [{"formats": list(formats), "weight": 1, "hours": [], "who": who, "aud": aud}]}, BRIEF, "https://bakery.example/", today=100); self.assertEqual(bad, []); return i, left

    def sent(self, i, k): return self.x.world[k].camps[self.x.camps[i]["refs"][k]]["sent"][0]["who"]

    def test_ads_42_a_thousand_saved_forty_changed_while_three_hundred_run(self):
        """1,000 audiences; the first 100 run in 3 ads each. 40 are changed: 25 of the running ones (75 ads) and 15 that nobody uses."""
        x = self.x; ids = [x.audiences.save("una", f"Audience {n}", {"countries": ["CM"], "near": [PIN("Douala", 10)]}) for n in range(1000)]
        self.assertEqual(len(set(ids)), 1000); self.assertEqual(x.audiences.save("una", "audience 7", {"countries": ["CM"]}), "twice")
        runs = {a: [self.go(x.audiences.use("una", a), aud=a, total=1_000, name=f"{a}.{n}")[0] for n in range(3)] for a in ids[:100]}
        before = {i: x.camps[i]["n"] for a in runs for i in runs[a]}; touched = set(); new = {"countries": ["CM"], "near": [PIN("Douala", 25)]}
        for a in ids[75:115]:
            first = x.audiences.change("una", a, new); mine = runs.get(a, [])
            if mine: self.assertEqual([t["campaign"] for t in first], mine); self.assertEqual([t["name"] for t in first], [f"{a}.{n}" for n in range(3)]); self.assertEqual(self.sent(mine[0], "google")["near"][0]["km"], 10)      # named, and nothing has moved yet
            if mine: self.assertTrue(x.audiences.change("una", a, new, mine[:2])); self.assertEqual(x.audiences.change("una", a, new, mine), "")                 # a yes to two of three is no yes
            touched |= set(mine)
        self.assertEqual(len(touched), 75); moved = {i for i in before if x.camps[i]["n"] != before[i]}; self.assertEqual(moved, touched)
        for a in runs:
            for i in runs[a]:
                for k in ("google", "microsoft"): self.assertEqual(self.sent(i, k)["near"][0]["km"], 25 if i in touched else 10)
                self.assertEqual(sum(x.camps[i]["reach"].held(k) for k in ("google", "microsoft")), 1_000)

    def test_a_change_a_platform_cannot_keep_to_stops_it_there_and_never_widens(self):
        x = self.x; a = x.audiences.save("una", "Town", {"countries": ["CM"]}); i, _ = self.go(x.audiences.use("una", a), aud=a); new = {"countries": ["CM"], "near": [PIN("Douala", 10)], "places_out": [{"kind": "pin", **PIN("Bonaberi", 3)}]}
        t = x.audiences.touches("una", a, new); self.assertEqual(t[0]["stops"], {"google": [["places_out", "platform"]]})                                    # Google shows around a point, and cannot leave one out
        self.assertEqual(x.audiences.change("una", a, new, [i]), ""); r = x.camps[i]["reach"]; self.assertEqual((r.held("google"), r.held("microsoft")), (0, 20_000)); self.assertEqual(self.sent(i, "microsoft")["places_out"][0]["name"], "Bonaberi")

    def test_shared_with_the_team_or_kept(self):
        x = self.x; self.p.ad_sales.team("mo", "m1"); x.control.roles["mo"] = "maker"; a = x.audiences.save("una", "Mine", {"countries": ["CM"]}); self.assertEqual(x.audiences.rows("mo"), []); self.assertRaises(ValueError, x.audiences.use, "mo", a)
        x.audiences.share("una", a); self.assertEqual([r["name"] for r in x.audiences.rows("mo")], ["Mine"]); self.assertRaises(PermissionError, x.audiences.change, "mo", a, {"countries": ["NG"]}); self.assertRaises(ValueError, x.audiences.save, "una", "Bad", {"countries": ["CM"], "health": ["x"]})

    def test_the_size_is_the_platforms_own_or_nothing(self):
        w = {"countries": ["CM"], "near": [PIN("Douala", 10)]}; self.assertEqual(self.x.audiences.size("una", w), {"google": None, "meta": None, "microsoft": None})
        self.x.world["google"].heads = lambda who: [90_000, 110_000] if who.get("near") else [2_000_000, 2_400_000]
        self.assertEqual(self.x.audiences.size("una", w)["google"], [90_000, 110_000]); self.assertEqual(self.x.audiences.size("una", {"countries": ["CM"]})["google"], [2_000_000, 2_400_000])
        self.assertNotIn("google", self.x.audiences.size("una", {**w, "places_out": [{"kind": "pin", **PIN("Bonaberi", 3)}]}))
        # By hand: 110,000 people x 20 times = 2,200,000. A budget that shows the ad at least 2,200,001 times is too much for them; one that shows it at most 899 times reaches fewer than 1 in 100 of 90,000.
        self.assertEqual([W.verdict([90_000, 110_000], s) for s in ([2_200_000, 3_000_000], [2_200_001, 3_000_000], [300, 900], [300, 899])], ["good", "narrow", "good", "wide"]); self.assertEqual((W.verdict(None), W.verdict([0, 999])), ("", "narrow"))

    def test_ads_44_a_village_without_a_postcode_three_spellings_two_scripts(self):
        ix = [{"id": "v1", "kind": "pin", "cc": "CM", "names": ["Ngaoundéré-Bali", "Ngaoundere Bali", "نغاونديري بالي"], "at": [7_327_000, 13_584_000]}, {"id": "v2", "kind": "pin", "cc": "CM", "names": ["Ngaoundal"], "at": [6_466_000, 13_266_000]}]
        for t in ("Ngaoundéré-Bali", "ngaoundere bali", "NGAOUNDERE  BALI", "نغاونديري بالي", "Ngaoundre Bali", "Ngaoudnere Bali"): self.assertEqual(W.find(ix, t, ["CM"])[0][0], "v1", t)
        good, bad = W.pasted("نغاونديري بالي، ١٢ km".replace("،", ","), ix, ["CM"], ["CM"]); self.assertEqual((bad, good[0]["id"], good[0]["km"], good[0]["at"]), ([], "v1", 12, [7_327_000, 13_584_000]))
        i, _ = self.go(W.who(good)); p = self.sent(i, "google")["near"][0]; self.assertEqual((p["at"], p["km"]), ([7_327_000, 13_584_000], 12))
        # The distance, by hand: near 7 degrees north a degree of latitude is 110.59 km on the ground (WGS 84): 0.1 degree is 11,059 m, inside 12 km; 0.11 degree is 12,165 m, outside.
        a = tuple(p["at"]); self.assertTrue(abs(distance_m(a, (a[0] + 100_000, a[1])) - 11_059) < 20); self.assertLess(distance_m(a, (a[0] + 100_000, a[1])), 12_000); self.assertGreater(distance_m(a, (a[0] + 110_000, a[1])), 12_000)

    def test_a_delivery_area_never_shows_outside_itself(self):
        area = [[4_150_000, 9_600_000], [4_150_000, 9_850_000], [3_950_000, 9_850_000], [3_950_000, 9_600_000]]; got, share = W.inside(area); r = random.Random(4); z = {"shape": "polygon", "points": [tuple(p) for p in area]}
        self.assertGreaterEqual(share, 85); self.assertLessEqual(len(got), 60)
        from core.location import in_zone
        for _ in range(4000):
            p = (r.randrange(3_800_000, 4_300_000), r.randrange(9_450_000, 10_000_000))
            if any(distance_m(p, (g[0], g[1])) <= g[2] * 1000 for g in got): self.assertTrue(in_zone(p, z), p)

    def test_the_list_by_hand(self):
        p = lambda kind, cc, i, out=False, km=None: {"kind": kind, "cc": cc, "name": i, "id": i, "at": None, "km": km, "out": out}  # noqa: E731
        l = W.put(W.put(W.put([], p("country", "CM", "CM")), p("city", "CM", "Douala")), p("region", "CM", "Nord", True)); self.assertEqual([x["id"] for x in l], ["Douala", "Nord"])      # a part of a country takes the place of the whole
        self.assertEqual(W.who(l), {"countries": ["CM"], "cities": [{"cc": "CM", "name": "Douala"}], "places_out": [{"kind": "region", "cc": "CM", "name": "Nord"}]}); self.assertEqual(W.wrong([p("city", "NG", "Lagos", True)]), ["none", "out"])
        self.assertEqual(CH.misses("tiktok", W.who(l)), [["places_out", "unknown"]])


del Base
