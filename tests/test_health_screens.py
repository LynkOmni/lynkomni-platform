"""MED (blueprint section 121): the clinic tablet and My health do in the browser what the engine promises.

Reception never sees an allergy; an allergy stops a prescription until the doctor writes why; a dangerous result calls the
clinicians until one of them has seen it; patients nobody has checked yet are counted in a warning; the duress PIN shows nobody;
the emergency card's code carries plain words; a person stops a place in one tap, offline too; and no page shows the product's
name before its clearance (ledger item medix_name_clearance). Needs Playwright with Chromium (CI's layout job)."""
import json, os, unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PINS = {"ama": "2580", "nia": "1357", "rosa": "2468", "paul": "3691", "leo": "4719"}


def words(emu, lang="en"):
    name = "strings.en.json" if lang == "en" else os.path.join("i18n", f"{lang}.json")
    with open(os.path.join(ROOT, "web", "emulators", emu, name), encoding="utf-8") as f:
        d = json.load(f)
    return d.get("texts", d)


class NameWaits(unittest.TestCase):
    def test_no_screen_word_carries_the_name_before_its_clearance(self):
        with open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8") as f:
            waiting = "medix_name_clearance" in f.read()
        if waiting:
            for emu in ("health-clinic", "health-my"):
                self.assertNotIn("medix", json.dumps(words(emu)).lower(), emu)


@unittest.skipIf(sync_playwright is None, "playwright is not installed")
class HealthScreens(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.p = sync_playwright().start()
        cls.b = cls.p.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.b.close(); cls.p.stop()

    def page(self, emu):
        pg = self.b.new_page(viewport={"width": 1280, "height": 1000})
        self.errors = []
        pg.on("pageerror", lambda e: self.errors.append(str(e)))
        pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{emu}.html"))
        pg.wait_for_function("document.documentElement.hasAttribute('data-ready') || document.body.hasAttribute('data-ready') || window.__readyAt", timeout=20000)
        pg.evaluate("window.__settle && window.__settle()")                        # the first-use card has had its turn
        self.addCleanup(pg.close)
        return pg

    @staticmethod
    def tap(pg, act):
        pg.locator(f'#screen [data-act="{act}"]').first.click()

    def sign(self, pg, who, pin=None):
        for act in ("gate:lock", "staff:change"):
            if pg.locator(f'#screen [data-act="{act}"]').count():
                self.tap(pg, act)
        self.tap(pg, f"staff:pick:{who}")
        for d in pin or PINS[who]:
            self.tap(pg, f"pin:{d}")
        pg.evaluate("window.__settle && window.__settle()")

    def test_the_clinic_from_the_door_to_the_medicine(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        screen = lambda: pg.inner_text("#screen")
        self.sign(pg, "ama")
        self.assertIn(w["hc_not_checked"] + ": ", screen())                       # patients nobody has checked are counted
        self.assertIn(w["hc_unchecked_how"], screen())
        pg.locator("#screen .jb", has_text="Alma").click()
        self.assertIn(w["hc_allergic"].split(":")[0], screen())
        pg.fill("#f_qty", "20"); pg.fill("#f_take", "1 tablet a day"); self.tap(pg, "prescribe")
        self.assertIn(w["hc_warn_how"], screen())                                 # the allergy stops it
        self.tap(pg, "prescribe")
        self.assertIn(w["hc_need"], screen())                                     # and a second press does not get past it
        pg.fill("#f_reason", "Tolerated it last year"); self.tap(pg, "prescribe")
        self.assertNotIn(w["hc_warn_how"], screen())
        self.assertIn(w["hc_reason"] + ": Tolerated it last year", screen())
        pg.select_option("#f_test", "potassium"); self.tap(pg, "order")
        self.sign(pg, "leo")
        pg.locator('#screen input[data-field^="r_"]').last.fill("68")
        pg.locator('#screen [data-act^="result:"]').last.click()
        self.assertIn(w["hc_calling"], screen())
        self.sign(pg, "nia")
        seen = pg.locator('#screen [data-act^="seen:"]')
        self.assertGreater(seen.count(), 0)                                        # a dangerous result calls her
        while seen.count():
            n = seen.count(); seen.first.click(); self.assertLess(seen.count(), n)
        self.sign(pg, "rosa")
        pg.locator("#screen .jb", has_text="Alma").click()
        for k in ("hc_allergic", "hc_tests", "hc_medicines"):                      # reception sees none of it
            self.assertNotIn(w[k].split(":")[0], screen(), k)
        self.assertEqual(self.errors, [])

    def test_orange_never_looks_like_yellow(self):
        pg = self.page("health-clinic")
        self.sign(pg, "ama")
        pg.locator("#screen .jb", has_text="Alma").click()
        look = lambda c: pg.locator(f'#screen [data-act="colour:{c}"]').evaluate("e => getComputedStyle(e).backgroundColor")
        self.assertEqual(len({look(c) for c in ("red", "orange", "yellow", "green")}), 4)

    def test_typing_stays_in_every_box(self):
        """tests/test_typing_stays.py does not sign in, so a staff tablet types into its own boxes here."""
        pg, tried = self.page("health-clinic"), 0
        self.sign(pg, "ama")
        for go in (None, "Alma"):
            if go:
                pg.locator("#screen .jb", has_text=go).click()
            for box in pg.eval_on_selector_all("#screen input[id^='f_']", "l => l.map((x) => x.id)"):
                pg.locator(f"#{box}").click(); pg.keyboard.type("12", delay=20); pg.wait_for_timeout(60)
                self.assertEqual(pg.locator(f"#{box}").input_value(), "12", box); tried += 1
        self.assertGreaterEqual(tried, 7)
        self.assertEqual(self.errors, [])

    def test_the_duress_pin_shows_nobody(self):
        pg = self.page("health-clinic")
        self.sign(pg, "ama", "8642")
        self.assertEqual(pg.locator("#screen .jb").count(), 0)
        self.assertNotIn("Alma", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_my_health_is_the_persons_own(self):
        w, pg = words("health-my"), self.page("health-my")
        self.tap(pg, "view:card")
        self.assertEqual(pg.locator("#screen svg").count() > 0, True)
        self.assertIn(w["mh_card_note"], pg.inner_text("#screen"))
        self.tap(pg, "view:sharing")
        give = pg.locator('#screen [data-act^="share:"]').first
        place = give.get_attribute("data-act").split(":")[1]
        give.click()
        self.assertEqual(pg.locator(f'#screen [data-act="stop:{place}"]').count(), 1)
        pg.locator('#panel [data-ctl="online"]').first.uncheck()
        self.tap(pg, f"stop:{place}")
        self.assertIn(w["mh_stop_queued"].split("} ")[1], pg.inner_text("#screen"))   # offline it says it will stop, never that it has
        self.assertEqual(self.errors, [])


if __name__ == "__main__":
    unittest.main()
