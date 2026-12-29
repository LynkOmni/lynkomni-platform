"""Typing stays (owner report 2026-12-02, v0.152.2): pages redraw after each key, so a box must be drawn again from where its
typing is kept. Every page with review screen buttons is opened on every screen, and every typing box on it gets two keys;
both must still be in the box afterwards. CI layout job: four of its parts share the pages (LAYOUT_SHARD). The owner's web view holds
nearly all the boxes, so its screens are shared out too, every fourth to each part (it alone took one part past its 25 minutes, 2026-12-25);
anywhere else every page is walked."""
import glob, os, unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
BOXES = ("input[data-in]:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([disabled]):not([readonly]),"
         " textarea[data-in]:not([disabled])")
QUARTER = {"48": 0, "49": 1, "50": 2, "51": 3}.get(os.environ.get("LAYOUT_SHARD", "").split("/")[0])
SHARED_OUT = ("lynkomni-owner-web.html",)   # pages whose screens are shared out over the four parts, not the page as a whole
VISIBLE = "e => e.filter((x) => x.offsetParent && x.id && !x.closest('#panel')).map((x) => x.id)"


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class TypingStays(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.pw.stop()

    def test_every_box_keeps_what_was_typed(self):
        tried = 0
        pages = sorted(glob.glob(os.path.join(DIST, "lynkomni-*.html")), key=lambda f: (-os.path.getsize(f), f))   # the biggest two are never in one half
        shared = [f for f in pages if os.path.basename(f) in SHARED_OUT]; rest = [f for f in pages if f not in shared]
        for path in pages if QUARTER is None else shared + rest[QUARTER::4]:
            name = os.path.basename(path)
            pg = self.browser.new_page(viewport={"width": 1440, "height": 900})
            pg.goto("file://" + path); pg.wait_for_timeout(400)
            states = pg.eval_on_selector_all("[data-state]", "e => e.map((x) => x.dataset.state)")
            for st in states[QUARTER::4] if QUARTER is not None and path in shared else states:
                try:
                    pg.click(f'[data-state="{st}"]', timeout=2000); pg.wait_for_timeout(120)
                except Exception:
                    continue
                for box in pg.eval_on_selector_all(BOXES, VISIBLE):
                    el = pg.locator(f'[id="{box}"]')
                    try:
                        el.click(timeout=1000)
                    except Exception:
                        continue   # covered by a pop-up on this screen; the fit guard checks covering
                    if el.get_attribute("type") == "date":   # a date box has no value until its month, day and year are all typed
                        for _ in range(3): pg.keyboard.press("ArrowLeft")
                        pg.keyboard.type("12122026", delay=20)
                    elif el.get_attribute("type") == "time":   # the same for a time box: its hour, its minutes and AM or PM
                        for _ in range(3): pg.keyboard.press("ArrowLeft")
                        pg.keyboard.type("1212PM", delay=20)
                    else:
                        pg.keyboard.press("End"); pg.keyboard.type("12", delay=20)
                    pg.wait_for_timeout(60)
                    again = pg.locator(f'[id="{box}"]')
                    if again.count():
                        tried += 1
                        with self.subTest(page=name, screen=st, box=box):
                            self.assertIn("12", again.input_value(timeout=1000), f"{name} {st}: what was typed in #{box} is lost after the redraw")
                    try:
                        pg.click(f'[data-state="{st}"]', timeout=2000); pg.wait_for_timeout(80)
                    except Exception:
                        break
            pg.close()
        self.assertGreater(tried, 20 if QUARTER is None else 5, "the walk typed into almost no boxes")

    def test_the_caret_stays_when_a_message_draws_the_page_again(self):
        """The account's Messages: a friend's answer draws the page while the person types; the caret stays, so no letter is lost."""
        if QUARTER not in (None, 0): self.skipTest("one part is enough")
        pg = self.browser.new_page(viewport={"width": 1280, "height": 844}); pg.goto("file://" + os.path.join(DIST, "lynkomni-account-site.html")); pg.wait_for_selector("[data-ready]", state="attached")
        pg.click('#stateButtons button[data-state="messages"]'); pg.click('[data-act^="pp:yes:"] >> nth=0'); pg.wait_for_selector('[data-act="pp:all"]'); pg.click('[data-act="pp:all"]'); pg.click('[data-act="pp:open:aline.m"]'); pg.wait_for_selector(".pp:not([aria-busy])"); pg.fill("#chIn", "Hi")
        got = pg.evaluate("""async () => { document.querySelector('[data-act="pp:send"]').click(); const was = document.getElementById("chIn"); was.focus(); document.execCommand("insertText", false, "abcd"); was.setSelectionRange(2, 2);
            while (document.getElementById("chIn") === was) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
            document.execCommand("insertText", false, "X"); const now = document.getElementById("chIn"); return [document.activeElement === now, now.value]; }""")
        self.assertEqual(got, [True, "abXcd"]); pg.close()


@unittest.skipUnless(sync_playwright, "Playwright with Chromium is needed")
class SomethingArrives(unittest.TestCase):
    def test_typing_goes_on_while_a_message_arrives(self):
        """v0.475.3: a page drawn again by something that arrives gives the box back its cursor; not one letter is lost."""
        if os.environ.get("LAYOUT_SHARD", "1/1").split("/")[0] not in ("1", "48"): self.skipTest("another part of the layout job")
        with sync_playwright() as p:
            b = p.chromium.launch(); g = b.new_page(viewport={"width": 1500, "height": 1100}, reduced_motion="reduce")
            g.goto("file://" + os.path.join(DIST, "lynkomni-account-site.html")); g.wait_for_selector("html[data-ready]", state="attached"); g.wait_for_timeout(1500)
            g.evaluate("()=>[...document.querySelectorAll('[data-state]')].find(e=>e.dataset.state==='messages').click()"); g.click('[data-act="pp:open:aline.m"]')
            for n in range(3):
                g.fill("#chIn", f"See you {n}")
                g.evaluate("""()=>{document.querySelector('[data-act="pp:send"]').click();document.querySelector('[data-act="pp:do"]').click();const e=document.getElementById('pp-what');e.focus();window.__box=e}""")
                g.keyboard.type("Lunch by the sea", delay=3); g.wait_for_timeout(300)
                self.assertEqual(g.evaluate("()=>[document.getElementById('pp-what').value,document.activeElement.id,document.getElementById('pp-what')===window.__box]"), ["Lunch by the sea", "pp-what", False])
                g.click('[data-act="pp:shut"]')
            b.close()


if __name__ == "__main__":
    unittest.main()
