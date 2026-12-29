"""Typing stays (owner report 2026-12-02, v0.152.2): pages redraw after each key, so a box must be drawn again from where its
typing is kept. Every page with review screen buttons is opened on every screen, and every typing box on it gets two keys;
both must still be in the box afterwards. CI layout job: three of its parts share the pages (LAYOUT_SHARD). The owner's web view holds
nearly all the boxes, so its screens are shared out too, every third to each part (it alone took one part past its 25 minutes, 2026-12-25);
anywhere else every page is walked."""
import glob, os, unittest
from concurrent.futures import ThreadPoolExecutor

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
BOXES = ("input[data-in]:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([disabled]):not([readonly]),"
         " textarea[data-in]:not([disabled])")
PART = os.environ.get("LAYOUT_SHARD", "").split("/")[0]
THIRD = {"18": 0, "19": 1, "20": 2}.get(PART)      # part 17 walks Back and Forward through every screen and has no time left for typing
SHARED_OUT = ("lynkomni-owner-web.html",)   # pages whose screens are shared out over the three parts, not the page as a whole
VISIBLE = "e => e.filter((x) => x.offsetParent && x.id && !x.closest('#panel')).map((x) => x.id)"


def _walk(job):
    """One page, or a share of its screens, in a browser of its own: (how many boxes were tried, what was lost)."""
    path, part = job
    name, tried, lost = os.path.basename(path), 0, []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(); pg = browser.new_page(viewport={"width": 1440, "height": 900})
        pg.goto("file://" + path); pg.wait_for_timeout(400)
        states = pg.eval_on_selector_all("[data-state]", "e => e.map((x) => x.dataset.state)")
        for st in states if part is None else states[part[0]::part[1]]:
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
                else:
                    pg.keyboard.press("End"); pg.keyboard.type("12", delay=20)
                pg.wait_for_timeout(60)
                again = pg.locator(f'[id="{box}"]')
                if again.count():
                    tried += 1
                    if "12" not in again.input_value(timeout=1000): lost.append(f"{name} {st}: what was typed in #{box} is lost after the redraw")
                try:
                    pg.click(f'[data-state="{st}"]', timeout=2000); pg.wait_for_timeout(80)
                except Exception:
                    break
        browser.close()
    return tried, lost


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class TypingStays(unittest.TestCase):
    def test_every_box_keeps_what_was_typed(self):
        """Two browsers side by side: one after the other, part 17 was stopped by its 25 minutes (29 December 2026)."""
        if PART == "17": self.skipTest("parts 18, 19 and 20 share the pages")
        pages = sorted(glob.glob(os.path.join(DIST, "lynkomni-*.html")), key=lambda f: (-os.path.getsize(f), f))   # the biggest two are never in one half
        shared = [f for f in pages if os.path.basename(f) in SHARED_OUT]; rest = [f for f in pages if f not in shared]
        whole = [(0, 2), (1, 2)] if THIRD is None else [(THIRD, 6), (THIRD + 3, 6)]
        jobs = [(f, x) for f in shared for x in whole] + [(f, None) for f in (rest if THIRD is None else rest[THIRD::3])]
        with ThreadPoolExecutor(2) as pool:                                      # each thread drives its own browser; the waiting is all in the browsers
            got = list(pool.map(_walk, jobs))
        self.assertEqual([x for _, lost in got for x in lost], [])
        self.assertGreater(sum(n for n, _ in got), 20 if THIRD is None else 5, "the walk typed into almost no boxes")


if __name__ == "__main__":
    unittest.main()
