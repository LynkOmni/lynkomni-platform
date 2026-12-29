"""Snapchat in full (ADS piece 10; improvements 197 to 203 and 233). Worked by hand."""
from core import ad_areas as B, ad_choices as CH, ad_extras as X, ad_facts as AF, ad_formats as F
from tests.test_ad_tiktok import CLIP, TikTok as Base

FACTS = ["We bake at six every morning.", "A white bread costs {price:p1}.", "We deliver in Huye on Sundays."]


class Snapchat(Base):
    def setUp(self): super().setUp(); self.x.connect("una", "snapchat", "a-s"); self.s = self.x.world["snapchat"]
    def snap(self, formats, extras=None, who=None, **m): return self.ad9(formats, extras, who, {**CLIP, "words": {**CLIP["words"], "name": ["Una's bakery"]}, "files": [{"id": "s", "w": 1080, "h": 1920, "ms": 5_000}], "products": ["p1"]}, **m)

    def test_kinds_of_place_and_looking_further(self):
        i, bad, _ = self.snap(["snap_video"], who={"venues": ["beach", "mall"], "alone": True, "interests": ["food"]}); self.assertEqual(bad, []); w = self.there(i, "snapchat")["sent"][0]["who"]; self.assertEqual((w["venues"], w["alone"]), (["beach", "mall"], True))
        self.assertEqual([CH.people_wrong({"venues": v}) for v in (["beach"], ["church"], ["hospital"], [])], [[], ["venues"], ["venues"], ["venues"]]); self.assertEqual(CH.hints("snapchat", {"countries": ["RW"], "interests": ["food"], "alone": True}), ["interests"])
        own, less, no = CH.turn("snapchat", {"countries": ["RW"], "about": "jobs", "alone": True}); self.assertEqual((own, less, no), ({"countries": ["RW"]}, [], []))                                           # a job ad is for everybody: no platform looks further by itself
        self.assertEqual(CH.misses("meta", {"countries": ["RW"], "venues": ["beach"]}), [["venues", "unknown"]]); self.assertEqual(CH.misses("lynkomni", {"countries": ["RW"], "venues": ["beach"]}), [["venues", "platform"]])
        i, _, _ = self.snap(["snap_video"], who={"places_out": [{"kind": "region", "cc": "RW", "name": "North"}]}); self.assertEqual(self.there(i, "snapchat")["sent"][0]["who"]["places_out"][0]["name"], "North")

    def test_every_format_and_its_length(self):
        m = lambda f, ms, w=1080, h=1920: [x[:2] for x in F.misses(f, {"files": [{"w": w, "h": h, **({"ms": ms} if ms else {})}], "words": {"name": ["Una"]}, "products": ["p1"]})]  # noqa: E731
        self.assertEqual([m("snap_commercial", n) for n in (3_000, 6_000, 6_001, 2_999, None)], [[], [], [["files", "long"]], [["files", "short"]], [["files", "video"]]]); self.assertEqual([m("snap_commercial_long", n) for n in (6_999, 7_000, 180_000)], [[["files", "short"]], [], []])
        self.assertEqual((m("snap_goods", None), m("snap_smart", None), m("snap_chat", None)), ([], [], [])); self.assertEqual({f: F.FORMAT[f]["buy"] for f in ("snap_lens", "snap_ai_lens", "snap_filter", "snap_places", "snap_chat_ai")}, dict.fromkeys(("snap_lens", "snap_ai_lens", "snap_filter", "snap_places", "snap_chat_ai"), "booked"))
        a = {x["id"]: x for x in B.listed() if x["platform"] == "snapchat"}; self.assertEqual({k: v["name"] for k, v in a.items()}, {"snapchat": "Snapchat", "snapchat:map": "Snap Map"}); self.assertNotIn("snap_places", B.feeds(a["snapchat"])); self.assertEqual(B.feeds(a["snapchat:map"]), ["snap_places"])
        self.assertEqual(B.sent(list(a.values()), ["snapchat"], ["snap_video", "snap_smart"])["snapchat"]["formats"], ["snap_video"])                                                                    # the map unticked: no kind that chooses its places alone

    def test_a_message_and_its_answer(self):
        w = lambda v: X.wrong("sc_note", v, {})  # noqa: E731
        self.assertEqual([w(v) for v in ({"msg": "Good morning", "reply": "Thank you"}, {"msg": "x" * 500, "reply": "x" * 501}, {"msg": ""})], [[], ["text_reply"], ["text_msg", "text_reply"]]); i, bad, _ = self.snap(["snap_chat"], {"sc_note": {"msg": "Good morning", "reply": "Thank you"}}, goal="seen"); self.assertEqual(bad, [])
        self.assertEqual(self.there(i, "snapchat")["sent"][0]["extras"]["sc_note"]["msg"], "Good morning")

    def test_an_answer_comes_only_from_what_was_written_and_the_price_from_the_shop(self):
        p = lambda i: {"p1": "1,000 RWF"}.get(i); q = lambda t, f=FACTS, p=p: AF.answer(f, t, p)  # noqa: E731
        self.assertEqual([q(t) for t in ("How much is a white bread?", "Do you deliver on Sunday in Huye?", "When do you bake?", "Is it halal?", "", "We every?")], ["A white bread costs 1,000 RWF.", "We deliver in Huye on Sundays.", "We bake at six every morning.", None, None, "We bake at six every morning."])
        self.assertIsNone(q("How much is a white bread?", p=lambda i: None)); self.assertEqual(q("毎朝いつパンを焼きますか", ["パンは毎朝六時に焼きます。", "日曜日は休みです。"]), "パンは毎朝六時に焼きます。")
        self.assertEqual([AF.loose_price(t) for t in ("Only 500 RWF", "$5 today", "20% off", "5 € each", "{price:p1} each", "Open since 1998", "Call 5 days a week")], [True, True, True, True, False, False, False])
        c = {"goods": {"p1": True}}; w = lambda v: X.wrong("sc_talk", v, c)  # noqa: E731
        self.assertEqual([w(v) for v in (FACTS, FACTS[:2], [*FACTS, "Bread for 500 RWF"], [*FACTS, "Cake {price:p9}"], [*FACTS, "x" * 301], [*FACTS, FACTS[0]])], [[], ["few"], ["price"], ["gone"], ["facts"], ["many"]])

    def test_an_ad_that_answers_forgets_a_sold_out_product(self):
        self.x.camps["t"] = {"org": "m1", "extras": {"sc_talk": [*FACTS, "Our cakes are fresh."]}, "over": False}; c = self.x.camps["t"]; c["extras_now"] = X.standing(c["extras"], self.e.goods["m1"], {}, 100); price = lambda i: "1,000 RWF"  # noqa: E731
        self.assertEqual(self.e.answer("t", "How much is a white bread?", price), {"ai": True, "text": "A white bread costs 1,000 RWF.", "knows": True}); c["extras_now"] = X.standing(c["extras"], {**self.e.goods["m1"], "p1": False}, {}, 100)
        self.assertEqual(len(c["extras_now"]["sc_talk"]), 3); self.assertEqual(self.e.answer("t", "How much is a white bread?", price), {"ai": True, "text": None, "knows": False}); del self.x.camps["t"]

    def test_own_places_on_the_map_only_where_it_is_offered(self):
        c = {"places": {"b1": "SA", "b2": "US", "b3": "RW"}}; w = lambda v: X.wrong("sc_places", v, c)  # noqa: E731
        self.assertEqual([w(v) for v in (["b1", "b2"], ["b3"], ["b9"], [], ["b1", "b1"])], [[], ["place"], ["place"], ["few"], ["many"]]); self.e.branches("m1", {"b1": "SA"}); self.assertEqual(self.e.places["m1"], {"b1": "SA"})
        self.assertEqual(B.why(next(a for a in B.listed() if a["id"] == "snapchat:map"), CLIP, {"plan": "max", "live": ["snapchat"], "mine": ["snapchat"], "refused": [], "on": True, "locked": [], "lands": ["RW"]}), "country")

    def test_a_printed_code_counts_its_own_scans_and_orders(self):
        i, bad, _ = self.snap(["snap_video"]); self.assertEqual(bad, []); m = self.x.codes; a = m.make("una", i, "Flyer at the market"); b = m.make("una", i, "Bread bags"); self.assertEqual((a["code"], a["link"]), (f"{i}.print~1", f"https://bakery.example/bread?ad={i}.print~1")); self.assertEqual(m.make("una", i, "bread bags "), "twice")
        for _ in range(7): m.scanned(a["code"])
        for _ in range(3): m.scanned(b["code"])
        m.scanned("x.print~1"); [self.x.order("m1", f"o{n}", c, s) for n, (c, s) in enumerate(((a["code"], "confirmed"), (b["code"], "confirmed"), (b["code"], "confirmed"), (b["code"], "returned")))]
        self.assertEqual([(r["name"], r["scans"], r["orders"]) for r in m.rows("una", i)], [("Bread bags", 3, 2), ("Flyer at the market", 7, 1)]); t = self.x.truth("una", i); self.assertEqual((t["orders"], t["not_from_adverts"]), (3, 3))        # no platform gets them
        k = next(k for k in self.x.camps[i]["refs"] if k.startswith("snapchat")); self.assertEqual(m.make("una", i, "Poster", k), "none"); self.s.prints = True; self.assertTrue(m.make("una", i, "Poster", k)["picture"].startswith("https://snapchat.example/")); self.s.down = True; self.assertEqual(m.make("una", i, "Window", k), "later")
        with self.assertRaises(ValueError): m.make("una", i, " ")

    def test_the_platforms_advice_is_shown_and_does_nothing(self):
        i, _, _ = self.snap(["snap_video"]); k = next(k for k in self.x.camps[i]["refs"] if k.startswith("snapchat")); self.assertEqual(self.x.advice("una", i), {}); asked = self.s.asked
        self.s.says_so = lambda ref: [{"id": 1, "kind": "budget", "n": 90_000}, {"id": 2, "kind": "picture"}, {"id": 3, "kind": "sell_the_shop"}]; self.assertEqual(self.x.advice("una", i), {k: [{"id": "1", "kind": "budget", "cents": 90_000}, {"id": "2", "kind": "picture", "cents": None}]}); self.assertEqual(self.s.asked, asked)
        self.assertEqual(self.x.camps[i]["whole"], 60_000)


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Snapchat, n, None)
