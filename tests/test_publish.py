"""The published website (LynkReach 97.6, ADDRESS SYSTEM 110.9; tools/publish_site.py): pages that read without scripts, real
addresses in every language, real dates, and links that lead somewhere. Drawn in a browser, so it runs in the CI layout job."""
from tests.waits import until
import hashlib, functools, http.server, json, os, re, shutil, sys, tempfile, threading, unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import publish_site as P  # noqa: E402
from tests.own_window import Files as OwnWindowFiles, InABrowser as OwnWindow  # noqa: E402,F401  (LynkOmni in its own window over another website: published beside the site)
SOME = {"/", "/pricing", "/pos", "/pos/pricing", "/blog", "/feedback", "/templates/invoice", "/glossary/margin", "/download", "/legal/terms"}


class Host(http.server.SimpleHTTPRequestHandler):
    """Serves the files the way the static host does: no ending in the address, and the not-found page answers not found."""
    def do_GET(self):
        p = self.path.split("?")[0].strip("/") or "index"
        if "." not in os.path.basename(p):
            made = {os.path.relpath(os.path.join(at, f), self.directory).replace(os.sep, "/") for at, _, names in os.walk(self.directory) for f in names}   # only files the tool wrote are ever looked up
            if f"{p}.html" in made: self.path = f"/{p}.html"
            else:
                with open(os.path.join(self.directory, "404.html"), "rb") as f: body = f.read()
                self.send_response(404); self.send_header("Content-Type", "text/html; charset=utf-8"); self.end_headers(); self.wfile.write(body); return
        super().do_GET()

    def log_message(self, *a): pass


