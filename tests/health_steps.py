"""MED-27 (LynkMedix, blueprint section 121): ten everyday tasks, each inside its most taps, keys and seconds, on the real pages
(catalog/health-steps.v1.json). The seconds are worked out with the published keystroke-level model and the page's own time on a slowed
processor; no person was timed here. tests/test_health_screens.py
runs it in CI's layout job. Needs Playwright with Chromium."""
import json
import os
import time
import unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "health-steps.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)
PINS = {"ama": "2580", "nia": "1357", "rosa": "2468", "paul": "3691", "leo": "4719", "ada": "1357"}
TASKS = {t["id"]: t for t in REG["tasks"]}
NOTE = "Cough for three days, no fever. Rest and drink. Back if worse."


class Register(unittest.TestCase):
    def test_ten_tasks_and_the_agreed_targets(self):
        self.assertEqual(len(TASKS), 10)
        self.assertEqual((TASKS["returning_patient"]["seconds"], TASKS["repeat_prescription"]["seconds"], TASKS["simple_note"]["seconds"], REG["record_opens"]["seconds"]), (20, 15, 120, 2))
        self.assertEqual({t["id"] for t in REG["tasks"]}, {n[5:] for n in dir(Steps) if n.startswith("test_") and n[5:] in TASKS})


class Hand:
    """One person's hand on the page: it counts every tap and key, and adds up how long the page itself took."""
    def __init__(self, pg):
        self.pg, self.taps, self.keys, self.page_s = pg, 0, 0, 0.0

    def _timed(self, f):
        t = time.perf_counter()
        f()
        self.pg.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
        self.page_s += time.perf_counter() - t

    def tap(self, sel):
        self.taps += 1
        self._timed(lambda: self.pg.locator(f"#screen {sel}").first.click())

    def act(self, a):
        self.tap(f'[data-act="{a}"]')

    def type(self, sel, text):
        self.tap(sel)
        self.keys += len(text)
        self._timed(lambda: self.pg.keyboard.type(text))

    def seconds(self):
        h = REG["how_seconds"]
        return (self.taps * (h["point_ms"] + h["think_ms"]) + self.keys * h["key_ms"]) / 1000 + self.page_s


