"""LynkOmni Lite (LITE UPDATE 96, build section 5): light mode's rules, and the Lite web app really opened in a browser from its
own small server: only the person's language and fonts arrive, it opens with no internet, and it updates by itself. CI layout job."""
from tests.waits import until
import functools, http.server, json, os, shutil, subprocess, sys, tempfile, threading, unittest

from core import lite as LT, storage as ST

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Rules(unittest.TestCase):
    def test_the_generated_files_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "lite_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_the_person_always_wins_and_an_unknown_fact_is_fine(self):
        self.assertEqual(LT.light_mode({"memory_gb": 1}, "off"), {"on": False, "why": "choice"})
        self.assertEqual(LT.light_mode({}, "on"), {"on": True, "why": "choice"})
        self.assertEqual(LT.light_mode({}), {"on": False, "why": "fast"})

    def test_lite_is_never_a_product(self):
        from services import billing
        self.assertFalse([f for f, x in billing.FAMILIES.items() if "lite" in f or "Lite" in x[1]])

    def test_the_cache_is_in_the_storage_register(self):
        self.assertEqual(ST.item_for("cache", LT.R["web_app"]["cache"] + "abc")["id"], "app_files")


class Server(http.server.SimpleHTTPRequestHandler):
    asked = []

    def do_GET(self):
        Server.asked.append(self.path)
        if "." not in self.path.split("?")[0]: self.path = "/_lynk/shell.html"          # a page: this test asks only about the app, so every page is its empty one (tests/test_publish.py opens the real ones)
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache"); super().end_headers()

    def log_message(self, *a):
        pass


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class TheLiteWebApp(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(); self.addCleanup(shutil.rmtree, self.dir, True)
        self.site = os.path.join(self.dir, "app")
        r = subprocess.run(["node", os.path.join(ROOT, "web", "litesite.mjs"), self.site], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.port = 0; self.up()
        self.addCleanup(self.down)
        pw = sync_playwright().start(); self.addCleanup(pw.stop)
        b = pw.chromium.launch(); self.addCleanup(b.close)
        self.ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True)

    def up(self):
        http.server.ThreadingHTTPServer.allow_reuse_address = True
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", self.port), functools.partial(Server, directory=self.site)); self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def down(self):
        if self.srv: self.srv.shutdown(); self.srv.server_close(); self.srv = None

    def open(self, path="/"):
        pg = self.ctx.new_page(); self.problems = []
        pg.on("pageerror", lambda e: self.problems.append(str(e))); pg.on("console", lambda m: self.problems.append(m.text) if m.type == "error" and "ERR_CONNECTION_REFUSED" not in m.text and "Failed to load resource" not in m.text else None)
        pg.goto(f"http://127.0.0.1:{self.port}{path}"); pg.wait_for_selector("html[data-ready] #screen h1"); return pg

    def until(self, pg, what):
        """Asks again until it is true (an answer that arrives later is waited for; the page may open again meanwhile)."""
        for _ in range(100):
            try:
                if pg.evaluate(what): return
            except Exception:  # the page is opening again
                pass
            pg.wait_for_timeout(100)
        self.fail(what)

    def speak(self, pg, code):
        if not pg.query_selector("#wsSet"): pg.click(".ws-globe")
        pg.evaluate("(c) => { const s = document.getElementById('wsSetLang'); s.value = c; s.dispatchEvent(new Event('change', { bubbles: true })); }", code)

    def test_one_language_no_internet_and_updates_by_itself(self):
        Server.asked = []
        pg = self.open(); pg.wait_for_timeout(1500)
        self.assertEqual([x for x in Server.asked if "/lang/" in x], [], "English needs no language file")
        self.assertFalse([x for x in Server.asked if "/fonts/" in x and "-latin" not in x], Server.asked)
        until(pg, "navigator.serviceWorker.controller")
        # Arabic: its one file, its fonts, and nothing of any other language
        self.speak(pg, "ar"); pg.wait_for_selector('#screen[lang="ar"][dir="rtl"]'); pg.wait_for_timeout(900)
        self.assertEqual(len([x for x in Server.asked if "/lang/" in x]), 1); self.assertTrue([x for x in Server.asked if "arabic" in x])
        pg.click('[data-act="site:lite:on"]'); self.assertTrue(pg.query_selector('#screen[data-mode="lite"]'))
        pg.wait_for_timeout(2600); kept = pg.evaluate("async () => ({ ls: Object.keys(localStorage), ca: await caches.keys(), files: (await (await caches.open((await caches.keys())[0])).keys()).map((r) => new URL(r.url).pathname) })")
        for k in kept["ls"]: self.assertIsNotNone(ST.item_for("local_storage", k), k)
        self.assertEqual(len(kept["ca"]), 1); self.assertEqual(len([f for f in kept["files"] if "/lang/" in f]), 1)
        self.assertEqual(self.problems, []); pg.close()
        # no internet at all: it opens in Arabic and in light mode; a language that is not here says so and changes nothing
        self.down(); pg = self.open("/ar"); pg.wait_for_selector('#screen[lang="ar"][data-mode="lite"]')
        self.speak(pg, "fr"); pg.wait_for_selector('#wsSet [data-level="error"]'); self.assertTrue(pg.query_selector('#screen[lang="ar"]'))
        self.assertEqual(self.problems, []); pg.close()
        # a new version comes down quietly with Arabic, takes over at the next opening, and the old files are gone
        self.up()
        for name, old, new in (("_lynk/shell.html", "</body>", "<!-- v2 --></body>"), ("sw.js", 'VERSION = "', 'VERSION = "v2", WAS = "')):
            p = os.path.join(self.site, name)
            with open(p, encoding="utf-8") as f: s = f.read()
            self.assertIn(old, s)
            with open(p, "w", encoding="utf-8") as f: f.write(s.replace(old, new, 1))
        pg = self.open("/ar"); self.until(pg, "async () => !!(await navigator.serviceWorker.getRegistration()).waiting"); pg.close()
        pg = self.open("/ar"); self.until(pg, "async () => { const k = await caches.keys(); return k.length === 1 && k[0].endsWith('-v2'); }"); pg.close()
        self.down(); pg = self.open("/ar/pricing"); pg.wait_for_selector('#screen[lang="ar"]'); self.assertTrue(pg.evaluate("() => document.documentElement.outerHTML.includes('<!-- v2 -->')")); self.assertEqual(self.problems, [])

    def test_anything_that_is_not_the_app_is_never_kept(self):
        with open(os.path.join(self.site, "private.json"), "w") as f: f.write('{"a":1}')
        pg = self.open(); until(pg, "navigator.serviceWorker.controller")
        pg.evaluate("async () => { await fetch('/private.json'); await fetch('/pricing?q=1'); }"); pg.wait_for_timeout(300)
        files = pg.evaluate("async () => (await (await caches.open((await caches.keys())[0])).keys()).map((r) => r.url)")
        self.assertFalse([f for f in files if "private" in f or "?" in f], files)
        man = json.loads(pg.evaluate("async () => (await fetch(document.querySelector('link[rel=manifest]').href)).text()"))
        self.assertEqual((man["name"], man["display"]), ("LynkOmni Lite", "standalone")); self.assertEqual({i["sizes"] for i in man["icons"]}, {"192x192", "512x512"})


if __name__ == "__main__":
    unittest.main()
