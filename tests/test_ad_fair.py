"""Fair and lawful ads (ADS piece 5; improvements 184 and 223): what an ad is about is said before it is sent, and a home, a job or a loan shuts nobody
out. ADS-45: 500 ads, 50 unfair, each made and counted by hand below."""
from core import ad_choices as C
from tests.test_ad_automations import World as Base
from tests.test_ad_who import PHOTO

WORDS = {"homes": "Apartment for rent near the market", "jobs": "We are hiring two bakers", "loans": "A personal loan in one day", "": "Fresh bread every morning"}
CITY = lambda cc="CM": {"kind": "city", "cc": cc, "name": "Douala"}  # noqa: E731
OUT = {"age": lambda: {"age": [25, 40]}, "gender": lambda: {"gender": ["men"]}, "postcode": lambda: {"postcodes": [{"cc": "CM", "name": "1000"}]}, "places_out": lambda: {"places_out": [CITY()]}, "interests": lambda: {"interests": ["wedding"]}}


def brief(kind, n=0): return {**PHOTO, "words": {**PHOTO["words"], "text": [f"{WORDS[kind]} {n}"], "headline": ["Look here"], "description": ["Come and see"]}}


def five_hundred():
    """[(kind of words, what is said about it, who sees it, unfair)]. Unfair, by hand: 3 kinds x 5 ways to shut out x 3 (said, nothing said, said to be
    something else) = 45, and 5 with two ways at once = 50. Fair: 3 kinds x 50 that shut nobody out = 150, and 300 about bread with any choice = 450."""
    ads = [(k, a, OUT[o](), True) for k in ("homes", "jobs", "loans") for o in OUT for a in (k, None, "none")]
    ads += [("jobs", "jobs", {**OUT["age"](), **OUT["gender"]()}, True), ("jobs", None, {**OUT["gender"](), **OUT["places_out"]()}, True), ("homes", "homes", {**OUT["postcode"](), **OUT["age"]()}, True),
            ("loans", "none", {**OUT["age"](), **OUT["interests"]()}, True), ("loans", "loans", {"age": [18, 64]}, True)]                          # up to 64 shuts out who is older
    fair = [{}, {"age": [18, None]}, {"cities": [{"cc": "CM", "name": "Douala"}]}, {"near": [{"cc": "CM", "name": "Bastos", "place": "Bastos", "km": 5, "at": None}]}, {"interests": ["food"]}, {"adults": True}, {"devices": ["phone"]}, {"regions": [{"cc": "CM", "name": "Littoral"}]}, {"systems": ["android"]}, {"interests": ["home", "books"]}]
    ads += [(k, k, fair[n % 10], False) for k in ("homes", "jobs", "loans") for n in range(50)]
    free = [*(OUT[o]() for o in OUT), *fair]; ads += [("", None if n % 2 else "none", free[n % 15], False) for n in range(300)]
    return ads


