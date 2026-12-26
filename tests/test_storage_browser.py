"""The browser check of COOKIE UPDATE (blueprint 99, build table 99.6): every page is opened and used a little, then everything it
really keeps on the device (browser storage, cookies, offline databases, caches) is compared with catalog/storage.v1.json. Anything
kept that is not listed fails. The website's Cookies page clears the visitor's own choices and keeps drafts. CI layout job."""
import glob, os, unittest

from core import storage as ST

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