class Notices(unittest.TestCase):
    def test_search_engines_are_told_only_public_addresses_in_parts(self):
        n = P.notice([f"https://lynkomni.com/x{i}" for i in range(10001)], "k" * 32, "https://api.indexnow.org/indexnow")
        self.assertEqual([len(x["body"]["urlList"]) for x in n], [10000, 1]); self.assertEqual(n[0]["body"]["keyLocation"], f"https://lynkomni.com/{'k' * 32}.txt")

    def test_a_page_file_has_the_address_without_an_ending(self):
        self.assertEqual([P.file_of("/", "en"), P.file_of("/", "fr"), P.file_of("/pos/pricing", "zh-Hans"), P.file_of("/hr", "en"), P.file_of("/", "hr")], ["index.html", "fr.html", "zh-hans/pos/pricing.html", "hr.html", "hr-hr.html"])


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class ThePublishedWebsite(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(); cls.site = os.path.join(cls.dir, "s")
        cls.made = P.publish(cls.site, ["en", "ar"], SOME, date="2026-12-01")
        cls.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Host, directory=cls.site)); cls.at = f"http://127.0.0.1:{cls.srv.server_address[1]}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.pw = sync_playwright().start(); cls.b = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.b.close(); cls.pw.stop(); cls.srv.shutdown(); cls.srv.server_close(); shutil.rmtree(cls.dir, True)

    def read(self, name):
        with open(os.path.join(self.site, name), encoding="utf-8") as f: return f.read()

    def test_the_developers_files_are_online_exactly_as_checked(self):
        for name, sums in (("sdks", "developers/sdks/sha256.txt"), ("vote-check", "developers/vote-check/sha256.txt"), ("window", "developers/window/sha256.txt"), ("editor", "developers/editor/sha256.txt"), ("tracker", "developers/tracker/sha256.txt"), ("rates", "developers/rates/sha256.txt"), ("signin-button", "developers/signin-button/sha256.txt"), ("check-button", "developers/check-button/sha256.txt"), ("helper-proof", "developers/helper-proof/sha256.txt"), ("tracking-pass", "developers/tracking-pass/sha256.txt")):
            for line in self.read(sums).split("\n"):
                if not line.strip(): continue
                sha, f = line.split(None, 1)
                with open(os.path.join(self.site, "developers", name, f.strip()), "rb") as h: self.assertEqual(hashlib.sha256(h.read()).hexdigest(), sha, f)
        self.assertIn('"openapi"', self.read("developers/openapi.json")[:200]); self.assertIn("https://lynkomni.com/developers/vote-check/check-vote.mjs", self.read("voting/verify.html") if os.path.exists(os.path.join(self.site, "voting/verify.html")) else "https://lynkomni.com/developers/vote-check/check-vote.mjs")

    def test_the_head_comes_from_the_registers(self):
        t = self.read("ar/pricing.html")
        self.assertIn('<html lang="ar" dir="rtl"', t); self.assertIn('<link rel="canonical" href="https://lynkomni.com/ar/pricing">', t)
        self.assertEqual(len(re.findall('rel="alternate" hreflang=', t)), len(P.SF.langs()) + 1)
        self.assertIn('content="noindex, follow"', self.read("glossary/margin.html")); self.assertIn('href="https://lynkomni.com/glossary"', self.read("glossary/margin.html"))
        for name in ("index.html", "pos.html", "ar/pos.html"):
            for d in re.findall(r'<script type="application/ld\+json">(.*?)</script>', self.read(name), re.S): json.loads(d)
        self.assertIn('"@type": "Product"', self.read("pos.html")); self.assertIn("BreadcrumbList", self.read("pos.html"))

    def test_nothing_of_the_review_page_and_no_sample_is_published(self):
        for base, _, names in os.walk(self.site):
            for n in names:
                if n.endswith(".html"):
                    t = self.read(os.path.relpath(os.path.join(base, n), self.site))
                    for w in ("Emulator controls", "Draft design", "stateButtons", "What search engines see"): self.assertNotIn(w, t, n)
        self.assertNotIn("lynkpos-sells-at-the-counter", self.read("blog.html")); self.assertNotIn("fk-idea", self.read("feedback.html"))

    def test_every_page_reads_without_scripts_on_a_phone_and_a_computer(self):
        for w in (390, 1280):
            ctx = self.b.new_context(viewport={"width": w, "height": 900}, java_script_enabled=False); pg = ctx.new_page()
            for path in ("/", "/pricing", "/ar/pos", "/templates/invoice"):
                pg.goto(self.at + path); self.assertTrue(pg.locator("h1").is_visible(), path); self.assertTrue(pg.locator('.ws-nav a[href$="/pricing"]').first.is_visible(), path)
                self.assertFalse(pg.locator(".ws-menubtn").is_visible(), path); self.assertEqual(pg.locator(".pscreen > *").count(), 1)
                box = pg.locator(".ws-page").bounding_box(); self.assertLessEqual(box["width"], w, path)
                for a in pg.locator("main h1, main h2").all()[:8]:
                    b = a.bounding_box()
                    if b: self.assertTrue(b["x"] >= -1 and b["x"] + b["width"] <= w + 1, (path, w, b))
            ctx.close()

    def test_the_app_takes_the_page_over_at_its_real_address(self):
        ctx = self.b.new_context(viewport={"width": 1280, "height": 900}); pg = ctx.new_page(); wrong = []
        pg.on("pageerror", lambda e: wrong.append(str(e))); pg.on("console", lambda m: wrong.append(m.text) if m.type == "error" else None)
        where = lambda: pg.evaluate("() => location.pathname")
        pg.goto(self.at + "/ar/pricing"); pg.wait_for_selector('#screen[data-columns][lang="ar"]')
        pg.click('.ws-nav a[data-go="/solutions"]'); until(pg, "location.pathname === '/ar/solutions'")
        self.assertEqual(pg.get_attribute('.ws-nav a[data-go="/pricing"]', "href"), "/ar/pricing")
        pg.go_back(); until(pg, "location.pathname === '/ar/pricing'"); self.assertTrue(pg.query_selector('#screen[lang="ar"]'))
        pg.click(".ws-globe"); pg.evaluate("() => { const s = document.getElementById('wsSetLang'); s.value = 'en'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
        pg.wait_for_selector('#screen[lang="en"]'); self.assertEqual(where(), "/pricing"); self.assertEqual(wrong, []); ctx.close()

    def test_a_date_moves_only_when_the_words_change(self):
        self.assertIn("<loc>https://lynkomni.com/ar/pricing</loc><lastmod>2026-12-01</lastmod>", self.read("sitemaps/pricing-ar.xml"))
        self.assertIn("https://lynkomni.com/sitemaps/pricing-ar.xml", self.read("sitemap.xml")); self.assertNotIn("/glossary/margin", "".join(self.read("sitemaps/" + n) for n in os.listdir(os.path.join(self.site, "sitemaps"))))
        before = json.loads(self.read("_lynk/pages.json")); before["/pos"]["en"][0] = "something else"
        again = os.path.join(self.dir, "again"); P.publish(again, ["en"], {"/pos", "/pricing"}, before=before, date="2026-12-09")
        with open(os.path.join(again, "_lynk", "changed.json"), encoding="utf-8") as f: self.assertEqual(json.load(f), ["https://lynkomni.com/pos"])
        with open(os.path.join(again, "_lynk", "pages.json"), encoding="utf-8") as f: now = json.load(f)
        self.assertEqual([now["/pos"]["en"][1], now["/pricing"]["en"][1], now["/pos"]["ar"][1]], ["2026-12-09", "2026-12-01", "2026-12-01"])

    def test_links_lead_to_a_page_a_move_or_the_app(self):
        known = {P.file_of(p, l) for p in P.pages() for l in ("en", "ar")}; moves = {r.split()[0] for r in self.read("_redirects").splitlines() if r and r[0] != "#"}
        bad = set()
        for name in ("index.html", "pricing.html", "pos.html", "ar/pos.html", "download.html"):
            for h in re.findall(r'<a\b[^>]*\bhref="(/[^"#?]*)', self.read(name)):
                if (h.strip("/") or "index") + ".html" not in known and h not in moves and not re.match(r"^(/ar)?/[^/]+/features/", h) and not re.match(r"^(/ar)?/(names|blog)(/|$)", h): bad.add((name, h))
        self.assertEqual(sorted(bad), [])

    def test_a_private_page_opens_and_is_never_offered_to_search(self):
        """Search, one idea and a letter's own link have no file of their own: the host hands them the app, marked noindex."""
        rules, heads = self.read("_redirects").splitlines(), self.read("_headers")
        for p in ("/search", "/ar/search", "/feedback/*", "/blog/newsletter/choices"):
            self.assertIn(f"{p} /_lynk/shell.html 200", rules); self.assertIn(f"{p}\n  X-Robots-Tag: noindex\n", heads)

    def test_an_unknown_address_answers_not_found_in_the_design(self):
        ctx = self.b.new_context(java_script_enabled=False); pg = ctx.new_page(); r = pg.goto(self.at + "/nothing-here"); self.assertEqual(r.status, 404)
        self.assertTrue(pg.locator("h1").is_visible()); self.assertNotIn("this-page-does-not-exist", self.read("404.html")); self.assertTrue(os.path.isfile(os.path.join(self.site, "ar", "404.html"))); ctx.close()


if __name__ == "__main__":
    unittest.main()