class Fair(Base):
    def go(self, c=None, words="", who=None, formats=("meta_feed",), n=0, lands=("CM",), about=None, **more):
        return self.x.campaign("una", {"name": "Ad", "goal": "visits", "about": about, "total": 1_000, "start": 100, "end": 106, "groups": [{"formats": list(formats), "weight": 1, "hours": [], "who": {"countries": list(lands), **(who or {})}}]}, brief(words, n), today=100, **more)

    def test_ads_45_five_hundred_ads(self):
        ads = five_hundred(); self.assertEqual((len(ads), sum(a[3] for a in ads)), (500, 50)); stopped, wrongly = 0, []
        for n, (words, about, who, unfair) in enumerate(ads):
            i, bad, _ = self.go(words=words, about=about, who=who, n=n)
            if unfair: self.assertIsNone(i, (words, about, who)); self.assertTrue([b for b in bad if b[1:3] == ["who", "fair"]], (words, about, who, bad)); stopped += 1
            elif i is None: wrongly.append((words, about, who, bad))
        self.assertEqual((stopped, wrongly), (50, [])); self.assertEqual(len(self.x.world["meta"].camps), 450)                                # only the 450 ever reached the platform

    def test_it_is_said_before_sending(self):
        i, bad, _ = self.go(words="jobs"); self.assertEqual((i, bad), (None, [[-1, "about", "looks", "jobs"]])); i, bad, _ = self.go(words="jobs", about="jobs"); self.assertEqual(bad, [])
        self.assertEqual(self.x.world["meta"].camps[self.x.camps[i]["refs"]["meta"]]["sent"][0]["about"], "jobs"); i, bad, _ = self.go(words="jobs", about="none"); self.assertEqual(bad, [])
        self.assertNotIn("about", self.x.world["meta"].camps[self.x.camps[i]["refs"]["meta"]]["sent"][0]); self.assertEqual(self.go(about="cars")[1], [[-1, "about", "about"]])
        self.assertEqual(self.go(about="jobs", who=OUT["age"]())[1][0], [0, "who", "fair", "age"])
        self.assertEqual(self.x.spot("una", "We are hiring", 1_000, 5, today=100)[1][0], [-1, "about", "looks", "jobs"])

    def test_what_the_words_look_like(self):
        for t, k in (("Wohnung zu vermieten", "homes"), ("NOUS RECRUTONS", "jobs"), ("求人のお知らせ", "jobs"), ("قرض شخصي", "loans"), ("Vote for Ada", "politics"), ("Devote forty minutes", ""), ("Fresh bread", ""), ("Now hiring", "jobs"), ("A home for your books", ""), ("Offre d’emploi", "jobs")): self.assertEqual(C.looks([t]), k, t)
        self.assertEqual({k: len(v) > 40 for k, v in C.FAIR["words"].items()}, dict.fromkeys(C.FAIR["kinds"], True))

    def test_a_person_at_lynkomni_may_say_that_the_words_mean_something_else(self):
        b = {**PHOTO, "words": {**PHOTO["words"], "text": ["Join our team shirt, for men"]}}; f = self.x.fair; c = {"name": "Shirt", "goal": "visits", "about": "none", "total": 1_000, "start": 100, "end": 106, "groups": [{"formats": ["meta_feed"], "weight": 1, "hours": [], "who": {"countries": ["CM"], "gender": ["men"]}}]}
        self.assertEqual(self.x.campaign("una", c, b, today=100)[1][0], [0, "who", "fair", "gender"]); n = f.ask("una", b); self.assertEqual(f.ask("una", b), n); self.assertRaises(PermissionError, f.decide, "una", n, True, "mine"); self.assertRaises(ValueError, f.decide, "nia", n, True, " ")
        self.assertEqual(f.decide("nia", n, True, "a shirt, not a job"), ""); self.assertEqual(f.decide("nia", n, False, "x"), "gone"); self.assertEqual(self.x.campaign("una", c, b, today=100)[1], [])
        self.assertIsNone(f.ask("una", brief(""))); b2 = {**b, "words": {**b["words"], "text": ["Join our team, men only"]}}; self.assertTrue(self.x.campaign("una", c, b2, today=100)[1])                             # other words are looked at again

    def test_what_a_platform_closes_by_its_own_rule(self):
        near = lambda km, cc="US": {"countries": [cc], "about": "jobs", "near": [{"cc": cc, "place": "p", "km": km}]}  # noqa: E731
        self.assertEqual([C.fair("meta", near(k)) for k in (24, 25)], [[["pin", "km"]], []]); self.assertEqual([C.fair("meta", near(k, "DE")) for k in (16, 17)], [[["pin", "km"]], []]); self.assertEqual(C.fair("meta", near(5, "CM")), []); self.assertEqual(C.fair("google", near(5)), [])
        self.assertEqual(C.fair("tiktok", {"countries": ["US"], "about": "loans", "interests": ["food"]}), [["interests", "platform"]]); self.assertEqual(C.fair("tiktok", {"countries": ["CM"], "about": "loans", "interests": ["food"]}), []); self.assertEqual(C.fair("meta", {"countries": ["US"], "interests": ["food"], "age": [20, 30]}), [])

    def test_politics_waits_for_the_countrys_rules_and_goes_only_where_it_may(self):
        self.assertEqual(self.go(about="politics")[1], [[-1, "about", "law", "CM"]]); pol = lambda p, *l: C.misses(p, {"countries": list(l), "about": "politics"})  # noqa: E731
        self.assertEqual([pol("meta", "CM"), pol("google", "CM")], [[], []])
        for p, l in (("tiktok", "CM"), ("lynkomni", "CM"), ("x", "CM"), ("meta", "DE"), ("google", "FR"), ("google", "CA")): self.assertEqual(pol(p, l), [["about", "platform"]], (p, l))
        c = {"about": "politics", "groups": [{"who": {"countries": ["CM", "GH"]}}]}; self.assertEqual(self.x.fair.wrong("m1", c, brief(""), {"CM": {"confirmed": True}, "GH": {"confirmed": True, "off": ["political"]}})[1], [[-1, "about", "law", "GH"]])

    def test_a_running_ad_never_becomes_unfair(self):
        A = self.x.audiences; a = A.save("una", "Town", {"countries": ["CM"]}); c = {"name": "Ad", "goal": "visits", "about": "jobs", "total": 1_000, "start": 100, "end": 106, "groups": [{"formats": ["meta_feed"], "weight": 1, "hours": [], "who": {"countries": ["CM"]}, "aud": a}]}
        i, bad, _ = self.x.campaign("una", c, brief("jobs"), today=100); self.assertEqual(bad, []); t = A.touches("una", a, {"countries": ["CM"], "gender": ["men"]}); self.assertEqual(t[0]["stops"], {"meta": [["gender", "fair"]]})
        j, bad, _ = self.go(who=OUT["gender"]()); self.assertEqual(bad, []); self.x.world["meta"].block(); self.x.camps[j]["reach"].p["meta"]["state"] = "failed"; self.assertRaisesRegex(ValueError, "fair", self.x.fix, "una", j, brief("jobs"))      # corrected words that turn it into a job ad


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Fair, n, None)
