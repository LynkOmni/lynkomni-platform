"""The Business app as the blueprint lays it out (41 E, with 42 C, 42 I and 44 L row 3): catalog/business-app.v1.json lists every
screen with what it must hold and its address. The merchant phone emulator must show each screen, with each item, at its
address, for the business types that have it, with no script error. Needs Playwright with Chromium (CI's layout job)."""
from tests.waits import tick
import json, os, unittest
from tests.phone_sample import fill_phone, pass_age, sign_in_business

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHONE = os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-merchant-phone.html")
with open(os.path.join(ROOT, "catalog", "business-app.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)
with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
    ADDR = json.load(f)
try:
    from playwright.sync_api import sync_playwright
except ImportError:          # pragma: no cover
    sync_playwright = None


class Register(unittest.TestCase):
    def test_every_office_section_draws_its_pages(self):
        """A section listed in OF_HUB but not drawn shows a menu whose rows open nothing (found by eye in LynkProperty, 25 December 2026)."""
        import re as _re
        with open(os.path.join(ROOT, "web", "emulators", "merchant-phone", "app.ts"), encoding="utf-8") as f:
            app = f.read()
        hubs = _re.findall(r'(\w+): "lynk', _re.search(r"const OF_HUB[^{]*\{([^}]*)\}", app).group(1))
        line = "\n".join(x for x in app.splitlines() if "officeHub(id, OF_HUB[id]!)" in x and x.lstrip().startswith("case "))   # its own case, or the shared one
        self.assertEqual([h for h in hubs if f'case "{h}"' not in line and not _re.search(rf'case "{h}":[^\n]*(?:extra|return)', app)], [])

    def test_a_message_that_goes_never_draws_the_page_again(self):
        """Only the message goes (ts/src/emulator.ts toastGone): the reader keeps the place, what is being typed and the press (found on CI,
        25 December 2026)."""
        for f in sorted(os.listdir(os.path.join(ROOT, "web", "emulators"))):
            path = os.path.join(ROOT, "web", "emulators", f, "app.ts")
            if os.path.isfile(path):
                with open(path, encoding="utf-8") as h:
                    self.assertNotRegex(h.read(), r'(?:flash|toast) = (?:""|null); draw\(\); \}, \d', f)

    def test_every_screen_has_an_address_in_the_address_map(self):
        paths = set(ADDR["app_paths"]) | {"/"}
        for s in REG["screens"]:
            if s["path"].startswith("account."):
                continue
            self.assertIn(s["path"].split("?")[0], paths, s["id"])

    def test_tabs_and_getting_in_match_the_rules(self):
        src = open(os.path.join(ROOT, "ts", "src", "business.ts"), encoding="utf-8").read()
        for kind, tabs in REG["tabs"].items():
            self.assertTrue(f'{kind}: {json.dumps(tabs)}' in src, kind)
        for step in REG["getting_in"]:
            self.assertTrue(f'"{step}"' in src, step)


@unittest.skipUnless(sync_playwright and os.path.isfile(PHONE), "Playwright with Chromium is needed")
class Screens(unittest.TestCase):
    def test_a_page_opens_where_it_can_be_seen_and_a_tap_keeps_the_place(self):
        """Every office section: a tap on its row shows the page, a tap in the page never throws the reader back to the top, and Back
        brings the place back (25 December 2026)."""
        top = "document.querySelector('#app .body').scrollTop"
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]", state="attached"); pg.wait_for_timeout(1200)
            for page in ("sch_register", "prp_leases", "inv_einvoice", "gr_forms"):
                pg.evaluate(f"__go('{page}')"); pg.wait_for_timeout(500)
                pg.evaluate(f"document.querySelector('[data-act=\"page:{page}\"]').click()"); pg.wait_for_timeout(300)
                seen = pg.evaluate("(() => { const r = document.querySelector('.of-phone h1').getBoundingClientRect(), v = document.querySelector('#app .body').getBoundingClientRect(); return r.top >= v.top - 1 && r.bottom <= v.bottom; })()")
                self.assertTrue(seen, f"{page}: the page opens out of sight")
                at = pg.evaluate(top); self.assertGreater(at, 0, page)
                pg.evaluate("document.querySelector('.of-phone button[data-act^=\"of:\"]').click()"); pg.wait_for_timeout(300)
                self.assertGreater(pg.evaluate(top), 0, f"{page}: a tap throws the reader back to the top")
            pg.evaluate("__go('prp_leases')"); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('[data-act=\"page:prp_leases\"]').click()"); pg.wait_for_timeout(300)
            at = pg.evaluate(top); pg.evaluate("__go('sales_today')"); pg.wait_for_timeout(300); pg.click("#hBack"); pg.wait_for_timeout(500)
            self.assertAlmostEqual(pg.evaluate(top), at, delta=60)
            b.close()

    def test_every_screen_and_item_is_shown_at_its_address(self):
        missing, errors = {}, []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]")
            pg.wait_for_selector("html[data-ready]")
            for s in REG["screens"]:
                pg.evaluate(f"__go({json.dumps(s['id'])})")
                shown = pg.get_attribute(".screen", "data-screen")
                if shown != s["id"]:
                    missing[s["id"]] = [f"shows {shown}"]
                    continue
                if s["id"] == "storefront_public_page" and pg.locator('[data-act="hub:online_shop"]').count():   # nothing is public before the shop has its handle
                    pg.click('[data-act="hub:online_shop"]'); pg.fill("#userIn", "mamas.kitchen"); pg.click('[data-act="takeusername"]')
                    pg.evaluate(f"__go({json.dumps(s['id'])})"); pg.wait_for_selector('[data-item="public_choices"]')
                gone = [i for i in s["items"] if not pg.locator(f'#display [data-item="{i}"]').count()]
                if gone:
                    missing[s["id"]] = gone
                pg.select_option("#cSize", "web")   # the path line of the computer view names every screen in real words, never by its word name
                crumbs = pg.locator("#display .top + nav, #display .top nav").all_text_contents()
                if any("_" in x or x.strip().endswith("undefined") for x in crumbs):
                    missing.setdefault(s["id"], []).append(f"path line {crumbs}")
                pg.select_option("#cSize", "phone")
                want = s["path"] if s["path"].startswith("account.") else "app.lynkomni.com" + s["path"]
                got = pg.text_content("#address")
                if "{" not in want and got != want:
                    missing.setdefault(s["id"], []).append(f"address {got}")
            b.close()
        self.assertEqual(errors, [])
        self.assertEqual(missing, {})

    def test_a_press_is_never_lost_when_the_page_is_drawn_again_under_it(self):
        """A message that goes by itself draws the page again. A click whose button was replaced between down and up still counts, exactly
        once; when something else stands there by then, nothing is pressed (ts/src/inpage.ts, found on CI 2026-12-25)."""
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 1000}, reduced_motion="reduce"); pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]", state="attached")
            pg.evaluate("""() => { document.body.innerHTML = '<div id="box"></div>'; window.__n = {}; window.__put = (a) => { document.getElementById('box').innerHTML = `<button data-act="${a}" style="position:fixed;left:20px;top:20px;width:120px;height:60px">x</button>`; };
              document.addEventListener('click', (e) => { const a = e.target.closest('[data-act]'); if (a) window.__n[a.dataset.act] = (window.__n[a.dataset.act] || 0) + 1; }); }""")
            def press(first, then):
                pg.evaluate("(a) => { window.__n = {}; window.__put(a); }", first); pg.mouse.move(60, 45); pg.mouse.down()
                if then: pg.evaluate("(a) => window.__put(a)", then)
                pg.mouse.up(); pg.wait_for_timeout(50); return pg.evaluate("window.__n")
            self.assertEqual(press("a", None), {"a": 1}); self.assertEqual(press("a", "a"), {"a": 1}); self.assertEqual(press("a", "pay"), {})
            b.close()

    def test_getting_in_runs_in_the_blueprint_order(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]")
            seen = [pg.get_attribute("[data-gi]", "data-gi")]
            sign_in_business(pg); seen.append(pg.get_attribute("[data-gi]", "data-gi"))
            pg.click('[data-act="business:0"]'); pg.wait_for_selector('[data-act="start"]'); seen.append(pg.get_attribute("[data-gi]", "data-gi"))
            pg.click('[data-act="start"]'); seen.append(pg.get_attribute("[data-gi]", "data-gi"))
            pg.click('[data-act="localeok"]'); seen.append(pg.get_attribute("[data-gi]", "data-gi"))
            for step in [x["id"] for x in REG["setup_steps"]]:
                if step == "first_products":
                    pg.click('[data-act="firstway:scan"]')
                pg.click(f'[data-act="donestep:{step}"]')
            seen.append(pg.get_attribute('[data-act="firstsale"]', "data-gi"))
            pg.click('[data-act="firstsale"]')
            self.assertEqual(seen, REG["getting_in"])
            self.assertEqual(pg.get_attribute(".screen", "data-screen"), "sell")
            self.assertEqual(errors, [])
            b.close()

    def test_tabs_follow_the_business_type_and_a_tablet_uses_a_side_rail(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]")
            pg.evaluate("__go('home')")
            for kind, tabs in REG["tabs"].items():
                pg.select_option("#cType", kind)
                self.assertEqual(pg.eval_on_selector_all(".tabbar [data-act]", "els => els.map(e => e.dataset.act.slice(4))"), tabs, kind)
                for tab in tabs:
                    pg.click(f'[data-act="tab:{tab}"]')
                    self.assertTrue(pg.locator(".top").count(), f"{kind}/{tab} has the top bar")
            pg.select_option("#cSize", "tablet")
            self.assertEqual(pg.locator(".rail").count(), 1)
            pg.select_option("#cSize", "web")
            pg.select_option("#cType", "shop"); pg.evaluate("__go('business')")
            self.assertEqual(pg.locator('[data-item="web_view"]').count(), 1)
            b.close()

    def test_top_bar_holds_the_five_parts(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]")
            pg.evaluate("__go('home')")
            top = pg.locator(".top")
            self.assertEqual(top.locator('[data-brand-place="app-top-bar"]').count(), 1)
            self.assertEqual(top.locator("h1").count(), 1)
            self.assertEqual(top.locator(".netchip").count(), 1)
            self.assertEqual(top.locator('[data-act="view:notifications"]').count(), 1)
            self.assertEqual(top.locator('[data-act="view:account"]').count(), 1)
            b.close()

    def test_chat_masks_shows_states_signs_and_streams_lynkassist(self):
        """CHAT UPDATE (section 4 step C2): the shared chat part in the Business app."""
        errors = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]")
            pg.evaluate("__go('thread')")
            self.assertEqual(pg.locator("#display .ch-compose label[for=chIn]").count(), 1, "the composer keeps its visible label")
            pg.fill("#chIn", "card 4111 1111 1111 1111 please")
            pg.click('#display [data-act="ch:send"]')
            self.assertEqual(pg.locator('#display .ch-warn[data-level="warning"]').count(), 1, "warned before a card number is sent")
            pg.click('#display [data-act="ch:sendmasked"]')
            last = pg.locator("#display .ch-msg.out .ch-text").last.text_content()
            self.assertIn("•••• 1111", last); self.assertNotIn("4111 1111", last)
            pg.wait_for_selector("#display .ch-msg.out:last-child .st-accepted, #display .ch-msg.out .st-accepted", timeout=4000)
            sign = pg.wait_for_selector('#display .ch-sign[data-sign="typing"]', timeout=4000)
            self.assertEqual(sign.get_attribute("data-motion"), "none", "still words when motion is reduced")
            self.assertTrue(sign.text_content().strip())
            pg.wait_for_selector("#display .ch-msg.out .st-confirmed", timeout=5000)
            pg.locator('#display [data-act^="ch:details:"]').last.click()
            self.assertEqual(pg.locator('#display .ch-details[role="dialog"]').count(), 1)
            pg.evaluate("__go('chats')")
            pg.click('#display [data-item="support_pinned"] button')
            self.assertEqual(pg.locator('#display [data-act="ch:person"]').count(), 1, "a person is one tap away")
            pg.click('#display [data-act^="ch:choice:"][data-act$=":ch_c_payment"]')
            pg.wait_for_selector('#display [data-act^="ch:stop:"]', timeout=4000)
            self.assertIn("LynkAssist", pg.locator('#display .ch-who[data-who="assistant"]').last.text_content())
            self.assertEqual(pg.locator('#display .ch-head[data-who="assistant"] .ch-pic[data-place="header"]').count(), 1, "LynkAssist's picture heads the chat while it answers")
            pg.locator('#display [data-act^="ch:stop:"]').click(timeout=4000)   # found again at the click: the answer redraws as it is written
            pg.wait_for_selector('#display [data-act^="ch:stop:"]', state="detached", timeout=3000)
            self.assertEqual(pg.locator('#display .ch-msg.assist .ch-note').count() >= 1, True, "a stopped answer says so and keeps what was written")
            pg.click('#display [data-act="ch:person"]')
            pg.wait_for_selector('#display .ch-sign[data-sign="finding_helper"]', timeout=3000)
            pg.wait_for_selector('#display .ch-sign[data-sign="finding_helper"]', state="detached", timeout=5000)
            # CHAT IDENTITY 119: the join is a line that stays, the agent is named on the message, and the header says who is on now
            self.assertIn("Amina", pg.locator('#display .ch-line[data-line="joined"]').last.text_content())
            self.assertEqual(pg.locator('#display .ch-who[data-who="support"]').last.text_content().strip(), "Amina · LynkSupport")
            self.assertIn("Amina", pg.locator('#display .ch-head[data-who="support"] .ch-head-sub').text_content())
            self.assertEqual(pg.locator('#display .ch-row .ch-pic[data-who="support"][data-place="message"]').count(), 1, "the LynkSupport emblem sits beside the agent's message, never a photo")
            b.close()
        self.assertEqual(errors, [])

    def test_lynkassist_says_how_sure_previews_needs_a_second_person_and_never_keeps_a_secret(self):
        """ASSIST UPDATE (section 4 step C3b): LynkAssist's trust part in the Business app."""
        errors = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]")
            pg.evaluate("__go('home')")
            pg.click('#display [data-item="ask_about"] button')
            card = pg.locator("#display .at-answer")
            self.assertEqual(card.count(), 1, "Ask about this opens LynkAssist's answer")
            self.assertTrue(card.locator(".at-sure > span:not(.ic)").text_content().strip(), "how sure is said in words, never colour alone")
            self.assertEqual(card.locator(".at-working, .at-note").count() >= 1, True, "the working (or why it is not shown) is there")
            pg.click('#display [data-act="la:close"]')
            self.assertEqual(pg.locator("#display .at-answer").count(), 0)
            pg.evaluate("__go('assistant')")
            pg.click('#display [data-act="la:try:price"]')
            self.assertEqual(pg.locator('#display [data-item="assist_preview"] .at-table').count(), 1, "before and after are shown first")
            pg.fill("#laPrice", "0"); pg.dispatch_event("#laPrice", "change")
            self.assertEqual(pg.locator("#display .at-warn").count(), 1, "a price below cost gets one warning line")
            pg.click('#display .at-warn [data-act^="la:fix:"]')
            self.assertEqual(pg.locator("#display .at-warn").count(), 0, "Fix puts the price back above cost")
            pg.click('#display [data-act="la:confirm"]')
            self.assertEqual(pg.locator('#display [data-item="assist_preview"]').count(), 0)
            pg.fill("#atApprover", "0"); pg.dispatch_event("#atApprover", "change")
            pg.click('#display [data-act="la:try:round"]')
            self.assertEqual(pg.locator('#display [data-act="la:askapprover"]').count(), 1, "a big change needs a second person")
            pg.click('#display [data-act="la:askapprover"]')
            self.assertEqual(pg.locator('#display [data-act^="m3req:approve:"]').count(), 0, "the person asking never confirms their own request")
            pg.select_option("#cRole", "manager")
            self.assertEqual(pg.locator('#display [data-act^="m3req:approve:"]').count(), 1, "another manager or the owner confirms it")
            pg.select_option("#cRole", "owner")
            tick(pg, '#display [data-in="la:pause"]')
            pg.click('#display [data-act="la:try:price"]')
            self.assertEqual(pg.locator("#display .at-stopped").count(), 1, "Pause LynkAssist actions stops every action")
            pg.click('#display [data-item="assist_preview"] [data-act="la:deny"]')
            pg.uncheck('#display [data-in="la:pause"]')
            pg.fill("#atRemember", "card 4111 1111 1111 1111")
            pg.click('#display [data-act="la:remember"]')
            self.assertEqual(pg.locator('#display [data-item="memory"] [data-act^="la:forget:"]').count(), 0, "memory never keeps a card number")
            pg.fill("#atRemember", "Our supplier delivers on Tuesdays")
            pg.click('#display [data-act="la:remember"]')
            self.assertEqual(pg.locator('#display [data-item="memory"] [data-act^="la:forget:"]').count(), 1)
            pg.click('#display [data-item="memory"] [data-act^="la:forget:"]')
            self.assertEqual(pg.locator('#display [data-item="memory"] [data-act^="la:forget:"]').count(), 0, "Forget removes it at once")
            b.close()
        self.assertEqual(errors, [])

    def test_agent_point_never_hands_over_cash_before_the_partner_confirms(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
            pg.goto("file://" + PHONE); pg.wait_for_selector("html[data-ready]")
            pg.select_option("#cType", "agent_point"); pg.select_option("#cOutcome", "silent"); pg.evaluate("__go('home')")
            pg.click('[data-act="tab:services"]'); pg.click('[data-act="svc:cash_withdrawal"]')
            fill_phone(pg, "#anumIn"); pg.fill("#aamtIn", "500"); pg.click('[data-act="agentsend"]')
            pg.wait_for_timeout(800)
            self.assertTrue(pg.is_disabled('[data-act="handcash"]'))
            self.assertEqual(pg.locator('[data-item="one_receipt"]').count(), 1)
            b.close()


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class SignUpKeepsWhatIsTyped(unittest.TestCase):
    """Owner report 2026-11-26: on the last digit of the sign-up phone number the box emptied and Next never switched on. On the
    Business app and the account site the number stays as typed, Next switches on and leads to the phone code."""
    PAGES = {"merchant-phone": '[data-act="wy:go:signup"] >> visible=true', "account-site": '[data-state="signup"]'}

    def test_phone_number_stays_and_next_switches_on(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            for name, opener in self.PAGES.items():
                with self.subTest(page=name):
                    pg = b.new_page(viewport={"width": 1200, "height": 1000})
                    pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{name}.html")); pg.wait_for_selector("html[data-ready]")
                    pg.click(opener); pg.wait_for_timeout(200)
                    pg.click('[data-act="wy:su:start:email"] >> visible=true'); pg.wait_for_timeout(200)   # OUTSIDE SIGN-IN 101: the start choice comes first
                    for _ in range(12):
                        if pg.locator("#wyPhone").count():
                            break
                        if pg.locator("#wyEmail").count():
                            pg.locator("#wyEmail").click(); pg.keyboard.type("grace@example.com")
                        if pg.locator("#wyEmailCode").count():
                            pg.locator("#wyEmailCode").click(); pg.keyboard.type("123456")
                        if pg.locator("#wyLegal").count():
                            pg.fill("#wyLegal", "Grace Kamga")
                        if pg.locator("#wyUser").count():
                            pg.locator("#wyUser").click(); pg.keyboard.type("grace.k2")
                        if pg.locator('[data-in="wy:birth_y"]').count():
                            pass_age(pg); pg.wait_for_timeout(200); continue
                        pg.locator('[data-act^="wy:su:next"] >> visible=true').first.click(timeout=3000); pg.wait_for_timeout(200)
                    phone = pg.locator("#wyPhone")
                    digits = "".join(c for c in (phone.get_attribute("placeholder") or "") if c.isdigit())
                    phone.click(); pg.keyboard.type(digits, delay=20); pg.wait_for_timeout(300)
                    self.assertEqual("".join(c for c in pg.locator("#wyPhone").input_value() if c.isdigit()), digits, "the number stays as typed")
                    nxt = pg.locator('[data-needs-phone="wyPhone"]')
                    self.assertTrue(nxt.is_enabled(), "Next switches on once the number is complete")
                    nxt.click(); pg.wait_for_timeout(300)
                    self.assertTrue(pg.locator("#wyPhoneCode").count(), "Next leads to the code sent to the phone")
                    pg.close()
            b.close()
