"""Translations never break a screen (owner decision 2026-11-06): every emulator screen keeps its size and nothing spills
over, in every language of design/fonts/scripts.v1.json (real machine translations from the language packs), a long-text
test (about 40% longer, accented) and a right-to-left test, at desktop and phone size.
Needs Playwright with Chromium (installed in CI's layout job); skipped where it is missing."""
import json

from tests.staff_pin import sign_in
import re, os, unittest
from services import translation
from tests.phone_sample import choose_and_type_who, fill_phone, pass_age, sign_in_business, seller_desk, cart_desk, public_page

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALL_LANGS = list(translation.languages()) + ["xx", "xx-rtl"]
# CI splits this check into parts that run at the same time (LAYOUT_SHARD="k/n", k from 1): each part takes every n-th
# language, plus English in every part as the size reference; the checks that do not loop over languages run in part 1.
# Every language is still checked once in every run. Without the variable, everything runs here, as before.
_K, _N = (int(x) for x in os.environ.get("LAYOUT_SHARD", "1/1").split("/"))
LANGS = [l for i, l in enumerate(ALL_LANGS) if i % _N == _K - 1 or l == "en"]
# The device screens are compared with no English reference, so each language, English too, is walked by one part only, and each device's
# dark theme by one part (v0.404.1): before, all 20 parts repeated both, which was about half of their time.
DEVICE_LANGS = [l for i, l in enumerate(ALL_LANGS) if i % _N == _K - 1]
FIRST_PART = _K == 1
FILE = os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-pos-terminal.html")
PAGE = "file://" + FILE
PHONE = os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-merchant-phone.html")
BROWSER = os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-browser-frame.html")
ACCOUNT = os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-account-site.html")
try:
    from playwright.sync_api import sync_playwright
except ImportError:          # pragma: no cover
    sync_playwright = None

# Elements inside the screen whose content is wider than their box, ignoring boxes that scroll on purpose or end in "...".
OVERFLOW = """() => {
  const d = document.querySelector('#display'), bad = [];
  for (const el of d.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (el.closest('svg') || el.closest('.sr') || cs.display === 'none') continue;   // .sr = text only for screen readers, hidden on purpose
    const scrolls = /(auto|scroll)/.test(cs.overflowX) || cs.textOverflow === 'ellipsis';
    if (!scrolls && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) bad.push((el.className || el.tagName) + ': ' + (el.textContent || '').trim().slice(0, 40));
    const r = el.getBoundingClientRect(), b = d.getBoundingClientRect();
    // .tabs, LynkAcc's wide registers (.acl-scroll) and a chat's action row (.tactions, v0.286.0) scroll sideways inside their own box, which is itself checked here
    if (r.width && (r.left < b.left - 1 || r.right > b.right + 1) && !el.closest('.tabs') && !(el.parentElement && el.parentElement.closest('.acl-scroll')) && !(el.parentElement && el.parentElement.closest('.tactions'))) bad.push('outside screen: ' + (el.className || el.tagName));
  }
  return [...new Set(bad)];
}"""
A11Y = open(os.path.join(ROOT, "tools", "a11y", "check.js"), encoding="utf-8").read()   # the automatic accessibility check (build section 1)
A11Y_LANGS = ("en", "xx-rtl")                                                        # contrast and names are the same in every language; direction matters


def problems(pg, lang):
    """Layout problems on the current screen, plus accessibility problems in the languages the a11y check runs for."""
    out = list(pg.evaluate(OVERFLOW))
    if lang in A11Y_LANGS:
        out += [f"a11y: {x}" for x in pg.evaluate(A11Y)]
    return out


# Chromium applies a changed `zoom` custom property on the next frame, so the measurement waits for one (people only ever see the settled frame).
SETTLE = "() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))"
SIZE = "() => { const r = document.querySelector('#device').getBoundingClientRect(), s = document.querySelector('#display').getBoundingClientRect(); return [Math.round(r.width / (window.devicePixelRatio || 1)), Math.round(s.width), Math.round(s.height)]; }"


VIEW_OF = {"computer": "computer.pointer", "tablet": "tablet.touch", "phone": "phone.touch"}   # browser-frame test views (DEVICE 48.17)
SHELL_PANELS = ("first", "search", "help", "explain", "learn", "article", "account", "sync")


def shell_parts(pg, check):
    """The 41 B shell parts on a device (ts/src/deviceshell.ts): the first-run language card and each panel, checked like any
    screen, then closed so the walk goes on."""
    if not pg.evaluate("!!window.__dsh"):
        return
    for panel in SHELL_PANELS:
        pg.evaluate("(p) => window.__dsh.show(p)", panel)
        check(f"shell {panel}")
    pg.evaluate("window.__dsh.settle(); window.__settle && window.__settle()")


def measure(pg):
    """The settled size: fitting the window to the page can take a few frames, so read until two frames agree."""
    last = None
    for _ in range(30):
        pg.evaluate(SETTLE)
        now = tuple(pg.evaluate(SIZE))
        if now == last:
            return now
        last = now
    return last



def step_ok(pg):
    """The step-up card (PASSWORD UPDATE 107): any one of password, passkey and 2FA is enough; here the passkey."""
    pg.click('[data-act="wy:su2:opt:passkey"]'); pg.click('[data-act="wy:su2:go"]')

class DarkPass:
    """The accessibility check again with the dark theme on: contrast differs by theme."""
    def dark_pass(self, b, url):
        pg = b.new_page(viewport={"width": 1500, "height": 1100}, reduced_motion="reduce")
        pg.goto(url); pg.check("#cDark"); pg.evaluate("document.activeElement.blur()")
        self.assertEqual(self.walk(pg, "en"), {}, "dark theme")
        pg.close()


@unittest.skipUnless(sync_playwright and os.path.isfile(FILE), "Playwright with Chromium is needed")
class TranslationLayout(DarkPass, unittest.TestCase):
    def walk(self, pg, lang="en"):
        """Every screen of a sale and the menu. Returns {screen: problems}."""
        found = {}
        def check(name):
            p = problems(pg, lang)
            if p:
                found[name] = p
        shell_parts(pg, check)
        for k in "1234":
            pg.keyboard.press(k)
        check("home, 12 tiles")
        pg.click('[data-act="tile:sell"]'); check("sell")
        pg.locator(".tile").nth(5).click(); pg.locator(".tile").nth(3).click()
        pg.click('[data-act="go:cart"]'); check("basket")
        pg.click('[data-act="go:pay"]'); check("payment")
        pg.click('[data-act="method:cash"]'); pg.locator(".quick button").nth(1).click(); check("cash")
        pg.keyboard.press("Escape"); pg.click('[data-act="method:mobile_money"]')
        for k in "0788123456":
            pg.keyboard.press(k)
        check("mobile money")
        pg.keyboard.press("Escape"); pg.click('[data-act="method:card"]'); check("card")
        pg.keyboard.press("Escape"); pg.click('[data-act="method:cash"]'); pg.locator(".quick button").nth(0).click()
        pg.click('.foot [data-act="enter"]'); pg.wait_for_timeout(50); check("sale complete")
        pg.click('.foot [data-act="enter"]'); pg.click('.keypad [data-act="menu"]'); check("home after a sale")
        pg.click('[data-act="tile:reports"]'); check("sales")
        pg.keyboard.press("Escape"); pg.click('[data-act="tile:settings"]'); check("settings")
        pg.click('[data-act="go:count"]')
        for k in "5000":
            pg.keyboard.press(k)
        check("cash count")
        pg.click('.keypad [data-act="menu"]'); pg.click('[data-act="tile:agent"]'); check("agent services")
        pg.click('[data-act="svc:cash_withdrawal"]')
        for k in "0788999111":
            pg.keyboard.press(k)
        check("agent number"); pg.keyboard.press("Enter")
        for k in "20000":
            pg.keyboard.press(k)
        check("agent amount"); pg.keyboard.press("Enter"); check("agent confirm")
        pg.keyboard.press("Enter"); check("agent sent"); pg.wait_for_selector('.foot [data-act="enter"]:not([disabled])'); check("agent confirmed")
        pg.click('.keypad [data-act="menu"]'); pg.click('[data-act="tile:collect"]'); check("collection point")
        pg.click('[data-act="svc:voucher"]')
        for k in "48213":
            pg.keyboard.press(k)
        check("voucher code")
        pg.click('.keypad [data-act="menu"]'); pg.click('[data-act="tile:partner_finance"]'); check("partner finance")
        pg.click('.keypad [data-act="menu"]'); pg.click('[data-act="tile:customers_credit"]')
        for k in "2000":
            pg.keyboard.press(k)
        check("credit book")
        pg.click('.keypad [data-act="menu"]'); pg.click('[data-act="tile:settings"]'); pg.click('[data-act="lowlit"]'); pg.click('.keypad [data-act="menu"]'); check("low-literacy home")
        pg.click('[data-act="tile:bills"]'); check("bills")
        pg.click('.keypad [data-act="menu"]'); pg.click("#cReal")
        pg.click('[data-act="tile:sell"]'); pg.locator(".tile").nth(1).click(); pg.click('[data-act="go:cart"]'); pg.click('[data-act="go:pay"]'); pg.click('[data-act="method:card"]'); check("coming soon")
        return found

    def test_no_screen_breaks_in_any_language_or_size(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            sizes = {}
            for width in (1280, 390):
                for lang in LANGS:
                    pg = b.new_page(viewport={"width": width, "height": 1000}, reduced_motion="reduce")
                    pg.goto(PAGE)
                    pg.select_option("#cLang", lang)
                    sizes[(width, lang)] = measure(pg)
                    self.assertEqual(self.walk(pg, lang), {}, f"{lang} at {width}px")
                    want = "rtl" if lang == "xx-rtl" else "ltr" if lang == "xx" else translation._dir(lang)
                    self.assertEqual(pg.get_attribute("#display", "dir"), want, lang)
                    self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), width, f"{lang} at {width}px scrolls sideways")
                    pg.close()
            self.dark_pass(b, PAGE)
            b.close()
        for width in (1280, 390):   # the device and its screen keep exactly the same size in every language
            self.assertEqual(len({sizes[(width, l)] for l in LANGS}), 1, f"size changed at {width}px: {sizes}")


