"""Who sees an ad outside LynkOmni (ADS piece 3; improvements 164 to 171, 213 and 215): one audience in each platform's own choices, less than was
chosen where it must be and always said, never more. ADS-41, with every place counted by hand first."""
from core import ad_choices as C, ad_campaign as K
from tests.test_ad_automations import BRIEF, World as Base

PHOTO = {**BRIEF, "words": {**BRIEF["words"], "name": ["Bakery"]}, "files": [{"id": "sq", "w": 1080, "h": 1080}, {"id": "wide", "w": 1200, "h": 628}, {"id": "tall", "w": 1080, "h": 1920}]}
TALL = {**PHOTO, "files": [{"id": f"t{n}", "w": 1080, "h": 1920} for n in range(4)]}
LANDS = ["CM", "NG", "KE", "RW", "GH", "DE", "FR", "US", "JP"]


def sixty():
    """60 places in 9 countries. By hand: 5 regions, 3 cities, 2 postcodes and 2 points with 10 km in CM, NG, DE, US: 12 x 4 = 48; 3 regions in each
    of KE, RW, GH, FR = 12; Japan as a whole. 12 places left out: 3 cities in CM, 3 in NG, 3 in DE and 3 points of 2 km in the US."""
    row = lambda cc, n: {"cc": cc, "name": f"{cc}{n}"}; pin = lambda cc, n, km: {**row(cc, n), "place": f"{cc}{n}", "km": km, "at": None}  # noqa: E731
    big = ("CM", "NG", "DE", "US"); who = {"countries": list(LANDS), "regions": [row(c, f"r{n}") for c in big for n in range(5)] + [row(c, f"r{n}") for c in ("KE", "RW", "GH", "FR") for n in range(3)],
           "cities": [row(c, f"c{n}") for c in big for n in range(3)], "postcodes": [row(c, f"p{n}") for c in big for n in range(2)], "near": [pin(c, f"n{n}", 10) for c in big for n in range(2)],
           "places_out": [{"kind": "city", **row(c, f"o{n}")} for c in ("CM", "NG", "DE") for n in range(3)] + [{"kind": "pin", **pin("US", f"o{n}", 2)} for n in range(3)]}
    assert sum(len(who[f]) for f in ("regions", "cities", "postcodes", "near")) == 60 and len(who["places_out"]) == 12; return who


