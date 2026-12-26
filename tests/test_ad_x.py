"""X in full (ADS piece 11; improvements 204 to 212). Worked by hand."""
from core import ad_areas as B, ad_choices as CH, ad_extras as X, ad_formats as F
from tests.test_ad_tiktok import CLIP, TikTok as Base

D0 = 100
RW = {"countries": ["RW"]}
CUP = {"id": "cup", "name": "City Cup", "start": D0 + 30, "end": D0 + 32}


class XTest(Base):
    def setUp(self): super().setUp(); self.x.connect("una", "x", "a-x"); self.w = self.x.world["x"]
    def xad(self, formats, extras=None, who=None, **m): return self.ad9(formats, extras, who, {**CLIP, "words": {**CLIP["words"], "headline": ["Fresh bread"]}, "files": [{"id": "s", "w": 1920, "h": 1080, "ms": 6_000}], "products": ["p1"]}, **m)
    def sent(self, i, p="x"): return self.there(i, p)["sent"][0]

    def test_words_both_kinds_200_at_a_time_25_advised(self):
        w = [f"bread {n}" for n in range(200)]; i, bad, _ = self.xad(["x_video"], who={"words": w[:30], "said": w, "words_out": ["free"]}); self.assertEqual(bad, []); s = self.sent(i)["who"]
        self.assertEqual((len(s["words"]), len(s["said"]), s["words_out"]), (30, 200, ["free"])); self.assertEqual([CH.entry("x", c)[k] for c in ("words", "said") for k in ("most", "good")], [200, 25, 200, 25])
        self.assertEqual(CH.people_wrong({"said": [*w, "one more"]}), ["said"]); self.assertEqual(CH.people_wrong({"said": [" "]}), ["said"]); self.assertEqual(CH.people_wrong({"words_out": ["x" * 81]}), ["words_out"])

    def test_a_word_left_out_is_never_dropped(self):
        n = [f"w{k}" for k in range(201)]; self.assertEqual(CH.turn("x", {**RW, "words_out": n}), (None, [], [["words_out", "most"]])); self.assertEqual(CH.misses("google", {**RW, "words_out": n}), [])
        self.assertEqual(CH.misses("meta", {**RW, "words_out": ["free"]}), [["words_out", "unknown"]]); self.assertEqual(CH.misses("lynkomni", {**RW, "said": ["bread"]}), [["said", "platform"]])

    def test_an_event_opens_two_weeks_before_and_closes_three_weeks_after(self):
        self.assertEqual(CH.open_days("x", [CUP], 0, 10 ** 6), [D0 + 16, D0 + 53])                                     # 30 - 14 and 32 + 21
        run = lambda a, b: CH.turn("x", {**RW, "events": [CUP], "run": [D0 + a, D0 + b]})  # noqa: E731
        self.assertEqual([run(*d)[2] for d in ((0, 15), (0, 16), (53, 60), (54, 60))], [[["events", "closed"]], [], [], [["events", "closed"]]])
        late = {"id": "fair", "name": "Food Fair", "start": D0 + 90, "end": D0 + 91}; own, less, no = CH.turn("x", {**RW, "events": [CUP, late], "run": [D0, D0 + 20]}); self.assertEqual((own["events"], less, no), ([CUP], [["events", "closed", ["City Cup"]]], []))
        for bad in ([], [{**CUP, "end": D0}], [CUP, CUP], [{"id": "a", "name": " ", "start": 1, "end": 2}]): self.assertEqual(CH.people_wrong({"events": bad}), ["events"])

    def test_the_ad_runs_there_only_inside_the_events_time_and_the_calendar_says_both_days(self):
        self.w.lists_events = (CUP, {"id": "old", "name": "Old", "start": D0 - 40, "end": D0 - 30}); got = self.x.events("una", ["RW"], D0, D0 + 29); self.assertEqual(got, {"x": [{**CUP, "open": [D0 + 16, D0 + 53]}]})
        self.assertEqual(self.x.events("una", ["RW"], D0, D0 + 15), {"x": []})
        i, bad, _ = self.xad(["x_video"], who={"events": [CUP]}, last=D0 + 29); self.assertEqual(bad, []); self.assertEqual((self.sent(i)["days"], self.sent(i)["who"]["events"]), ([D0 + 16, D0 + 29], [CUP]))
        self.assertEqual(self.x.calendar("una", D0, 30)["events"], [["x", "City Cup", D0 + 16, D0 + 53]]); self.assertNotIn("events", self.x.calendar("una", D0, 10))
        _, bad, _ = self.xad(["x_video"], who={"events": [CUP]}, last=D0 + 5); self.assertEqual(bad, [[0, "who", "choice", "x", "events", "closed"]])

    def test_people_like_the_followers_of_accounts(self):
        self.assertEqual([CH.handle(t) for t in ("@Kofare_1", "kofare", "https://x.com/Kofare", "a b", "x" * 16, "https://evil.example/kofare")], ["@Kofare_1", "@kofare", "@Kofare", "", "", ""])
        i, bad, _ = self.xad(["x_video"], who={"fans": ["@kofare"]}); self.assertEqual((bad, self.sent(i)["who"]["fans"]), ([], ["@kofare"])); self.assertEqual(CH.people_wrong({"fans": ["not a name"]}), ["fans"])
        self.assertIn("fans", CH.shuts({**RW, "fans": ["@kofare"]}))                                                    # a home, a job or a loan is for everybody

    def test_every_kind_of_ad(self):
        m = lambda f, ms, w=1080, h=1920: [x[:2] for x in F.misses(f, {"files": [{"w": w, "h": h, **({"ms": ms} if ms else {})}], "words": {"text": ["Bread"], "headline": ["Fresh"], "name": ["Bread"]}, "products": ["p1"]})]  # noqa: E731
        self.assertEqual([m("x_vertical", n) for n in (6_000, 140_000, 140_001, None)], [[], [], [["files", "long"]], [["files", "video"]]]); self.assertEqual((m("x_goods", None), m("x_follow", None)), ([], []))
        self.assertEqual([k for k, v in F.FORMAT.items() if v["platform"] == "x" and v["buy"] == "booked"], ["x_sponsor", "x_timeline", "x_trend", "x_live", "x_spaces"]); self.assertEqual({F.FORMAT[f]["tier"] for f in ("x_sponsor", "x_timeline", "x_trend", "x_live", "x_spaces")}, {"max"})
        self.assertEqual(F.find("follow", ["words", "photo"], "max", ["x"], ["x"])[0], "x_follow"); self.assertNotIn("x_follow", F.find("visits", ["words", "photo"], "max", ["x"], ["x"]))

    def test_a_post_that_is_there_already(self):
        i, bad, _ = self.xad(["x_post"], {"x_post": {"own": True}}); self.assertEqual(bad, []); s = self.sent(i); self.assertEqual((s["words"], s["files"], s["extras"]), ({}, [], {"x_post": {"own": True}}))
        self.assertEqual(X.wrong("x_post", {"code": "A" * 20, "last": D0 + 99}, {"last": D0}), ["code"])               # only the business's own posts there

    def test_before_the_videos_of_chosen_publishers(self):
        i, bad, _ = self.xad(["x_amplify"], {"x_amp": ["food", "home"], "x_amp_no": ["@badnews"]}); self.assertEqual(bad, []); self.assertEqual(self.sent(i)["extras"], {"x_amp": ["food", "home"], "x_amp_no": ["@badnews"]})
        c = {"goods": {}, "offers": {}, "first": D0, "last": D0, "now": 0, "link": ""}; self.assertEqual([X.wrong("x_amp_no", v, c) for v in ([f"@a{n}" for n in range(50)], [f"@a{n}" for n in range(51)], ["two words"], ["@" + "a" * 16])], [[], ["many"], ["lines"], ["lines"]])
        self.assertEqual([X.wrong("x_with", v, c) for v in (["@CityNews"], ["@one", "@two"], [])], [[], ["many"], ["few"]]); self.assertEqual(X.wrong("x_amp", ["politics"], c), ["pick"])

    def test_booked_places_wait_for_their_price(self):
        self.x.business("una", "max"); self.assertEqual(F.status("x_timeline", "max", ["x"], ["x"]), "booking"); self.assertEqual(F.status("x_timeline", "max", ["x"], ["x"], (), ["x"]), "open")
        self.assertNotIn("x_timeline", self.x.plan("una", {**CLIP})["ready"])

    def test_groks_answers_only_once_x_offers_them(self):
        g = {x["id"]: x for x in B.listed() if x["platform"] == "x"}; self.assertEqual({k: v["name"] for k, v in g.items()}, {"x": "X", "x:amplify": "X Amplify", "x:grok": "Grok"}); self.assertEqual(B.feeds(g["x:grok"]), ["x_grok"])
        ctx = lambda: {"plan": "max", "live": self.x.live("RW"), "mine": ["x"], "refused": [], "on": True, "locked": []}  # noqa: E731
        brief = {"files": [], "words": {"text": ["Bread"], "headline": ["Fresh bread"]}, "products": []}; self.assertEqual(B.why(g["x:grok"], brief, ctx()), "coming"); self.w.gives = ("x_grok",); self.assertEqual(B.why(g["x:grok"], brief, ctx()), "")
        self.assertEqual(self.x.connect("una", "x_grok", "a"), "coming")                                                # it is no platform of its own

    def test_how_strict_and_words_and_accounts_to_stay_away_from(self):
        i, _, _ = self.xad(["x_video", "tiktok_feed"]); a = self.x.avoid("una", words=["war", " war ", "crash"], accounts=["badnews", "https://x.com/Rumours"], level="strict")
        self.assertEqual((a["words"], a["accounts"], a["level"]), (["war", "crash"], ["@badnews", "@Rumours"], "strict")); self.assertEqual(a["cannot"]["tiktok"], ["words", "accounts"]); self.assertNotIn("x", a["cannot"])
        i, bad, _ = self.xad(["x_video"]); s = self.sent(i)["avoid"]; self.assertEqual((s["words"], s["accounts"], s["level"], s["subjects"]), (["war", "crash"], ["@badnews", "@Rumours"], "strict", ["adult", "hate", "violence"]))
        for k, v in (("words", ["x" * 81]), ("words", [f"w{n}" for n in range(1001)]), ("accounts", ["not a name"]), ("accounts", [f"a{n}" for n in range(2001)]), ("level", "relaxed")):
            with self.assertRaises(ValueError): self.x.avoid("una", **{k: v})
        self.assertNotIn("level", self.x.avoid("una", level="usual")); self.assertEqual(self.x.avoid("una")["words"], ["war", "crash"])

    def test_x_says_yes_itself_to_homes_and_loans_in_two_countries(self):
        ad = lambda about, land, yes=(): CH.fair("x", {"countries": [land], "about": about, "permits": yes})  # noqa: E731
        self.assertEqual([ad("homes", "US"), ad("loans", "CA"), ad("jobs", "US"), ad("homes", "RW"), ad("homes", "US", ["x"])], [[["about", "ask"]], [["about", "ask"]], [], [], []])
        self.assertEqual(self.x.fair.permit("una", "x"), "asked"); row = self.x._row("bakery") if "bakery" in self.x.orgs else self.x._row(self.x._org("una")); self.assertEqual(row["permits"], {"x": "asked"})
        t = lambda: self.x.lists.turned(self.x._org("una"), "x", {"countries": ["US"], "about": "homes"})[2]; self.assertEqual(t(), [["about", "ask"]])  # noqa: E702, E731
        self.w.says_yes = "yes"; self.assertEqual(self.x.fair.permit("una", "x"), "yes"); self.assertEqual(t(), []); self.assertEqual(self.x.fair.permit("una", "tiktok"), "")

    def test_a_distance_only_in_two_countries(self):
        near = lambda cc, km=10: CH.misses("x", {"countries": [cc], "near": {"place": "Centre", "km": km}})  # noqa: E731
        self.assertEqual([near("US"), near("JP"), near("US", 80)], [[], [], []]); self.assertEqual(near("RW"), [["pin", "country"]]); self.assertEqual(near("US", 1), [["pin", "km"]])

    def test_practice_only_and_no_empty_promise(self): self.assertEqual(CH.problems(), []); self.assertEqual(X.problems(F.FORMAT), [])


for n in [n for n in dir(Base) if n.startswith("test_") and n not in vars(XTest)]: setattr(XTest, n, None)
del Base
