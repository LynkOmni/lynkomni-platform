"""What stands beside LynkHub's list in the cloud (services/hub_care.py). Every figure is worked by hand beside it. Sample data only."""
import unittest

from services import hub_care as HC
from tests.test_hub import CAT, DAY, INV, SALES, T, Base as Hub


class Care(unittest.TestCase):
    known, make, list_, live_key = Hub.known, Hub.make, Hub.list_, Hub.live_key
    def setUp(self): Hub.setUp(self); self.c = self.h.care
    def two(self): self.list_(); b, _ = self.make("Ant Notes", [CAT, SALES]); self.list_(b, t=T + DAY); return self.app, b

    def test_the_list_follows_the_persons_choices_never_money(self):
        a, b = self.two(); ids = lambda **k: [p["app"] for p in HC.seek(self.h.find(), **k)]
        self.assertEqual((ids(sort="name"), ids(sort="newest")), ([b, a], [b, a])); self.assertEqual((ids(works="pos", sort="name"), ids(works="crm"), ids(price="paid"), ids(stars=True), ids(quality=True), len(ids(risk="low"))), ([b, a], [], [], [], [], 2))
        with self.assertRaises(ValueError): ids(sort="paid_first")
        self.c.keep("shop", b, "owner-shop", now=T); self.assertEqual([p["app"] for p in self.c.kept("shop")], [b]); self.c.keep("shop", b, "owner-shop", False); self.assertEqual(self.c.kept("shop"), [])
        with self.assertRaises(PermissionError): self.c.keep("shop", b, "stranger")

    def test_what_fits_and_a_choice_changed_later(self):
        a, b = self.two(); self.assertEqual(self.c.suits("shop"), []); self.h.join("shop", b, "owner-shop", [CAT], now=T + DAY); self.assertEqual([p["app"] for p in self.c.suits("shop")], [a], "it needs only what is already read"); go = lambda *s: self.c.change("shop", b, "owner-shop", list(s), now=T + DAY)
        go(CAT, SALES); self.assertEqual(self.d.allowed("shop", b), {CAT, SALES}); go(CAT); self.assertEqual(self.d.allowed("shop", b), {CAT})
        with self.assertRaisesRegex(ValueError, "needed"): go(SALES)
        with self.assertRaises(PermissionError): self.c.change("shop", b, "stranger", [CAT])
        with self.assertRaises(ValueError): self.c.change("shop", a, "owner-shop", [SALES])

    def test_a_question_stays_between_the_two(self):
        self.list_(); q = [self.c.ask("shop", self.app, "owner-shop", f"Question {i}?", now=T + i) for i in range(5)]
        with self.assertRaisesRegex(ValueError, "wait at once"): self.c.ask("shop", self.app, "owner-shop", "One more?", now=T)
        with self.assertRaises(PermissionError): self.c.answer(q[0], "eve", "Yes.")
        self.c.answer(q[0], "dev", "Yes.", now=T + 9); self.c.ask("shop", self.app, "owner-shop", "One more?", now=T + 10); self.assertEqual([x["answer"] for x in self.c.asked("shop", self.app)], [None, None, None, None, None, "Yes."]); self.assertEqual(self.c.asked("cafe", self.app), []); self.assertEqual(len(self.c.questions(self.app, "dev")), 6)
        self.c.tidy(T + 366 * DAY); self.assertEqual(self.c.questions(self.app, "dev"), [])

    def test_a_review_helps_is_answered_and_taken_away(self):
        self.list_(); key = self.live_key(self.app)
        for b in ("shop", "cafe"): self.h.join(b, self.app, f"owner-{b}", [SALES], now=T); self.d.call(key, SALES, b, now=T); self.h.review(b, self.app, f"owner-{b}", 5 if b == "cafe" else 4, "Good.", now=T + (9 if b == "cafe" else 8) * DAY)
        self.assertEqual([(r["stars"], r["used_days"], r["helped"]) for r in self.c.reviews(self.app)], [(5, 9, 0), (4, 8, 0)]); self.c.help(self.app, "shop", "cafe", "owner-cafe"); self.c.help(self.app, "shop", "cafe", "owner-cafe"); self.assertEqual([(r["stars"], r["helped"]) for r in self.c.reviews(self.app)], [(4, 1), (5, 0)], "once each; what helped comes first")
        with self.assertRaises(PermissionError): self.c.help(self.app, "shop", "shop", "owner-shop")
        self.assertEqual(self.c.spread(self.app), [(5, 1), (4, 1), (3, 0), (2, 0), (1, 0)]); self.assertNotIn("shop", str(self.c.reviews(self.app)), "never who wrote it"); self.c.take_away(self.app, "shop", "owner-shop"); self.assertEqual(len(self.c.reviews(self.app)), 1)

    def test_figures_are_totals_and_forgotten(self):
        self.list_(); p = self.h.find(); go = lambda n, w, t: [self.c.listed(p, w, now=t) for _ in range(n)]; go(4, "busy hours", T); f = lambda t: self.c.figures(self.app, "dev", now=t); self.assertEqual((f(T)["list"], f(T)["words"]), (4, [])); go(1, "Busy", T + DAY); self.assertEqual(f(T + DAY)["words"], [{"word": "busy", "n": 5}])
        for i in range(5): self.c.because(self.app, "price"); i < 4 and self.c.because(self.app, "other")
        self.assertEqual(f(T)["reasons"], [{"reason": "price", "n": 5}]); self.assertEqual(f(T + 30 * DAY)["list"], 1, "30 days hold today and the 29 before"); self.assertEqual(sorted(self.c.figures(self.app, "dev", now=T + 30 * DAY, days=90)["days"]["list"].values()), [1, 4]); self.c.tidy(T + 31 * DAY); self.assertEqual(self.h.db.execute("select count(*) from hb_words").fetchone()[0], 0)
        with self.assertRaises(ValueError): self.c.figures(self.app, "dev", days=8)
        with self.assertRaises(ValueError): self.c.because(self.app, "their name")
        with self.assertRaises(PermissionError): self.c.figures(self.app, "eve")

    def test_the_developer_rests_an_app_and_only_opens_what_it_closed(self):
        self.list_(); self.h.join("shop", self.app, "owner-shop", [SALES], now=T); self.c.rest(self.app, "dev", True, now=T); self.assertEqual(self.h.find(), []); self.assertTrue(self.h.in_(self.app, "shop"), "those inside go on")
        with self.assertRaises(PermissionError): self.h.join("cafe", self.app, "owner-cafe", [SALES], now=T)
        self.c.rest(self.app, "dev", False, now=T); self.h.join("cafe", self.app, "owner-cafe", [SALES], now=T + 1); self.assertEqual([x["business"] for x in self.c.inside(self.app, "dev")], ["shop", "cafe"]); self.h.close(self.app, "staff1", "misleads", "Its words.", now=T)
        with self.assertRaises(PermissionError): self.c.rest(self.app, "dev", False, now=T)
        self.h.invite(self.app, "dev", "bar"); self.c.uninvite(self.app, "dev", "bar"); self.assertFalse(self.h._invited(self.app, "bar"))

    def test_a_page_with_pictures_languages_and_plans(self):
        from services.images import PictureRefused
        from tools import picture_samples as S
        shot = S.png_bytes(S.scene(800, 500)); one = self.c.picture(self.app, "dev", "app_screen", shot); self.assertEqual(one["state"], "confirmed")
        with self.assertRaises(PictureRefused): self.c.picture(self.app, "dev", "app_screen", S.png_bytes(S.with_text(S.scene(800, 500), "SALES BY HOUR", (100, 200), 40)))      # writing is refused on every kind (owner, 1 December 2026)
        with self.assertRaises(PictureRefused): self.c.picture(self.app, "dev", "app_screen", S.png_bytes(S.scene(200, 200)))
        with self.assertRaises(PermissionError): self.c.picture(self.app, "eve", "app_screen", shot)
        self.assertEqual([e for e in self.p.c.store.since(self.app, 0) if e["type"].startswith("Picture")] if hasattr(self.p.c.store, "since") else [], [])
        fr = {"short": "Les ventes du jour en une image.", "long": "Elle lit les ventes du jour et les dessine, pour que le patron voie tout de suite les heures pleines."}; more = {"logo": "", "shots": [{"src": one["picture_id"], "alt": "Sales by the hour"}], "langs": ["en", "fr"], "texts": {"fr": fr}, "plans": [{"name": "Team", "cents": 5000, "period": "year"}], "terms": "", "video": "", "tracker": "x"}
        self.assertEqual(self.h.write(self.app, "dev", {**self.page, "more": {**more, "shots": [{"src": "someone-else", "alt": "Not mine"}]}}, T), [["shots", "choose"]]); self.assertEqual(self.h.write(self.app, "dev", {**self.page, "more": more}, T), []); self.list_()
        self.assertEqual((self.h.page(self.app, lang="fr")["short"], self.h.page(self.app, lang="de")["short"]), (fr["short"], self.page["short"])); self.assertEqual(self.h.page(self.app)["written_in"], ["fr"]); self.assertNotIn("tracker", self.h.page(self.app))
        self.assertEqual(self.h.join("shop", self.app, "owner-shop", [SALES], price={"cents": 5000, "period": "year"}, now=T)["price"], {"cents": 5000, "period": "year"}); self.assertIsNone(self.h.join("cafe", self.app, "owner-cafe", [SALES], now=T)["price"], "the first price is free")
        self.h.write(self.app, "dev", {**self.page, "more": {**more, "plans": [{"name": "Team", "cents": 9000, "period": "year"}]}}, T); self.assertIsInstance(self.h.send(self.app, "dev", T), int); self.assertTrue(self.h._row(self.app)["draft"], "a new price is looked at again")


if __name__ == "__main__": unittest.main()
