"""EYE (approved and locked by the owner, 25 December 2026; master blueprint section 130): one eye shows and hides whatever a field keeps
private, inside the field at its end, drawn only by ts/src/eye.ts. This refuses a Show or Hide button on such a field, an eye a screen
draws itself, a second password box, and any square behind the eye. The browser part needs Playwright with Chromium (CI's layout job)."""
import glob, json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
try:
    from playwright.sync_api import sync_playwright
except ImportError:          # pragma: no cover
    sync_playwright = None


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


def screens():
    for p in sorted(glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts"))):
        rel = os.path.relpath(p, ROOT).replace(os.sep, "/")
        if rel != "ts/src/eye.ts" and ".generated." not in rel:
            yield rel, read(rel)


# Staff PINs of a shared till: never an eye (the owner's lock), so their boxes stay plain password boxes.
STAFF_PIN_BOXES = {"mgrPin", "byPin", "newPin"}
# Dots that hide nothing a person can show here: a masked phone number, a text cleaned of private things.
ONLY_MASKED = {"ts/src/agentlive.ts", "ts/src/wronglive.ts", "ts/src/ownhelp.ts"}   # what they hide is never shown again
PRIVATE = r"(?:the |my |your )?(?:password|PIN|code|hand-over code|card details|key|secret|balance|amounts?|money)"


class Rule(unittest.TestCase):
    def test_a_password_box_is_drawn_only_by_the_eye_part(self):
        bad = []
        for rel, src in screens():
            for m in re.finditer(r'<input[^>`]*type="password"[^>`]*', src):
                box = re.search(r'id="([^"]*)"', m.group(0))
                if not (rel == "web/emulators/pos-terminal/app.ts" and box and box.group(1) in STAFF_PIN_BOXES):
                    bad.append((rel, m.group(0)[:90]))
        self.assertEqual(bad, [], "use eyeFieldHtml of ts/src/eye.ts")

    def test_no_show_or_hide_button_for_something_private(self):
        keys = {}
        for p in glob.glob(os.path.join(ROOT, "web", "**", "strings.en.json"), recursive=True):
            for k, v in json.load(open(p, encoding="utf-8")).items():
                if isinstance(v, str) and re.fullmatch(rf"(?:Show|Hide|See|Reveal) {PRIVATE}\.?", v, re.I):
                    keys[k] = v
        self.assertIn("wy_pw_show", keys)
        bad = []
        for rel, src in screens():
            for k in keys:
                for m in re.finditer(rf'"{k}"', src):
                    near = src[max(0, m.start() - 420):m.start()]
<<<<<<< HEAD
                    if "words: {" not in near and "show_details" != k and rel not in ("ts/src/marketcare.ts", "ts/src/rianownview.ts", "ts/src/adcodesview.ts"):     # there the button makes a new one-time code, or opens the picture of a code printed for everybody
=======
                    if "words: {" not in near and "show_details" != k and rel not in ("ts/src/marketcare.ts", "ts/src/rianownview.ts", "ts/src/adcodesview.ts"):     # there the button makes a new one-time code; an ad's code is the public QR picture to print
>>>>>>> origin/t17c
                        bad.append((rel, k))
            for m in re.finditer(r'<button[^`]{0,400}?(?:fd_eye_show|fd_eye_hide|wy_pw_show|wy_pw_hide)', src):
                bad.append((rel, m.group(0)[:80]))
        self.assertEqual(bad, [], "the eye of ts/src/eye.ts takes the place of a Show or Hide button")

    def test_dots_come_with_the_eye(self):
        bad = [rel for rel, src in screens() if re.search(r'"•{4,}"|>•{4,}<', src) and "/eye.js\"" not in src and rel not in ONLY_MASKED]
        self.assertEqual(bad, [])

    def test_no_screen_draws_an_eye_itself(self):
        bad = [rel for rel, src in screens() if re.search(r'ui-eye|lo-eye-pic|M1\.8 11\.6|M12 5c-7 0-10 7-10 7|👁', src)]
        self.assertEqual(bad, [])

    def test_no_eye_on_a_staff_pin_a_duress_pin_a_one_time_code_or_a_button_phone(self):
        for f in ("devicekit.ts", "signin.ts", "codefield.ts", "basicphone.ts"):
            self.assertNotIn("eye.js", read("ts", "src", f), f)
        for f in ("pos-terminal", "button-phone"):
            self.assertNotRegex(read("web", "emulators", f, "app.ts"), r"eye(?:Field|Value|Only)Html", f)

    def test_the_drawing_is_the_two_released_icons(self):
        src = read("ts", "src", "eye.ts"); lines = re.findall(r'"(M[^"]+)"', src[src.index("EYE_DRAWING ="):src.index("as const")])
        self.assertEqual(len(lines), 6)
        path = lambda i: re.search(r' d="([^"]+)"', read("brand", "vendor", "icons", f"lynkomni-icon-{i}.svg")).group(1)
        whole, bar = path("ui-eye"), path("ui-eye-bar")
        self.assertTrue(lines[0] in whole and lines[1] in whole and lines[2] in bar and lines[3] in bar)
        self.assertIn("M4.2 4.2L19.6 19.6", bar); self.assertEqual(lines[4:], ["M12 12L4.2 4.2", "M12 12L19.6 19.6"])

    def test_never_a_square_behind_the_eye(self):
        css = read("web", "shell", "eye.css")
        self.assertRegex(css, r":is\(:hover, :active, :focus, \.on, \[aria-pressed=\"true\"\]\) \{ background: transparent;")
        for m in re.finditer(r"([^{}]*\.lo-eye[^{}]*)\{([^}]*)\}", css):
            for v in re.findall(r"background(?:-color)?:\s*([^;]+)", m.group(2)):
                self.assertEqual(v.strip(), "transparent", m.group(1).strip()[:80])


@unittest.skipUnless(sync_playwright and os.path.isfile(os.path.join(DIST, "lynkomni-account-site.html")), "Playwright with Chromium is needed")
class Working(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start(); cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.pw.stop()

    def page(self, name, **more):
        pg = self.browser.new_page(viewport={"width": 1300, "height": 1000}, **more); self.addCleanup(pg.close)
        pg.goto("file://" + os.path.join(DIST, f"lynkomni-{name}.html")); pg.wait_for_selector("html[data-ready]", state="attached"); return pg

    def password(self, pg):
        """The change form on the security page: the same shared field as sign-up, sign-in, reset and the step-up card."""
        pg.click('#stateButtons button[data-state="security"]'); pg.click('[data-act="wy:pw:change"]')
        pg.click('[data-act="wy:su2:opt:passkey"]'); pg.click('[data-act="wy:su2:go"]'); pg.wait_for_selector("#wyPwch")

    def test_each_eye_shows_its_own_box_and_hides_it_again(self):
        for dark in (False, True):
            pg = self.page("account-site"); pg.set_checked("#cDark", dark); self.password(pg)
            pg.fill("#wyPwch", "harbour lights"); pg.fill("#wyPwch2", "harbour")
            eye = pg.locator('[data-eye="wyPwch"]')
            self.assertEqual(eye.get_attribute("aria-label"), "Show password")
            pg.focus("#wyPwch"); pg.evaluate("document.getElementById('wyPwch').setSelectionRange(3, 7)"); eye.click()
            self.assertEqual([pg.get_attribute(i, "type") for i in ("#wyPwch", "#wyPwch2")], ["text", "password"])
            self.assertEqual(eye.get_attribute("aria-label"), "Hide password")
            pg.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")       # the caret stands where it was once the page is drawn
            self.assertEqual(pg.evaluate("(() => { const f = document.activeElement; return [f.id, f.selectionStart, f.selectionEnd]; })()"), ["wyPwch", 3, 7])
            look = eye.evaluate("e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(), f = document.getElementById('wyPwch').getBoundingClientRect(); return [s.backgroundColor, s.boxShadow, e.offsetWidth, e.offsetHeight, r.right <= f.right && r.left > f.left + f.width / 2]; }")
            self.assertEqual(look, ["rgba(0, 0, 0, 0)", "none", 48, 48, True], "still under the pointer: no square behind the eye")
            self.assertIn("14 of 15 characters", pg.inner_text("#wyPwch-live")); self.assertIn("Keep typing", pg.inner_text("#wyPwch2-live"))
            pg.click('[data-act="wy:pw:chset"]')
            self.assertEqual(pg.get_attribute("#wyPwch", "type"), "password", "going on hides it")
            pg.wait_for_function("document.getElementById('wyPwch-live')?.innerText.includes('Add 1 more character')")     # a slow machine shows the waiting picture first
            pg.fill("#wyPwch", "harbour lights 27"); pg.fill("#wyPwch2", "harbour lights 27"); self.assertIn("Both passwords match", pg.inner_text("#wyPwch2-live"))

    def test_it_hides_after_thirty_seconds_on_leaving_and_says_caps_lock(self):
        pg = self.page("account-site"); pg.clock.install(); self.password(pg); pg.fill("#wyPwch", "harbour lights"); pg.click('[data-eye="wyPwch"]')
        pg.clock.run_for(20_000); pg.locator("#wyPwch").press_sequentially("x"); pg.clock.run_for(20_000); self.assertEqual(pg.get_attribute("#wyPwch", "type"), "text", "typing starts the time again")
        pg.clock.run_for(11_000); self.assertEqual(pg.get_attribute("#wyPwch", "type"), "password")
        pg.click('[data-eye="wyPwch"]'); pg.evaluate("window.dispatchEvent(new Event('pagehide'))"); self.assertEqual(pg.get_attribute("#wyPwch", "type"), "password")
        self.assertFalse(pg.locator('[data-caps-for="wyPwch"]').is_visible())
        pg.evaluate("document.getElementById('wyPwch').dispatchEvent(new KeyboardEvent('keydown', { key: 'A', bubbles: true, modifierCapsLock: true }))")
        self.assertTrue(pg.locator('[data-caps-for="wyPwch"]').is_visible())

    def test_right_to_left_puts_the_eye_at_the_left_end(self):
        pg = self.page("account-site"); pg.select_option("#cLang", "ar"); self.password(pg)
        self.assertTrue(pg.evaluate("(() => { const r = document.querySelector('[data-eye=wyPwch]').getBoundingClientRect(), f = document.getElementById('wyPwch').getBoundingClientRect(); return r.left >= f.left && r.right < f.left + f.width / 2; })()"))

    def test_an_amount_stays_as_the_person_chose_and_never_hides_by_itself(self):
        pg = self.page("gate-pass"); pg.click('#stateButtons button[data-state="passes"]')
        eye = '[data-eye="money:gate_balance"]'; out = f'.lo-eyebox:has({eye}) output'
        shown = pg.locator(out).first.inner_text(); self.assertRegex(shown, r"\d"); pg.locator(eye).first.click(); self.assertEqual(pg.locator(out).first.inner_text(), "••••••")
        pg.click('#stateButtons button[data-state="my_car"]'); pg.click('#stateButtons button[data-state="passes"]'); self.assertEqual(pg.locator(out).first.inner_text(), "••••••")
        self.assertNotRegex(pg.evaluate("Object.values(localStorage).join()"), re.escape(shown)); pg.locator(eye).first.click(); self.assertEqual(pg.locator(out).first.inner_text(), shown)

    def test_card_details_need_the_fresh_check_first(self):
        pg = self.page("vcard-card"); pg.click('#screen [data-eye="card-details"]')
        self.assertEqual((pg.locator('[data-wy-part="stepup"]').count(), pg.locator("#screen .issuer").count()), (1, 0))
        self.assertEqual(pg.get_attribute('#screen [data-eye="card-details"]', "aria-pressed"), "false")


if __name__ == "__main__":
    unittest.main()