class Who(Base):
    def go(self, who, formats, aud="", goal="visits", brief=None): return self.x.campaign("una", {"name": "Bread", "goal": goal, "total": 60_000, "start": 100, "end": 106, "groups": [{"formats": formats, "weight": 1, "hours": [], "who": who, "aud": aud}]}, brief or PHOTO, "https://bakery.example/", today=100)
    def sent(self, i, k): return self.x.world[k].camps[self.x.camps[i]["refs"][k]]["sent"][0]["who"]

    def test_ads_41_one_audience_to_six_platforms_in_nine_countries(self):
        who = sixty(); turn = {p: C.turn(p, who, "visits") for p in ("meta", "google", "microsoft", "tiktok", "snapchat", "x")}
        # Meta takes everything, and leaves all 12 out.
        own, less, no = turn["meta"]; self.assertEqual((len(own["countries"]), len(own["places_out"]), less, no), (9, 12, [], []))
        # Google shows around a point but cannot leave one out: the United States close, with their 12 places. 60 - 12 = 48 stay, and 9 left out.
        own, less, no = turn["google"]; self.assertEqual(own["countries"], [c for c in LANDS if c != "US"]); self.assertEqual((sum(len(own[f]) for f in ("regions", "cities", "postcodes", "near")), len(own["places_out"]), less), (48, 9, [["places_out", "platform", 1]]))
        # Microsoft takes all, with postcodes only as a hint.
        own, less, no = turn["microsoft"]; self.assertEqual((len(own["countries"]), len(own["places_out"]), less), (9, 12, [])); self.assertEqual(C.hints("microsoft", who, "visits"), ["postcode"])
        # TikTok and X have no way to leave a place out: the 4 countries with left-out places close. 3 x 4 = 12 regions stay, and Japan.
        for p in ("tiktok", "x"): own, less, no = turn[p]; self.assertEqual(own["countries"], ["KE", "RW", "GH", "FR", "JP"]); self.assertEqual((len(own["regions"]), [f for f in ("cities", "near", "places_out") if f in own], less[0]), (12, [], ["places_out", "unknown", 4]))
        # Snapchat has no cities, so a city left out cannot be kept to: Cameroon, Nigeria and Germany close; the US too, because its points can only be shown in.
        own, less, no = turn["snapchat"]; self.assertEqual(own["countries"], ["KE", "RW", "GH", "FR", "JP"]); self.assertEqual(less, [["places_out", "unknown", 4]])
        for p, (own, less, no) in turn.items():                                                                                 # nothing shows in the 12: each is left out by name, or its whole country is closed
            for o in who["places_out"]: self.assertTrue(o in own.get("places_out", []) or o["cc"] not in own["countries"], (p, o))
            for f in ("regions", "cities", "postcodes", "near"): self.assertFalse([r for r in own.get(f, []) if r not in who[f]])      # and nothing that was not chosen
        for k in ("tiktok", "snapchat", "x"): self.x.connect("una", k, f"a-{k}")
        i, bad, left = self.go(who, ["meta_feed", "google_search", "microsoft_search", "x_photo"]); self.assertEqual((bad, left), ([], {}))
        j, bad, left = self.go(who, ["tiktok_cards", "snap_story"], brief=TALL); self.assertEqual((bad, left), ([], {})); self.assertEqual(sorted(self.x.camps[j]["refs"]), ["snapchat", "tiktok"])
        for k in ("tiktok", "snapchat"): self.assertEqual((self.sent(j, k)["countries"], "places_out" in self.sent(j, k)), (turn[k][0]["countries"], False))
        for k in self.x.camps[i]["refs"]: self.assertEqual(self.sent(i, k)["countries"], turn[k][0]["countries"], k); self.assertEqual(len(self.sent(i, k).get("places_out", [])), {"meta": 12, "google": 9, "microsoft": 12, "x": 0}[k])
        self.assertEqual(sorted(self.x.camps[i]["refs"]), ["google", "meta", "microsoft", "x"])

    def test_a_country_never_opens_as_a_whole_when_its_chosen_places_are_gone(self):
        own, less, no = C.turn("snapchat", {"countries": ["CM", "NG"], "cities": [{"cc": "CM", "name": "Douala"}], "regions": [{"cc": "NG", "name": "Lagos"}]}); self.assertEqual((own["countries"], less), (["NG"], [["city", "unknown", 1]]))
        self.assertEqual(C.turn("snapchat", {"countries": ["CM"], "cities": [{"cc": "CM", "name": "Douala"}]}), (None, [], [["city", "unknown"]]))

    def test_ages_by_hand(self):
        """20 to 40: any year at Meta; Google's groups inside it are 25 to 34 only; 60 and older is 65 and older at Google and nothing at TikTok (55 and older starts too early)."""
        self.assertEqual([C.ages(p, [20, 40]) for p in ("meta", "google", "tiktok", "linkedin", "microsoft")], [[20, 40], [25, 34], [25, 34], [25, 34], [25, 34]])
        self.assertEqual([C.ages(p, [60, None]) for p in ("meta", "google", "tiktok", "snapchat")], [[60, None], [65, None], None, None]); self.assertEqual(C.ages("snapchat", [20, 60]), [20, 54])
        for p in C.R["platforms"]:
            for a in range(18, 66):
                for b in (None, *range(a, 65)):
                    x = C.ages(p, [a, b])
                    if x: self.assertTrue(x[0] >= a and (b is None or (x[1] is not None and x[1] <= b)), (p, a, b, x))         # never a year more

    def test_nobody_under_18_no_made_up_subject_and_nothing_on_lynkomni(self):
        ok = {"countries": ["RW"]}
        for bad in ({"age": [17, None]}, {"age": [30, 20]}, {"interests": ["health"]}, {"jobs": ["nurse"]}, {"gender": ["women", "men"]}, {"knows": {"how": ["video"], "days": 400}}, {"channels": {"in": ["https://evil.example/@a"]}}, {"words": [" "]}): self.assertEqual(K.who_wrong({**ok, **bad}), [["who", next(iter(bad))]])
        for more in ({"age": [25, 40]}, {"gender": ["women"]}, {"interests": ["food"]}, {"jobs": ["it"]}, {"ready": ["food"]}, {"words": ["bread"]}, {"knows": {"how": ["video"], "days": 30}}, {"devices": ["phone"]}, {"systems": ["ios"]}, {"channels": {"in": ["@bakery.tv"]}}, {"topics": ["#bread"]}):
            self.assertEqual(K.who_wrong({**ok, **more}), []); self.assertEqual(C.misses("lynkomni", {**ok, **more})[0][1], "platform")

    def test_a_subject_a_platform_does_not_have_is_said_and_never_replaced_by_everybody(self):
        self.x.world["google"].lacks = ("pets",); own, less, no = self.x.lists.turned("m1", "google", {"countries": ["RW"], "interests": ["food", "pets"]}); self.assertEqual((own["interests"], less, no), (["food"], [["interests", "subject", ["food"]]], []))
        self.assertEqual(self.x.lists.turned("m1", "google", {"countries": ["RW"], "interests": ["pets"]})[2], [["interests", "subject"]])
        i, bad, left = self.go({"countries": ["RW"], "interests": ["pets"]}, ["google_search", "meta_feed"]); self.assertEqual(bad, []); self.assertEqual(sorted(self.x.camps[i]["refs"]), ["meta"]); self.assertEqual(left["google_search"], [["who", "interests", "subject"]])

    def test_what_a_choice_costs_before_it_is_made(self):
        a = self.x.audiences; w = {"countries": ["RW"]}; g = self.x.world["google"]; g.heads = lambda who: [40_000, 50_000] if who.get("age") else [90_000, 110_000]; g.each = lambda who: [60, 90] if who.get("age") else [40, 55]
        x = a.changes("una", w, {**w, "age": [25, 34]}); self.assertEqual(x["google"], {"people": [[90_000, 110_000], [40_000, 50_000]], "each": [[40, 55], [60, 90]], "gone": False}); self.assertEqual(x["meta"], {"people": [None, None], "each": [None, None], "gone": False})      # no figure from the platform: none is made up
        x = a.changes("una", w, {**w, "channels": {"in": ["@bakery.tv"]}}); self.assertEqual([p for p in x if x[p]["gone"]], ["meta", "microsoft"])


del Base
