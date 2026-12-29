"""The browser check of COOKIE UPDATE (blueprint 99, build table 99.6): every page is opened and used a little, then everything it
really keeps on the device (browser storage, cookies, offline databases, caches) is compared with catalog/storage.v1.json. Anything
kept that is not listed fails. The website's Cookies page clears the visitor's own choices and keeps drafts. CI layout job."""
import glob, json, os, pathlib, unittest

from core import storage as ST
from tests.query_listen import Listen  # noqa: F401  LynkQuery by keys and by listening, in the job that has a browser

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
READ = """async () => {
  const ls = []; for (let i = 0; i < localStorage.length; i++) ls.push(localStorage.key(i));
  const ss = []; for (let i = 0; i < sessionStorage.length; i++) ss.push(sessionStorage.key(i));
  let db = []; try { db = (await indexedDB.databases()).map((d) => d.name); } catch (e) { db = []; }
  let ca = []; try { ca = await caches.keys(); } catch (e) { ca = []; }
  return { local_storage: ls, session_storage: ss, indexed_db: db, cache: ca, cookie: document.cookie ? document.cookie.split(';').map((c) => c.split('=')[0].trim()) : [] };
}"""


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class WhatPagesReallyKeep(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def test_every_page_keeps_only_registered_items(self):
        pages = sorted(glob.glob(os.path.join(DIST, "*.html")))
        self.assertTrue(pages)
        bad = {}
        for f in pages:
            ctx = self.browser.new_context(viewport={"width": 1280, "height": 900})
            pg = ctx.new_page()
            pg.goto("file://" + f)
            pg.wait_for_timeout(300)
            for i in range(12):   # use the page a little: the first buttons it offers
                pg.evaluate("(i) => { const b = [...document.querySelectorAll('#screen [data-act], #display [data-act], main [data-act]')].filter((x) => !x.disabled)[i]; b?.click(); }", i)
                pg.wait_for_timeout(40)
            pg.evaluate("() => dispatchEvent(new Event('pagehide'))")
            pg.wait_for_timeout(100)
            kept = pg.evaluate(READ)
            for place, keys in kept.items():
                for k in keys:
                    if not ST.item_for(place, k):
                        bad.setdefault(os.path.basename(f), []).append(f"{place}: {k}")
            ctx.close()
        self.assertEqual(bad, {}, "kept on the device but not in catalog/storage.v1.json")

    def test_nothing_of_a_person_stays_on_the_kiosk(self):
        """Build section 13, one visit on a shared screen (ts/src/visitend.ts): a visitor types a name, chooses a language and walks away. The
        kiosk hides it, asks, ends the visit, and the next person finds nothing: not on the screen, in a box, on the device or by going back."""
        ctx = self.browser.new_context(viewport={"width": 1280, "height": 1000}); pg = ctx.new_page(); pg.clock.install()
        pg.goto("file://" + os.path.join(DIST, "lynkomni-lynk-kiosk.html")); pg.wait_for_selector("html[data-ready]", state="attached")
        find = lambda: pg.evaluate("() => { const k = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }); return document.querySelector('#screen').innerText + [...document.querySelectorAll('#screen input, #screen textarea')].map((x) => x.value).join() + k; }")
        pg.evaluate("() => { const s = document.querySelector('#screen [data-klang]'); s.value = 'fr'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
        pg.evaluate("() => document.querySelector('[data-state=\"visitor-paper\"], #stateButtons button:nth-child(3)').click()"); pg.wait_for_selector("#screen #vp-sign")
        pg.click("#screen #vp-sign"); pg.evaluate("() => { const i = document.querySelector('#screen #vp-sign'); i.value = 'Zenobia Q'; i.dispatchEvent(new Event('input', { bubbles: true })); }"); self.assertIn("Zenobia", find()); self.assertEqual(pg.evaluate("() => document.querySelector('#screen').lang"), "fr")
        pg.clock.run_for(62_000); self.assertTrue(pg.locator("#screen .ve-ask").count()); self.assertNotIn("Zenobia", find(), "the question hides what was typed")
        pg.click("#screen [data-act='ve:go']"); self.assertIn("Zenobia", find(), "still here: nothing is lost")
        pg.clock.run_for(95_000); self.assertTrue(pg.locator("#screen .khome").count()); self.assertNotIn("Zenobia", find()); self.assertEqual(pg.evaluate("() => document.querySelector('#screen').lang"), "en", "the language was for that visit only")
        pg.evaluate("() => document.querySelector('#screen [data-act=\"go:visitor\"]').click()"); self.assertNotIn("Zenobia", find())
        pg.click("#screen .kback"); pg.evaluate("() => document.querySelector('#screen [data-act=\"go:ask\"]').click()"); pg.evaluate("() => { const i = document.querySelector('#screen #ah-q'); i.value = 'Zenobia asks'; i.dispatchEvent(new Event('input', { bubbles: true })); }"); self.assertIn("Zenobia", find())
        pg.click("#screen .kback"); pg.evaluate("() => document.querySelector('#screen [data-act=\"go:ask\"]').click()"); self.assertNotIn("Zenobia", find(), "a question never waits for the next person")
        pg.click("#screen .kback"); pg.clock.run_for(47_000); self.assertTrue(pg.locator("#screen .ve-welcome").count(), "the welcome when nobody is here")
        pg.click("#screen .ve-start"); self.assertTrue(pg.locator("#screen .khome").count(), "the first touch only wakes the screen")
        pg.go_back(); self.assertNotIn("Zenobia", pg.content(), "going back never opens someone else's visit"); ctx.close()

    def test_big_screens_and_kiosks_wait_well(self):
        """Build section 13, row 83.6: the first time a shared screen opens, every view shows a shape of what is coming, then the content by
        itself. Without internet it says it takes longer; a screen nobody can press tries again by itself, with no Retry button."""
        reg = json.loads(pathlib.Path(ROOT, "catalog", "shared-screens.v1.json").read_text(encoding="utf-8"))["screens"]; alone = {k for k, v in reg.items() if not v["visit"]}; empty = []
        for page in reg:
            pg = self.browser.new_page(viewport={"width": 1280, "height": 1000}); pg.clock.install(); pg.goto("file://" + os.path.join(DIST, f"lynkomni-{page}.html")); pg.wait_for_selector("html[data-ready]", state="attached")
            first = lambda on: pg.evaluate("(on) => { const b = document.querySelector('[data-kit=\"firstopen\"]'); b.checked = on; b.dispatchEvent(new Event('change', { bubbles: true })); }", on)
            for st in pg.evaluate("() => [...document.querySelectorAll('#stateButtons [data-state]')].map((b) => b.dataset.state)"):
                first(False); pg.evaluate("(s) => document.querySelector(`#stateButtons [data-state=\"${s}\"]`).click()", st); pg.clock.run_for(50)
                if not pg.locator("#screen [data-wait-area]").count(): continue
                if pg.evaluate("() => document.querySelector('[data-ctl=\"online\"]')?.checked === false"): continue   # this state is shown without internet: a first opening waits and says so
                want = pg.evaluate("() => document.querySelector('#screen').innerText.trim().length"); first(True); pg.clock.run_for(500)
                if not pg.locator("#screen [class*=skel]").count(): empty.append(f"{page} {st}: no shape while it waits")
                pg.clock.run_for(2_500)
                if not want or pg.evaluate("() => document.querySelector('#screen').innerText.trim().length") < want / 2:
                    pg.clock.run_for(9_000)                                      # a view without internet: it says that it takes longer
                    if pg.locator("#screen .ph-slow").count(): continue
                    empty.append(f"{page} {st}: the content never came")
            if page in alone: self.assertEqual(pg.evaluate("() => document.querySelector('#screen').dataset.alone"), "", page)
            pg.close()
        self.assertEqual(empty, [])

    def test_a_signer_who_walks_away_leaves_nothing(self):
        """The signing tablet: the signer types a name and leaves. The tablet asks, then locks for the staff; nothing is signed and nothing stays."""
        ctx = self.browser.new_context(viewport={"width": 1280, "height": 1000}); pg = ctx.new_page(); pg.clock.install()
        pg.goto("file://" + os.path.join(DIST, "lynkomni-files-signing.html")); pg.wait_for_selector("html[data-ready]", state="attached")
        find = lambda: pg.evaluate("() => document.querySelector('#screen').innerText + [...document.querySelectorAll('#screen input')].map((x) => x.value).join() + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })")
        pg.evaluate("() => [...document.querySelectorAll('#stateButtons button')].find((b) => b.outerHTML.includes('sign') && b.textContent.trim() === 'sign').click()")
        for d in "4826": pg.click(f"#screen [data-act='pin:{d}']")
        pg.wait_for_selector("#screen #fsName"); pg.click("#screen #fsName"); pg.evaluate("() => { const i = document.querySelector('#screen #fsName'); i.value = 'Zenobia Q'; i.dispatchEvent(new Event('input', { bubbles: true })); }"); self.assertIn("Zenobia", find())
        pg.clock.run_for(62_000); self.assertTrue(pg.locator("#screen .ve-ask").count()); self.assertNotIn("Zenobia", find())
        pg.clock.run_for(32_000); self.assertFalse(pg.locator("#screen .ve-ask, #screen #fsName, #screen .doc").count(), "locked for the staff"); self.assertTrue(pg.locator("#screen [data-act^='pin:'], #screen [data-act^='staff:']").count()); self.assertNotIn("Zenobia", find())
        self.assertNotIn("DocumentSigned", pg.inner_text("#log")); ctx.close()

    def test_clear_my_settings_keeps_drafts(self):
        ctx = self.browser.new_context(viewport={"width": 1280, "height": 900})
        pg = ctx.new_page()
        pg.goto("file://" + os.path.join(DIST, "lynkomni-website.html"))
        pg.wait_for_timeout(300)
        pg.evaluate("() => { localStorage.setItem('lynkomni.sounds.v1', '{}'); localStorage.setItem('lynk.draft.note', 'half'); }")
        pg.evaluate("() => document.querySelector('footer.mainfoot a[href=\"/legal/cookies#choices\"]').click()")
        pg.wait_for_timeout(300)
        self.assertTrue(pg.query_selector("#choices"), "Privacy choices opens the Cookies page at Your choices")
        pg.click('[data-act="site:clear"]')
        pg.wait_for_timeout(200)
        self.assertIsNone(pg.evaluate("() => localStorage.getItem('lynkomni.sounds.v1')"))
        self.assertEqual(pg.evaluate("() => localStorage.getItem('lynk.draft.note')"), "half")
        self.assertTrue(pg.query_selector("#choices [role=status]"))
        ctx.close()

    def test_answers_written_offline_survive_a_restart_sealed(self):
        """LynkChat, cht_offline: an answer waits through a restart of the page; the store never holds its words; sent, it is gone."""
        ctx = self.browser.new_context(viewport={"width": 1440, "height": 900})
        pg = ctx.new_page()

        def opened():
            pg.goto("file://" + os.path.join(DIST, "lynkomni-owner-web.html"))
            pg.wait_for_function("() => document.documentElement.dataset.ready || document.querySelector('[data-state=cht_offline]')")
            pg.wait_for_timeout(2000)
            pg.click('[data-state="cht_reach"]')
            pg.fill("#cw_name", "Window")
            pg.click('[data-act="of:cw:addlink"]')
            pg.click('[data-act^="of:cw:guest:"]')
            pg.click('[data-state="cht_offline"]')
            pg.wait_for_selector("#cw_otext")
        opened()
        pg.fill("#cw_otext", "Kingfisher parcel at noon")
        pg.click('[data-act^="of:cw:offwrite:"]')
        pg.wait_for_function("() => Object.keys(localStorage).some((k) => k.startsWith('lynk.draft.chat.'))")
        self.assertNotIn("Kingfisher", pg.evaluate("() => JSON.stringify({ ...localStorage })"))
        self.assertEqual({k: v for k, v in pg.evaluate(READ).items() if any(not ST.item_for(k, x) for x in v)}, {})
        opened()
        pg.wait_for_function("() => document.querySelector('#cwDesk')?.textContent.includes('Kingfisher parcel at noon')")
        pg.click('[data-act="of:cw:offback"]')
        pg.wait_for_function("() => !Object.keys(localStorage).some((k) => k.startsWith('lynk.draft.chat.'))")
        opened()
        self.assertNotIn("Kingfisher", pg.inner_text("#cwDesk"))
        ctx.close()


if __name__ == "__main__":
    unittest.main()
