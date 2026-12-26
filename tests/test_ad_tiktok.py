"""TikTok in full (ADS piece 9; improvements 185 to 196) and task ADS-48. Every figure is worked by hand first."""
from core import ad_areas as B, ad_choices as CH, ad_extras as X, ad_formats as F, ad_shopsum as S
from tests.test_ad_extras import CLIP, DAY, Extras as Base

CODE = "#kq8Zp2LmV0aTt9sYw3Rb=="


class TikTok(Base):
    def ad9(self, formats, extras=None, who=None, brief=None, goal="seen", first=100, last=106):
        return self.x.campaign("una", {"name": "Bread", "goal": goal, "total": 60_000, "start": first, "end": last, "groups": [{"formats": formats, "weight": 1, "hours": [], "who": {"countries": ["RW"], **(who or {})}}]}, brief or CLIP, "https://bakery.example/bread", today=100, now=100 * 86_400, extras=extras or {})

    def test_what_people_did_hashtags_and_looking_further(self):
        who = {"acts": {"how": ["liked", "followed"], "about": ["food"], "days": 7}, "hashtags": ["bread", "ሰላም", "ரொட்டி"], "alone": True}; self.assertEqual(CH.people_wrong(who), [])
        self.assertEqual([CH.people_wrong(w) for w in ({"acts": {"how": [], "days": 7}}, {"acts": {"how": ["liked"], "days": 30}}, {"acts": {"how": ["liked"], "about": ["health"], "days": 7}}, {"hashtags": ["#bread"]}, {"hashtags": ["two words"]}, {"hashtags": []})], [["acts"]] * 3 + [["hashtags"]] * 3)
        i, bad, _ = self.ad9(["tiktok_feed"], who=who); self.assertEqual(bad, []); w = self.there(i, "tiktok")["sent"][0]["who"]; self.assertEqual((w["acts"], w["hashtags"], w["alone"]), (who["acts"], who["hashtags"], True))
        self.assertEqual(CH.hints("tiktok", {"countries": ["RW"], "interests": ["food"], "gender": ["women"], "alone": True}), ["interests"]); self.assertEqual(CH.hints("tiktok", {"countries": ["RW"], "interests": ["food"]}), [])
        self.assertEqual(CH.misses("meta", {"countries": ["RW"], "alone": True}), []); self.assertNotIn("alone", CH.turn("meta", {"countries": ["RW"], "alone": True})[0])                                                   # only an offer to look further: Facebook keeps to the choices
        self.assertEqual(CH.misses("meta", {"countries": ["RW"], "hashtags": ["bread"]}), [["hashtags", "unknown"]]); self.assertEqual(CH.misses("lynkomni", who | {"countries": ["RW"]})[0][0], "acts")
        self.assertEqual(sorted(CH.fair("tiktok", {"countries": ["US"], "about": "jobs", **who})), [["acts", "platform"], ["hashtags", "platform"]])

    def test_a_creators_post_runs_only_with_the_code_and_only_to_its_last_day(self):
        w = lambda v: X.wrong("tt_post", v, {"last": 106})  # noqa: E731
        self.assertEqual([w(v) for v in ({"own": True}, {"code": CODE, "last": 106}, {"code": CODE, "last": 105}, {"code": "abc", "last": 130}, {})], [[], [], ["ends"], ["code"], ["code", "ends"]])
        self.assertEqual(self.ad9(["tiktok_spark"])[2], {"tiktok_spark": [["post", "none", 1]]}); i, bad, left = self.ad9(["tiktok_spark"], {"tt_post": {"code": CODE, "last": 106}}, brief={"files": [], "words": {"text": ["x"]}, "products": []}); self.assertEqual((bad, left), ([], {}))
        a = self.there(i, "tiktok")["sent"][0]; self.assertEqual((a["files"], a["words"], a["extras"]["tt_post"]["code"]), ([], {}, CODE)); self.x.day(i, 106); self.assertEqual(self.x.camps[i]["why"], [])
        self.x.day(i, 107); self.assertIn("rights", self.x.camps[i]["why"]) if not self.x.camps[i]["over"] else None; self.assertNotEqual(self.x.run_anyway("una", i, "rights"), "")

    def test_the_right_of_a_post_ends_while_the_ad_goes_on(self):
        i, bad, _ = self.ad9(["tiktok_spark", "tiktok_feed"], {"tt_post": {"code": CODE, "last": 106}}); self.assertEqual(bad, []); c = self.x.camps[i]; c["extras"]["tt_post"]["last"] = 102; self.x.day(i, 102); self.assertEqual(c["why"], [])      # the creator made it shorter
        self.x.day(i, 103); self.assertEqual(c["why"], ["rights"]); self.assertEqual(self.x.run_anyway("una", i, "rights"), "rights"); self.assertEqual(c["why"], ["rights"])

    def test_search_words_with_quotes_and_brackets_and_words_left_out(self):
        self.assertEqual([X.line(t) for t in ("Brown  Cat", '"brown cat"', "[Brown Cat]", "\u201cbread\u201d")], [("brown cat", "near"), ("brown cat", "phrase"), ("brown cat", "exact"), ("bread", "phrase")]); w = lambda v, *h: X.wrong("tt_words", v, {}, h)  # noqa: E731
        self.assertEqual([w(v) for v in (["bread", "[bread]"], ["Bread", "bread "], ["x" * 81], ["[]"], [], ["b" + str(n) for n in range(1000)], ["b" + str(n) for n in range(1001)])], [[], ["many"], ["lines"], ["lines"], ["few"], [], ["many"]])
        i, bad, _ = self.ad9(["tiktok_search", "tiktok_feed"], {"tt_words": ["bread", "[bakery near me]"], "tt_words_no": ["free"]}); self.assertEqual(bad, []); self.assertEqual({a["format"]: sorted(a.get("extras", {})) for a in self.there(i, "tiktok")["sent"]}, {"tiktok_search": ["tt_words", "tt_words_no"], "tiktok_feed": []})
        self.assertEqual(self.ad9(["tiktok_search"], {"tt_words_no": ["free"]})[1], [[-1, "extras", "tt_words_no", "with"]])

    def test_a_vote_a_countdown_and_a_gift_code(self):
        c = {"offers": self.e.offers["m1"], "first": 100, "last": 106}; w = lambda i, v: X.wrong(i, v, c)  # noqa: E731
        self.assertEqual([w("tt_vote", v) for v in ({"ask": "White or brown?", "one": "White", "two": "Brown"}, {"ask": "面" * 32, "one": "面" * 8, "two": "b"}, {"ask": "面" * 33, "one": "面" * 9, "two": ""}, {"ask": "x", "one": "Yes", "two": "yes "})], [[], [], ["text_ask", "text_one", "text_two"], ["same"]])
        self.assertEqual([w("tt_count", v) for v in ({"head": "Ends soon", "offer": "o1"}, {"head": "#sale", "offer": "o1"}, {"head": "x" * 55, "offer": "o9"})], [[], ["text_head"], ["text_head", "offer"]])
        i, bad, _ = self.ad9(["tiktok_feed"], {"tt_code": {"gift": "Bread week", "code": "BREAD20", "offer": "o1"}}); self.assertEqual(bad, []); self.x.day(i, 103); self.assertIn("extras", self.there(i, "tiktok")["sent"][0]); self.x.day(i, 104); self.assertNotIn("extras", self.there(i, "tiktok")["sent"][0])       # the offer's last day was 103

    def test_line_ups_and_booked_places_wait_for_a_price(self):
        self.assertEqual([X.wrong("tt_lineup", v, {}) for v in (["food"], [], ["food", "cars"], ["health"])], [[], ["pick"], ["pick"], ["pick"]]); self.assertEqual(X.wrong("ig_lineup", ["cars"], {}), [])
        for f in ("tiktok_top_feed", "tiktok_prime_time", "tiktok_buzz", "tiktok_mission", "tiktok_search_hub", "tiktok_outdoor", "tiktok_pulse", "tiktok_top_view", "tiktok_top_reach", "tiktok_logo_takeover", "tiktok_effect"): self.assertEqual((F.FORMAT[f]["buy"], F.FORMAT[f]["tier"]), ("booked", "max"), f)
        self.assertIsNone(self.ad9(["tiktok_top_feed"])[0])

    def test_every_place_beyond_the_feed_by_its_name(self):
        a = {x["id"]: x for x in B.listed() if x["platform"] == "tiktok"}; self.assertEqual({k: v["name"] for k, v in a.items()}, {"tiktok": "TikTok", "tiktok:search": "TikTok Search", "tiktok:lemon8": "Lemon8", "tiktok:bundle": "Global App Bundle", "tiktok:network": "TikTok Ad Network", "tiktok:outdoor": "TikTok Out of Phone"})
        c = {"plan": "max", "live": ["tiktok"], "mine": ["tiktok"], "refused": [], "on": True, "locked": []}; w = lambda k, **m: B.why(a[k], CLIP, {**c, **m})  # noqa: E731
        self.assertEqual([w("tiktok:lemon8", lands=["RW"]), w("tiktok:lemon8", lands=["RW", "JP"]), w("tiktok:lemon8"), w("tiktok:search", lands=["RW"]), w("tiktok:outdoor")], ["country", "", "", "", "booking"])
        self.assertNotIn("tiktok_search", B.feeds(a["tiktok"])); self.assertIn("tiktok_smart", B.feeds(a["tiktok"])); ids = [k for k in a if k != "tiktok:network"]; s = B.sent(list(a.values()), ids, ["tiktok_feed", "tiktok_smart", "tiktok_shop_max"])["tiktok"]
        self.assertEqual((s["formats"], s["without"]), (["tiktok_feed"], ["tiktok:network"])); self.assertEqual(B.sent(list(a.values()), list(a), ["tiktok_smart"])["tiktok"]["formats"], ["tiktok_smart"])                          # one place unticked: no kind that chooses its places alone

    def test_a_call_to_creators_ends_in_an_agreement_for_one_video(self):
        m = self.x.creators; q = m.call("una", "Bread day", "Show your breakfast", ["RW"], 104, 130, 5_000, "Paid ad", "v2", most=1); self.assertEqual([m.answer("ana", q, "f1", "v1", 100), m.answer("ana", q, "f1", "v2", 104), m.answer("zed", q, "f2", "v2", 105), m.answer("zed", q, "f2", "v2", 101)], ["ask_again", "", "late", ""])
        self.assertEqual(m.answer("ana", q, None, "v2", 104), ""); self.assertEqual([r["creator"] for r in m.answers("una", q)], ["zed"]); d = m.take("una", q, "zed"); self.assertEqual((m.deals[d]["state"], m.deals[d]["files"], m.deals[d]["last"], m.deals[d]["fee"]), ("yes", ["f2"], 130, 5_000))
        self.assertEqual(m.answer("zed", q, None, "v2", 104), "taken"); m.answer("ana", q, "f1", "v2", 104)
        with self.assertRaises(ValueError): m.take("una", q, "ana")
        with self.assertRaises(ValueError): m.call("una", "x", "y", ["RW"], 131, 130, 0, "Paid ad", "v2")

    def test_what_people_are_like_and_how_two_audiences_overlap(self):
        t = self.x.world["tiktok"]; t.alike = lambda who: {"age": {"18-24": 41, "25-34": 38}, "gender": {"women": 55, "men": 44, "x": 1}, "interests": {"food": 30, "health": 60, "cars": 0}}
        self.assertEqual(self.x.audiences.like("una", {"countries": ["RW"]}), {"tiktok": {"age": [["18-24", 41], ["25-34", 38]], "gender": [["women", 55], ["men", 44]], "interests": [["food", 30]]}})                          # never a subject about health
        a, b, h = (self.x.audiences.save("una", n, {"countries": ["RW"], **w}) for n, w in (("A", {}), ("B", {"interests": ["food"]}), ("C", {"channels": {"in": ["@bakery"]}}))); t.over = lambda x, y: 37
        self.assertEqual(self.x.audiences.overlap("una", a, b)["tiktok"], 37); self.assertEqual(self.x.audiences.overlap("una", a, h)["tiktok"], ""); t.over = None; self.assertIsNone(self.x.audiences.overlap("una", a, b)["tiktok"])

    def test_what_was_made_with_ai_says_so_everywhere(self):
        b = {**CLIP, "files": [{**f, **({"ai": True} if f["id"] == "s" else {})} for f in CLIP["files"]]}; i, bad, _ = self.ad9(["tiktok_feed"], brief=b); self.assertEqual(bad, []); self.assertTrue(self.there(i, "tiktok")["sent"][0]["ai"]); j = self.ad9(["tiktok_feed"])[0]; self.assertNotIn("ai", self.there(j, "tiktok")["sent"][0])

    ORDERS = [{"id": 1, "paid": 2160, "tax": 160, "help": 200, "back": 0, "coupon": 100, "creator": 220, "fees": 132}, {"id": 2, "paid": 1080, "tax": 80, "help": 0, "back": 1000, "coupon": 0, "creator": 0, "fees": 60, "own": True}, {"id": 3, "paid": 3240, "tax": 240, "help": 0, "back": 0, "coupon": 300, "creator": 300, "fees": 180, "own": True}]

    def test_ads_48_three_figures_and_every_cent_between_them(self):
        # customers paid 2160 + 1080 + 3240 = 6480; the shop there says 7020, so 540 is explained by no order. Tax 480, TikTok's own discounts 200: the orders make 6200 by the ad's rule and
        # the ad says 6700, 500 too many. Then 1000 came back, creators 520, fees 372, goods 900 + 0 + 1400 = 2300, delivery 3 x 150 = 450, the ad 1000: 6700 - 500 - 1000 - 520 - 372 - 2300 - 450 - 1000 = 558 is left.
        i, bad, _ = self.ad9(["tiktok_shop"], goal="sales", brief={**CLIP, "products": ["p1"]}); self.assertEqual(bad, []); t = self.x.world["tiktok"]; k = next(iter(self.x.camps[i]["reach"].p)); self.x.camps[i]["reach"].spent(k, 1_000); self.assertIsNone(self.x.shopsum.says("una", i, k))
        t.sums = lambda ref: {"shop": 7020, "ads": 6700, "orders": self.ORDERS}; r = self.x.shopsum.says("una", i, k); self.assertEqual((r["shop"], r["ads"], r["books"], r["unknown"]), (7020, 6700, None, 3))                                      # no cost known yet: nothing is guessed
        for n, goods in ((1, 900), (2, 0), (3, 1400)): self.x.shopsum.cost("m1", n, goods, 150)
        r = self.x.shopsum.says("una", i, k); self.assertEqual((r["shop"], r["ads"], r["books"], r["own"], r["late"]), (7020, 6700, 558, 4000, False)); self.assertEqual(r["a"], [["rest", -540], ["tax", -480], ["help", 200], ["rest_ads", 500]])
        self.assertEqual(r["b"], [["rest_ads", -500], ["back", -1000], ["creator", -520], ["fees", -372], ["goods", -2300], ["delivery", -450], ["spent", -1000]]); self.assertEqual((7020 + sum(n for _, n in r["a"]), 6700 + sum(n for _, n in r["b"])), (6700, 558))
        self.assertEqual(r["back"], [670, 292, 156])                                                                                                                 # 6700 / 1000; 6700 / (1000 + 520 + 400 + 372) = 2.923; (558 + 1000) / 1000 = 1.558
        t.down = True; self.assertTrue(self.x.shopsum.says("una", i, k)["late"]); self.assertEqual(S.three(0, 0, 0, [])["back"], [None, None, None])


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(TikTok, n, None)