# The office pages of ts/src/officepages.ts OFFICE_PAGES (LynkAcc, LynkInv, LynkCRM, LynkStat), opened by id on the phone.
OFFICE_PAGE_IDS = re.findall(r'\{ id: "([a-z_]+)", slot:', open(os.path.join(ROOT, "ts", "src", "officepages.ts"), encoding="utf-8").read().split("export type WorkService")[0])
WORK_PAGE_IDS = re.findall(r'\{ id: "([a-z_]+)", slot:', open(os.path.join(ROOT, "ts", "src", "officepages.ts"), encoding="utf-8").read().split("export type WorkService")[1])   # build section 4B

@unittest.skipUnless(sync_playwright and os.path.isfile(PHONE), "Playwright with Chromium is needed")
class PhoneLayout(DarkPass, unittest.TestCase):
    """The Business app on a phone (blueprint 41 E): getting in, then every screen of catalog/business-app.v1.json for every
    business type, the tablet side rail and the computer web view, in every language: the size never changes and nothing spills over."""
    SCREENS = [s["id"] for s in json.load(open(os.path.join(ROOT, "catalog", "business-app.v1.json"), encoding="utf-8"))["screens"]]

    def walk(self, pg, lang="en"):
        found = {}
        def check(name):
            p = problems(pg, lang)
            if p:
                found[name] = p
        check("sign in")
        sign_in_business(pg, check=check); check("choose business")
        pg.click('[data-act="business:0"]'); pg.wait_for_selector('[data-act="start"]'); check("registered")
        pg.click('[data-act="start"]'); check("language and region card")
        pg.click('[data-act="localeok"]'); check("setup, who it is for")
        pg.click('[data-act="entity:organisation"]'); check("setup, an organisation and its kinds")
        pg.click('[data-act="entity:company"]'); pg.click('[data-act="donestep:who_for"]'); check("setup")
        pg.click('[data-act="donestep:business_name_type"]'); pg.click('[data-act="donestep:currency"]'); check("setup, first products")
        pg.click('[data-act="skipstep:first_products"]'); pg.click('[data-act="skipstep:invite_staff"]'); check("setup, shop QR")
        pg.click('[data-act="skipstep:print_shop_qr"]'); pg.click('[data-act="firstsale"]')
        for sid in self.SCREENS:
            pg.evaluate(f"__go('{sid}')"); check(sid)
        if pg.viewport_size["width"] < 600:   # section 4 row 66.10: every office page inside its Business app hub, at phone size
            for sid in OFFICE_PAGE_IDS:
                pg.evaluate(f"__go('{sid}')"); check(f"office {sid}")
            for sid in WORK_PAGE_IDS:
                pg.evaluate(f"__go('{sid}')"); check(f"work {sid}")
        seller_desk(pg, check)
        cart_desk(pg, check)
        public_page(pg, check)
        pg.evaluate("__go('pay')"); pg.click('[data-act="way:mobile_money"]'); fill_phone(pg, "#momoIn"); check("mobile money")
        pg.click('.top [data-act="view:pay"]'); pg.click('[data-act="view:split"]'); check("split payment")
        pg.click('.top [data-act="view:pay"]'); pg.click('[data-act="way:credit"]'); check("credit")
        pg.click(".netchip"); check("sync sheet"); pg.click('.sheet [data-act="closesheet"]')
        for panel in ("search", "help"):   # the 41 B parts inside the Business app: Find or do anything, and help (?)
            pg.evaluate("(p) => window.__dsh.show(p)", panel); check(f"shell {panel}")
        pg.evaluate("window.__dsh.settle(); __go('home')")
        for kind in ("no_till", "agent_point", "restaurant"):
            pg.select_option("#cType", kind)
            for tab in ("home",) + {"no_till": ("invoices", "customers"), "agent_point": ("services", "float"), "restaurant": ("tables", "kitchen")}[kind]:
                pg.click(f'[data-act="tab:{tab}"]'); check(f"{kind} {tab}")
            if kind == "agent_point":
                pg.click('[data-act="tab:services"]'); pg.click('[data-act="svc:cash_withdrawal"]'); check("agent service")
                pg.click('.top [data-act="tab:services"]'); pg.click('[data-act="tab:home"]'); pg.click('[data-act="view:cashcheck"]'); check("cash check")
            if kind == "restaurant":
                pg.click('[data-act="tab:tables"]'); pg.click('[data-act="tb:new"]'); check("new table"); pg.click('[data-act="tb:open"]'); check("table open")
        pg.select_option("#cType", "shop")
        for size in ("tablet", "web"):
            pg.select_option("#cSize", size)
            for sid in ("home", "sell", "stock", "business", "settings"):
                pg.evaluate(f"__go('{sid}')"); check(f"{size} {sid}")
        pg.select_option("#cSize", "phone")
        pg.select_option("#cRole", "cashier"); pg.evaluate("__go('home')"); check("cashier home")
        pg.check("#cReal"); pg.evaluate("__go('pay')"); check("payment, providers not signed"); pg.click('[data-act="way:mobile_money"]'); check("coming soon")
        return found

    def test_no_phone_screen_breaks_in_any_language_or_size(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            sizes = {}
            for width in (1280, 390):
                for lang in LANGS:
                    pg = b.new_page(viewport={"width": width, "height": 1000}, reduced_motion="reduce")
                    pg.goto("file://" + PHONE)
                    pg.select_option("#cLang", lang)
                    sizes[(width, lang)] = measure(pg)
                    self.assertEqual(self.walk(pg, lang), {}, f"{lang} at {width}px")
                    want = "rtl" if lang == "xx-rtl" else "ltr" if lang == "xx" else translation._dir(lang)
                    self.assertEqual(pg.get_attribute("#display", "dir"), want, lang)
                    self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), width, f"{lang} at {width}px scrolls sideways")
                    pg.close()
            self.dark_pass(b, "file://" + PHONE)
            b.close()
        for width in (1280, 390):
            self.assertEqual(len({sizes[(width, l)] for l in LANGS}), 1, f"size changed at {width}px: {sizes}")


