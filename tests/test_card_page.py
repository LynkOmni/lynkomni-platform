"""The personal card page (LynkVCard): Back and Forward, and the shared step-up card before the card's details (NAVIGATION UPDATE
102.10, PASSWORD UPDATE 107.6, section 7). Needs Playwright with Chromium (CI's layout job)."""
import os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import ways_in as WI  # noqa: E402

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

PAGE = "file://" + os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-vcard-card.html")
PROBE = "globalThis.__lynkTrail.probe()"


class CardDetailsAreACrucialAction(unittest.TestCase):
    def test_the_action_is_registered_and_the_page_has_no_step_up_of_its_own(self):
        self.assertTrue(WI.step_up_needed("card_details"))
        src = open(os.path.join(ROOT, "web", "emulators", "vcard-card", "app.ts"), encoding="utf-8").read()
        self.assertIn('stepUpOpen(WY, "card_details"', src)
        self.assertNotIn('t("step_up")', src)


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class CardPageInTheBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.pg = self.browser.new_page(viewport={"width": 1300, "height": 1100})
        self.errors = []
        self.pg.on("pageerror", lambda e: self.errors.append(str(e)))
        self.pg.goto(PAGE)
        self.pg.wait_for_selector('#screen [data-act="details"]')

    def tearDown(self):
        self.assertEqual(self.errors, [])
        self.pg.close()

    def press(self, keys):
        self.pg.evaluate("document.activeElement && document.activeElement.blur()")
        self.pg.keyboard.press(keys)
        self.pg.wait_for_timeout(100)
        return self.pg.evaluate(PROBE)

    def count(self, sel):
        return self.pg.locator("#screen " + sel).count()

    def show_details(self):
        self.pg.click('#screen [data-act="details"]')
        self.pg.click('[data-act="wy:su2:opt:passkey"]')
        self.pg.click('[data-act="wy:su2:go"]')
        self.pg.wait_for_selector("#screen .issuer")

    def test_details_show_only_after_the_step_up_passes(self):
        self.pg.click('#screen [data-act="details"]')
        self.assertEqual((self.count('[data-wy-part="stepup"]'), self.count(".issuer")), (1, 0))
        self.pg.click('[data-act="wy:su2:opt:password"]')
        self.pg.fill("#wyStepPw", "not the right words")
        self.pg.click('[data-act="wy:su2:go"]')
        self.pg.wait_for_timeout(100)
        self.assertEqual((self.count('[data-wy-part="stepup"]'), self.count(".issuer")), (1, 0), "a wrong password shows nothing")

    def test_back_closes_the_details_first_and_forward_never_brings_them_back(self):
        self.pg.click('[data-act="sample:hub-debit"]')
        self.pg.click('[data-act="sample:"]')
        self.show_details()
        here = self.pg.evaluate(PROBE)["here"]
        q = self.press("Alt+ArrowLeft")
        self.assertEqual((q["here"], self.count(".issuer")), (here, 0), "Back closes the details and stays on the card")
        self.press("Alt+ArrowLeft")
        self.press("Alt+ArrowRight")
        self.assertEqual((self.count(".issuer"), self.count('[data-wy-part="stepup"]')), (0, 0))

    def test_details_close_by_button_offline_and_on_another_card(self):
        for way in ('#screen [data-act="hidedetails"]', '[data-act="sample:hub-debit"]', '[data-ctl="online"]'):
            with self.subTest(way=way):
                if self.count('[data-act="sample:"]'):
                    self.pg.click('[data-act="sample:"]')
                self.show_details()
                self.pg.click(way)
                self.pg.wait_for_timeout(100)
                self.assertEqual(self.count(".issuer"), 0)


if __name__ == "__main__":
    unittest.main()
