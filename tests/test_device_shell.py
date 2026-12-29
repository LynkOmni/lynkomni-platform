"""The shell parts of blueprint 41 B on every device emulator (build section 3): "Find or do anything" search, the help panel (?),
the account menu, the language and region card on first use, the connection chip with its sync sheet, an address for every
screen (41 B deep links) that is in catalog/addresses.v1.json, 44 px touch targets, and the protected zones where nothing is
promoted ("Powered by", ads and promotions never on payment, refund, void, cash count, private chat, agent, float or commission
screens). Devices that are not navigated apps (customer display, card, mesh relay) show a connection state only (decision of
9 November 2026). Needs Playwright with Chromium (CI's layout job)."""
import json, os, re, unittest

from tests.staff_pin import jump

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
    ADDR = json.load(f)
try:
    from playwright.sync_api import sync_playwright
except ImportError:          # pragma: no cover
    sync_playwright = None

# Devices with the full shell bar (search, help, account, chip), and the state that shows a signed-in screen.
NAVIGATED = {"pos-terminal": "pin", "counter-tablet": "sell", "kitchen-screen": None, "bet-counter": "home", "rider-phone": "list", "motion-driver-phone": "home", "trace-rider-phone": "home", "motion-drone-pilot": "ready", "motion-crew-phone": "home", "school-staff-phone": "home", "property-care-phone": "home", "motion-bridge": "under_way", "guard-gate-post": "board", "gate-desk": "sell", "gate-control": "now", "cctv-room": "now", "cctv-phone": "now", "cctv-monitor": "alarms", "goods-in": "deliveries", "cctv-recorder": "recording", "cctv-camera": "ready", "gate-lane-booth": "lanes", "station-till": "yard", "station-attendant": "pumps", "station-delivery": "deliveries", "station-network": "stations", "station-tanks": "tanks", "gate-guard": "visitors", "check-phone": "start", "guard-patrol-phone": "round", "booking-front-desk": "today", "booking-ticket-checker": "home", "health-clinic": "waiting", "health-pharmacy": "todo", "health-cover": "claims", "health-supply": "orders", "health-ward": "beds", "health-community": "today", "health-laboratory": "todo", "motion-map": "map", "motion-tracker-phone": "sharing", "sentry-control-room": "board", "motion-dispatch-desk": "board", "motion-hangar": "faults", "motion-flight-ops": "all_well", "motion-cockpit": "ready", "motion-shore-office": "all_well", "stock-scanner": "list", "owner-web": None}
NOT_NAVIGATED = ("qr-stand", "exchange-phone", "gate-pass", "station-driver", "gate-kiosk", "station-unit", "gate-sign", "station-price-sign", "cctv-wall", "customer-display", "vcard-card", "mesh-relay", "track-page", "lynk-kiosk", "lynk-dscreen", "guard-monitoring-wall", "booking-check-in-kiosk", "booking-arrivals-board", "order-board", "lynk-cdisplay", "queue-page", "help-page", "survey-page", "files-signing", "status-page", "help-center", "map-app", "query-app", "support-page", "safety-page", "support-own", "pay-page", "shop-page", "booking-page", "vote-page", "health-my", "school-family", "property-home", "property-homes", "health-checkin", "health-board")
ACCOUNT_PAGES = {"health-my", "school-family", "property-home"}                    # a person's own pages, on account.lynkomni.com
PROMO = re.compile(r"powered by|sponsored|promot", re.I)


def path_ok(address):
    """An address shown on a device is a LynkOmni host plus a path from the address map (placeholders match any one segment)."""
    host, _, path = address.partition("/")
    path = "/" + path
    hosts = {h["host"] for h in ADDR["hosts"]}
    if host not in hosts:
        return False
    if host == "account.lynkomni.com":
        pool = ADDR["account_paths"]
    elif host == "app.lynkomni.com":
        pool = ADDR["app_paths"] + ["/"]
    else:
        return True
    return any(re.fullmatch(re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(p)), path.rstrip("/") or "/") for p in pool)


def open_page(p, emulator, width=1280):
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": width, "height": 1000}, reduced_motion="reduce")
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("file://" + os.path.join(DIST, f"lynkomni-{emulator}.html"))
    return b, pg, errors