@unittest.skipUnless(sync_playwright and os.path.isfile(BROWSER), "Playwright with Chromium is needed")
class ShellLayout(DarkPass, unittest.TestCase):
    """The shared shell in a browser (build section 1): every part and every state, at computer, tablet and phone size, in every
    language, keeps the window size and nothing spills over. The browser window itself never scrolls sideways."""
    STATES = ["home", "payment", "state:loading", "state:empty", "state:offline", "state:error", "state:not_found", "state:no_results",
              "state:permission", "state:maintenance", "state:sync_pending", "state:coming_soon", "state:success"]

    def walk(self, pg, lang="en"):
        found = {}
        def check(name):
            p = problems(pg, lang)
            if p:
                found[name] = p
        for st in self.STATES:
            pg.click(f'#stateButtons button[data-state="{st}"]'); check(st)
        pg.click('#stateButtons button[data-state="home"]')
        for ov in ("launcher", "account", "globe", "search", "help", "bell", "sync"):
            if pg.locator(f'[data-act="shell:{ov}"]').count() == 0:      # on a phone the globe and help live in the account menu
                pg.click('[data-act="shell:account"]')
            pg.locator(f'[data-act="shell:{ov}"]').first.click(); check(ov)
            if ov == "search":
                pg.fill("#cmdIn", "new"); check("search results")
            pg.keyboard.press("Escape")
        pg.click('[data-act="archive"]'); check("undo toast")
        pg.click('[data-act="chart:week:table"]'); check("chart table")
        pg.fill("#usernameIn", "adm1n"); check("username held"); pg.fill("#usernameIn", "mamas.kitchen"); check("username taken")
        pg.click('[data-act="chat:lang:original"]'); check("chat original")
        return found

    def test_shell_breaks_nowhere_at_any_size_or_language(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            sizes = {}
            for size in ("computer", "tablet", "phone"):
                for lang in LANGS:
                    pg = b.new_page(viewport={"width": 1500, "height": 1100}, reduced_motion="reduce")
                    pg.goto("file://" + BROWSER)
                    pg.select_option("#cView", VIEW_OF[size]); pg.select_option("#cLang", lang)
                    sizes[(size, lang)] = measure(pg)
                    self.assertEqual(self.walk(pg, lang), {}, f"{lang} on {size}")
                    want = "rtl" if lang == "xx-rtl" else "ltr" if lang == "xx" else translation._dir(lang)
                    self.assertEqual(pg.get_attribute("#display", "dir"), want, lang)
                    pg.close()
            self.dark_pass(b, "file://" + BROWSER)
            # the page that holds the window never scrolls sideways at a narrow viewport either
            pg = b.new_page(viewport={"width": 390, "height": 900}); pg.goto("file://" + BROWSER)
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390)
            b.close()
        for size in ("computer", "tablet", "phone"):
            self.assertEqual(len({sizes[(size, l)] for l in LANGS}), 1, f"size changed on {size}: {sizes}")


