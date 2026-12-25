"""Back and Forward through every screen of every emulator (NAVIGATION UPDATE 102.14; build table 102.10, section 5).

For each emulator on the trail (catalog/navigation.v1.json history.screens on_trail) this opens every screen the review panel
offers (signing in with the sample staff PIN where the device asks), then presses Back until nothing is behind and Forward until
nothing is ahead. At every step the place the screen shows must be the place the trail says (the shared part's probe()), each
press must move exactly one place, and the page must raise no script error. It also checks Leave without saving? on the
Business app: Back after typing asks, Stay keeps the typing, Save draft puts it back on return, and Leave forgets it.
Needs Playwright with Chromium (CI's layout job)."""
import os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import history as H  # noqa: E402
from staff_pin import NOT_A_SCREEN, jump  # noqa: E402

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

DIST = os.path.join(ROOT, "web", "emulators", "dist")
PROBE = "globalThis.__lynkTrail ? globalThis.__lynkTrail.probe() : null"
POS_WAY = ["tile:sell", "go:cart", "go:pay", "method:cash", "go:sales", "go:menu", "go:count", "go:shopqr", "menu"]


def url(e):
    return "file://" + os.path.join(DIST, f"lynkomni-{e}.html")


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class BackAndForwardEverywhere(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def page(self, e):
        pg = self.browser.new_page(viewport={"width": 1400, "height": 1000})
        errors = []
        pg.on("pageerror", lambda x: errors.append(str(x)))
        pg.goto(url(e))
        pg.wait_for_timeout(300)
        return pg, errors

    def act(self, pg, a):
        pg.evaluate("(a) => document.querySelector(`[data-act=\"${a}\"]`)?.click()", a)
        pg.wait_for_timeout(60)

    def visit(self, pg, e):
        """Opens every screen the emulator offers; returns how many."""
        if e == "merchant-phone":
            from phone_sample import sign_in_business
            sign_in_business(pg)
            pg.click('[data-act="business:0"]'); pg.click('[data-act="start"]'); pg.click('[data-act="localeok"]')
            for step in ("donestep:who_for", "donestep:business_name_type", "donestep:currency", "skipstep:first_products", "skipstep:invite_staff", "skipstep:print_shop_qr"):
                self.act(pg, step)
            self.act(pg, "firstsale")
            ids = pg.evaluate("[...new Set([...document.querySelectorAll('[data-act^=\"tab:\"]')].map(b => b.dataset.act.slice(4)))]")
            for sid in ["home", "sell", "basket", "stock", "chats", "business", "reports", "money", "settings", *ids]:
                pg.evaluate("(s) => window.__go && __go(s)", sid)
                pg.wait_for_timeout(40)
            return 9 + len(ids)
        if e == "pos-terminal":
            self.act(pg, "dsh:localeok")
            pg.mouse.click(5, 5)
            for d in "1234":
                pg.keyboard.press(d)
            pg.wait_for_timeout(150)
            for a in POS_WAY:
                self.act(pg, a)
            return len(POS_WAY)
        n = 0
        for st in pg.evaluate("[...document.querySelectorAll('#stateButtons [data-state]')].map(b => b.dataset.state)"):
            if st in NOT_A_SCREEN:
                continue
            try:
                jump(pg, e, st, timeout=2000)
                n += 1
            except Exception:   # a screen button the device's state does not offer right now
                pass
            pg.wait_for_timeout(40)
        return n

    def press(self, pg, keys):
        pg.evaluate("document.activeElement && document.activeElement.blur && document.activeElement.blur()")
        pg.keyboard.press(keys)
        pg.wait_for_timeout(70)
        return pg.evaluate(PROBE)

    def press_and_leave(self, pg, keys):
        """A payment step asks before Back leaves it (102.5): the trail waits for the answer, and Leave then moves on."""
        before = pg.evaluate(PROBE)
        q = self.press(pg, keys)
        if q["index"] == before["index"] and pg.locator('.hi-ask [data-hi="leave"]').count():
            self.assertEqual(q["here"], before["here"], "nothing moves before the answer")
            pg.click('.hi-ask [data-hi="leave"]')
            pg.wait_for_timeout(100)
            q = pg.evaluate(PROBE)
        return q

    def test_every_screen_goes_back_and_forward(self):
        moved = 0
        for e in H.RULES["screens"]["on_trail"]:
            with self.subTest(emulator=e):
                pg, errors = self.page(e)
                try:
                    self.visit(pg, e)
                    pr = pg.evaluate(PROBE)
                    self.assertIsNotNone(pr, "the page joins the shared trail")
                    self.assertEqual(pr["shown"], pr["here"])
                    for way, keys, can in (("back", "Alt+ArrowLeft", "canBack"), ("forward", "Alt+ArrowRight", "canForward")):
                        steps = 0
                        while pr[can] and steps < 80:
                            q = self.press_and_leave(pg, keys)
                            if e in ("lynk-kiosk", "health-checkin") and way == "back" and q["index"] == 0 and not q["canForward"]:
                                pr = q; break   # back at a kiosk's start ends the visit and clears it (102.12)
                            self.assertEqual(q["index"], pr["index"] + (-1 if way == "back" else 1), f"{way} moves one place at a time")
                            self.assertEqual(q["shown"], q["here"], f"{way}: the screen shows {q['shown']} but the trail is at {q['here']}")
                            pr, steps = q, steps + 1
                            moved += 1
                    self.assertEqual(errors, [])
                finally:
                    pg.close()
        self.assertGreater(moved, 50, "the walk really moved through screens")

    def test_leave_without_saving_asks_and_keeps_a_draft(self):
        pg, errors = self.page("owner-web")
        try:
            for st in ("today", "inv_record"):   # LynkInv's record: the credit note's amount and reason are plain typing
                jump(pg, "owner-web", st)
                pg.wait_for_timeout(60)
            fields = [f for f in ("ivCnWhy", "ivCnAmt") if pg.locator(f"#{f}").count()]
            self.assertTrue(fields, "a page with a typing field to try")
            fid = fields[0]
            before = pg.evaluate(PROBE)
            pg.fill(f"#{fid}", "Sample words")
            q = self.press(pg, "Alt+ArrowLeft")
            self.assertEqual(q["here"], before["here"], "Back waits for the answer")
            self.assertTrue(pg.locator(".hi-ask").is_visible(), "Leave without saving? is asked")
            self.assertEqual(pg.locator(".hi-ask [data-hi]").count(), 3, "Save draft, Leave and Stay")
            pg.click('.hi-ask [data-hi="stay"]'); pg.wait_for_timeout(80)
            self.assertEqual(pg.input_value(f"#{fid}"), "Sample words", "Stay keeps what was typed")
            self.press(pg, "Alt+ArrowLeft")
            pg.click('.hi-ask [data-hi="save_draft"]'); pg.wait_for_timeout(120)
            self.assertNotEqual(pg.evaluate(PROBE)["here"], before["here"], "Save draft leaves")
            self.press(pg, "Alt+ArrowRight"); pg.wait_for_timeout(80)
            self.assertEqual(pg.input_value(f"#{fid}"), "Sample words", "the draft is put back on return")
            self.press(pg, "Alt+ArrowLeft")
            pg.click('.hi-ask [data-hi="leave"]'); pg.wait_for_timeout(120)
            self.press(pg, "Alt+ArrowRight"); pg.wait_for_timeout(80)
            self.assertNotEqual(pg.input_value(f"#{fid}"), "Sample words", "Leave forgets it")
            self.assertEqual(errors, [])
        finally:
            pg.close()


if __name__ == "__main__":
    unittest.main()