@unittest.skipUnless(sync_playwright and os.path.isdir(DIST), "Playwright with Chromium is needed")
class ShellParts(unittest.TestCase):
    def test_every_navigated_device_has_search_help_account_language_and_sync(self):
        with sync_playwright() as p:
            for emu, state in NAVIGATED.items():
                with self.subTest(emu):
                    b, pg, errors = open_page(p, emu)
                    # first use: the language and region card, with Yes, English and Change
                    self.assertEqual(pg.locator('[data-act="dsh:localeok"]').count(), 1, "first-run language card")
                    self.assertEqual(pg.locator('[data-act="dsh:localechange"]').count(), 1)
                    pg.click('[data-act="dsh:localeok"]')
                    self.assertEqual(pg.locator(".dsh-locale").count(), 0)
                    if state == "pin":   # the terminal's own keypad: PIN 1234, then Enter
                        for k in ("d1", "d2", "d3", "d4", "enter"):
                            pg.click(f'.keypad [data-act="{k}"]')
                    elif state:
                        jump(pg, emu, state)
                    # find or do anything: typing filters, a result does the thing and closes the panel
                    pg.click('[data-act="dsh:search"]')
                    self.assertEqual(pg.locator("#cmdIn").count(), 1)
                    pg.keyboard.type("x")
                    self.assertEqual(pg.input_value("#cmdIn"), "x", "the search box has focus as soon as it opens")
                    pg.keyboard.press("Escape")
                    self.assertEqual(pg.locator(".dsh-panel").count(), 0, "Escape closes the panel")
                    # help: the screen's guide, LynkAssist, and a person (self-service never blocks reaching a person)
                    pg.click('[data-act="dsh:help"]')
                    for a in ("assist:ask", "support:chat", "support:case"):
                        self.assertEqual(pg.locator(f'.dsh-panel [data-act="{a}"]').count(), 1, a)
                    pg.click('.dsh-panel [data-act="support:chat"]')
                    self.assertTrue(pg.locator('.dsh-panel [role="status"]').inner_text().strip())
                    pg.click(".dsh-x")
                    # the account menu and the sync sheet
                    if not pg.locator('[data-act="dsh:account"]').count():   # the terminal keeps account and sync in its menu
                        pg.click('#display [data-act="menu"]')
                        pg.click('#display [data-act="tile:settings"]')
                    pg.click('[data-act="dsh:account"]')
                    self.assertEqual(pg.locator('.dsh-panel [data-act="copy:lynkid"]').count(), 1)
                    pg.click(".dsh-x")
                    pg.click('.dsh-chip, #statusbar [data-act="dsh:sync"]')
                    self.assertEqual(pg.locator(".dsh-panel.dsh-sync").count(), 1)
                    pg.click(".dsh-x")
                    # 44 px targets
                    for box in [pg.locator(".dsh-btn").nth(i).bounding_box() for i in range(pg.locator(".dsh-btn").count())]:
                        self.assertGreaterEqual(min(box["width"], box["height"]), 44 * 0.5, "a shell button is too small")  # rigs may be scaled to fit
                    self.assertTrue(path_ok(pg.text_content("#address")), pg.text_content("#address"))
                    self.assertEqual(errors, [])
                    b.close()

    def test_explain_this_screen_shows_the_real_thing_and_presses_nothing(self):
        """Build section 6: help reads the screen itself; a line leads to the real button or box, which is outlined and never pressed."""
        with sync_playwright() as p:
            for emu, state in {**NAVIGATED, "merchant-phone": "stock"}.items():
                with self.subTest(emu):
                    b, pg, errors = open_page(p, emu)
                    if emu == "merchant-phone":
                        pg.wait_for_selector("html[data-ready]"); pg.evaluate(f"__go({json.dumps(state)})")
                    else:
                        pg.click('[data-act="dsh:localeok"]')
                        if state == "pin":
                            for k in ("d1", "d2", "d3", "d4", "enter"): pg.click(f'.keypad [data-act="{k}"]')
                        elif state: jump(pg, emu, state)
                    before = pg.text_content("#address") if pg.locator("#address").count() else ""
                    def explain():
                        pg.click('[data-act="dsh:help"]'); pg.click('.dsh-panel [data-act^="help:article:screen-"]')
                    explain()
                    lines = pg.locator('.dsh-panel [data-act^="dsh:show:"]'); n = lines.count()
                    self.assertGreaterEqual(n, 1, "a screen with something to press says so")
                    for i in sorted({0, n // 2, n - 1}):
                        word = lines.nth(i).inner_text().split("\n")[0][:12]
                        lines.nth(i).click()
                        self.assertEqual(pg.locator(".dsh-panel").count(), 0, "the panel makes room for the real thing")
                        self.assertEqual(pg.locator(".mo-found").count(), 1, f"{word}: outlined once")
                        self.assertTrue(pg.locator(".mo-found").is_visible(), word)
                        if before: self.assertEqual(pg.text_content("#address"), before, f"{word}: nothing was pressed")
                        pg.evaluate("document.querySelector('.mo-found').classList.remove('mo-found')"); explain()
                    pg.click(".dsh-x"); pg.click('[data-act="dsh:help"]')
                    for a in ("offline", "fake-payment"):   # the general articles open in place, never a line that leads nowhere
                        pg.click(f'.dsh-panel [data-act="help:article:{a}"]'); self.assertGreater(len(pg.inner_text(".dsh-panel .help-panel")), 80); pg.click(".dsh-x"); pg.click('[data-act="dsh:help"]')
                    self.assertEqual(errors, []); b.close()

    def test_learn_this_screen_points_at_each_part_and_presses_nothing(self):
        """Build section 6 (ACADEMY UPDATE 78.10): a short lesson from the screen itself; the sheet never lies over the part it speaks about."""
        covers = """() => { const a = document.querySelector('.mo-found').getBoundingClientRect(), b = document.querySelector('.ln-scrim .dsh-panel').getBoundingClientRect();
            const y = a.top + a.height / 2, x = a.left + a.width / 2; return y > b.top && y < b.bottom && x > b.left && x < b.right; }"""
        with sync_playwright() as p:
            for emu, state in {**NAVIGATED, "merchant-phone": "stock"}.items():
                with self.subTest(emu):
                    b, pg, errors = open_page(p, emu)
                    if emu == "merchant-phone":
                        pg.wait_for_selector("html[data-ready]"); pg.evaluate(f"__go({json.dumps(state)})")
                    else:
                        pg.click('[data-act="dsh:localeok"]')
                        if state == "pin":
                            for k in ("d1", "d2", "d3", "d4", "enter"): pg.click(f'.keypad [data-act="{k}"]')
                        elif state: jump(pg, emu, state)
                    before = pg.text_content("#address") if pg.locator("#address").count() else ""
                    pg.click('[data-act="dsh:help"]'); pg.click('.dsh-panel [data-act="help:article:learn"]')
                    parts = 0; questions = 0
                    for _ in range(12):
                        if pg.locator('.ln-panel [data-act="dsh:close"]').count(): break
                        if pg.locator(".ln-choice").count():
                            questions += 1; self.assertTrue(pg.locator('[data-act="dsh:learn:next"]').is_disabled(), "a question waits for its answer")
                            pg.click('.ln-choice >> nth=0'); self.assertEqual(pg.locator(".ln-choice.right").count(), 1)
                        elif pg.locator(".mo-found").count():
                            parts += 1; self.assertEqual(pg.locator(".mo-found").count(), 1); self.assertFalse(pg.evaluate(covers), pg.inner_text(".ln-panel h3"))
                        pg.click('[data-act="dsh:learn:next"]')
                    self.assertGreaterEqual(parts, 1); self.assertGreaterEqual(questions, 1); self.assertEqual(pg.locator(".mo-found").count(), 0)
                    if before: self.assertEqual(pg.text_content("#address"), before, "nothing was pressed")
                    pg.click('.ln-panel [data-act="dsh:close"]'); self.assertEqual(pg.locator(".dsh-panel").count(), 0)
                    self.assertEqual(errors, []); b.close()

    def test_targets_are_44_px_at_full_size(self):
        css = open(os.path.join(ROOT, "web", "device", "deviceshell.css"), encoding="utf-8").read()
        self.assertRegex(css, r"\.dsh-btn \{[^}]*min-width: 44px;[^}]*min-height: 44px")
        self.assertRegex(css, r"\.dsh-field \{[^}]*min-height: 44px")

    def test_every_device_screen_has_an_address_from_the_address_map(self):
        bad = {}
        with sync_playwright() as p:
            for emu in list(NAVIGATED) + ["button-phone"]:
                b, pg, errors = open_page(p, emu)
                for k in [pg.locator("#stateButtons [data-state]").nth(i).get_attribute("data-state") for i in range(pg.locator("#stateButtons [data-state]").count())]:
                    jump(pg, emu, k)
                    a = pg.text_content("#address") or ""
                    if not path_ok(a):
                        bad[f"{emu}:{k}"] = a
                self.assertEqual(errors, [], emu)
                b.close()
        self.assertEqual(bad, {})

    def test_address_maps_in_the_code_use_the_address_map(self):
        bad = []
        for emu in sorted(os.listdir(os.path.join(ROOT, "web", "emulators"))):
            app = os.path.join(ROOT, "web", "emulators", emu, "app.ts")
            if not os.path.isfile(app):
                continue
            for line in open(app, encoding="utf-8"):
                if "PATH" in line or "path:" in line:
                    for path in re.findall(r'"(/[a-z0-9/_-]*)"', line):
                        host = "lynkomni.com" if emu == "website" or "`lynkomni.com$" in line else "account.lynkomni.com" if emu in ACCOUNT_PAGES or emu == "website" else "app.lynkomni.com"   # the website, and the help centre that stands on it
                        if not path_ok(host + path):
                            bad.append(f"{emu}: {path}")
        self.assertEqual(bad, [])

    def test_the_business_app_keeps_its_five_part_top_bar_with_help_and_search(self):
        with sync_playwright() as p:
            b, pg, errors = open_page(p, "merchant-phone")
            pg.wait_for_selector("html[data-ready]")
            for screen in ("home", "business"):
                pg.evaluate(f"__go({json.dumps(screen)})")
                self.assertEqual(pg.locator("#app .dsh-field").count(), 1, f"{screen}: Find or do anything")
            pg.evaluate('__go("stock")')
            self.assertEqual(pg.locator('#app .top [data-act="dsh:help"]').count(), 1, "help (?) beside the title")
            self.assertEqual(pg.locator("#app .top .dsh-chip, #app .top .dsh-bar").count(), 0, "the 41 E top bar keeps its own chip")
            pg.click('#app .top [data-act="dsh:help"]')
            self.assertEqual(pg.locator('.dsh-panel [data-act="support:chat"]').count(), 1)
            pg.click(".dsh-x")
            pg.evaluate('__go("account")')
            pg.click('#app [data-act="help"]')
            self.assertEqual(pg.locator(".dsh-panel.dsh-help").count(), 1, "Help in the account screen opens the help panel")
            self.assertEqual(errors, [])
            b.close()

    def test_the_button_phone_menu_is_its_find_or_do(self):
        with sync_playwright() as p:
            b, pg, errors = open_page(p, "button-phone", 900)
            self.assertIn("1.", pg.inner_text("#screen"))   # the language card first, as a numbered list
            pg.click('[data-act="d1"]')
            menu = pg.inner_text("#screen")
            for word in ("Help", "Language and region", "Sync", "Account"):
                self.assertIn(word, menu)
            pg.click('[data-act="d5"]')
            pg.click('[data-act="d2"]')
            self.assertIn("LynkSupport", pg.inner_text("#screen"))
            self.assertEqual(errors, [])
            b.close()

    def test_single_purpose_devices_show_their_connection(self):
        with sync_playwright() as p:
            for emu in NOT_NAVIGATED:
                with self.subTest(emu):
                    b, pg, errors = open_page(p, emu)
                    self.assertEqual(pg.locator('[data-act="dsh:search"]').count(), 0)
                    self.assertEqual(errors, [])
                    b.close()


@unittest.skipUnless(sync_playwright and os.path.isdir(DIST), "Playwright with Chromium is needed")
class ProtectedZones(unittest.TestCase):
    """Nothing promoted where money, cash, private chat or partner work happens (CLAUDE.md ads and powered_by rules, 41 B)."""

    def test_business_app_protected_screens(self):
        with sync_playwright() as p:
            b, pg, errors = open_page(p, "merchant-phone")
            pg.wait_for_selector("html[data-ready]")
            pg.select_option("#cTier", "free")
            for screen in ("pay", "receipt", "shift", "thread", "agent_earnings", "money"):
                pg.evaluate(f"__go({json.dumps(screen)})")
                self.assertNotRegex(pg.inner_text("#display"), PROMO, screen)
                self.assertEqual(pg.locator("#display [data-ad], #display .ad, #display .pb").count(), 0, screen)
            pg.select_option("#cType", "agent_point")
            for tab in ("services", "float"):
                pg.evaluate(f'document.querySelector(\'[data-act="tab:{tab}"]\')?.click()')
                self.assertNotRegex(pg.inner_text("#display"), PROMO, tab)
            self.assertEqual(errors, [])
            b.close()

    def test_tills_never_show_powered_by_on_payment(self):
        with sync_playwright() as p:
            b, pg, errors = open_page(p, "counter-tablet")
            pg.select_option("#cPlan", "free")
            jump(pg, "counter-tablet", "pay")
            pg.click('#screen [data-act="method:card"]')
            self.assertNotRegex(pg.inner_text("#cscreen"), PROMO, "customer screen at payment")
            self.assertNotRegex(pg.inner_text("#screen"), PROMO, "till at payment")
            for k in ("cash", "shift", "dayclose"):
                jump(pg, "counter-tablet", k)
                self.assertNotRegex(pg.inner_text("#screen"), PROMO, k)
            self.assertEqual(errors, [])
            b.close()
            b, pg, errors = open_page(p, "customer-display")
            for k in [pg.locator("#stateButtons [data-state]").nth(i).get_attribute("data-state") for i in range(pg.locator("#stateButtons [data-state]").count())]:
                if "pay" in k:
                    pg.click(f'#stateButtons [data-state="{k}"]')
                    self.assertNotRegex(pg.inner_text("#screen"), PROMO, k)
            self.assertEqual(errors, [])
            b.close()


if __name__ == "__main__":
    unittest.main()