@unittest.skipUnless(sync_playwright and os.path.isfile(ACCOUNT), "Playwright with Chromium is needed")
class AccountLayout(DarkPass, unittest.TestCase):
    """LynkOmni Account (build section 2): sign-in, the ten sign-up steps, the Can't sign in? hub, every account page, the
    step-up sheet and the shell's overlays, at computer, tablet and phone size, in every language."""
    PAGES = ["overview", "profile", "security", "businesses", "orders", "transactions", "wallet", "billing", "memberships", "privacy", "notifications", "messages", "support", "assist", "payslips", "invoices", "buyers", "payments", "start", "me", "scan", "pay", "saved", "names", "ideas", "cards", "expenses", "essential", "bets", "device", "work", "documents", "learning", "shopping"]

    def walk(self, pg, lang="en"):
        found = {}
        def check(name):
            p = problems(pg, lang)
            if p:
                found[name] = p
        for st in ["signin"] + self.PAGES:
            pg.click(f'#stateButtons button[data-state="{st}"]'); check(st)
        # section 7 row 74.9: a person's Chats inbox (ts/src/personchats.ts on the shared chat part)
        pg.click('#stateButtons button[data-state="messages"]'); pg.click('[data-act="pc:open:copy"]'); check("chat first contact")
        pg.click('[data-act="pc:report"]'); check("chat report why"); pg.click('[data-act="pc:reason:pretending"]'); check("chat reported")
        pg.click('[data-act="pc:back"]'); check("chats with a blocked business")
        pg.click('[data-act="pc:open:kitchen"]'); pg.fill("#chIn", "4111 1111 1111 1111"); pg.click('[data-act="pc:send"]'); check("chat card number warning")
        pg.click('[data-act="pc:sendmasked"]'); pg.click('[data-act="pc:stop"]'); pg.click('[data-act="pc:mute:hour"]'); check("chat sent hidden")
        pg.click('.ch-more >> nth=0'); check("chat message details"); pg.click('[data-act="pc:closedetails"]')
        pg.click('[data-act="pc:back"]'); pg.click('[data-act="pc:open:support"]'); check("chat with LynkSupport")
        # LynkChat for people (ts/src/peopleview.ts): a friend, a stranger who asks, a group, the numbers, reporting and blocking
        pg.click('[data-act="pc:back"]'); pg.wait_for_selector('[data-act="pp:open:mum.w"]'); check("friends and family")
        pg.click('[data-act^="pp:yes:"] >> nth=0'); pg.wait_for_selector('[data-act="pp:all"]'); check("friend said yes")
        pg.click('[data-act="pp:all"]'); pg.click('[data-act="pp:open:aline.m"]'); pg.fill("#chIn", "See you there"); pg.click('[data-act="pp:send"]'); pg.wait_for_selector('[data-act^="pp:back:"] >> nth=1'); pg.wait_for_selector(".pp:not([aria-busy])"); check("friend sent")
        pg.click('[data-act="pp:do"]'); check("together form"); pg.fill("#pp-what", "Dinner"); pg.fill("#pp-amount", "45"); pg.click('[data-act="pp:make"]'); pg.wait_for_selector(".pp-card"); pg.wait_for_selector(".pp:not([aria-busy])"); check("together split")
        for kind in ("order", "plan"):
            pg.click('[data-act="pp:do"]'); pg.evaluate("(k) => { const e = document.getElementById('pp-kind'); e.value = k; e.dispatchEvent(new Event('input', { bubbles: true })); }", kind); pg.fill("#pp-what", "Lunch"); pg.click('[data-act="pp:make"]'); pg.wait_for_selector('[data-act^="pp:item:"]' if kind == "order" else '[data-act^="pp:book:"]'); pg.wait_for_selector(".pp:not([aria-busy])"); check(f"together {kind}")
        pg.click('[data-act="pp:safety"]'); pg.wait_for_selector(".pp-digits"); check("friend numbers"); pg.click('[data-act="pp:report"]'); check("friend report why")
        pg.click('[data-act="pp:send_report"]'); check("friend reported and blocked")
        pg.fill("#pp-to", "nobody.here"); pg.fill("#pp-first", "Hello"); pg.click('[data-act="pp:write"]'); pg.wait_for_selector(".pp .notice, .pp [role=alert]"); check("friend nobody")
        pg.fill("#pp-group", "Sunday lunch"); pg.click('[data-act="pp:group"]'); pg.wait_for_selector('[data-act="pp:leave"]'); check("friend group"); pg.click('[data-act="pp:all"]')
        # section 7: Saved posts (ts/src/savedposts.ts): save two, read a corrected and a moved copy, then the list offline
        pg.click('#stateButtons button[data-state="saved"]'); pg.click('[data-act^="sp:save:"] >> nth=0'); pg.click('[data-act^="sp:save:"] >> nth=0'); check("saved posts two")
        pg.click('[data-act^="sp:open:"] >> nth=0'); check("saved post corrected"); pg.click('[data-act="sp:back"]')
        pg.click('[data-act^="sp:open:"] >> nth=1'); check("saved post moved"); pg.click('[data-act="sp:back"]'); check("saved posts with notes")
        pg.click('[data-act^="sp:remove:"] >> nth=0'); pg.click('[data-act^="sp:remove:"] >> nth=0'); check("saved posts emptied")
        # section 7: My checks (LynkCheck 117.6, ts/src/mychecks.ts): agreeing, saying it is wrong, asking twice before deleting
        # section 7: what is kept and the privacy checkup (LynkID, ts/src/mydata.ts): looking, deleting one and all, the time, a step that comes back
        pg.click('#stateButtons button[data-state="privacy"]'); check("my data"); pg.click('[data-act="md:looked:sharing"]'); check("my data looked")
        pg.click('[data-act="md:open:memory"]'); check("my data lines"); pg.click('[data-act="md:drop:memory:1"]'); check("my data one deleted")
        pg.click('[data-act="md:all:memory"]'); check("my data asked again"); pg.click('[data-act="md:all:memory"]'); check("my data all deleted")
        pg.click('[data-act="md:looked:kept"]'); pg.evaluate("() => { const e = document.querySelector('#md_messages'); e.value = '30'; e.dispatchEvent(new Event('change', { bubbles: true })); }"); check("my data time")
        if pg.locator('[data-act="md:looked:kept"]').count() != 1: found["my data step"] = "a changed step did not come back"
        pg.locator('input[data-act="md:memory"]').click(); check("my data memory off")
        if pg.locator('input[data-act="md:memory"]').is_checked(): found["my data tick"] = "a tick made by hand does not count"
        pg.click('#stateButtons button[data-state="votes"]'); check("my votes"); pg.click('[data-act="mv:drop:v2"]'); check("my votes delete"); pg.click('[data-act="mv:drop:v2"]'); check("my votes deleted"); pg.click('[data-act="mv:vote:v1"]'); check("my votes open"); [x.click() for x in pg.locator(".md details summary").all()]; check("my votes questions")
        pg.click('#stateButtons button[data-state="messages"]'); [pg.click('[data-act="pc:back"]') for _ in range(pg.locator('[data-act="pc:back"]').count())]; pg.click('[data-act="pc:open:coop"]'); check("chat vote card")
        pg.click('#stateButtons button[data-state="checks"]'); check("my checks")
        pg.click('[data-act="mc:told:"]'); check("my checks nobody chosen"); pg.click('[data-act="mc:tell:u1"]'); pg.click('[data-act="mc:told:"]'); check("my checks told")
        if pg.locator(".mc-up").count(): found["my checks tick"] = "a tick made by hand does not count"
        pg.fill("#ynCode", "nope"); pg.click('[data-act="mc:ynlook:"]'); check("yes or no: wrong code"); pg.fill("#ynCode", "adut 2345 6789"); pg.click('[data-act="mc:ynlook:"]'); check("yes or no: the question"); pg.click('[data-act="mc:ynyes:"]'); check("yes or no: said yes")
        pg.click('[data-act="mc:ynlook2:"]'); check("yes or no: no check for this"); pg.click('[data-act="mc:ynno:"]')
        pg.click('[data-act="mc:write:c2"]'); check("my checks say it is wrong"); pg.click('[data-act="mc:wrong:c2"]'); check("my checks nothing typed")
        pg.fill("#mcw-c2", "This is my own paper"); pg.click('[data-act="mc:wrong:c2"]'); check("my checks sent"); pg.click('[data-act="mc:delete:c3"]'); check("my checks delete asked"); pg.click('[data-act="mc:delete:c3"]'); check("my checks kept by law")
        pg.click('[data-act="mc:yes:c1"]'); check("my checks agreed")
        # section 4C points 3 and 5: the shared sign-up, sign-in and Can't sign in? part (ts/src/waysview.ts)
        # OUTSIDE SIGN-IN UPDATE 101: the start choice, the provider's page (sample), Check your details
        pg.click('#stateButtons button[data-state="signup"]'); check("signup start")
        pg.click('[data-act="wy:su:out:google"]'); check("signup at provider")
        pg.click('[data-act="wy:out:pick:1"]'); pg.click('[data-act="wy:su:next:country"]'); pg.fill("#wyUser", "jean.h2"); pg.click('[data-act="wy:su:next:username"]')
        pass_age(pg); check("signup check details")
        pg.click('#stateButtons button[data-state="signup"]'); pg.click('[data-act="wy:su:start:email"]'); check("signup country")
        pg.click('[data-act="wy:su:next:country"]'); check("signup username")
        pg.fill("#wyUser", "..bad"); check("signup username error"); pg.fill("#wyUser", "grace.k"); pg.click('[data-act="wy:su:next:username"]')
        check("signup age"); pass_age(pg); check("signup legal name")
        pg.fill("#wyLegal", "R2D2"); pg.click('[data-act="wy:su:next:legal_name"]'); check("signup legal name error")
        pg.fill("#wyLegal", "Grace Uwase"); pg.click('[data-act="wy:su:next:legal_name"]'); check("signup display name")
        pg.fill("#wyDisplay", "Grace 0788 123 456"); pg.click('[data-act="wy:su:next:display_name"]'); check("signup display name error")
        pg.fill("#wyDisplay", "Grace"); pg.click('[data-act="wy:su:next:display_name"]'); check("signup email")
        for stp in ("email", "email_code", "phone", "phone_code"):
            pg.evaluate("s => document.querySelector(`[data-act=\"wy:su:next:${s}\"]`).removeAttribute('disabled')", stp)
            pg.click(f'[data-act="wy:su:next:{stp}"]'); check(f"signup after {stp}")
        # PASSWORD UPDATE 107: the password step with its meter and every problem shown, then the optional passkey
        pg.fill("#wyPwsu", "password123"); check("signup password typing"); pg.click('[data-act="wy:su:next:password"]'); check("signup password errors")
        pg.fill("#wyPwsu", "copper kettle on a windy hill"); pg.fill("#wyPwsu2", "copper kettle on a windy hill"); pg.click('[data-eye="wyPwsu"]'); check("signup password shown")
        pg.click('[data-act="wy:su:next:password"]'); check("signup passkey optional")
        pg.click('[data-act="wy:su:next:passkey"]'); check("signup recovery codes")
        pg.click('[data-act="wy:su:next:recovery"]'); check("signup done")
        pg.click('#stateButtons button[data-state="signin"]'); check("signin choices")
        pg.click('[data-act="wy:si:out:apple"]'); pg.click('[data-act="wy:out:pick:0"]'); check("signin outside not linked")
        pg.click('#stateButtons button[data-state="signin"]'); choose_and_type_who(pg); check("signin username"); pg.click('[data-act="wy:si:who"]'); check("signin ways")
        pg.click('[data-act="wy:si:way:qr_code"]'); check("signin qr")
        pg.click('[data-act="wy:si:way:password"]'); check("signin password")
        for _ in range(5):
            pg.fill("#wySiPw", "not it at all"); pg.click('[data-act="wy:si:pw"]')
        check("signin password wait")
        # the step-up card on the security page: password, passkey and 2FA always shown, any one is enough
        pg.click('#stateButtons button[data-state="security"]'); pg.click('[data-act="wy:pw:change"]'); check("security step-up")
        pg.click('[data-act="wy:su2:opt:two_factor"]'); check("security step-up 2FA not set up")
        pg.click('[data-act="wy:su2:opt:password"]'); pg.fill("#wyStepPw", "copper kettle on a windy hill"); pg.click('[data-act="wy:su2:go"]'); check("security new password")
        pg.click('[data-act="wy:pw:chno"]')
        for problem in ("lost_phone", "someone_else"):
            pg.click('#stateButtons button[data-state="recover"]'); check("recover problems")
            pg.click(f'[data-act="wy:rc:problem:{problem}"]'); check(f"recover {problem}")
        pg.click('[data-act="wy:rc:lock"]'); check("recover locked, ways")
        pg.click('[data-act="wy:rc:way:email_and_phone"]'); check("recover email and phone")
        pg.click('[data-act="wy:rc:start:email_and_phone"]'); check("recover waiting")
        pg.click('[data-act="wy:rc:cancel"]'); check("recover stopped")
        pg.click('#stateButtons button[data-state="security"]')
        for a in ("sec:out:apple", "sec:fix:recovery_contacts", "sec:codes", "sec:authsetup"):
            pg.click(f'[data-act="wy:{a}"]'); check(a)
        for answer, fix in (("partial", "check_spelling"), ("no_match", "id_document")):   # the phone owner check (section 4C point 4)
            pg.check('[data-in="wy:poconsent"]'); pg.click('[data-act="wy:po:check"]'); check("phone owner sent")
            pg.click(f'[data-act="wy:po:answer:{answer}"]'); check(f"phone owner {answer}"); pg.click(f'[data-act="wy:po:fix:{fix}"]')
        check("phone owner id document")
        pg.click('#stateButtons button[data-state="storefront"]'); check("my storefront"); pg.click('[data-act="idcheck:start"]'); check("identity sent")
        pg.click('#stateButtons button[data-state="support"]'); pg.click('[data-act="support:external"]'); check("seller support case")
        pg.click('#stateButtons button[data-state="security"]')
        pg.locator('[data-act^="passkey:remove:"]').first.click(); check("step-up sheet"); step_ok(pg); check("passkey removed")
        pg.click('#stateButtons button[data-state="start"]'); pg.click('[data-act="start:begin"]'); check("start steps")
        for st in ("profile", "registration", "tax_number"):
            pg.click(f'[data-act="start:step:{st}"]')
        pg.click('[data-act="start:submit"]'); check("start submitted"); pg.click('[data-act="start:poll"]'); check("start approved")
        pg.click('#stateButtons button[data-state="privacy"]'); pg.click('[data-act="td:part:orders"]'); pg.click('[data-act="td:make"]'); check("data asked, a fresh check first"); step_ok(pg); pg.wait_for_timeout(300); check("data taken"); pg.click('[data-act="td:connect"]'); check("storage asked"); pg.click('#stateButtons button[data-state="addresses"]'); pg.click('[data-act="ad:add"]'); pg.fill("#ad-text", "4111 1111 1111 1111"); pg.click('[data-act="ad:save"]'); check("address refused"); pg.click('#stateButtons button[data-state="privacy"]')
        pg.click('[data-act="stepup:close"]'); step_ok(pg); check("closing")
        # MASTER UPDATE section 2: Lock everything, the slow contact change, notification settings in use, LynkAssist's card and receipt, the cool-off
        pg.click('#stateButtons button[data-state="security"]'); pg.click('#display [data-act="lock:start"]'); step_ok(pg); check("everything locked")
        pg.click('#display [data-act="lock:undo"]'); step_ok(pg)
        pg.click('#stateButtons button[data-state="profile"]'); pg.click('[data-act="contact:start"]'); step_ok(pg); check("contact change waiting")
        pg.click('#stateButtons button[data-state="notifications"]'); pg.click('[data-act="nset:deputy"]'); pg.click('[data-act="nset:remind"]'); pg.click('[data-act="nc:test"]'); check("notification settings in use")
        pg.click('#stateButtons button[data-state="assist"]'); pg.click('[data-act="assistc:lock_everything"]'); check("assist card")
        pg.click('#display [data-act="assist:check"]'); step_ok(pg); pg.click('#display [data-act="assist:confirm"]'); check("assist receipt")
        pg.click('#stateButtons button[data-state="signin"]'); choose_and_type_who(pg); pg.click('[data-act="wy:si:who"]'); pg.click('[data-act="wy:si:way:email_code"]'); check("signin extra check"); pg.click('[data-act="wy:si:extra"]'); pg.click('#stateButtons button[data-state="security"]'); check("cool-off")
        pg.click('#stateButtons button[data-state="overview"]')
        for ov in ("launcher", "account", "globe", "search", "help", "bell", "sync"):
            if pg.locator(f'[data-act="shell:{ov}"]').count() == 0:
                pg.click('[data-act="shell:account"]')
            pg.locator(f'[data-act="shell:{ov}"]').first.click(); check(ov)
            if ov == "search":
                pg.fill("#cmdIn", "sec"); check("search results")
            pg.keyboard.press("Escape")
        if pg.locator('[data-act="nav:more"]').count():
            pg.click('[data-act="nav:more"]'); check("more pages"); pg.keyboard.press("Escape")
        return found

    def test_account_breaks_nowhere_at_any_size_or_language(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            sizes = {}
            for size in ("computer", "tablet", "phone"):
                for lang in LANGS:
                    pg = b.new_page(viewport={"width": 1500, "height": 1100}, reduced_motion="reduce")
                    pg.goto("file://" + ACCOUNT)
                    pg.select_option("#cSize", size); pg.select_option("#cLang", lang)
                    sizes[(size, lang)] = measure(pg)
                    self.assertEqual(self.walk(pg, lang), {}, f"{lang} on {size}")
                    want = "rtl" if lang == "xx-rtl" else "ltr" if lang == "xx" else translation._dir(lang)
                    self.assertEqual(pg.get_attribute("#display", "dir"), want, lang)
                    pg.close()
            self.dark_pass(b, "file://" + ACCOUNT)
            pg = b.new_page(viewport={"width": 390, "height": 900}); pg.goto("file://" + ACCOUNT)
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390)
            b.close()
        for size in ("computer", "tablet", "phone"):
            self.assertEqual(len({sizes[(size, l)] for l in LANGS}), 1, f"size changed on {size}: {sizes}")


