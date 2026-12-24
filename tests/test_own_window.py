"""LynkOmni in its own window over a business's own website (sdk/window; build section 11): tried in a real browser on a made-up shop page with a strict page policy."""
import base64, hashlib, os, re, subprocess, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); HERE = os.path.join(ROOT, "web", "site", "developers", "window")
try: from playwright.sync_api import sync_playwright
except ImportError: sync_playwright = None


def read(n):
    with open(os.path.join(HERE, n), encoding="utf-8") as f: return f.read()


class Files(unittest.TestCase):
    def test_the_published_copy_is_the_present_one_and_the_guide_s_fingerprint_is_right(self):
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "window", "build.mjs"), "--check"], capture_output=True).returncode, 0)
        sri = "sha384-" + base64.b64encode(hashlib.sha384(read("lynk-window.js").encode()).digest()).decode(); self.assertEqual(re.search(r'integrity="([^"]+)"', read("README.md"))[1], sri)
    def test_it_keeps_nothing_and_sends_nothing(self):
        self.assertEqual(re.findall(r"cookie\s*=|localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|postMessage|innerHTML|new Image", read("lynk-window.js")), [])


@unittest.skipUnless(sync_playwright, "needs the browser")
class InABrowser(unittest.TestCase):
    PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><title>Corner shop</title><h1>Corner shop</h1><p><a id="pay" href="https://pay.lynkomni.com/link#abc" data-lynk><b>Pay</b></a> <a id="buy" href="https://shop.lynkomni.com/cornershop" data-lynk>Buy</a>
    <a id="false" href="https://pay.lynkomni.com.example.org/link" data-lynk>Pay</a> <a id="plain" href="https://pay.lynkomni.com/link#abc">Pay</a></p><script src="https://corner.example/lynk-window.js" integrity="%s" crossorigin="anonymous" defer></script></html>"""
    def setUp(self):
        js = read("lynk-window.js"); sri = "sha384-" + base64.b64encode(hashlib.sha384(js.encode()).digest()).decode(); self.pw = sync_playwright().start(); self.b = self.pw.chromium.launch(); self.c = self.b.new_context(viewport={"width": 1000, "height": 700}); self.wrong = []
        self.c.route("**/*", lambda r: r.fulfill(body=self.PAGE % sri, content_type="text/html", headers={"Content-Security-Policy": "default-src 'none'; script-src https://corner.example"}) if r.request.url == "https://corner.example/" else r.fulfill(body=js, content_type="text/javascript", headers={"Access-Control-Allow-Origin": "*"}) if r.request.url.endswith("lynk-window.js") else r.fulfill(body="<title>Page</title><h1>opened</h1>", content_type="text/html"))
        self.g = self.c.new_page(); self.g.on("pageerror", lambda e: self.wrong.append(str(e))); self.g.goto("https://corner.example/"); self.g.evaluate("() => { window.closed_ = []; document.addEventListener('lynk:closed', (e) => window.closed_.push(e.target.id)); }")
    def tearDown(self): self.b.close(); self.pw.stop(); self.assertEqual(self.wrong, [])
    def test_the_window_opens_over_the_shop_and_the_shop_hears_when_it_closes(self):
        with self.g.expect_popup() as p: self.g.click("#pay b")
        self.assertEqual((p.value.url, self.g.url), ("https://pay.lynkomni.com/link#abc", "https://corner.example/")); self.assertEqual(self.g.evaluate("closed_"), [])
        p.value.close(); self.g.wait_for_timeout(700); self.assertEqual(self.g.evaluate("[closed_[0], document.activeElement.id]"), ["pay", "pay"]); self.g.wait_for_timeout(900); self.assertEqual(self.g.evaluate("closed_"), ["pay"], "told once")
        self.assertEqual((self.c.cookies(), self.g.evaluate("localStorage.length + sessionStorage.length")), ([], 0))
    def test_the_same_window_is_used_again_and_the_keyboard_works(self):
        with self.g.expect_popup() as p: self.g.focus("#pay"); self.g.keyboard.press("Enter")
        p.value.wait_for_load_state()
        with self.g.expect_popup() as q: self.g.click("#buy")
        q.value.wait_for_load_state(); self.assertEqual(q.value.url, "https://shop.lynkomni.com/cornershop"); self.assertEqual(len([x for x in self.c.pages if not x.is_closed()]), 2, "never a pile of windows")
    def test_a_false_address_opens_nothing_of_ours_and_a_plain_link_stays_plain(self):
        for i in ("#false", "#plain"):
            self.g.goto("https://corner.example/"); self.g.click(i); self.g.wait_for_load_state(); self.assertEqual(self.g.evaluate("document.title"), "Page", i); self.assertEqual(len(self.c.pages), 1)
    def test_when_the_browser_says_no_the_link_still_works(self):
        self.g.evaluate("() => { window.open = () => null; }"); self.g.click("#pay"); self.g.wait_for_url("https://pay.lynkomni.com/link#abc")


if __name__ == "__main__": unittest.main()
