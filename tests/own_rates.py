"""LynkExchange's rates on a business's own website (sdk/rates; build section 11, row 65.9): the published files, and the rates tried in a real browser
on a made-up shop page with a strict page policy."""
import base64, hashlib, json, os, re, subprocess, time, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); HERE = os.path.join(ROOT, "web", "site", "developers", "rates")
try: from playwright.sync_api import sync_playwright
except ImportError: sync_playwright = None


def read(n):
    with open(os.path.join(HERE, n), encoding="utf-8") as f: return f.read()
def mark(js): return "sha384-" + base64.b64encode(hashlib.sha384(js.encode()).digest()).decode()
def row(a, b, top, bottom, at): return {"id": f"{a}-{b}", "from_currency": a, "to_currency": b, "rate_top": top, "rate_bottom": bottom, "at": int(at)}


class Files(unittest.TestCase):
    def test_the_published_files_are_the_present_ones(self):
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "rates", "build.mjs"), "--check"], capture_output=True).returncode, 0)
        marks = json.loads(read("integrity.json")); self.assertGreaterEqual(len(marks), 50); self.assertEqual({l: mark(read(f"lynk-rates.{l}.js")) for l in marks}, marks); self.assertIn(marks["en"], read("README.md"))
    def test_it_keeps_nothing_and_every_language_has_its_words(self):
        for l in json.loads(read("integrity.json")):
            js = read(f"lynk-rates.{l}.js"); self.assertEqual(re.findall(r"cookie\s*=|localStorage|sessionStorage|indexedDB|XMLHttpRequest|sendBeacon|postMessage|innerHTML|eval\(|https?://(?!lynkomni\.com/developers/rates/)|/\*@", js), [], l)
            w = json.loads(re.search(r"W = (\{.*?\}), FRESH_S = 3600,", js)[1]); self.assertTrue(len(w) == 4 and all(w.values()) and "{time}" in w["xb_changed"], l)


@unittest.skipUnless(sync_playwright, "needs the browser")
class InABrowser(unittest.TestCase):
    def show(self, records, lang="en"):
        js, wrong = read(f"lynk-rates.{lang}.js"), []; pw = sync_playwright().start(); b = pw.chromium.launch(); self.addCleanup(lambda: (b.close(), pw.stop())); c = b.new_context(viewport={"width": 320, "height": 600}); asked = []
        def serve(r):
            u = r.request.url; asked.append(u)
            if u == "https://corner.example/": return r.fulfill(content_type="text/html", headers={"Content-Security-Policy": "default-src 'none'; script-src https://corner.example; connect-src https://corner.example; style-src 'none'"},
                                                                body=f'<!doctype html><html lang="{lang}"><meta charset="utf-8"><title>Corner shop</title><body><lynk-rates src="/rates"></lynk-rates><script src="/r.js" integrity="{mark(js)}" crossorigin="anonymous" defer></script>')
            if u.endswith("/r.js"): return r.fulfill(body=js, content_type="text/javascript", headers={"Access-Control-Allow-Origin": "*"})
            return r.fulfill(body=json.dumps({"records": records}), content_type="application/json")
        c.route("**/*", serve); g = c.new_page(); g.on("pageerror", lambda e: wrong.append(str(e))); g.goto("https://corner.example/")
        for _ in range(100):
            if g.evaluate("!!document.querySelector('lynk-rates').shadowRoot?.querySelector('h3')"): break
            time.sleep(0.05)
        self.assertEqual(wrong, []); self.assertTrue(all(u.startswith("https://corner.example/") for u in asked)); self.assertLessEqual(g.evaluate("document.documentElement.scrollWidth"), 320)
        root = "document.querySelector('lynk-rates').shadowRoot"; self.assertEqual((c.cookies(), g.evaluate("localStorage.length")), ([], 0))
        return g.evaluate(f"[...{root}.querySelectorAll('tr')].map((x) => [...x.children].map((y) => y.textContent.replace(/\\u00a0/g, ' ')))"), g.evaluate(f"[...{root}.querySelectorAll('p')].map((x) => x.textContent)"), g.evaluate(f"{root}.querySelector('section').dir")
    def test_figures_worked_by_hand(self):
        """1 USD = 100 cents x 13.5 = 1,350.00 RWF. 1 RWF = 0.074 cents, so 1,000 RWF = 74.07 cents = 0.7407 USD: below 1, so four figures. 1 USD = 0.92 EUR, so 100 USD = 92.00 EUR. One rate is an hour and a minute old."""
        now = time.time(); rows, notes, dir_ = self.show([row("USD", "RWF", 1350, 100, now - 60), row("RWF", "USD", 100, 1350, now - 60), row("USD", "EUR", 92, 100, now - 60), row("GBP", "EUR", 117, 100, now - 3660), {"id": "x"}])
        self.assertEqual(rows, [["USD 1", "RWF 1,350.00"], ["RWF 1,000", "USD 0.7407"], ["USD 100", "EUR 92.00"]]); self.assertEqual((notes[0], len(notes), dir_), ("At the mid-market rate", 2, "ltr")); self.assertIn("Changed at", notes[1])
    def test_nothing_fresh_says_so(self): self.assertEqual(self.show([row("USD", "EUR", 92, 100, time.time() - 9000)])[:2], ([], ["This rate is old."]))
    def test_a_right_to_left_language(self):
        rows, notes, dir_ = self.show([row("USD", "EUR", 92, 100, time.time())], "ar"); self.assertEqual((len(rows), dir_), (1, "rtl")); self.assertNotIn("mid-market", notes[0])


if __name__ == "__main__": unittest.main()