@unittest.skipIf(sync_playwright is None, "playwright is not installed")
class Steps(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.p = sync_playwright().start()
        cls.b = cls.p.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.b.close(); cls.p.stop()

    def start(self, tid):
        t = TASKS[tid]
        pg = self.b.new_page(viewport={"width": 1280, "height": 1000})
        pg.set_default_timeout(8000)
        self.addCleanup(pg.close)
        self.errors = []
        pg.on("pageerror", lambda e: self.errors.append(str(e)))
        pg.goto("file://" + os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{t['page']}.html"))
        pg.wait_for_function("window.__readyAt", timeout=20000)
        pg.evaluate("window.__settle && window.__settle()")
        pg.click(f'#stateButtons [data-state="{t["state"]}"]')
        for a in ("staff:change", f"staff:pick:{t['who']}"):
            if pg.locator(f'#screen [data-act="{a}"]').count():
                pg.click(f'#screen [data-act="{a}"]')
        for d in PINS[t["who"]]:
            pg.click(f'#screen [data-act="pin:{d}"]')
        pg.evaluate("window.__settle && window.__settle()")
        pg.context.new_cdp_session(pg).send("Emulation.setCPUThrottlingRate", {"rate": REG["how_seconds"]["slow_cpu"]})
        self.pg, self.tid = pg, tid
        return Hand(pg)

    def end(self, hand, *shows):
        text = self.pg.inner_text("#screen")
        for w in shows:
            self.assertIn(w, text)
        t, s = TASKS[self.tid], hand.seconds()
        self.assertEqual(self.errors, [])
        self.assertLessEqual((hand.taps, hand.keys), (t["taps"], max(hand.keys, 0)))
        self.assertLessEqual(hand.keys, t["keys"], "keys")
        self.assertLessEqual(s, t["seconds"], f"{t['says']}: {s:.1f} seconds")
        print(f"MED-27 {self.tid}: {hand.taps} taps, {hand.keys} keys, {s:.1f} of {t['seconds']} seconds (page {hand.page_s:.2f})")

    def test_returning_patient(self):
        h = self.start("returning_patient")
        h.type("#f_name", "sam")
        h.tap('#known [data-act^="again:"]')
        self.end(h, "Saved.", "Sam · CLN-")

    def test_repeat_prescription(self):
        h = self.start("repeat_prescription")
        h.tap('.row:has(strong:text-is("Lina")) button')
        h.tap('[data-act^="rx_again:"]')
        self.end(h, "Saved.")
        self.assertEqual(self.pg.inner_text("#screen").count("Ibuprofen · 30"), 2)

    def test_simple_note(self):
        h = self.start("simple_note")
        h.type("#f_note", NOTE)
        h.act("note")
        self.end(h, "Saved.", NOTE)

    def test_signs_and_colour(self):
        h = self.start("signs_and_colour")
        h.type("#f_pulse", "92")
        h.type("#f_breaths", "18")
        h.act("colour:yellow")
        self.end(h, "Saved.", "92")

    def test_order_test(self):
        h = self.start("order_test")
        h.act("order")
        self.end(h, "Saved.", "No result yet")

    def test_take_cash(self):
        h = self.start("take_cash")
        h.tap('.row:has(strong:text-is("Lina")) button')
        h.tap('[data-act^="mb:cash:"]')
        self.end(h, "Saved.", "$0.00")

    def test_release_result(self):
        h = self.start("release_result")
        h.type("#f_value", "4.2")
        h.act("enter")
        h.act("release")
        self.end(h, "Saved.")

    def test_pack_and_hand_over(self):
        h = self.start("pack_and_hand_over")
        h.act("scan:P-220")
        h.act("packit")
        h.tap('[data-tick^="name:"]')
        h.tap('[data-act^="hand:"]')
        self.end(h, "Saved.")

    def test_give_a_dose(self):
        h = self.start("give_a_dose")
        h.act("scan:W-WD-2")
        h.act("give")
        self.end(h, "Saved.")

    def test_home_check(self):
        h = self.start("home_check")
        for s in ("wake", "breath", "feed", "fits"):
            h.act(f"says:{s}=0")
        h.act("check")
        self.end(h, "Saved.")

    def test_the_record_opens_in_two_seconds_on_a_low_cost_phone(self):
        r = REG["record_opens"]
        f = os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{r['page']}.html")
        self.assertLessEqual(os.path.getsize(f) / 1024, r["most_kb"])
        best = 99.0
        for _ in range(3):
            pg = self.b.new_page(viewport={"width": 390, "height": 844})
            pg.context.new_cdp_session(pg).send("Emulation.setCPUThrottlingRate", {"rate": r["slow_cpu"]})
            pg.goto("file://" + f)
            pg.wait_for_function("window.__readyAt", timeout=20000)
            self.assertIn("Records", pg.inner_text("#screen"))
            best = min(best, pg.evaluate("window.__readyAt") / 1000)          # from asking for the page until the record is drawn
            pg.close()
        print(f"MED-27 record opens: {best:.2f} of {r['seconds']} seconds")
        self.assertLessEqual(best, r["seconds"])

    def test_a_known_name_is_never_written_down_twice_by_accident(self):
        h = self.start("returning_patient")
        h.type("#f_name", "SÁM")                                    # capitals and accents make no difference
        self.assertEqual(self.pg.locator("#known .row").count(), 2)  # Sam and Samira
        h.act("register")
        self.assertIn("Sam may already be here.", self.pg.inner_text("#screen"))
        h.act("register")                                           # "This is another person"
        self.assertIn("Saved. CLN-", self.pg.inner_text("#screen"))
        self.assertEqual(self.errors, [])

    def test_a_medicine_prescribed_again_is_checked_again(self):
        h = self.start("repeat_prescription")
        h.tap('.row:has(strong:text-is("Lina")) button')
        h.type("#f_allergy", "anti-inflammatory")
        h.act("allergy")
        h.tap('[data-act^="rx_again:"]')
        t = self.pg.inner_text("#screen")
        self.assertIn("Please check", t)
        self.assertEqual(t.count("Ibuprofen · 30"), 1, "nothing is written before the doctor says why")
        self.assertEqual(self.pg.input_value("#f_qty"), "30")
        self.pg.fill("#f_reason", "Tolerated it last year")
        h.act("prescribe")
        self.assertEqual(self.pg.inner_text("#screen").count("Ibuprofen · 30"), 2)


if __name__ == "__main__":
    unittest.main()