# Build section 3 devices: each names its screens (two for the mesh relay and the counter tablet's customer screen) and
# its language and dark controls (the shared panel uses data-ctl, the counter tablet its own ids).
DEVICES = {
    "counter-tablet": (["#screen", "#cscreen"], "#cLang", "#cDark"),
    "kitchen-screen": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "bet-counter": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),        # BETTING UPDATE (blueprint 86)
    "customer-display": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "rider-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-driver-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "trace-rider-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-drone-pilot": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-crew-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "property-care-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "school-staff-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-bridge": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "guard-monitoring-wall": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "guard-gate-post": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "gate-desk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "gate-control": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "cctv-recorder": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "cctv-camera": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "cctv-monitor": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "cctv-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "cctv-room": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "gate-lane-booth": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "exchange-phone": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "gate-pass": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "gate-kiosk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "gate-sign": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "cctv-wall": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "gate-guard": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "booking-front-desk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "booking-ticket-checker": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "booking-check-in-kiosk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "booking-arrivals-board": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "check-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "guard-patrol-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-clinic": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),       # MED (blueprint 121)
    "health-laboratory": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-pharmacy": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-cover": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-supply": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-ward": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-community": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-checkin": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-board": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "health-my": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "school-family": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "property-home": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "property-homes": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "school-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-map": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-tracker-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "sentry-control-room": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-dispatch-desk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-hangar": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-flight-ops": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-cockpit": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "motion-shore-office": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "stock-scanner": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "button-phone": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "vcard-card": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "mesh-relay": (["#screenA", "#screenB"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "owner-web": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "track-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "vote-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),           # build section 7 (blueprint 68.14)
    "pay-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),            # build section 7 (blueprint 67.9, 67.10)
    "status-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),          # build section 6
    "booking-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),         # build section 8 (blueprint 64.4)
    "shop-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),            # build section 7 (blueprint 104)
    "job-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),             # build section 8B
    "jobs-desk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),            # build section 8B
    "jobs-person": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),          # build section 8B
    "help-center": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),          # build section 6
    "query-app": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),            # LynkQuery
    "map-app": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),              # MAP
    "support-page": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),         # build section 6
    "support-own":  (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),         # SUPPORT part 2
    "help-page":    (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),         # SUPPORT, its customers' page
    "safety-page":  (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),         # build section 6
    "support-desk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),       # build section 6: the support team's desk
    "control-center": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),       # build section 12: LynkOmni's Control Center
    "lynk-kiosk": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),          # build section 3B
    "order-board": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),          # build section 13
    "lynk-dscreen": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "lynk-cdisplay": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "queue-page": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "survey-page": (["#screen", "#till"], '[data-ctl="lang"]', '[data-ctl="dark"]'),
    "files-signing": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),     # build section 4B: the LynkFiles signing tablet
    "website": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),           # build section 5: the website lynkomni.com
    "partner-hub": (["#screen"], '[data-ctl="lang"]', '[data-ctl="dark"]'),       # build section 5: Partner Hub Connect (blueprint 105)
}
DEVICE_FILE = lambda e: os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{e}.html")
OVERFLOW_IN = OVERFLOW.replace("() => {\n  const d = document.querySelector('#display')", "(sel) => {\n  const d = document.querySelector(sel)")


