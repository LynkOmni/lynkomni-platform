"""What a business adds to an ad at Instagram and YouTube beyond its video and words (ADS piece 8; improvements 177 and 178). Worked by hand."""
from core import ad_extras as X, ad_formats as F
from tests.test_ad_steady import Steady as Base

CLIP = {"files": [{"id": "a", "w": 2160, "h": 2160}, {"id": "v", "w": 3840, "h": 2160, "ms": 20_000}, {"id": "s", "w": 2160, "h": 3840, "ms": 20_000}], "words": {"text": ["Fresh bread"], "headline": ["Bread"], "description": ["Baked at six"], "long_headline": ["Fresh bread every day"]}, "products": []}
DAY = 1440


class Extras(Base):
    def setUp(self):
        super().setUp(); self.e = self.x.extras; self.shop(); self.x.connect("una", "tiktok", "a-t")
    def shop(self, out=(), today=100, **offers): return self.e.shelf("m1", {f"p{n}": f"p{n}" not in out for n in range(6)}, offers or {"o1": {"name": "Week of bread", "off": [20, "percent"], "first": 98, "last": 103, "goods": ["p1"]}}, today)
    def ad(self, formats, extras, goal="sales"):
        return self.x.campaign("una", {"name": "Bread", "goal": goal, "total": 60_000, "start": 100, "end": 106, "groups": [{"formats": formats, "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}, CLIP, "https://bakery.example/bread", today=100, now=100 * 86_400, extras=extras)
    def sent(self, i, k): return {a["format"]: a.get("extras", {}) for a in self.there(i, k)["sent"]}

    def test_each_extra_stands_only_in_its_kinds_of_ad(self):
        self.assertEqual(X.problems(F.FORMAT), []); self.assertEqual(X.offered(["meta_feed"], "sales"), ["ig_tags", "ig_reminder"]); self.assertEqual(X.offered(["meta_feed"], "visits"), ["ig_tags"]); self.assertEqual(X.offered(["tiktok_feed", "lynk_photo"], "sales"), [])
        i, bad, _ = self.ad(["meta_feed", "meta_marketplace", "google_search", "youtube_skip"], {"ig_tags": ["p1", "p2"], "yt_links": [["Our bread", "https://www.bakery.example/bread"], ["Opening hours", "https://bakery.example/hours"]]}); self.assertEqual(bad, [])
        self.assertEqual(self.sent(i, "meta"), {"meta_feed": {"ig_tags": ["p1", "p2"]}, "meta_marketplace": {}}); self.assertEqual({f: list(e) for f, e in self.sent(i, "google").items()}, {"google_search": [], "youtube_skip": ["yt_links"]})
        self.assertEqual(self.ad(["google_search"], {"ig_tags": ["p1"]})[1], [[-1, "extras", "ig_tags", "place"]]); self.assertEqual(self.ad(["meta_feed"], {"fly": 1})[1], [[-1, "extras", "fly", "place"]])

    def test_every_wrong_thing_is_named_once(self):
        c = {"goods": {"p1": True, "p2": False, "p3": True, "p4": True, "p5": True}, "offers": {}, "first": 100, "last": 106, "now": 100 * DAY, "link": "https://bakery.example"}; w = lambda i, v, *h: X.wrong(i, v, c, h)  # noqa: E731
        self.assertEqual([w("ig_tags", v) for v in ([], ["p1"], ["p1", "p1"], ["p2"], ["x"])], [["few"], [], ["many"], ["gone"], ["gone"]]); self.assertEqual(w("yt_products", ["p1", "p3", "p4"]), ["few"])
        e = {"name": "Big sale", "at": 105 * DAY + 600, "remind": "15min"}; self.assertEqual([w("ig_reminder", {**e, **x}) for x in ({}, {"name": " "}, {"name": "x" * 61}, {"at": 100 * DAY}, {"at": None}, {"at": 107 * DAY}, {"remind": "2day"})], [[], ["name"], ["name"], ["when"], ["when"], ["after"], ["remind"]])
        l = lambda *x: w("yt_links", [[a, b] for a, b in x]); h = "https://bakery.example/a"  # noqa: E731, E741
        self.assertEqual([l(("Bread", h)), l(("Bread", h), ("bread ", h)), l(("Bread", h), ("x" * 26, h)), l(("Bread", h), ("Buy now!", h)), l(("Bread", h), ("Cakes", "https://other.example")), l(("Bread", h), ("Cakes", "http://bakery.example"))], [["few"], ["many"], ["words"], ["words"], ["site"], ["site"]])
        self.assertEqual([l(("面" * n, h), ("Cakes", h)) for n in (12, 13)], [[], ["words"]])                                                    # a wide sign counts for two: 12 are 24, 13 are 26
        self.assertEqual(w("yt_offer", "o1"), ["with", "offer"]); self.assertEqual([X.host(u) for u in ("https://www.A.example/x?y", "http://a.example", "https://a.example@b.example", "javascript:x", "https://a_b.example")], ["a.example", "", "", "", ""])

    def test_a_tag_leaves_with_the_last_piece_and_comes_back(self):
        i, bad, _ = self.ad(["meta_feed", "youtube_skip"], {"ig_tags": ["p1", "p2"], "yt_products": ["p1", "p2", "p3", "p4"], "yt_offer": "o1"}); self.assertEqual(bad, []); asked = self.x.world["tiktok"].asked
        self.assertEqual(self.sent(i, "google")["youtube_skip"], {"yt_products": ["p1", "p2", "p3", "p4"], "yt_offer": {"name": "Week of bread", "off": [20, "percent"], "first": 98, "last": 103}})
        self.assertEqual(self.shop(["p1"]), [i]); self.assertEqual(self.sent(i, "meta")["meta_feed"], {"ig_tags": ["p2"]}); self.assertEqual(self.sent(i, "google")["youtube_skip"], {})                 # three products are too few there, and the offer's tag needs them
        self.assertEqual(self.x.camps[i]["notes"], [{"what": "extra_gone", "extra": "yt_offer"}, {"what": "extra_gone", "extra": "yt_products"}]); self.shop(); self.assertEqual(len(self.sent(i, "google")["youtube_skip"]), 2); self.assertEqual(self.shop(), []); self.assertEqual(self.x.world["tiktok"].asked, asked)
        self.x.day(i, 103); self.assertIn("yt_offer", self.sent(i, "google")["youtube_skip"]); self.x.day(i, 104); self.assertEqual(list(self.sent(i, "google")["youtube_skip"]), ["yt_products"])       # the offer's last day was 103

    def test_no_made_up_discount_and_a_reminder_that_is_over_leaves(self):
        self.assertEqual(self.ad(["youtube_skip"], {"yt_products": ["p1", "p2", "p3", "p4"], "yt_offer": "o9"})[1], [[-1, "extras", "yt_offer", "offer"]]); self.shop(o1={"name": "Old", "off": [5, "percent"], "first": 90, "last": 99, "goods": []})
        self.assertEqual(self.ad(["youtube_skip"], {"yt_products": ["p1", "p2", "p3", "p4"], "yt_offer": "o1"})[1], [[-1, "extras", "yt_offer", "offer"]])
        ev = {"name": "Big sale", "at": 103 * DAY + 600, "remind": "1day"}; i, bad, _ = self.ad(["meta_feed"], {"ig_reminder": ev}); self.assertEqual(bad, []); self.x.day(i, 103); self.assertEqual(self.sent(i, "meta")["meta_feed"], {"ig_reminder": ev}); self.x.day(i, 104); self.assertEqual(self.sent(i, "meta")["meta_feed"], {})

    def test_beside_trending_reels_is_booked_and_shows_its_price_first(self):
        i, bad, _ = self.ad(["meta_trending"], {}, "seen"); self.assertIsNone(i); self.assertEqual(F.FORMAT["meta_trending"]["tier"], "max")


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Extras, n, None)
