"""MED (blueprint section 121): the clinic tablet and My health do in the browser what the engine promises.

Reception never sees an allergy; an allergy stops a prescription until the doctor writes why; a dangerous result calls the
clinicians until one of them says what was done; patients nobody has checked yet are counted in a warning; the duress PIN shows nobody;
the emergency card's code carries plain words; a person stops a place in one tap, offline too; and no page shows the product's
name before its clearance (ledger item medix_name_clearance). Needs Playwright with Chromium (CI's layout job)."""
import json, os, re, unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

from tests.health_steps import Register, Steps  # noqa: F401  (MED-27: the ten everyday tasks run here, with their limits)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PINS = {"olu": "6048", "ama": "2580", "nia": "1357", "rosa": "2468", "paul": "3691", "leo": "4719", "sara": "5937", "cleo": "5937"}


def shared(part, lang="en"):
    with open(os.path.join(ROOT, "web", part, "i18n", f"{lang}.json"), encoding="utf-8") as f:
        return json.load(f)["texts"]


al, app = shared("alerts"), shared("fields")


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
            for emu in ("health-clinic", "health-my", "health-pharmacy", "health-laboratory", "health-ward", "health-community", "health-checkin", "health-board", "health-cover", "health-supply"):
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

    def pick(self, pg, who):
        for act in ("gate:lock", "staff:change"):
            if pg.locator(f'#screen [data-act="{act}"]').count():
                self.tap(pg, act)
        self.tap(pg, f"staff:pick:{who}")
        return True

    def test_a_country_without_its_lawyers_answer_shows_coming_soon_and_care_goes_on(self):
        """MED-02: the sample country is a practice place with every part; no real country has an answer yet."""
        def country(pg, code):
            pg.eval_on_selector('#panel select:has(option[value="RW"])', "(el, v) => { el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", code)
        pg = self.page("health-pharmacy")
        pg.click('#stateButtons [data-state="packed"]')
        self.sign(pg, "paul")
        soon, door = "Coming to your country soon.", '#screen [data-act^="door:"]'
        self.assertGreater(pg.locator(door).count(), 0)
        country(pg, "RW")
        self.assertEqual(pg.locator(door).count(), 0)
        self.assertIn(soon, pg.inner_text("#screen"))
        self.assertGreater(pg.locator('#screen [data-act^="hand:"]').count(), 0, "handing over in the pharmacy never waits")
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="cover"]')
        if pg.locator('#screen [data-act="staff:change"], #screen [data-act="staff:pick:rosa"]').count():
            self.sign(pg, "rosa")
        self.assertNotIn(soon, pg.inner_text("#screen"))
        country(pg, "RW")
        self.assertIn(soon, pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_details_signs_the_note_in_parts_and_papers(self):
        """A person's details stay beside the record; signs are read as whole steps; a sick note never says why; a yes needs an explanation."""
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="person"]')
        self.sign(pg, "ama")
        box = lambda f: pg.locator(f'#screen [data-field="{f}"]')
        self.assertEqual(box("dt_own_no").input_value(), "C-1024")
        box("dt_id_no").fill("ZX-778-1"); box("dt_call_name").fill("Bea Uwase"); box("dt_sex").select_option("female", force=True)
        self.tap(pg, "dt_save")
        self.assertEqual((box("dt_id_no").input_value(), box("dt_call_name").input_value(), box("dt_sex").input_value()), ("ZX-778-1", "Bea Uwase", "female"))
        self.assertNotIn("ZX-778-1", pg.inner_text("#log"))
        self.tap(pg, "part:visit")
        box("temp").fill("38.55"); self.tap(pg, "colour:yellow")
        self.assertIn("This value is not possible.", pg.inner_text("#screen"))
        box("temp").fill("38,5"); box("upper").fill("120"); self.tap(pg, "colour:yellow")
        self.assertIn("Fill this in first.", pg.inner_text("#screen"))
        box("lower").fill("80"); self.tap(pg, "colour:yellow")
        self.assertIn("38.5", pg.inner_text("#screen")); self.assertEqual(box("temp").input_value(), "")
        box("n_plan").fill("Rest at home"); self.tap(pg, "rd_keep")
        box("note").fill("Cough"); self.tap(pg, "note")
        self.assertIn("Cough · Rest at home", pg.inner_text("#screen"))
        box("n_plan").fill("Call Omar"); self.tap(pg, "rd_keep")
        self.assertIn("A ready sentence never names a person.", pg.inner_text("#screen"))
        box("ill").fill("asth"); self.tap(pg, "ill_code:S-1")
        self.assertIn("Asthma · S-1", pg.inner_text("#screen"))
        self.tap(pg, "part:lines")
        self.assertIn("120 mmHg", pg.inner_text("#screen"))
        self.tap(pg, "part:papers")
        box("sk_from").fill("2026-12-05"); box("sk_until").fill("2026-12-01"); self.tap(pg, "sick")
        self.assertIn("The last day is before the first.", pg.inner_text("#screen"))
        box("sk_until").fill("2026-12-07"); self.tap(pg, "sick")
        paper = pg.locator("body > iframe").last.get_attribute("srcdoc")
        self.assertIn("Alma cannot work or go to school", paper); self.assertNotIn("Asthma", paper)
        self.tap(pg, "ys:yes")
        self.assertIn("Fill this in first.", pg.inner_text("#screen"))
        box("ys_what").fill("Small operation"); self.tap(pg, "ys:yes")
        self.assertIn("I explained what it is", pg.inner_text("#screen .nb, #screen [role=alert]") if pg.locator("#screen [role=alert]").count() else pg.inner_text("#screen"))
        box("ys_told").check(); self.tap(pg, "ys:yes")
        self.assertIn("The person: Said yes", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def until(self, rows, n):
        for _ in range(40):
            if rows.count() == n:
                return
            rows.page.wait_for_timeout(100)
        self.assertEqual(rows.count(), n)

    def test_what_waits_for_you_is_each_persons_own_list_and_ends_only_with_a_note(self):
        """The tasks of the health automations on five staff screens (ts/src/medtodo.ts)."""
        td = shared("todo")
        def opened(emu, who, pin=None):
            pg = self.page(emu)
            pg.click('#stateButtons [data-state="for_you"]')
            if pg.locator('#screen [data-act="gate:lock"], #screen [data-act="staff:change"], #screen [data-act^="staff:pick:"]').count():
                self.sign(pg, who, pin)
            pg.locator("#screen .td-list > li").first.wait_for(timeout=5000)
            self.assertIn(td["td_title"], pg.inner_text("#screen"))
            return pg
        pg = opened("health-clinic", "nia")
        rows, text = pg.locator("#screen .td-list > li"), lambda: pg.inner_text("#screen")
        self.assertEqual(rows.count(), 2)
        self.assertIn(td["td_danger_sign"], rows.nth(0).inner_text(), "danger stands first")
        self.assertIn("Lina", text())
        for other in ("td_refill", "td_referral_waits", "td_expires_soon"):
            self.assertNotIn(td[other], text(), "another role's task")
        call = pg.locator("#screen .td-list > li", has_text=td["td_missed_visit"])
        call.locator('[data-act^="td:done:"]').click()
        pg.locator('#screen [data-act^="td:save:"]').click()
        self.assertIn(al["al_need_note"], text())
        self.assertEqual(rows.count(), 2, "nothing ends without a note")
        pg.fill('#screen [data-field="td_note"]', "Called, comes on Friday")
        pg.locator('#screen [data-act^="td:save:"]').click()
        self.until(rows, 1)
        self.assertNotIn(td["td_missed_visit"], text())
        self.sign(pg, "cleo", "5937")
        self.tap(pg, "view:tasks")
        self.until(rows, 10)            # eleven in the sample, one is done
        self.sign(pg, "ama", "8642")
        self.tap(pg, "view:tasks")
        pg.wait_for_timeout(900)
        self.assertEqual(rows.count(), 0, "the quiet view shows nobody")
        for emu, who, pin, word in (("health-pharmacy", "paul", None, "td_reach_people"), ("health-ward", "nia", None, "td_going_home"), ("health-community", "ada", "1357", "td_date_passed"), ("health-cover", "kofi", "2580", "td_same_treatment")):
            with self.subTest(emu):
                pg = opened(emu, who, pin)
                self.assertIn(td[word], pg.inner_text("#screen"))
                self.assertNotIn("td_", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_listening_needs_a_yes_and_puts_only_what_is_kept_in_the_note(self):
        """MED-26 on the screen (sample sentences, no microphone in the demo)."""
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="visit"]')
        if pg.locator('#screen [data-act="staff:change"], #screen [data-act="staff:pick:ama"]').count():
            self.sign(pg, "ama")
        text = lambda: pg.inner_text("#screen")
        self.tap(pg, "ls_start")
        self.assertIn("Ask the person first.", text())
        pg.check('#screen [data-field="ls_yes"]')
        self.tap(pg, "ls_start")
        self.assertIn("Listening. The sound is not kept.", text())
        pg.locator("#screen .heard li").nth(4).wait_for(timeout=20000)
        self.assertEqual(pg.locator('#screen [data-act^="ls_keep:"]').count(), 0, "nothing is chosen while people still talk")
        self.tap(pg, "ls_end")
        self.assertEqual([x for x in pg.locator("#screen .heard mark").all_inner_texts()], ["three", "no", "two"])
        self.assertEqual(pg.locator('#screen [data-act="ls_sign"]').count(), 0)
        self.tap(pg, "ls_keep:2")
        self.tap(pg, "ls_first:3")
        self.tap(pg, "ls_sign")
        t = text()
        self.assertIn("What was heard is deleted.", t)
        self.assertIn("person: I have no fever. [2]", t)
        self.assertIn("person: It gets worse at night. [3]", t)
        self.assertNotIn("worse at nine", t)
        self.assertNotIn("cough for three days", t)
        pg.check('#screen [data-field="ls_yes"]')
        self.tap(pg, "ls_start")
        pg.locator("#screen .heard li").first.wait_for(timeout=20000)
        self.tap(pg, "ls_stop")
        self.assertEqual(pg.locator("#screen .heard li").count(), 0, "stop deletes at once")
        pg.check('#screen [data-field="ls_yes"]')
        self.tap(pg, "ls_start")
        self.tap(pg, "gate:lock")
        self.sign(pg, "nia")
        self.assertNotIn("Listening. The sound is not kept.", text())
        self.assertEqual(self.errors, [])

    def test_the_tablet_asks_the_cloud_and_forgets_at_lock(self):
        """Taking in what did not fit, reading other places, a code for the person, the emergency card, and no internet."""
        pg = self.page("health-clinic")
        text = lambda: pg.inner_text("#screen")
        pg.click('#stateButtons [data-state="set_aside"]')
        self.sign(pg, "nia")
        self.assertNotIn("Did not fit in the record", text())
        self.sign(pg, "cleo")
        self.tap(pg, "view:open")
        pg.wait_for_selector('#screen [data-act="as_in:A1"]')
        self.assertEqual(pg.locator('#screen [data-act="as_in:A2"]').count(), 0, "a changed entry is never taken in")
        self.tap(pg, "as_in:A1")
        self.tap(pg, "as_out:A2")
        pg.wait_for_function('!document.querySelector("#screen").innerText.includes("Did not fit in the record")')
        pg.click('#stateButtons [data-state="elsewhere"]')
        pg.wait_for_selector('#screen [data-act="el_add:ibuprofen"]')
        self.assertEqual(pg.locator('#screen [data-act="el_add:penicillin"]').count(), 0)
        self.tap(pg, "el_add:ibuprofen")
        self.assertEqual(pg.locator('#screen [data-act="el_add:ibuprofen"]').count(), 0)
        self.sign(pg, "rosa")
        pg.click('#stateButtons [data-state="own_code"]')
        code = pg.locator("#screen .pcode")
        code.wait_for()
        self.assertRegex(code.inner_text(), r"^[2-9A-HJ-NP-Z]{10}$")
        self.assertNotIn("From other places", text())
        self.sign(pg, "nia")
        self.assertEqual(pg.locator("#screen .pcode").count(), 0)
        self.tap(pg, "em_sample")
        self.tap(pg, "em_open")
        self.assertIn("Fill this in first.", text())
        pg.fill('#screen [data-field="em_why"]', "Unconscious")
        self.tap(pg, "em_open")
        pg.wait_for_selector('#screen :text("Blood group: O+")')
        self.sign(pg, "ama")
        self.assertNotIn("Blood group: O+", text())
        self.assertEqual(self.errors, [])

    def test_the_desk_says_whether_it_is_the_same_person(self):
        pg = self.page("health-clinic")
        text = lambda: pg.inner_text("#screen")
        pg.click('#stateButtons [data-state="same_person"]')
        self.sign(pg, "rosa")
        self.assertIn("Sam may already be here.", text())
        self.assertIn("Sam · 1984 / Sam · 1984-05-30", text())
        pg.click('#screen [data-act^="same:"]')
        self.assertNotIn("Sam may already be here.", text())
        self.assertEqual(pg.locator('#screen .line strong:text-is("Sam")').count(), 1)
        pg.click('#stateButtons [data-state="same_person"]')
        pg.click('#screen [data-act^="other:"]')
        self.assertNotIn("Sam may already be here.", text())
        self.sign(pg, "ama")
        pg.click('#stateButtons [data-state="same_person"]')
        self.assertIn("Sam may already be here.", text())
        self.assertEqual(pg.locator('#screen [data-act^="same:"]').count(), 0, "only the desk joins two records")
        self.assertEqual(self.errors, [])

    def test_a_wrong_same_person_is_undone(self):
        pg = self.page("health-clinic")
        text = lambda: pg.inner_text("#screen")
        pg.click('#stateButtons [data-state="parting"]')
        self.sign(pg, "nia")
        self.assertEqual(pg.locator('#screen [data-act^="un_open:"]').count(), 0, "a nurse does not part records")
        self.sign(pg, "ama")
        pg.click('#stateButtons [data-state="parting"]')
        go = '#screen [data-act^="un_go:"]'
        pg.click(go)
        self.assertIn("Whose is each entry written since then?", text())
        mine = pg.locator('#screen [data-act^="un_is:"][data-act$="|gone"]')
        self.assertEqual(mine.count(), 3)
        for i in range(3):
            mine.nth(i).click()
        pg.click(go)
        self.assertIn("Fill this in first.", text())
        pg.fill('#screen [data-field="un_why"]', "Another birth day on the card")
        pg.click(go)
        self.assertIn("This record was parted from another one.", text())
        self.assertIn("Allergies: latex", text())
        self.assertNotIn("Two records are one here", text())
        pg.click('#screen [data-act^="un_seen:"]')
        self.assertNotIn("This record was parted", text())
        self.assertEqual(self.errors, [])

    def test_a_passing_minute_keeps_the_keyboard_where_it_is(self):
        """The waiting times are drawn again each minute; whoever uses the keyboard must not start at the top again (seen by SUPPORT, 25 December 2026)."""
        for emu, state in (("health-clinic", "feels_ill"), ("health-ward", None)):
            pg = self.page(emu)
            pg.clock.install()
            pg.reload()
            pg.wait_for_selector("[data-ready]", state="attached")
            pg.clock.run_for(3000)                                             # the first-use card comes and has its turn
            pg.evaluate("window.__settle && window.__settle()")
            if state:
                pg.click(f'#stateButtons [data-state="{state}"]')
            self.sign(pg, "nia")
            b = pg.locator('#screen [data-act^="al:going:"]').first
            b.focus()
            act = b.get_attribute("data-act")
            b.evaluate("(x) => { x.dataset.old = '1'; }")
            pg.clock.run_for(61_000)
            self.assertEqual(pg.locator('#screen [data-old]').count(), 0, "the page was drawn again")
            self.assertEqual(pg.evaluate("document.activeElement.dataset.act"), act, emu)
            # a press under way, and the outline that shows where a button is, both hold the redraw back; afterwards it comes by itself
            for hold, let_go in (("document.dispatchEvent(new PointerEvent('pointerdown'))", "document.dispatchEvent(new PointerEvent('pointerup'))"),
                                 ("document.querySelector('#screen h2, #screen h3, #screen strong').classList.add('mo-found')", "document.querySelector('#screen .mo-found').classList.remove('mo-found')")):
                b = pg.locator('#screen [data-act^="al:going:"]').first
                pg.keyboard.press("Shift")                                 # still in use, so the tablet does not lock itself
                b.evaluate("(x) => { x.dataset.old = '1'; }")
                pg.evaluate(hold)
                pg.clock.run_for(61_000)
                self.assertEqual(pg.locator('#screen [data-old]').count(), 1, emu + ": nothing is drawn anew under a finger or an outline")
                pg.evaluate(let_go)
                pg.clock.run_for(1500)
                self.assertEqual(pg.locator('#screen [data-old]').count(), 0, emu + ": the minute is shown right after")

    def test_the_cloud_lists_fit_in_every_language(self):
        """The clinical lead's list is not walked by the fit guard, which signs in as the doctor."""
        pg = self.page("health-clinic")
        self.sign(pg, "cleo")
        langs = pg.eval_on_selector_all('#panel [data-ctl="lang"] option', "(l) => l.map((o) => o.value)")
        self.assertGreaterEqual(len(langs), 50)
        for lang in langs:
            pg.eval_on_selector('#panel [data-ctl="lang"]', "(el, v) => { el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", lang)
            self.tap(pg, "view:open")
            pg.wait_for_selector('#screen [data-act="as_in:A1"]')
            wide = pg.evaluate("[...document.querySelectorAll('#screen .rbody *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map((e) => e.className || e.tagName)")
            self.assertEqual(wide, [], lang)

    def test_the_page_of_connections(self):
        """What the other services tell this place (MED): the owner switches, each role matches its own part, and it fits in every language."""
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="links"]')
        self.sign(pg, "olu")
        text = lambda: pg.inner_text("#screen")
        pg.wait_for_selector('#screen [role="switch"]')
        self.assertEqual(pg.locator('#screen [role="switch"]').count(), 3)
        self.assertIn("Connections · 5", text())
        self.tap(pg, "hl:sw:stock-health:0")
        pg.wait_for_selector('#screen [data-act="hl:sw:stock-health:1"][aria-checked="false"]')
        self.tap(pg, "hl:pair:staff:s1")
        self.assertIn("Fill this in first.", text(), "nothing chosen: it says what to do and nothing is matched")
        pg.select_option('#screen [data-field="hl_v_s1"]', "nia", force=True)
        self.tap(pg, "hl:pair:staff:s1")
        pg.locator("#screen nav", has_text="Connections · 4").wait_for()
        self.tap(pg, "hl:not:item:i2")
        pg.locator("#screen nav", has_text="Connections · 3").wait_for()
        self.tap(pg, "gate:lock")
        self.sign(pg, "rosa")
        self.tap(pg, "view:links")
        pg.locator("#screen nav", has_text="Connections · 2").wait_for()
        self.assertEqual(pg.locator('#screen [role="switch"]').count(), 0)
        self.assertNotIn("Amoxicillin", text(), "reception matches people only")
        self.assertIn("Only the owner can change this.", text())
        self.tap(pg, "gate:lock")
        self.sign(pg, "ama", "8642")
        self.assertNotIn("Connections", text(), "the quiet view shows nobody")
        self.tap(pg, "gate:lock")
        self.sign(pg, "olu"); self.tap(pg, "view:links")
        for lang in pg.eval_on_selector_all('#panel [data-ctl="lang"] option', "(l) => l.map((o) => o.value)"):
            pg.eval_on_selector('#panel [data-ctl="lang"]', "(el, v) => { el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", lang)
            pg.wait_for_selector('#screen [role="switch"]')
            for w in (1280, 390):
                pg.set_viewport_size({"width": w, "height": 844})
                wide = pg.evaluate("[...document.querySelectorAll('#screen .rbody *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map((e) => e.className || e.tagName)")
                self.assertEqual(wide, [], f"{lang} {w}")
        self.assertEqual(self.errors, [])

    def test_the_devices_of_the_place_and_a_new_one(self):
        """The owner adds a device with a code and takes a lost one out; a new device shows only the page for that code (MED)."""
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="devices"]')
        self.sign(pg, "olu")
        text = lambda: pg.inner_text("#screen")
        pg.wait_for_selector('#screen [data-act="hd:sure:t2"]')
        self.assertIn("This device", text())
        pg.fill('#screen [data-field="hd_name"]', "Room 3")
        self.tap(pg, "hd:add")
        code = re.sub(r"\s", "", pg.locator("#screen .hd-code").inner_text())
        self.assertRegex(code, r"^[2-9A-HJ-NP-Z]{10}$")
        self.tap(pg, "hd:back")
        self.tap(pg, "hd:sure:t2")
        self.assertIn("What it wrote stays.", text())
        self.tap(pg, "hd:end:t2")
        pg.locator('#screen [data-act="hd:sure:t2"]').wait_for(state="detached")
        self.assertNotIn("Room 1", text())
        langs = pg.eval_on_selector_all('#panel [data-ctl="lang"] option', "(l) => l.map((o) => o.value)")
        wide = lambda: pg.evaluate("[...document.querySelectorAll('#screen .rbody *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map((e) => e.className || e.tagName)")
        change = "(el, v) => { el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }"
        self.tap(pg, "hd:sure:k1")
        for new in (False, True):
            if new:
                pg.eval_on_selector('#panel [data-ctl="lang"]', change, "en")
                pg.click('#stateButtons [data-state="new_device"]')
                self.assertEqual(pg.locator('#screen [data-act^="staff:pick:"]').count(), 0, "nobody signs in on a device that belongs to no place")
            for lang in langs:
                pg.eval_on_selector('#panel [data-ctl="lang"]', change, lang)
                for w in (1280, 390):
                    pg.set_viewport_size({"width": w, "height": 844})
                    self.assertEqual(wide(), [], f"{lang} {w} {new}")
        pg.eval_on_selector('#panel [data-ctl="lang"]', change, "en")
        self.tap(pg, "hd:join")
        self.assertIn("Fill this in first.", text())
        pg.fill('#screen [data-field="hd_code"]', "AAAAA 22222")
        self.tap(pg, "hd:join")
        pg.locator("#screen", has_text="This code is not known.").wait_for()
        self.tap(pg, "hd:sample")
        pg.wait_for_function("() => document.querySelector('#screen [data-field=\"hd_code\"]').value.length === 10")
        self.tap(pg, "hd:join")
        pg.wait_for_selector('#screen [data-act^="staff:pick:"], #screen [data-act="staff:change"]')
        self.assertEqual(self.errors, [])

    def test_people_to_call_and_the_alert_for_i_feel_ill(self):
        """MED-31: the alert stays until a person says what was done; the others wait in the list."""
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="feels_ill"]')
        self.sign(pg, "nia")
        text = lambda: pg.inner_text("#screen")
        self.assertIn("Lina feels ill", text())
        self.assertIn("Missed two doses in a row", text())
        self.assertGreaterEqual(len(re.findall(r"\+\d{1,3} \d", text())), 2, "both numbers stand beside the names")
        pg.click('#screen [data-act^="al:going:"]')
        pg.click('#screen [data-act^="al:done:"]')
        pg.click('#screen [data-act^="al:save:"]')
        self.assertIn("Write what was done first.", text())
        pg.fill('#screen [data-field="al_text"]', "Sent to the clinic")
        pg.click('#screen [data-act^="al:save:"]')
        self.assertNotIn("Lina feels ill", text())
        pg.click('#screen [data-act^="cb_done:"]')
        self.assertIn("Write what was done first.", text())
        pg.fill('#screen [data-field^="cb_"]', "Went through the plan together")
        pg.click('#screen [data-act^="cb_done:"]')
        self.assertIn("Nobody is waiting.", text())
        self.assertEqual(self.errors, [])

    def test_a_plan_by_phone_is_written_on_the_tablet_and_heard_on_a_button_phone(self):
        """MED-31 on the screens: sample medicines, and no phone rings."""
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="waiting"]')
        self.sign(pg, "ama")
        pg.locator('#screen .row:has(strong:text-is("Lina")) button').first.click()
        pg.fill('#screen [data-phone="pcTel"] input.lf-in', "720123456")
        self.tap(pg, "pc_start")
        self.assertIn("Fill this in first.", pg.inner_text("#screen"))
        pg.eval_on_selector('#screen select[data-field^="pc_"]', "(el) => { el.value = '3'; el.dispatchEvent(new Event('change', {bubbles: true})); }")
        self.tap(pg, "pc_start")
        self.assertIn("Ask the person first.", pg.inner_text("#screen"))
        pg.check('#screen [data-field="pc_yes"]')
        self.tap(pg, "pc_start")
        t = pg.inner_text("#screen")
        self.assertIn("Reminders start when the person shows that they understand the plan.", t)
        self.assertRegex(t, r"8:00.AM, 2:00.PM, 8:00.PM")
        self.tap(pg, "pc_stop")
        self.assertEqual(pg.locator('#screen [data-act="pc_start"]').count(), 1)
        self.assertEqual(self.errors, [])
        pg = self.page("button-phone")
        pg.eval_on_selector("#cKind", "(el) => { el.value = 'basic-phone'; el.dispatchEvent(new Event('change', {bubbles: true})); el.blur(); }")
        press = lambda *k: [pg.keyboard.press(x) for x in k]
        said = lambda: pg.inner_text("#screen .bussd")
        press("8")
        self.assertIn("Is it for you?", said())
        self.assertNotIn("Paracetamol", said())
        press("1", "Enter", "1", "9", "6", "1", "Enter")
        self.assertIn("Medicine 1 of 2: Paracetamol.", said())
        press("2", "Enter")
        self.assertIn("That is not right.", said())
        press("3", "Enter", "2", "Enter")
        self.assertIn("you know your plan", said())
        press("Enter", "8", "1", "Enter", "1", "9", "6", "1", "Enter")
        self.assertIn("It is time for Paracetamol.", said())
        press("3", "Enter")
        self.assertIn("A person from North Clinic will call you.", said())
        self.assertEqual(self.errors, [])

    def test_the_room_chooser_takes_only_the_clinics_own_rooms(self):
        """GitHub's security scan, 25 December 2026: what a page says a choice is never goes back into the page unchecked."""
        pg = self.page("health-clinic")
        pg.click('#stateButtons [data-state="waiting"]')
        self.sign(pg, "ama")
        room = '#screen [data-field="room"]'
        change = """([q, v]) => { const el = document.querySelector(q); const o = document.createElement('option'); o.value = v; o.textContent = v; el.append(o); el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }"""
        pg.evaluate(change, [room, '3"><b id="in">x</b>'])
        self.assertEqual(pg.locator("#in").count(), 0)
        pg.evaluate(change, [room, "2"])   # found and changed in one step: the page may draw itself again each minute
        self.assertEqual(pg.input_value(room), "2")
        self.assertEqual(self.errors, [])

    def test_the_clinic_from_the_door_to_the_medicine(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        screen = lambda: pg.inner_text("#screen")
        self.sign(pg, "ama")
        self.assertIn(w["hc_not_checked"] + ": ", screen())                       # patients nobody has checked are counted
        self.assertIn(w["hc_unchecked_how"], screen())
        pg.locator("#screen .jb", has_text="Alma").click()
        self.assertIn(al["al_allergy"], screen())                                  # LIVE ALERTS: the thing by its name, never "Warning"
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
        self.assertIn(al["al_urgent"], screen()); self.assertNotIn(app["fd_error"], screen())    # a dangerous result calls her, and is no app error
        card = pg.locator('#screen .al-card[data-alert="urgent"]'); self.assertEqual(card.count(), 1)
        self.tap(pg, card.locator('[data-act^="al:going:"]').get_attribute("data-act"))
        self.assertIn(al["al_going"].replace("{name}", "Nia"), screen())
        self.tap(pg, card.locator('[data-act^="al:done:"]').get_attribute("data-act"))
        self.tap(pg, card.locator('[data-act^="al:save:"]').get_attribute("data-act"))
        self.assertIn(al["al_need_note"], screen()); self.assertEqual(card.count(), 1)           # looking and pressing never close it without words
        pg.fill('#screen [data-field="al_text"]', "Treated and measured again"); self.tap(pg, card.locator('[data-act^="al:save:"]').get_attribute("data-act"))
        self.assertEqual(card.count(), 0)
        self.sign(pg, "rosa")
        pg.locator("#screen .jb", has_text="Alma").click()
        self.assertNotIn(al["al_allergy"], screen())
        for k in ("hc_tests", "hc_medicines"):                                     # reception sees none of it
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
        self.assertIn("1B Jean needs someone now", screen()); self.assertNotIn(app["fd_error"], screen())   # a patient is never an app error (owner, 24 December 2026)
        card = pg.locator("#screen .al-card"); self.assertEqual(card.count(), 1)     # it calls on every page
        card.locator('[data-act^="al:going:"]').click(); self.assertIn(al["al_going"].replace("{name}", "Nia"), screen())
        card.locator('[data-act^="al:done:"]').click(); pg.fill('#screen [data-field="al_text"]', "Oxygen given, doctor told"); card.locator('[data-act^="al:save:"]').click()
        self.assertEqual(card.count(), 0)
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
        pg.locator('#screen [data-act^="al:going:"]').first.click()
        self.assertIn(w["hc_asked_help"], pg.inner_text("#screen"))                # taken is not finished
        pg.locator('#screen [data-act^="al:done:"]').first.click()
        pg.fill('#screen [data-field="al_text"]', "Sat down, water")
        pg.locator('#screen [data-act^="al:save:"]').first.click()
        self.assertNotIn(w["hc_asked_help"], pg.inner_text("#screen"))
        self.assertIn("Jean", pg.locator("#screen .jb").first.inner_text())        # then danger first, as before
        self.assertEqual(self.errors, [])

    def test_the_desk_books_is_warned_moves_and_calls_off(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        screen = lambda: pg.inner_text("#screen")
        pg.click('#stateButtons [data-state="calendar"]')
        self.sign(pg, "rosa")
        pg.fill("#f_md_name", "Sam")
        pg.locator('#screen [data-act^="md:pick:"]').first.click()
        pg.fill("#f_md_at", "99:00"); self.tap(pg, "md:save")
        self.assertIn(w["hc_not_possible"], screen())
        day = pg.evaluate("() => new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)")
        book = lambda at: (pg.fill("#f_md_on", day), pg.fill("#f_md_at", at), pg.select_option("#f_md_who", "ama", force=True), self.tap(pg, "md:save"))
        book("10:00")
        self.assertIn(w["hc_saved"], screen())
        pg.fill("#f_md_name", "Lina")
        pg.locator('#screen [data-act^="md:pick:"]').first.click()
        book("10:10")
        self.assertIn(w["md_busy"].split("{time}")[0].replace("{name}", "Ama").strip(), screen())      # taken: said, and the desk may still go on
        self.tap(pg, "md:save")
        self.assertIn(w["hc_saved"], screen())
        pg.locator('#screen [data-act^="md:on:"]').last.click()
        pg.locator('#screen [data-act^="md:move:"]').first.click()
        pg.fill("#f_md_at", "15:30"); self.tap(pg, "md:save")
        pg.locator('#screen [data-act^="md:on:"]').first.click()
        pg.locator('#screen [data-act^="md:person:"]').first.click()
        self.assertIn(w["md_off_person"], screen())
        self.tap(pg, "md:week")
        self.assertEqual(pg.locator("#screen .lines > .card").count(), 7)
        self.assertEqual(self.errors, [])

    def test_the_owner_gives_a_role_and_reads_the_month(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        screen = lambda: pg.inner_text("#screen")
        pg.click('#stateButtons [data-state="staff"]')
        self.sign(pg, "olu")
        pg.wait_for_selector('#screen [data-act="st:add"]')
        self.tap(pg, "st:add")
        self.assertIn(w["hc_need"], screen())
        pg.fill("#f_st_user", "nobody.here"); self.tap(pg, "st:add")
        pg.wait_for_selector(f'#screen :text("{w["md_nobody"]}")')
        pg.fill("#f_st_user", "eva.nurse"); pg.select_option("#f_st_new", "nurse", force=True); self.tap(pg, "st:add")
        pg.wait_for_selector('#screen :text("@eva.nurse")')
        self.assertEqual(pg.locator('#screen [data-act="st:edit:olu"]').count(), 0, "nobody changes their own role")
        self.tap(pg, "view:reports")
        self.assertIn(w["md_new_people"], screen())
        self.assertNotIn("Alma", screen())
        self.assertEqual(self.errors, [])

    def test_the_doctor_calls_the_next_number_and_nobody_is_dropped(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        room = lambda: pg.locator('#screen section[aria-labelledby="c_room"]').inner_text()
        self.sign(pg, "ama")
        self.assertIn(w["hc_go_to"].split("{")[0].strip(), room())                                      # somebody asked for help: no room calls anybody yet
        self.assertEqual(pg.locator('#screen [data-act="c_next"]').count(), 0)
        pg.locator('#screen [data-act^="al:going:"]').first.click()
        self.assertIn("Jean", room())                                              # now the red one: fetched, never called by a screen
        pg.locator('#screen [data-act^="c_fetch:"]').click(); self.tap(pg, "c_came"); self.tap(pg, "c_later")
        self.tap(pg, "c_next")
        self.assertRegex(room(), r"Alma · CLN-[2-9A-HJ-NP-Z]{6}")
        self.tap(pg, "c_again"); self.tap(pg, "c_again"); self.tap(pg, "c_missed")
        self.assertIn("Alma", pg.locator('#screen section[aria-labelledby="c_look"]').inner_text())
        self.sign(pg, "rosa")                                                      # the reception may put the person back
        self.assertEqual(pg.locator('#screen section[aria-labelledby="c_room"]').count(), 0)
        pg.locator('#screen section[aria-labelledby="c_look"] [data-act^="c_back:"]').first.click()
        self.assertEqual(pg.locator('#screen section[aria-labelledby="c_look"]').count(), 0)
        self.assertEqual(self.errors, [])

    def test_the_waiting_room_screen_shows_numbers_only_and_says_when_it_is_old(self):
        w, pg = words("health-board"), self.page("health-board")
        screen = lambda: pg.inner_text("#screen")
        state = lambda s: pg.click(f'#stateButtons [data-state="{s}"]')
        till = lambda a: pg.locator(f'#till [data-act^="bo:{a}"]').first.click()
        state("waiting"); till("next:1")
        number = pg.locator("#screen .bo-first .bo-num").inner_text()
        self.assertRegex(number, r"^CLN-[2-9A-HJ-NP-Z]{6}$")
        self.assertIn(w["bo_room"].replace("{n}", "1"), pg.locator("#screen .bo-first").inner_text())
        till("again:1"); self.assertIn(w["bo_again"], screen())
        till("again:1"); till("missed:1")
        self.assertNotIn(number, screen()); self.assertIn(number, pg.inner_text("#till"))   # off the wall, on the list of people to look for
        state("in_danger")
        self.assertIn(w["bo_nobody"], screen())                                    # staff go to them; the wall calls nobody and says nothing about it
        self.assertEqual(pg.locator('#till [data-act^="bo:next"]').count(), 0)
        self.assertIn(w["bo_go_to"].split("{name}")[0], pg.inner_text("#till"))
        till("fetch:1"); self.assertIn(w["bo_nobody"], screen()); till("next:2")
        self.assertNotIn(w["bo_nobody"], screen())
        self.assertIn(w["bo_off"], pg.inner_text('#screen [data-act="bo:sound"]'))  # quiet until somebody switches it on
        self.tap(pg, "bo:sound"); self.assertIn(w["bo_on"], pg.inner_text('#screen [data-act="bo:sound"]'))
        state("not_up_to_date")
        self.assertIn(w["bo_old"], screen()); self.assertEqual(pg.locator("#screen .bo-num").count(), 0)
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
        self.assertIn(al["al_calling"].replace("{name}", "Ama"), screen()); self.assertEqual(pg.locator("#screen .al-card button").count(), 0)   # the laboratory is told and does not answer it
        pg.locator('#screen [data-act^="openfix:"]').last.click()
        pg.fill("#f_fixv", "4.5"); pg.locator('#screen [data-act^="fix:"]').click()
        self.assertIn(w["lb_need"], screen())                                      # a correction needs its reason
        pg.fill("#f_fixw", "Typed wrong"); pg.locator('#screen [data-act^="fix:"]').click()
        self.assertIn(w["lb_was"].replace("{n}", "4.1 mmol/L"), screen())
        self.sign(pg, "nia")
        self.assertEqual(pg.locator('#screen [data-act^="view:"]').count(), 0)     # a nurse takes samples and sees no results
        going = pg.locator('#screen [data-act^="al:going:"]')
        self.assertEqual(going.count(), 1); going.click(); self.assertIn(al["al_going"].replace("{name}", "Nia"), screen())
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

    def test_the_insurer_decides_and_never_the_same_person_twice(self):
        w, pg = words("health-cover"), self.page("health-cover")
        sign = lambda who, pin: self.sign(pg, who, pin)
        text = lambda: pg.inner_text("#screen")
        sign("ines", "1357")
        self.assertEqual(pg.locator('#screen [data-act="quick"]').count(), 0)          # only a senior runs the quick yes
        self.tap(pg, "claim:K-312")
        self.assertIn(w["cv_f_double"], text()); self.assertIn(w["cv_f_how"], text())  # a flag says look, never an accusation
        self.tap(pg, "decide:refused")
        self.assertIn(w["cv_need"], text())                                            # a no always carries its reason
        pg.fill("#f_why", "Same tests on the same day"); self.tap(pg, "decide:refused")
        self.assertIn(w["cv_saved"], text())
        self.assertEqual(pg.locator('#screen [data-act="claim:K-312"]').count(), 0)
        sign("kofi", "2580")
        self.tap(pg, "claim:K-301"); self.tap(pg, "appeal:approved")
        self.assertIn(w["cv_need"], text())
        pg.fill("#f_why", "The day was covered"); self.tap(pg, "appeal:approved")
        self.assertEqual(pg.locator('#screen [data-act="claim:K-301"]').count(), 0)
        self.tap(pg, "view:pay"); self.tap(pg, "prepare:north")
        self.assertEqual(pg.locator('#screen [data-act^="release:"]').count(), 0)       # whoever prepares never releases
        self.assertIn(w["cv_other"], text())
        sign("paul", "3691")
        self.assertEqual(pg.locator('#screen [data-act="view:todo"]').count(), 0)       # payments never opens a claim
        self.tap(pg, "release:PAY-1")
        self.assertIn(w["cv_partner"], text())                                          # paid only on the partner's own answer
        pg.wait_for_function("(x) => !document.querySelector('#screen').innerText.includes(x)", arg=w["cv_partner"], timeout=15000)
        self.assertIn(w["cv_paid"], text())
        self.assertEqual(self.errors, [])

    def test_nothing_shows_as_done_before_the_cloud_has_it(self):
        with open(os.path.join(ROOT, "web", "todo", "strings.en.json"), encoding="utf-8") as f:
            todo = json.load(f)
        for emu, who, pin, one, other in (("health-cover", "kofi", "2580", "claim:K-314", "claim:K-313"), ("health-supply", "vera", "2580", "order:S-413", "order:S-411")):
            pg = self.page(emu)
            text = lambda: pg.inner_text("#screen")
            self.sign(pg, who, pin)
            pg.click('#stateButtons [data-state="waits_to_go"]')
            pg.wait_for_function("(x) => document.querySelector('#screen').innerText.includes(x)", arg=todo["td_po_title"], timeout=8000)
            self.assertIn(todo["td_po_waits"], pg.inner_text(f'#screen [data-act="{one}"]'), emu)       # still in the list, and it says why
            self.tap(pg, one)
            self.assertEqual(pg.locator('#screen [data-act="refuse"], #screen [data-act="decide:refused"]').count(), 0, emu)   # one answer at a time
            pg.locator('#panel [data-ctl="online"]').first.check()
            pg.wait_for_function("(x) => !document.querySelector('#screen').innerText.includes(x)", arg=todo["td_po_waits"], timeout=12000)
            self.tap(pg, "back")
            self.assertEqual(pg.locator(f'#screen [data-act="{one}"], #screen [data-act="{other}"]').count(), 0, emu)          # gone once, in its order
            pg.click('#stateButtons [data-state="not_accepted"]')
            pg.wait_for_selector('#screen [data-act^="po:drop|"]', timeout=8000)
            self.assertIn(todo["td_po_refused"], text(), emu)
            self.assertEqual(pg.locator(f'#screen [data-act="{other}"]').count(), 0, emu)                # one refusal holds back nothing else
            self.tap(pg, pg.locator('#screen [data-act^="po:drop|"]').first.get_attribute("data-act"))
            self.assertNotIn(todo["td_po_title"], text(), emu)
            self.assertEqual(pg.locator(f'#screen [data-act="{one}"]').count(), 1, emu)                  # taken away: the claim or order is open again
        self.assertEqual(self.errors, [])

    def test_the_clinic_and_the_pharmacy_say_what_waits_and_what_was_not_accepted(self):
        with open(os.path.join(ROOT, "web", "todo", "strings.en.json"), encoding="utf-8") as f:
            todo = json.load(f)
        for emu, who in (("health-clinic", "rosa"), ("health-pharmacy", "paul")):
            pg = self.page(emu)
            has = lambda x: pg.wait_for_function("(x) => document.querySelector('#screen').innerText.includes(x)", arg=x, timeout=12000)
            gone = lambda x: pg.wait_for_function("(x) => !document.querySelector('#screen').innerText.includes(x)", arg=x, timeout=12000)
            self.sign(pg, who)
            pg.click('#stateButtons [data-state="waits_to_go"]')
            has(todo["td_po_waits"])
            pg.locator('#panel [data-ctl="online"]').first.check()
            gone(todo["td_po_waits"])
            pg.click('#stateButtons [data-state="not_accepted"]')
            has(todo["td_po_refused"])
            self.assertEqual(pg.locator('#screen [data-act^="po:drop|"]').count(), 1, emu)               # the other step went on
            self.tap(pg, pg.locator('#screen [data-act^="po:drop|"]').first.get_attribute("data-act"))
            gone(todo["td_po_title"])
        self.assertEqual(self.errors, [])

    def test_only_who_writes_bills_sends_a_claim(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        self.sign(pg, "nia")
        pg.click('#stateButtons [data-state="cover_no"]')
        self.assertIn(w["hc_cv_insurer"], pg.inner_text("#screen"))
        self.assertEqual(pg.locator('#screen [data-act="cv_appeal"]').count(), 0)
        self.sign(pg, "rosa")
        pg.click('#stateButtons [data-state="cover_no"]')
        pg.fill("#f_cv_why", "The day was right"); self.tap(pg, "cv_appeal")
        self.assertIn(w["hc_cv_again"], pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_a_bill_is_paid_by_card_only_when_the_partner_said_yes_and_too_much_cash_is_refused(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        self.sign(pg, "rosa")
        pg.click('#stateButtons [data-state="bill"]')
        pg.wait_for_selector("#screen .mb-qr svg", timeout=8000)
        one = pg.locator("#screen .mb-one")
        self.assertIn(w["mb_unpaid"], one.inner_text())
        pg.fill("#f_mb_cash", "9999"); pg.locator('#screen [data-act^="mb:cash:"]').click()
        self.assertIn(w["mb_amount"], pg.inner_text("#screen"))
        self.assertIn(w["mb_unpaid"], one.inner_text())
        pg.locator("#f_mb_cash").blur()
        pg.wait_for_selector("#screen .mb-one", state="detached", timeout=20000)                 # the partner's yes, a few seconds later
        self.assertIn(w["hc_cv_paid"], pg.inner_text("#screen"))
        pg.fill('#screen [data-in="mb:g:bl:0:n"]', "2"); self.tap(pg, "mb:make")
        self.assertIn("× 2", one.inner_text())
        pg.locator('#screen [data-act^="mb:why:"]').click(); pg.locator('#screen [data-act^="mb:off:"]').click()
        self.assertIn(w["hc_need"], pg.inner_text("#screen"))
        pg.fill("#f_mb_why", "Billed twice"); pg.locator('#screen [data-act^="mb:off:"]').click()
        self.assertIn(w["mb_off"] if "mb_off" in w else w["hx_off"], pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_all_claims_go_at_once_and_only_the_owner_sets_prices(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        self.sign(pg, "rosa")
        pg.click('#stateButtons [data-state="money"]')
        self.assertEqual(pg.locator('#screen [data-act^="mb:edit:"], #screen [data-act="mb:add"]').count(), 0)
        self.tap(pg, "mb:send")
        pg.wait_for_function("document.querySelectorAll('#screen [data-act^=\"mb:state:\"]').length > 1 && !document.querySelector('#screen [data-act=\"mb:send\"]')", timeout=15000)
        self.sign(pg, "olu")
        pg.click('#stateButtons [data-state="money"]')
        self.assertEqual(pg.locator('#screen [data-act="mb:send"]').count(), 0)
        for col, v in (("code", "C1"), ("what", "Visit"), ("price", "12")):
            pg.fill(f'#screen [data-in="mb:g:pl:0:{col}"]', v)
        self.tap(pg, "mb:add")
        self.assertIn(w["mb_double"], pg.inner_text("#screen"))
        pg.fill('#screen [data-in="mb:g:pl:0:code"]', "V2"); self.tap(pg, "mb:add")
        self.assertIn("V2", pg.inner_text("#screen"))
        self.tap(pg, "mb:edit:V2"); pg.fill("#f_mb_new", "15.50"); self.tap(pg, "mb:set:V2")
        self.assertIn("15.50", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_a_person_pays_a_bill_from_the_phone_and_never_without_internet(self):
        w, pg = words("health-my"), self.page("health-my")
        pg.click('#stateButtons [data-state="bills"]')
        pg.uncheck('#panel [data-ctl="online"]')
        pg.locator('#screen [data-act^="pay:"]').click()
        self.assertIn(w["offline"] if "offline" in w else "", pg.inner_text("#screen"))
        self.assertIn(w["mb_unpaid"], pg.inner_text("#screen .mbill"))
        pg.check('#panel [data-ctl="online"]')
        pg.locator('#screen [data-act^="pay:"]').click()
        pg.wait_for_function("(x) => document.querySelector('#screen .mbill').innerText.includes(x)", arg=w["mb_wait"], timeout=8000)
        pg.wait_for_function("(x) => document.querySelector('#screen .mbill').innerText.includes(x)", arg=w["mb_el"], timeout=25000)
        self.assertEqual(self.errors, [])

    def test_the_clinic_answers_the_insurers_question(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        self.sign(pg, "rosa")
        pg.click('#stateButtons [data-state="insurer_asks"]')
        pg.wait_for_selector("#f_cv_answer", timeout=8000)
        self.assertIn(w["hc_cv_why"], pg.inner_text("#screen"))                                          # what the insurer asked
        self.tap(pg, "cv_mend")
        self.assertIn(w["hc_need"], pg.inner_text("#screen"))
        pg.fill("#f_cv_answer", "It was the 9th"); self.tap(pg, "cv_mend")
        pg.wait_for_selector("#f_cv_answer", state="detached", timeout=8000)
        self.assertEqual(self.errors, [])

    def test_a_new_card_waits_for_the_internet_and_then_the_clinic_can_ask(self):
        with open(os.path.join(ROOT, "web", "todo", "strings.en.json"), encoding="utf-8") as f:
            todo = json.load(f)
        pg = self.page("health-cover")
        self.sign(pg, "mia", "2468")
        self.tap(pg, "view:members")
        self.assertNotIn(todo["td_po_title"], pg.inner_text("#screen"))
        pg.locator('#panel [data-ctl="online"]').first.uncheck()
        self.tap(pg, "issue:R-2")
        self.assertIn(todo["td_po_title"], pg.inner_text("#screen")); self.assertIn("M-1047", pg.inner_text("#c_book >> xpath=.."))
        pg.locator('#panel [data-ctl="online"]').first.check()
        pg.wait_for_function("(x) => !document.querySelector('#screen').innerText.includes(x)", arg=todo["td_po_title"], timeout=12000)
        self.assertEqual(self.errors, [])

    def test_too_few_arrived_and_the_rest_is_ordered_again_once(self):
        w, pg = words("health-pharmacy"), self.page("health-pharmacy")
        self.sign(pg, "paul")
        pg.click('#stateButtons [data-state="delivery"]')
        pg.wait_for_selector('#screen input[id^="f_c_"]', timeout=8000)
        boxes = pg.locator('#screen input[id^="f_c_"]')
        boxes.nth(0).fill("58"); boxes.nth(1).fill("10"); self.tap(pg, "arrived")                       # 60 were sent, so 2 are missing
        self.assertIn(w["rx_s_short"], pg.inner_text("#screen"))
        pg.wait_for_selector('#screen [data-act^="orderagain:"]', timeout=20000)
        self.tap(pg, pg.locator('#screen [data-act^="orderagain:"]').first.get_attribute("data-act"))
        self.assertEqual(pg.locator('#screen [data-act^="orderagain:"]').count(), 0)
        self.assertIn("O-RX-1-R", pg.inner_text("#screen"))
        self.assertIn("Ibuprofen · 2", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_the_insurers_duress_pin_shows_nobody(self):
        pg = self.page("health-cover")
        self.sign(pg, "kofi", "8642")
        self.assertEqual(pg.locator("#screen .jb").count(), 0)
        self.assertNotIn("M-10", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_the_clinic_sees_cover_and_care_never_waits_for_it(self):
        w, pg = words("health-clinic"), self.page("health-clinic")
        pg.click('#stateButtons [data-state="cover"]')
        for d in PINS["rosa"] if self.pick(pg, "rosa") else "":
            self.tap(pg, f"pin:{d}")
        pg.locator('#panel [data-ctl="online"]').first.uncheck()
        self.assertIn("M-1041", pg.inner_text("#screen"))                                # offline the last answer stays, with its day
        self.tap(pg, "cv_scan")
        self.assertIn(w["hc_cv_waits"], pg.inner_text("#screen"))                        # and what is asked says that it waits
        self.assertEqual(self.errors, [])

    def test_a_person_asks_the_insurer_to_look_again(self):
        w, pg = words("health-my"), self.page("health-my")
        self.tap(pg, "view:cover")
        self.assertIn(w["mh_cv_covered"], pg.inner_text("#screen"))
        pg.click('#stateButtons [data-state="cover_waits"]')
        self.assertIn(w["mh_waits"], pg.inner_text("#screen"))
        self.assertNotIn(w["mh_cv_again"], pg.inner_text("#screen"))                     # offline nobody is told that it was asked
        pg.locator('#panel [data-ctl="online"]').first.check()
        pg.wait_for_function("(x) => document.querySelector('#screen').innerText.includes(x)", arg=w["mh_cv_again"], timeout=9000)
        self.assertEqual(pg.locator('#screen [data-act^="look:"]').count(), 0)
        self.tap(pg, "view:sharing"); self.tap(pg, "view:looks")                         # who looked is one tap inside Sharing
        self.assertIn(w["mh_looks"], pg.inner_text("#screen h2"))
        self.assertEqual(self.errors, [])

    def test_the_supplier_answers_packs_and_never_forgets_a_recall(self):
        w, pg = words("health-supply"), self.page("health-supply")
        text = lambda: pg.inner_text("#screen")
        self.sign(pg, "tom", "1357")
        self.tap(pg, "order:S-415")
        self.assertIn(w["sy_f_licence"], text())                                         # a licence that has ended stops
        self.assertEqual(pg.locator('#screen [data-act="accept"]').count(), 0)
        self.tap(pg, "back"); self.tap(pg, "order:S-412"); self.tap(pg, "accept")
        self.assertIn(w["sy_need"], text())                                              # less than was asked says why
        pg.fill("#f_why", "The rest comes in June"); self.tap(pg, "accept")
        self.assertIn(w["sy_saved"], text())
        self.sign(pg, "nils", "2468")
        self.assertEqual(pg.locator('#screen [data-act="view:todo"]').count(), 0)         # the warehouse never answers an order
        self.tap(pg, "pack:S-406")
        self.tap(pg, "scan:P-300")
        self.assertIn(w["sy_wrong_pack"], text())
        self.tap(pg, "scan:M-030"); self.tap(pg, "scan:N-091")
        self.assertEqual(pg.locator('#screen [data-act="packit"]').count(), 0)            # a controlled medicine waits for a second person
        self.tap(pg, "two:ada")
        for d in "3691":
            self.tap(pg, f"pin:{d}")
        self.tap(pg, "packit"); self.tap(pg, "send")
        self.assertIn(w["sy_need"], text())                                              # a cold parcel carries a recorder
        pg.fill("#f_rec", "T-9"); self.tap(pg, "send")
        self.assertEqual(pg.locator('#screen [data-act="pack:S-406"]').count(), 0)
        self.sign(pg, "vera", "2580")
        self.tap(pg, "view:arrived")
        n = pg.locator('#screen [data-act^="again:"]').count()
        self.tap(pg, pg.locator('#screen [data-act^="again:"]').first.get_attribute("data-act"))
        self.assertEqual(pg.locator('#screen [data-act^="again:"]').count(), n - 1)
        self.tap(pg, "view:recalls")
        pg.fill("#f_rbatch", "A-205"); pg.fill("#f_rwhy", "Wrong label"); self.tap(pg, "recall")
        self.assertIn(w["sy_waiting"], text())                                           # open until every place has answered
        self.assertEqual(self.errors, [])

    def test_the_suppliers_duress_pin_shows_nobody(self):
        pg = self.page("health-supply")
        self.sign(pg, "vera", "8642")
        self.assertEqual(pg.locator("#screen .jb").count(), 0)
        self.assertNotIn("S-4", pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_the_pharmacy_counts_what_the_supplier_sent(self):
        w, pg = words("health-pharmacy"), self.page("health-pharmacy")
        text = lambda: pg.inner_text("#screen")
        self.sign(pg, "paul")
        self.tap(pg, "view:orders"); self.tap(pg, "order")
        pg.wait_for_selector('#screen [data-act^="unpackit:"]', timeout=20000)            # the supplier said yes, packed and sent
        self.tap(pg, pg.locator('#screen [data-act^="unpackit:"]').first.get_attribute("data-act"))
        self.tap(pg, "arrived")
        self.assertIn(w["rx_need_whole"], text())                                        # nothing is on the shelf before it is counted
        pg.locator('#screen input[id^="f_c_"]').first.fill("100"); self.tap(pg, "arrived")
        self.assertIn(w["rx_s_short"], text())                                           # 186 were sent
        self.tap(pg, "view:shelf")
        self.assertIn("S-520", text())
        self.assertEqual(self.errors, [])

    def test_my_health_reads_from_the_cloud_and_never_says_done_too_early(self):
        w, pg = words("health-my"), self.page("health-my")
        text = lambda: pg.inner_text("#screen")
        has = lambda x: pg.wait_for_function("(x) => document.querySelector('#screen').innerText.includes(x)", arg=x, timeout=9000)
        self.assertIn(w["mh_talk_first"], text())                                        # a dangerous result: a person talks first
        self.assertNotIn(w["mh_p_lake"], text())
        pg.fill("#f_code", "wrong"); self.tap(pg, "link"); has(w["mh_code_bad"])
        self.tap(pg, "sample"); self.tap(pg, "link"); has(w["mh_p_lake"]); self.assertIn("latex", text())
        self.tap(pg, "view:card"); self.tap(pg, "newcard")
        self.assertRegex(pg.inner_text(".bigcode"), r"^([2-9A-HJ-NP-Z]{4} ){3}[2-9A-HJ-NP-Z]{4}$")
        self.tap(pg, "view:records"); self.tap(pg, "view:card")
        self.assertEqual(pg.locator(".bigcode").count(), 0)                              # shown once and kept nowhere
        self.tap(pg, "view:records"); self.assertIn(w["mh_ill_hint"], text())
        pg.locator('#screen [data-act^="test:"]').first.click()                          # one test over time, from two places, in words too
        self.assertIn("108", pg.locator(".mline").get_attribute("aria-label")); self.assertIn(w["mh_above"], text())
        self.tap(pg, "view:visits"); self.assertIn(w["mh_vi_next"], text())
        pg.locator('#screen [data-act^="visit:"]').first.click(); has(w["mh_back"])
        self.tap(pg, "view:sharing"); pg.fill("#f_find", "la"); self.tap(pg, "find"); has(w["mh_find_short"])
        self.tap(pg, "view:looks"); self.tap(pg, "ask"); has(w["mh_asked"])
        pg.click('#stateButtons [data-state="waits_to_go"]')
        has(w["mh_waits"])
        self.assertNotIn(w["mh_shared"].split("} ")[1].split(" {")[0], text())           # offline nobody is told that it is shared
        pg.locator('#panel [data-ctl="online"]').first.check()
        has(w["mh_shared"].split("} ")[1].split(" {")[0])
        pg.click('#stateButtons [data-state="not_accepted"]')
        has(w["mh_soon"])
        self.assertEqual(pg.locator('#screen [data-act="share:lake"]').count(), 1)
        self.assertEqual(self.errors, [])

    def test_a_place_is_found_by_its_name_and_may_read_from_then_on(self):
        w, pg = words("health-my"), self.page("health-my")
        has = lambda x: pg.wait_for_function("(x) => document.querySelector('#screen').innerText.includes(x)", arg=x, timeout=9000)
        self.tap(pg, "view:sharing"); self.assertEqual(pg.locator('#screen [data-act^="share:"]').count(), 0)
        pg.fill("#f_find", "zzz"); self.tap(pg, "find"); has(w["mh_find_none"])
        pg.fill("#f_find", "lake"); self.tap(pg, "find"); has(w["mh_p_lake"]); self.tap(pg, "share:lake"); has(w["mh_shared"].split("} ")[1].split(" {")[0])
        pg.click('#stateButtons [data-state="visit"]'); has(w["mh_note_sample"]); has(w["mh_pulse"])
        self.assertEqual(self.errors, [])

    def test_a_childs_record_more_medicine_a_mistake_and_the_cover_card(self):
        w, pg = words("health-my"), self.page("health-my")
        text = lambda: pg.inner_text("#screen")
        has = lambda x: pg.wait_for_function("(x) => document.querySelector('#screen').innerText.includes(x)", arg=x, timeout=9000)
        self.assertIn(w["mh_more"], text())
        pg.locator('#screen [data-act^="more:"]').first.click(); has(w["mh_more_wait"])
        pg.locator('#screen [data-act^="more:"]').count() and self.fail("asked once")
        self.tap(pg, "view:visits"); pg.locator('#screen [data-act^="visit:"]').first.click()
        self.tap(pg, "wrong"); pg.locator('#screen [data-act^="wrong:day"]').click(); has(w["mh_wrong_asked"])
        with pg.expect_download() as d:
            self.tap(pg, "one:docx")
        self.assertTrue(d.value.suggested_filename.endswith(".docx"))
        pg.click('#stateButtons [data-state="cover_card"]'); has("M-1041")
        pg.click('#stateButtons [data-state="child"]'); has("Zoe"); has("latex")
        self.assertNotIn("penicillin", text())                                           # never mixed with the parent's
        pg.locator('#screen [data-act="who:"]').click(); has("penicillin"); self.assertNotIn("latex", text())
        self.assertEqual(self.errors, [])

    def test_my_health_is_the_persons_own(self):
        w, pg = words("health-my"), self.page("health-my")
        self.tap(pg, "view:card")
        self.assertEqual(pg.locator("#screen svg").count() > 0, True)
        self.assertIn(w["mh_card_note"], pg.inner_text("#screen"))
        self.tap(pg, "view:sharing"); pg.fill("#f_find", "lake"); self.tap(pg, "find")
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
