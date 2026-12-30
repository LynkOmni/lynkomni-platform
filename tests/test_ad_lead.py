"""What people meet after an ad (EVERY OPTION piece 1): the page and its marks, the button, the number, the form, the first words, who pays. Worked by hand."""
from core import ad_extras as X, ad_lead as L
from tests.test_ad_steady import Steady as Base

WORDS = {"text": ["Fresh bread"], "headline": ["Bread"], "description": ["Baked at six"], "long_headline": ["Bread at six"]}
PIC = {"files": [{"id": "a", "w": 2160, "h": 2160}, {"id": "b", "w": 2160, "h": 2700}, {"id": "s", "w": 2160, "h": 3840, "ms": 20_000}], "words": WORDS, "products": []}
PAGE = "https://bakery.example/bread"
FORM = {"asks": ["name", "phone"], "own": [["Which bread?", ["White", "Brown"]]], "privacy": "https://bakery.example/privacy"}


class Lead(Base):
    def ad(self, formats, lead, lands=("RW",), goal="visits", extras=None):
        return self.x.campaign("una", {"name": "Bread", "goal": goal, "total": 60_000, "start": 100, "end": 106, "groups": [{"formats": formats, "weight": 1, "hours": [], "who": {"countries": list(lands)}}]}, PIC, PAGE, today=100, now=100 * 86_400, lead=lead, extras=extras)
    def sent(self, i, k): return self.there(i, k)["sent"][0]

    def test_the_register_is_sound_and_a_link_is_built_by_hand(self):
        self.assertEqual(L.problems(), []); t = [["utm_source", "Lynk Ads"], ["utm_term", "té"]]
        self.assertEqual(L.link(f"{PAGE}?a=1#top", t, "c.meta"), f"{PAGE}?a=1&ad=c.meta&utm_source=Lynk%20Ads&utm_term=t%C3%A9#top"); self.assertEqual(L.link("", t, "c"), ""); self.assertEqual(L.link(PAGE, []), PAGE)
        self.assertEqual([L.private(x) for x in ("spring", "20261229", "a@b.example", "0788 123 456")], [False, False, True, True])

    def test_the_page_and_the_marks_go_into_every_link(self):
        i, bad, _ = self.ad(["meta_feed", "google_search"], {"page": "https://bakery.example/cakes", "tags": [["utm_source", "lynk"]], "button": "order", "live": True, "closed": ["comments"]}); self.assertEqual(bad, [])
        m, g = self.sent(i, "meta"), self.sent(i, "google"); self.assertEqual(m["link"], f"https://bakery.example/cakes?ad={i}.meta&utm_source=lynk"); self.assertEqual((m["button"], "live" in m, "closed" in m), ("order", False, False)); self.assertEqual(("button" in g, g["live"]), (False, True))
        self.assertEqual(L.misses({"button": "order", "live": True}, ["meta", "google"]), {"button": ["google"], "live": ["meta"]})

    def test_a_number_a_form_and_who_pays_are_asked_before_anything_goes(self):
        self.assertEqual(self.ad(["meta_call"], {}, goal="calls")[1], [[-1, "lead", "call", "number"]]); i, bad, _ = self.ad(["meta_call"], {"call": "+250788123456", "button": "shop"}, goal="calls"); self.assertEqual(bad, []); self.assertEqual((self.sent(i, "meta")["call"], "button" in self.sent(i, "meta")), ("+250788123456", False))
        self.assertEqual(self.ad(["meta_lead_form"], {}, goal="contacts")[1], [[-1, "lead", "asks", "none"], [-1, "lead", "privacy", "page"]]); self.assertEqual(self.ad(["meta_lead_form"], {"form": {**FORM, "own": [["Q", ["One"]]]}}, goal="contacts")[1], [[-1, "lead", "own", "answers"]])
        i, bad, _ = self.ad(["meta_lead_form"], {"form": FORM}, goal="contacts"); self.assertEqual(bad, []); self.assertEqual(self.sent(i, "meta")["form"], FORM)
        self.assertEqual(self.ad(["meta_feed"], {}, ("RW", "FR"))[1], [[-1, "lead", "by", "good"], [-1, "lead", "by", "pays"]]); i, bad, _ = self.ad(["meta_feed"], {"by": {"good": "Una Ltd", "pays": " Una Ltd"}}, ("FR",)); self.assertEqual(bad, []); self.assertEqual(self.sent(i, "meta")["by"], {"good": "Una Ltd", "pays": "Una Ltd"})

    def test_answers_are_for_that_business_only_and_leave_after_their_days(self):
        self.x.lead("m1", "l1", "c.meta", name="A", agreed=True, answers=[["Which bread?", "White"]]); self.assertEqual(self.x.lead_.answers("una", "l1"), [["Which bread?", "White"]]); d = self.x.leads["l1"]["day"]; self.x.leads["l2"] = {**self.x.leads["l1"], "org": "other"}; self.assertEqual(self.x.lead_.answers("una", "l2"), [])
        self.x.lead_.old(d + 90); self.assertEqual(len(self.x.lead_.answers("una", "l1")), 1); self.x.lead_.old(d + 91); self.assertEqual(self.x.lead_.answers("una", "l1"), []); self.assertNotIn("White", repr(self.x.p.c.store.since(0)) if hasattr(self.x.p.c.store, "since") else "")

    def test_a_running_ad_changes_and_another_website_waits_for_a_person(self):
        i, _, _ = self.ad(["meta_feed"], {"button": "order"}); self.assertEqual(self.x.lead_.change("una", i, {"button": "buy"}), [[-1, "lead", "button", "word"]]); self.assertEqual(self.x.lead_.change("una", i, {"button": "shop"}), []); self.assertEqual((self.x.camps[i]["why"], self.x.camps[i]["lead"]), ([], {"button": "shop"}))
        self.assertEqual(self.x.lead_.change("una", i, {"page": "https://other.example/x"}), []); self.assertEqual(self.x.camps[i]["why"], ["link"])

    def test_which_page_speaks(self):
        self.x.world["meta"].faces = lambda ref: [{"ref": "p1", "name": "Una Bakery"}, {"ref": "p2", "name": "Una Cakes"}]; self.assertEqual(self.x.lead_.face("una", "meta")[1], "p1"); self.x.lead_.face("una", "meta", "p2"); self.assertRaises(ValueError, self.x.lead_.face, "una", "meta", "p9")
        i, _, _ = self.ad(["meta_feed"], {}); self.assertEqual(self.sent(i, "meta")["as"], "p2")

    def test_search_words_and_extras_at_google_and_microsoft(self):
        w = lambda i, v, *h: X.wrong(i, v, {"link": PAGE}, h)  # noqa: E731
        self.assertEqual([w("g_more", v) for v in (["Free delivery"], ["Free delivery", "Open on Sundays"], ["面" * 12, "b"], ["面" * 13, "b"])], [["few"], [], [], ["lines"]]); self.assertEqual((w("g_words", ["x" * 81]), w("m_words", ["x" * 81]), w("g_words_no", ["cheap"])), (["lines"], [], ["with"]))
        i, bad, _ = self.ad(["google_search"], None, extras={"g_words": ["fresh bread", "[bakery huye]"], "g_words_no": ["jobs"]}); self.assertEqual(bad, []); self.assertEqual(self.sent(i, "google")["extras"], {"g_words": ["fresh bread", "[bakery huye]"], "g_words_no": ["jobs"]})

    def test_a_list_prices_an_offer_and_the_name_under_a_search_ad(self):
        w = lambda i, v, **c: X.wrong(i, v, {"link": PAGE, **c})  # noqa: E731
        self.assertEqual([w("g_list", {"head": h, "lines": v}) for h, v in (("types", ["Rye", "White", "Brown"]), ("types", ["Rye", "White"]), ("breads", ["Rye", "White", "Brown"]), ("brands", ["Rye", "rye", "White"]), ("types", ["x" * 26, "White", "Brown"]))], [[], ["few"], ["pick"], ["many"], ["lines"]])
        g = {f"p{n}": True for n in range(9)}; self.assertEqual([w("g_price", v, goods=g) for v in (["p0", "p1", "p2"], ["p0", "p1"], list(g), ["p0", "p1", "gone"])], [[], ["few"], ["many"], ["gone"]])
        i, bad, _ = self.ad(["google_search"], {"mine": True}); self.assertEqual(bad, []); self.assertEqual(self.sent(i, "google")["mine"], {"name": self.x._row("m1")["shop"]})
        now = lambda: self.x.lead_._of(self.x.camps[i], "google", "google_search")  # noqa: E731
        self.x._row("m1")["shop"] = "x" * 26; self.assertNotIn("mine", now()); self.x.p.images.shown = lambda o, k: [{"id": "pic7"}] if (o, k) == ("m1", "logo") else []; self.assertEqual(now()["mine"], {"logo": "pic7"})


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Lead, n, None)