@unittest.skipUnless(sync_playwright and all(os.path.isfile(DEVICE_FILE(e)) for e in DEVICES), "Playwright with Chromium is needed")
class DeviceLayout(unittest.TestCase):
    """Every screen of every build-section-3 device (each state button), in every language, long text and right to left, at
    desktop and phone size: nothing spills over, the page never scrolls sideways, no script error, and the accessibility
    check passes in English, right to left and the dark theme."""
    def walk(self, pg, emulator, lang, width):
        roots, found = DEVICES[emulator][0], {}
        states = pg.eval_on_selector_all("[data-state]", "els => els.map(e => e.dataset.state)")
        self.assertTrue(states, f"{emulator}: no state buttons to walk")
        def check(name):
            for r in roots:
                if not pg.evaluate("(r) => { const e = document.querySelector(r); return !!e && e.getClientRects().length > 0; }", r):
                    continue
                pg.evaluate(SETTLE)
                bad = list(pg.evaluate(OVERFLOW_IN, r))
                if lang in A11Y_LANGS:
                    pg.evaluate("(r) => { window.__a11yRoot = r; }", r)
                    bad += [f"a11y: {x}" for x in pg.evaluate(A11Y)]
                if bad:
                    found[f"{name} {r}"] = bad
        shell_parts(pg, check)
        for st in states:
            pg.click(f'[data-state="{st}"]'); sign_in(pg, emulator, st); pg.evaluate(SETTLE)   # the panel never skips the staff PIN
            for r in roots:
                if not pg.evaluate("(r) => { const e = document.querySelector(r); return !!e && e.getClientRects().length > 0; }", r):
                    continue
                bad = list(pg.evaluate(OVERFLOW_IN, r))
                if lang in A11Y_LANGS:
                    pg.evaluate("(r) => { window.__a11yRoot = r; }", r)
                    bad += [f"a11y: {x}" for x in pg.evaluate(A11Y)]
                if bad:
                    found[f"{st} {r}"] = bad
            if pg.evaluate("document.documentElement.scrollWidth") > width:
                found[f"{st} page"] = ["scrolls sideways"]
        return found

    def test_devices_break_nowhere_in_any_language_or_size(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            for at, (emulator, (roots, lang_sel, dark_sel)) in enumerate(DEVICES.items()):
                for width in (1280, 390):
                    pg = b.new_page(viewport={"width": width, "height": 1000}, reduced_motion="reduce")
                    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
                    pg.goto("file://" + DEVICE_FILE(emulator)); pg.wait_for_selector("html[data-ready]", state="attached")
                    for lang in DEVICE_LANGS:
                        pg.select_option(lang_sel, lang)
                        self.assertEqual(self.walk(pg, emulator, lang, width), {}, f"{emulator}, {lang} at {width}px")
                    self.assertEqual(errors, [], f"{emulator} at {width}px")
                    pg.close()
                if at % _N != _K - 1: continue                      # the dark theme: once in every run, not in every part
                pg = b.new_page(viewport={"width": 1500, "height": 1100}, reduced_motion="reduce")
                pg.goto("file://" + DEVICE_FILE(emulator)); pg.wait_for_selector("html[data-ready]", state="attached")
                pg.check(dark_sel); pg.evaluate("document.activeElement.blur()")
                self.assertEqual(self.walk(pg, emulator, "en", 1500), {}, f"{emulator}, dark theme")
                pg.close()
            b.close()


@unittest.skipUnless(sync_playwright and os.path.isfile(BROWSER), "Playwright with Chromium is needed")
@unittest.skipUnless(FIRST_PART, "runs in part 1 of the layout check")
class LateInTheEvening(unittest.TestCase):
    """A sample that needs a free time today also works in the last hours of the day (26 December 2026: the booking page's
    check-in sample had no ride left after 23:00)."""
    def test_the_booking_page_works_at_any_hour(self):
        import datetime
        with sync_playwright() as p:
            b = p.chromium.launch()
            for hour, minute in ((10, 0), (22, 10), (23, 40), (23, 59)):
                pg = b.new_page(viewport={"width": 1280, "height": 1000}, reduced_motion="reduce")
                errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.clock.install(time=datetime.datetime(2026, 12, 25, hour, minute, tzinfo=datetime.timezone.utc))
                pg.goto("file://" + DEVICE_FILE("booking-page")); pg.wait_for_selector("html[data-ready]", state="attached")
                for state in ("check_in", "checked_in", "home_next", "mine", "late"):
                    pg.click(f'#stateButtons button[data-state="{state}"]')
                self.assertEqual(errors, [], f"{hour}:{minute:02d}")
                pg.close()
            b.close()


if __name__ == "__main__":
    unittest.main()

@unittest.skipUnless(sync_playwright and os.path.isfile(BROWSER), "Playwright with Chromium is needed")
@unittest.skipUnless(FIRST_PART, "runs in part 1 of the layout check")
class BrandPlaces(unittest.TestCase):
    """Each screen shows the mark its place calls for (brand/surfaces.v1.json): the full logo where the brand introduces
    itself and there is room (web header on computer and tablet, sign-in, sidebar), the emblem in app bars (under 96 px the
    logo falls back to the emblem), the wordmark on printed receipts."""
    CASES = [("browser-frame", 1280, {"web-header": "logo"}), ("account-site", 1280, {"web-header": "logo"}),
             ("merchant-phone", 1280, {"auth-onboarding": "logo"}), ("pos-terminal", 1280, {"auth-onboarding": "logo"}),
             ("counter-tablet", 1280, {"app-top-bar": "emblem", "auth-onboarding": "logo"}), ("customer-display", 1280, {"customer-welcome": "logo"}), ("owner-web", 1280, {"side-menu": "logo"})]

    def test_each_place_shows_its_mark(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            for emulator, width, want in self.CASES:
                pg = b.new_page(viewport={"width": width, "height": 900})
                pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{emulator}.html"))
                pg.wait_for_selector("html[data-ready]", state="attached")
                got = dict(pg.eval_on_selector_all("[data-brand-place]", "els => els.map(e => [e.dataset.brandPlace, e.dataset.brandAsset])"))
                for place, asset in want.items():
                    self.assertEqual(got.get(place), asset, f"{emulator}: {place}")
                pg.close()
            pg = b.new_page(viewport={"width": 1280, "height": 900})   # a phone-sized shell writes the page title next to its mark: emblem
            pg.goto("file://" + BROWSER); pg.wait_for_selector("html[data-ready]", state="attached")
            pg.select_option("#cView", "phone.touch")   # 41 B and 30: the logo falls back to the emblem only under 96 px; a phone header has room
            self.assertEqual(pg.eval_on_selector("[data-brand-place='web-header']", "e => e.dataset.brandAsset"), "logo")
            pg.select_option("#cView", "tablet.touch")
            self.assertEqual(pg.eval_on_selector("[data-brand-place='web-header']", "e => e.dataset.brandAsset"), "logo")
            b.close()


@unittest.skipUnless(sync_playwright and os.path.isfile(BROWSER), "Playwright with Chromium is needed")
@unittest.skipUnless(FIRST_PART, "runs in part 1 of the layout check")
class TextAt200(unittest.TestCase):
    """Blueprint 41 B: text can grow to 200%. Browser zoom at 200% on a 1280 px window lays the page out at 640 px, so every
    emulator is opened at 640 px in English and the long-text test: nothing spills over and the page never scrolls sideways."""
    ROOTS = {**{e: v[0] for e, v in DEVICES.items()}, "pos-terminal": ["#display"], "merchant-phone": ["#display"], "browser-frame": ["#display"], "account-site": ["#display"]}
    LANG = {**{e: v[1] for e, v in DEVICES.items()}, "pos-terminal": "#cLang", "merchant-phone": "#cLang", "browser-frame": "#cLang", "account-site": "#cLang"}

    def test_every_emulator_at_200_percent_text(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            for emulator, roots in self.ROOTS.items():
                pg = b.new_page(viewport={"width": 640, "height": 900}, device_scale_factor=2, reduced_motion="reduce")
                pg.goto("file://" + DEVICE_FILE(emulator)); pg.wait_for_selector("html[data-ready]", state="attached")
                for lang in ("en", "xx"):
                    if pg.query_selector(self.LANG[emulator]):
                        pg.select_option(self.LANG[emulator], lang)
                    pg.evaluate(SETTLE)
                    bad = [x for r in roots if pg.query_selector(r) for x in pg.evaluate(OVERFLOW_IN, r)]
                    self.assertEqual(bad, [], f"{emulator} {lang} at 200% text")
                    self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 640, f"{emulator} {lang} scrolls sideways at 200% text")
                pg.close()
            b.close()


# Distortion and fit (DEVICE, 48.17): interactive things never overlap, pictures keep their shape, and nothing is cut off.
FIT = """() => {
  const d = document.querySelector('#display'), bad = [];
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const hits = [...d.querySelectorAll('button, a[href], input, select, [role="button"]')].filter(shown).filter((el) => !el.closest('[hidden]'));
  const box = (el) => el.getBoundingClientRect();
  const pinned = (el) => { for (let e = el; e && e !== d; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return e; } return null; };
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
    const a = hits[i], b = hits[j];
    if (a.contains(b) || b.contains(a)) continue;
    if (pinned(a) !== pinned(b)) continue;                      // content scrolling under a fixed or sticky bar is not an overlap
    const r = box(a), s = box(b), w = Math.min(r.right, s.right) - Math.max(r.left, s.left), h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
    if (w > 2 && h > 2) {
      const top = document.elementFromPoint(Math.max(r.left, s.left) + w / 2, Math.max(r.top, s.top) + h / 2);
      if (top && (a.contains(top) || b.contains(top)) && !(a.closest('.overlay, [role=dialog]') ? !b.closest('.overlay, [role=dialog]') : b.closest('.overlay, [role=dialog]')))
        bad.push('overlap: ' + (a.dataset.act || a.textContent.trim().slice(0, 20)) + ' / ' + (b.dataset.act || b.textContent.trim().slice(0, 20)));
    }
  }
  for (const img of d.querySelectorAll('img')) {
    if (!shown(img) || !img.naturalWidth) continue;
    const r = box(img), want = img.naturalWidth / img.naturalHeight, got = r.width / r.height, fit = getComputedStyle(img).objectFit;
    if (fit !== 'contain' && fit !== 'cover' && Math.abs(got - want) / want > 0.02) bad.push('stretched: ' + (img.alt || img.src.slice(0, 30)));
  }
  return [...new Set(bad)];
}"""


@unittest.skipUnless(sync_playwright and os.path.isfile(BROWSER), "Playwright with Chromium is needed")
@unittest.skipUnless(FIRST_PART, "runs in part 1 of the layout check")
class DeviceFit(unittest.TestCase):
    """Every view the browser can be given fits every screen width from a 240 px watch to a 3840 px television: nothing spills
    over, nothing interactive overlaps, no picture is stretched and the page never scrolls sideways, in English, long text and
    right-to-left. The view chosen on a real phone and a real computer comes from the device facts, never the browser's name."""
    VIEWS = ("universal", "phone.touch", "tablet.touch", "computer.touch", "computer.pointer")
    WIDTHS = ("240", "320", "360", "390", "412", "600", "768", "1024", "1280", "1920", "3840")

    def check(self, pg, lang, where, found):
        p = list(pg.evaluate(OVERFLOW)) + list(pg.evaluate(FIT))
        if p:
            found[where] = p

    def test_every_view_fits_every_width(self):
        found = {}
        with sync_playwright() as p:
            b = p.chromium.launch()
            for lang in ("en", "xx", "xx-rtl"):
                pg = b.new_page(viewport={"width": 1500, "height": 1100}, reduced_motion="reduce")
                pg.goto("file://" + BROWSER); pg.wait_for_selector("html[data-ready]", state="attached")
                pg.select_option("#cLang", lang)
                for view in self.VIEWS:
                    pg.select_option("#cView", view)
                    for w in self.WIDTHS:
                        pg.select_option("#cSize", w); pg.evaluate(SETTLE)
                        where = f"{lang} {view} {w}"
                        self.assertEqual(pg.get_attribute("#display", "data-interface"), view, where)
                        self.check(pg, lang, where, found)
                        pg.click('[data-act="shell:launcher"]'); self.check(pg, lang, where + " launcher", found)
                        pg.keyboard.press("Escape")
                pg.close()
            # the outer page holding the window never scrolls sideways, at any real viewport
            for vw in (240, 320, 390, 768, 1280, 1920):
                pg = b.new_page(viewport={"width": vw, "height": 900}); pg.goto("file://" + BROWSER)
                pg.wait_for_selector("html[data-ready]", state="attached")
                self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), vw, f"page at {vw}")
                pg.close()
            b.close()
        self.assertEqual(found, {})

    def test_real_devices_pick_their_view(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(**p.devices["Pixel 7"]); pg = ctx.new_page(); pg.goto("file://" + BROWSER)
            pg.wait_for_selector("html[data-ready]", state="attached")
            self.assertEqual(pg.get_attribute("#display", "data-interface"), "phone.touch")
            ctx.close()
            pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.goto("file://" + BROWSER)
            pg.wait_for_selector("html[data-ready]", state="attached")
            self.assertEqual(pg.get_attribute("#display", "data-interface"), "computer.pointer")
            b.close()


@unittest.skipUnless(sync_playwright and os.path.isfile(BROWSER), "Playwright with Chromium is needed")
@unittest.skipUnless(FIRST_PART, "runs in part 1 of the layout check")
class SwitchAccess(unittest.TestCase):
    """Switch access, keyboard and remote (DEVICE 48.17): every control on the home screen, in the launcher and in the account
    menu is reached with Tab alone and shows a visible focus ring; arrows move inside the launcher grid."""
    def test_everything_reached_by_keyboard(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            for view in ("universal", "computer.pointer", "phone.touch"):
                pg = b.new_page(viewport={"width": 1500, "height": 1100}, reduced_motion="reduce")
                pg.goto("file://" + BROWSER); pg.wait_for_selector("html[data-ready]", state="attached")
                pg.select_option("#cView", view)
                for panel in (None, "launcher", "account"):
                    if panel:
                        pg.click(f'[data-act="shell:{panel}"]')
                    want = set(pg.eval_on_selector_all("#display button:not([disabled]), #display a[href]",
                        "els => els.filter(e => e.getBoundingClientRect().width > 0 && !e.closest('[hidden]') && !e.closest('[inert]')).map(e => e.dataset.act || e.getAttribute('href') || e.textContent.trim())"))
                    pg.focus("#display [data-act='shell:launcher']") if not panel else None
                    seen, rings = set(), True
                    for _ in range(len(want) * 2 + 40):
                        info = pg.evaluate("() => { const e = document.activeElement; if (!e || !document.querySelector('#display').contains(e)) return null; const cs = getComputedStyle(e); return [e.dataset.act || e.getAttribute('href') || e.textContent.trim(), cs.outlineStyle !== 'none' || cs.boxShadow !== 'none']; }")
                        if info:
                            seen.add(info[0]); rings = rings and info[1]
                        pg.keyboard.press("Tab")
                    self.assertTrue(want <= seen, f"{view} {panel}: not reached by Tab: {sorted(want - seen)[:6]}")
                    self.assertTrue(rings, f"{view} {panel}: a focused control shows no focus ring")
                    if panel:
                        pg.keyboard.press("Escape")
                pg.close()
            b.close()


@unittest.skipUnless(sync_playwright, "Playwright with Chromium is needed")
@unittest.skipUnless(FIRST_PART, "runs in part 1 of the layout check")
class NonTouchVersions(unittest.TestCase):
    """Every device made in a buttons-only version (DEVICE 48.17.14) works by its keys alone: the screen takes no taps, the
    navigation pad (or bump bar and remote) is on the body, and every control on the first screen is reached with the arrows."""
    CASES = (("pos-terminal", "#display"), ("stock-scanner", "#screen"), ("kitchen-screen", "#screen"))
    REACH = """(root) => { const r = document.querySelector(root); return [...r.querySelectorAll("button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex='0']")]
      .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('[hidden]'); }).map((e, i) => e.dataset.act || e.id || ('#' + i)); }"""
    WHO = "(root) => { const a = document.activeElement, r = document.querySelector(root); if (!a || !r.contains(a)) return null; const all = [...r.querySelectorAll(\"button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex='0']\")]; return a.dataset.act || a.id || ('#' + all.indexOf(a)); }"

    def test_buttons_only_versions_work_by_keys(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            for emu, root in self.CASES:
                pg = b.new_page(viewport={"width": 1400, "height": 1100}, reduced_motion="reduce")
                pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{emu}.html")); pg.wait_for_selector("html[data-ready]", state="attached")
                pg.evaluate("window.__settle && window.__settle()")
                pg.select_option('[data-ctl="version"]', "non_touch")
                self.assertEqual(pg.get_attribute(root, "data-touch"), "no", emu)
                self.assertGreater(pg.locator('[data-act="pad:ok"]').count(), 0, f"{emu}: navigation pad on the body")
                pe = pg.evaluate(f"getComputedStyle(document.querySelector('{root}').querySelector('button') || document.querySelector('{root}')).pointerEvents")
                self.assertEqual(pe, "none", f"{emu}: the screen takes no taps")
                want = set(pg.evaluate(self.REACH, root))
                pg.mouse.click(1, 1); pg.keyboard.press("ArrowDown")
                seen, todo = set(), [pg.evaluate(self.WHO, root)]
                while todo:
                    cur = todo.pop()
                    if cur is None or cur in seen: continue
                    seen.add(cur)
                    for k in ("ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"):
                        pg.evaluate("([root, id]) => { const r = document.querySelector(root); const all = [...r.querySelectorAll(\"button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex='0']\")]; const el = all.find((e, i) => (e.dataset.act || e.id || ('#' + i)) === id); el && el.focus(); }", [root, cur])
                        pg.keyboard.press(k); todo.append(pg.evaluate(self.WHO, root))
                self.assertEqual(want - seen, set(), f"{emu}: not reached by the arrows")
                pg.close()
            b.close()

    def test_every_screen_of_every_buttons_only_device_is_reached_by_the_arrows(self):
        """Every device emulator that has a buttons-only version (found by itself, so a new one is covered without being listed),
        on every screen of its panel: every control a person can use is reached with the arrows alone (owner 2026-11-27)."""
        import glob
        sel = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex='0']"
        usable = (f"[...document.querySelector('[data-touch=\"no\"]').querySelectorAll(\"{sel}\")].filter((e) => {{ const b = e.getBoundingClientRect();"
                  " return b.width > 0 && b.height > 0 && !e.closest('[hidden]') && e.getAttribute('tabindex') !== '-1' && !e.closest('[aria-hidden=\"true\"]') && e.checkVisibility(); })")
        name = "(e, i) => e.dataset.act || e.id || e.name || ('#' + i)"
        reach = f"() => {usable}.map({name})"
        who = f"() => {{ const all = {usable}, a = document.activeElement, i = all.indexOf(a); return i < 0 ? null : ({name})(a, i); }}"
        focus = f"(id) => {{ const all = {usable}; const el = all.find((e, i) => ({name})(e, i) === id); el && el.focus(); }}"
        checked = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            for f in sorted(glob.glob(os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-*.html"))):
                emu = os.path.basename(f)[len("lynkomni-"):-len(".html")]
                pg = b.new_page(viewport={"width": 1400, "height": 1100}, reduced_motion="reduce")
                pg.goto("file://" + f); pg.wait_for_selector("html[data-ready]", state="attached")
                if "non_touch" not in (pg.evaluate("() => { const s = document.querySelector('[data-ctl=\"version\"]'); return s ? [...s.options].map((o) => o.value) : []; }") or []):
                    pg.close(); continue
                pg.select_option('[data-ctl="version"]', "non_touch")
                if not pg.locator('[data-touch="no"]').count():
                    pg.close(); continue                                   # a computer's version without touch is a mouse and keyboard
                checked.append(emu)
                states = pg.evaluate("() => [...document.querySelectorAll('[data-state]')].filter((e) => !e.closest('[data-touch]')).map((e) => e.dataset.state)") or [None]
                for st in states:
                    if st:
                        pg.click(f'[data-state="{st}"]')
                    want = pg.evaluate(reach)
                    if not want:
                        continue
                    seen, todo = set(), [want[0]]
                    while todo:
                        cur = todo.pop()
                        if cur is None or cur in seen:
                            continue
                        seen.add(cur)
                        for k in ("ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"):
                            pg.evaluate(focus, cur); pg.keyboard.press(k); todo.append(pg.evaluate(who))
                    self.assertEqual(set(want) - seen, set(), f"{emu} {st}: not reached by the arrows")
                pg.close()
            b.close()
        self.assertGreaterEqual(len(checked), 9, f"buttons-only devices found: {checked}")

    def test_a_drop_down_is_used_by_keys_alone(self):
        """A buttons-only screen with LynkOmni's own drop-down (the kiosk's checker, owner 2026-11-27): the arrows reach the
        drop-down's button (never the hidden list under it), OK opens it, up and down move through the choices, OK picks one and
        the focus stays on the drop-down; Back closes an open list without leaving the screen. Physical keys and the pad alike."""
        who = "() => { const a = document.activeElement; return a ? a.className : ''; }"
        with sync_playwright() as p:
            b = p.chromium.launch()
            for way in ("keys", "pad"):
                pg = b.new_page(viewport={"width": 1400, "height": 1100}, reduced_motion="reduce")
                pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-lynk-kiosk.html")); pg.wait_for_selector("html[data-ready]", state="attached")
                pg.select_option('[data-ctl="version"]', "non_touch"); pg.click('[data-state="door-idcn"]')
                pg.evaluate("() => document.querySelector(\"[data-act='at:digit:2']\").focus()")
                press = (lambda k: pg.keyboard.press({"up": "ArrowUp", "down": "ArrowDown", "ok": "Enter", "back": "Backspace"}[k])) if way == "keys" else (lambda k: pg.click(f'[data-act="pad:{k}"]'))
                press("up"); self.assertIn("lo-selbtn", pg.evaluate(who), f"{way}: the arrows reach the drop-down's button")
                press("ok"); self.assertEqual(pg.locator(".lo-pop").count(), 1, f"{way}: OK opens the list")
                press("down"); press("down"); press("ok")
                self.assertNotEqual(pg.evaluate("() => document.querySelector('select[data-act=\"ppl:checker\"]').value"), "", f"{way}: a checker was picked")
                self.assertIn("lo-selbtn", pg.evaluate(who), f"{way}: the focus stays on the drop-down")
                press("ok"); press("back")
                self.assertEqual(pg.locator(".lo-pop").count(), 0, f"{way}: Back closes the list")
                self.assertIn("idcn", pg.inner_text('[data-touch="no"]').lower(), f"{way}: Back closed the list without leaving the screen")
                pg.close()
            b.close()

    def test_computers_take_the_mouse_and_keep_their_own_keyboard(self):
        """Laptops and desktops, with or without a touch screen (owner 2026-11-27): the mouse clicks every control in both
        versions, a touch laptop also takes taps, and typing uses the computer's own keyboard, never an on-screen one."""
        with sync_playwright() as p:
            b = p.chromium.launch()
            for touch in (False, True):
                for version in ("touch", "non_touch"):
                    cx = b.new_context(viewport={"width": 1440, "height": 1000}, has_touch=touch)
                    pg = cx.new_page()
                    pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-owner-web.html")); pg.wait_for_selector("html[data-ready]", state="attached")
                    pg.select_option('[data-ctl="version"]', version)
                    self.assertEqual(pg.get_attribute("[data-interface]", "data-interface"), "computer.touch" if version == "touch" else "computer.pointer")
                    self.assertNotEqual(pg.get_attribute("[data-interface]", "data-touch"), "no", f"{version}: a computer always takes clicks")
                    for _ in range(3):
                        ok = pg.locator('[data-act$="localeok"]:visible').first
                        if ok.count(): ok.click()
                    box = pg.locator("[data-interface] input[type=email]:visible").first
                    (box.tap if touch else box.click)(timeout=5000)
                    self.assertFalse(pg.evaluate("() => [...document.querySelectorAll('.lkb')].some((e) => e.getBoundingClientRect().height > 0)"),
                                     f"{version} touch={touch}: a computer types with its own keyboard")
                    pg.keyboard.type("a"); self.assertEqual(box.input_value(), "a", f"{version} touch={touch}: the computer's keys type")
                    cx.close()
            b.close()

    def test_pad_keys_pressed_by_finger_or_mouse_move_the_focus(self):
        """The pad on the device body is pressed with a finger or a mouse, which must never take the focus away from the screen
        (owner report 2026-11-10: every press jumped back to the first control). Real clicks, not keyboard keys."""
        with sync_playwright() as p:
            b = p.chromium.launch()
            for emu, root in self.CASES:
                for touch in (False, True):
                    cx = b.new_context(viewport={"width": 1400, "height": 1100}, reduced_motion="reduce", has_touch=touch)
                    pg = cx.new_page()
                    pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{emu}.html")); pg.wait_for_selector("html[data-ready]", state="attached")
                    pg.select_option('[data-ctl="version"]', "non_touch")
                    press = (lambda k: pg.tap(f'[data-act="pad:{k}"]')) if touch else (lambda k: pg.click(f'[data-act="pad:{k}"]'))
                    seen = []
                    for k in ("down", "down", "down", "down"):
                        press(k); seen.append(pg.evaluate(self.WHO, root))
                    self.assertNotIn(None, seen, f"{emu} touch={touch}: the focus left the screen")
                    self.assertGreaterEqual(len(set(seen)), 2, f"{emu} touch={touch}: the pad does not move the focus: {seen}")
                    self.assertNotEqual(seen[0], seen[1], f"{emu} touch={touch}: the second press went back to the first control: {seen}")
                    before = pg.evaluate(self.WHO, root)
                    press("up")
                    self.assertNotEqual(pg.evaluate(self.WHO, root), before, f"{emu} touch={touch}: Up did nothing")
                    press("ok")
                    self.assertIsNotNone(pg.evaluate(self.WHO, root), f"{emu} touch={touch}: OK lost the focus")
                    cx.close()
            b.close()


@unittest.skipUnless(sync_playwright, "Playwright with Chromium is needed")
@unittest.skipUnless(FIRST_PART, "runs in part 1 of the layout check")
class OneDevice(unittest.TestCase):
    """NOTICE points 142 to 148 in a real browser: the page This device, giving it away, and two staff phones on one counter."""
    def test_a_device_given_away_knows_nobody(self):
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1280, "height": 1400}, reduced_motion="reduce"); wrong = []; pg.on("pageerror", lambda e: wrong.append(str(e)))
            pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-account-site.html")); pg.wait_for_selector("html[data-ready]", state="attached")
            for v, says in (("lost", "nd:seen:lost"), ("old", "nd:seen:old"), ("away", "nd:day:on")):
                pg.select_option("#cCare", v); pg.wait_for_selector(f'[data-act="{says}"]')
            pg.click('[data-act="nd:day:on"]'); pg.wait_for_selector('[data-act="nd:day:off"]')
            pg.click('[data-act="nd:setup"]'); self.assertGreaterEqual(pg.locator(".nx-checks li").count(), 2)
            pg.select_option("#cCare", "waiting"); pg.click('[data-act="nd:give:yes"]'); pg.wait_for_timeout(200)
            self.assertGreater(pg.evaluate("localStorage.length"), 0, "nothing leaves while something is not sent")
            pg.wait_for_timeout(1600); pg.click('[data-act="nd:give:yes"]'); pg.wait_for_selector('[data-act="go:signin"]')
            self.assertEqual((pg.evaluate("Object.keys(localStorage)"), wrong), ([], []))
            b.close()

    def test_two_phones_on_one_counter_hear_each_other(self):
        import functools, http.server, threading
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a): pass
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=os.path.join(ROOT, "web", "emulators", "dist"))); threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                b = p.chromium.launch(); cx = b.new_context(viewport={"width": 1280, "height": 1100}, reduced_motion="reduce"); near = []
                for _ in range(2):
                    pg = cx.new_page(); pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/lynkomni-rider-phone.html"); pg.wait_for_selector("html[data-ready]", state="attached"); pg.wait_for_timeout(300)
                    if pg.locator('[data-act="dsh:localeok"]').count(): pg.click('[data-act="dsh:localeok"]')
                    for d in "1357": pg.click(f'[data-act="pin:{d}"]')
                    pg.wait_for_timeout(300)
                for pg in cx.pages:
                    pg.click('[data-act="emk:sheet:settings"]'); near.append(pg.locator(".emk-sheet").inner_text())
                for text in near: self.assertIn("Other phones here now: 1", text)
                b.close()
        finally:
            srv.shutdown()
