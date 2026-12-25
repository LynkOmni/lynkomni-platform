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
PINS = {"ama": "2580", "nia": "1357", "rosa": "2468", "paul": "3691", "leo": "4719", "sara": "5937"}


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
            for emu in ("health-clinic", "health-my", "health-pharmacy", "health-laboratory", "health-ward", "health-community", "health-checkin"):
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
        pg.locator('#screen input[data-field^="r_"]').last.fill("6.8")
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

    def test_the_pharmacy_stops_what_must_stop(self):
        w, pg = words("health-pharmacy"), self.page("health-pharmacy")
        screen = lambda: pg.inner_text("#screen")
        self.sign(pg, "paul")
        pg.locator("#screen .jb", has_text="Omar").click()
        pg.fill("#f_code", "a-114"); self.tap(pg, "read")
        self.assertIn(w["rx_wrong_pack"], screen())                                # another pack never counts
        self.assertEqual(pg.locator('#screen [data-act="packit"]').count(), 0)
        self.tap(pg, "scan:P-220"); self.tap(pg, "packit")
        self.tap(pg, "view:todo"); pg.locator("#screen .jb", has_text="Jean").click()
        self.tap(pg, "scan:M-009"); self.tap(pg, "packit")
        self.assertIn(w["rx_second_how"], screen())                                # a controlled medicine waits for a second person
        self.tap(pg, "two:sara")
        for d in "1111":
            self.tap(pg, f"pin:{d}")
        self.assertNotIn(w["rx_approved_by"].split(" {")[0], screen())             # a wrong PIN never signs
        for d in PINS["sara"]:
            self.tap(pg, f"pin:{d}")
        self.assertIn(w["rx_approved_by"].replace("{name}", "Sara"), screen())
        self.tap(pg, "packit"); self.tap(pg, "view:todo")
        pg.locator("#screen .jb", has_text="Alma").click()
        self.assertIn(w["rx_new_warning"], screen())                               # an allergy written down later stops it
        pg.fill("#f_ask", "Is this right?"); self.tap(pg, "ask")
        self.tap(pg, "view:packed")
        jean = pg.locator("#screen .card", has_text="Jean")
        jean.locator('[data-act^="hand:"]').click()
        self.assertIn(w["rx_tick_first"], screen())                                # the name is asked first
        pg.locator("#screen .card", has_text="Jean").locator('[data-tick^="name:"]').check()
        pg.locator("#screen .card", has_text="Jean").locator('[data-act^="hand:"]').click()
        self.assertNotIn("Jean", screen())
        self.tap(pg, "view:recalls"); pg.fill("#f_rbatch", "P-220"); pg.fill("#f_rnote", "Notice 12"); self.tap(pg, "recall")
        self.assertIn(w["rx_in_a_bag"], screen())                                  # Omar's bag is still here
        self.tap(pg, "view:packed")
        self.assertIn(w["rx_bad"], screen())
        self.assertEqual(pg.locator("#screen .card", has_text="Omar").locator('[data-act^="hand:"]').count(), 0)
        self.sign(pg, "ama")
        self.assertIn("Is this right?", screen())
        pg.locator('#screen [data-act^="maqyes:"]').first.click()
        self.assertIn(w["ma_why"], screen())                                       # the doctor writes why
        pg.locator("#screen input[id^='f_ma_']").first.fill("The test was negative")
        pg.locator('#screen [data-act^="maqyes:"]').first.click()
        self.assertNotIn("Is this right?", screen())
        self.assertEqual(self.errors, [])

    def test_the_ward_gives_only_to_the_right_person_and_hands_over(self):
        w, pg = words("health-ward"), self.page("health-ward")
        screen = lambda: pg.inner_text("#screen")
        self.sign(pg, "nia", "1357")
        self.assertIn(w["wd_calling"], screen())                                   # danger calls on every page
        pg.locator('#screen [data-act^="looked:"]').first.click()
        self.assertNotIn(w["wd_calling"], screen())
        self.tap(pg, "view:round")
        self.assertIn("Omar", pg.locator("#screen .jb").first.inner_text())        # late ones first
        pg.locator("#screen .jb", has_text="Alma").click()
        self.assertEqual(pg.locator('#screen [data-act="give"]').count(), 0)       # nothing before the wristband
        codes = [x.get_attribute("data-act") for x in pg.locator('#screen [data-act^="scan:"]').all()]
        pg.fill("#f_band", "W-WD-99"); self.tap(pg, "readband")
        self.assertIn(w["wd_wrong_band"], screen())
        for c in codes:
            if pg.locator('#screen [data-act="give"]').count() == 0:
                self.tap(pg, c)
        self.assertIn(w["wd_right_person"], screen())
        self.tap(pg, "give")
        self.assertEqual(pg.locator("#screen .jb", has_text="Alma").count(), 0)
        pg.locator("#screen .jb", has_text="Jean").click()
        for c in [x.get_attribute("data-act") for x in pg.locator('#screen [data-act^="scan:"]').all()]:
            if pg.locator('#screen [data-act="give"]').count() == 0:
                self.tap(pg, c)
        self.tap(pg, "give")
        self.assertIn(w["wd_second_how"], screen())                                # a controlled medicine waits for a second person
        self.tap(pg, "two:noa")
        for d in "2469":
            self.tap(pg, f"pin:{d}")
        self.tap(pg, "give")
        self.assertEqual(pg.locator("#screen .jb", has_text="Jean").count(), 0)
        self.tap(pg, "view:shift"); self.tap(pg, "offer")
        self.assertIn(w["wd_waits_for"].replace("{name}", "Noa"), screen())
        self.sign(pg, "noa", "2469"); self.tap(pg, "view:shift")
        first = pg.locator('#screen [data-act^="take:"]').count()
        pg.locator('#screen [data-act^="take:"]').first.click()
        self.assertEqual(pg.locator('#screen [data-act^="take:"]').count(), first - 1)
        self.tap(pg, "view:beds"); pg.locator("#screen .jb", has_text="Bea").click(); self.tap(pg, "gone")
        self.assertIn(w["wd_missing"], screen())                                   # nobody leaves before the list is done
        self.tap(pg, "step:medicines"); self.tap(pg, "step:follow_up"); self.tap(pg, "gone")
        self.assertEqual(pg.locator("#screen .jb", has_text="Bea").count(), 0)
        self.assertEqual(self.errors, [])

    def test_a_home_visit_asks_everything_and_never_leaves_danger_open(self):
        w, pg = words("health-community"), self.page("health-community")
        screen = lambda: pg.inner_text("#screen")
        self.sign(pg, "ada", "1357")
        self.assertIn(w["hv_r_back"], pg.locator("#screen .jb").first.inner_text())   # who never arrived comes first
        pg.locator("#screen .jb", has_text="Alma").click()
        self.tap(pg, "finish:seen")
        self.assertIn(w["hv_not_finished"], screen())                              # nobody was asked yet
        pg.locator("#screen .jb", has_text="Alma").click(); self.tap(pg, "away"); self.tap(pg, "back")
        pg.locator("#screen .jb", has_text="Omar").click()
        self.assertEqual(pg.locator('#screen [data-act^="vac:"]').count(), 0)       # no vaccine before the check
        self.tap(pg, "says:wake=0"); self.tap(pg, "check")
        self.assertIn(w["hv_ask_all"], screen())
        for x in ("wake", "breath", "feed", "fits"):
            self.tap(pg, f"says:{x}=0")
        self.tap(pg, "check"); self.tap(pg, "vac:Measles")
        self.assertIn(w["hv_given"], screen())
        self.tap(pg, "again")
        for x in ("wake", "breath", "feed", "fits"):
            self.tap(pg, f"says:{x}={int(x == 'feed')}")
        self.tap(pg, "check")
        self.assertIn(w["hv_needs_clinic"], screen())
        self.tap(pg, "back"); self.tap(pg, "finish:seen")
        self.assertIn(w["hv_not_finished"], screen())                              # danger with no answer holds the visit
        pg.locator("#screen .jb", has_text="Omar").click(); self.tap(pg, "send")
        self.assertRegex(screen(), r"R-HV-\d+")
        self.tap(pg, "back"); self.tap(pg, "finish:seen")
        self.assertEqual(pg.locator("#screen .jb", has_text="Alma").count(), 0)
        self.tap(pg, "view:homes"); pg.fill("#f_place", "Green gate"); self.tap(pg, "addhome")
        pg.fill("#f_name", "omar"); pg.fill("#f_born", "2026-02-31"); self.tap(pg, "addperson")
        self.assertIn(w["hv_born_how"], screen())                                  # an impossible day is refused
        pg.fill("#f_name", "jean"); pg.fill("#f_born", "1961"); self.tap(pg, "addperson")
        self.assertIn(w["hv_alike"].replace("{name}", "Jean"), screen())           # a likely double is shown, never joined
        self.tap(pg, "addanyway")
        self.assertEqual(pg.locator("#screen .jb", has_text="jean").count(), 1)
        self.tap(pg, "view:box"); self.tap(pg, "warm")
        self.assertIn(w["hv_held"], screen())
        self.sign(pg, "nia", "3680")
        n = pg.locator('#screen [data-act^="arrived:"]').count()
        pg.locator('#screen [data-act^="arrived:"]').first.click()
        self.assertEqual(pg.locator('#screen [data-act^="arrived:"]').count(), n - 1)
        self.assertEqual(self.errors, [])
        pg = self.page("health-community")
        self.sign(pg, "ada", "8642")
        self.assertEqual(pg.locator("#screen .jb").count(), 0)                     # the duress PIN shows no home
        self.assertNotIn("Alma", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_check_in_never_says_who_is_known_and_help_is_one_touch(self):
        w, pg = words("health-checkin"), self.page("health-checkin")
        screen = lambda: pg.inner_text("#screen")
        shape = lambda: (pg.inner_text("#screen h2"), pg.locator("#screen .kbody p").count())
        answers = []
        for who, born in (("Alma", "1996-03-14"), ("Nobody", "1970")):              # one known here, one not
            self.tap(pg, "way:name"); pg.fill("#f_name", who); pg.fill("#f_born", born); self.tap(pg, "nameok")
            self.tap(pg, "sign:0"); self.tap(pg, "finish")
            self.assertRegex(screen(), r"CLN-[2-9A-HJ-NP-Z]{6}")
            self.assertNotIn(who, screen())                                        # the name is never shown again
            answers.append(shape()); self.tap(pg, "clear")
        self.assertEqual(answers[0], answers[1])
        self.tap(pg, "way:code"); pg.fill("#f_code", "k7p2m9"); self.tap(pg, "codeok")
        self.assertIn(w["ci_signs_q"], screen())
        self.tap(pg, "back"); self.tap(pg, "back")
        self.assertIn(w["ci_welcome"], screen())
        self.tap(pg, "way:code")
        for _ in range(5):
            if pg.locator("#f_code").count():
                pg.fill("#f_code", "AAAAAA"); self.tap(pg, "codeok")
        self.assertIn(w["ci_desk"], screen())                                      # a few wrong codes send the person to the desk
        self.assertEqual(pg.locator('#screen [data-act="way:code"]').count(), 0)
        self.tap(pg, "help")
        self.assertIn(w["ci_coming"], screen())
        self.tap(pg, "clear")
        pg.evaluate("""() => { const s = document.querySelector('#f_lang'); s.value = 'sw'; s.dispatchEvent(new Event('change', { bubbles: true })); }""")
        pg.locator("#screen h2", has_text="Karibu").wait_for()
        self.tap(pg, "way:none"); self.tap(pg, "sign:1"); self.tap(pg, "clear")    # a sign of danger calls too
        self.assertIn(w["ci_welcome"], screen())                                   # the next person gets the kiosk's own language
        self.assertEqual(self.errors, [])

    def test_the_clinic_sees_who_asked_for_help_on_the_kiosk_first(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        self.sign(pg, "rosa")
        self.assertIn(w["hc_asked_help"], pg.inner_text("#screen"))
        self.assertIn("CLN-", pg.locator("#screen .jb").first.inner_text())
        pg.locator('#screen [data-act^="went:"]').first.click()
        self.assertNotIn(w["hc_asked_help"], pg.inner_text("#screen"))
        self.assertIn("Jean", pg.locator("#screen .jb").first.inner_text())        # then danger first, as before
        self.assertEqual(self.errors, [])

    def test_the_wards_duress_pin_shows_nobody(self):
        pg = self.page("health-ward")
        self.sign(pg, "nia", "8642")
        self.assertEqual(pg.locator("#screen .jb").count(), 0)
        self.assertNotIn("Alma", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_the_laboratory_releases_only_what_it_has_checked(self):
        w, pg = words("health-laboratory"), self.page("health-laboratory")
        screen = lambda: pg.inner_text("#screen")
        self.sign(pg, "leo")
        self.tap(pg, "scan:LAB-900")
        self.assertIn(w["lb_no_number"], screen())                                 # an unknown number is never guessed
        pg.locator("#screen .jb", has_text="Jean").click()
        self.assertIn(w["lb_control_first"], screen())
        self.assertEqual(pg.locator("#f_value").count(), 0)                        # no result before its control
        self.tap(pg, "view:control")
        pg.fill("#f_c_glucose", "150"); self.tap(pg, "control:glucose")
        self.assertIn(w["lb_control_again"], screen())
        pg.fill("#f_c_glucose", "100"); self.tap(pg, "control:glucose")
        self.tap(pg, "view:todo"); pg.locator("#screen .jb", has_text="Jean").click()
        pg.fill("#f_value", "5000"); self.tap(pg, "enter")
        self.assertIn(w["lb_not_possible"], screen())
        pg.fill("#f_value", "95"); self.tap(pg, "enter"); self.tap(pg, "release")
        self.tap(pg, "view:todo"); pg.locator("#screen .jb", has_text="Alma").click()
        pg.fill("#f_value", "6,8"); self.tap(pg, "enter")                          # a comma is a decimal sign too
        self.assertIn("6.8 mmol/L", screen())
        self.tap(pg, "release")
        self.assertIn(w["lb_tick_first"], screen())                                # dangerous: read both again first
        pg.locator('#screen [data-tick="looked"]').check(); self.tap(pg, "release")
        self.assertIn(w["lb_calling"], screen())
        pg.locator('#screen [data-act^="openfix:"]').last.click()
        pg.fill("#f_fixv", "4.5"); pg.locator('#screen [data-act^="fix:"]').click()
        self.assertIn(w["lb_need"], screen())                                      # a correction needs its reason
        pg.fill("#f_fixw", "Typed wrong"); pg.locator('#screen [data-act^="fix:"]').click()
        self.assertIn(w["lb_was"].replace("{n}", "4.1 mmol/L"), screen())
        self.sign(pg, "nia")
        self.assertEqual(pg.locator('#screen [data-act^="view:"]').count(), 0)     # a nurse takes samples and sees no results
        seen = pg.locator('#screen [data-act^="seen:"]')
        self.assertGreater(seen.count(), 0); seen.first.click()
        pg.locator("#screen .jb", has_text="Lina").click(); self.tap(pg, "take")
        self.assertIn(w["lb_tick_first"], screen())                                # the name is asked before the tube
        self.assertEqual(self.errors, [])

    def test_a_value_keeps_its_unit_behind_it_in_arabic(self):
        pg = self.page("health-laboratory")
        pg.eval_on_selector('[data-ctl="lang"]', "s => { s.value = 'ar'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
        self.sign(pg, "leo"); self.tap(pg, "view:done")
        self.assertIn("\u20664.1 mmol/L\u2069", pg.inner_text("#screen"))

    def test_the_laboratory_duress_pin_shows_nobody(self):
        pg = self.page("health-laboratory")
        self.sign(pg, "leo", "8642")
        for v in ("todo", "control", "machine", "done"):
            self.tap(pg, f"view:{v}")
            for n in ("Alma", "Jean", "Omar", "Bea", "Lina", "LAB-2"):
                self.assertNotIn(n, pg.inner_text("#screen"), v)
        self.assertEqual(self.errors, [])

    def test_the_pharmacy_duress_pin_shows_nobody(self):
        pg = self.page("health-pharmacy")
        self.sign(pg, "paul", "8642")
        for v in ("todo", "packed", "shelf", "orders", "recalls"):
            self.tap(pg, f"view:{v}")
            for n in ("Alma", "Jean", "Omar", "Bea", "Lina", "Morphine"):
                self.assertNotIn(n, pg.inner_text("#screen"), v)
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
