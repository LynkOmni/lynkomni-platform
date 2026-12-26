"""LynkSurvey's small card on a business's own website (sdk/ask; catalog/feedback.v1.json website): tried in a real browser on a made-up shop page with a strict page policy."""
import base64, hashlib, os, re, subprocess, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); HERE = os.path.join(ROOT, "web", "site", "developers", "ask")
try: from playwright.sync_api import sync_playwright
except ImportError: sync_playwright = None


def read(n):
    with open(os.path.join(HERE, n), encoding="utf-8") as f: return f.read()


class Files(unittest.TestCase):
    def test_the_published_copy_is_the_present_one_and_the_guide_s_fingerprint_is_right(self):
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "ask", "build.mjs"), "--check"], capture_output=True).returncode, 0)
        sri = "sha384-" + base64.b64encode(hashlib.sha384(read("lynk-ask.js").encode()).digest()).decode(); self.assertEqual(re.search(r'integrity="([^"]+)"', read("README.md"))[1], sri); self.assertNotIn("@", read("README.md").replace("example@", ""))
    def test_it_sends_nothing_and_keeps_only_the_day(self):
        js = read("lynk-ask.js"); self.assertEqual(re.findall(r"cookie\s*=|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|postMessage|innerHTML|new Image", js), []); self.assertEqual(re.findall(r"localStorage\.setItem\(([^,]+), (.{31})", js), [("KEY", "String(Date.now() + days * DAY)")])


@unittest.skipUnless(sync_playwright, "needs the browser")
class InABrowser(unittest.TestCase):
    SURVEY = "https://shop.lynkomni.com/cornershop/surveys/LOSRV-1"
    def setUp(self):
        self.js = read("lynk-ask.js"); self.sri = "sha384-" + base64.b64encode(hashlib.sha384(self.js.encode()).digest()).decode(); self.pw = sync_playwright().start(); self.b = self.pw.chromium.launch(); self.c = self.b.new_context(viewport={"width": 390, "height": 740}); self.more, self.body, self.wrong, self.share = "", "", [], 100
        def answer(r):
            u = r.request.url
            if u.endswith("lynk-ask.js"): r.fulfill(body=self.js, content_type="text/javascript", headers={"Access-Control-Allow-Origin": "*"})
            elif "corner.example" in u: r.fulfill(content_type="text/html", headers={"Content-Security-Policy": "default-src 'none'; script-src https://corner.example"}, body=f'''<!doctype html><html lang="en"><meta charset="utf-8"><title>Corner shop</title><h1>Corner shop</h1><button id="buy">Buy</button>{self.body}<script src="https://corner.example/lynk-ask.js" integrity="{self.sri}" crossorigin="anonymous" defer data-survey="{self.SURVEY}" data-ask="Have you a moment?" data-yes="Yes" data-no="No" data-share="{self.share}" data-after="5" {self.more}></script>''')
            else: r.fulfill(body="<title>Survey</title>", content_type="text/html")
        self.c.route("**/*", answer); self.g = self.c.new_page(); self.g.on("pageerror", lambda e: self.wrong.append(str(e))); self.g.clock.install()
    def tearDown(self): self.b.close(); self.pw.stop(); self.assertEqual(self.wrong, [])
    def go(self): self.g.goto("https://corner.example/")
    def wait(self, s): self.g.clock.run_for(s * 1000)
    def card(self): return self.g.locator("section[aria-label='Have you a moment?']").count()
    def test_it_asks_once_no_is_as_large_as_yes_and_rests_ninety_days(self):
        self.go(); self.wait(4); self.assertEqual(self.card(), 0); self.wait(2); self.assertEqual(self.card(), 1); self.assertEqual(self.g.evaluate("document.activeElement.tagName"), "BODY", "it never takes the keyboard")
        a, b = self.g.locator("section a").bounding_box(), self.g.locator("section button").bounding_box(); self.assertEqual((round(a["width"]), round(a["height"])), (round(b["width"]), round(b["height"]))); self.assertGreaterEqual(a["height"], 44)
        x = self.g.locator("section").bounding_box(); self.assertTrue(x["x"] >= 0 and x["x"] + x["width"] <= 390 and x["y"] + x["height"] <= 740); self.g.click("section button"); self.assertEqual(self.card(), 0)
        self.go(); self.wait(60); self.assertEqual(self.card(), 0); self.wait(89 * 86400); self.go(); self.wait(6); self.assertEqual(self.card(), 0); self.wait(2 * 86400); self.go(); self.wait(6); self.assertEqual(self.card(), 1); self.assertEqual((self.c.cookies(), self.g.evaluate("Object.keys(localStorage)")), ([], ["lynk-ask"]))
    def test_yes_opens_the_survey_beside_the_shop(self):
        self.go(); self.wait(6)
        with self.g.expect_popup() as p: self.g.click("section a")
        self.assertEqual((p.value.url, self.g.url), (self.SURVEY, "https://corner.example/")); self.wait(1); self.assertEqual(self.card(), 0)
    def test_it_waits_while_somebody_types_and_never_shows_beside_a_password_or_a_card(self):
        self.body = "<input id='q'>"; self.go(); self.g.focus("#q"); self.wait(30); self.assertEqual(self.card(), 0); self.g.evaluate("document.activeElement.blur()"); self.wait(3); self.assertEqual(self.card(), 1); self.g.keyboard.press("Tab"); self.g.keyboard.press("Tab"); self.g.focus("section button"); self.g.keyboard.press("Escape"); self.assertEqual(self.card(), 0)
        for body in ("<input type=password>", "<input autocomplete=cc-number>", "<i data-lynk-quiet></i>"): self.body = body; self.g.evaluate("localStorage.clear()"); self.go(); self.wait(60); self.assertEqual(self.card(), 0, body)
    def test_a_share_a_call_and_a_false_address(self):
        self.more = 'data-when="call"'; self.go(); self.wait(60); self.assertEqual(self.card(), 0); self.assertEqual(self.g.evaluate("[LynkAsk.ask(), LynkAsk.ask()]"), [True, False]); self.assertEqual(self.card(), 1)
        self.more = ""; self.g.evaluate("localStorage.clear()"); self.js_share = self.SURVEY; self.SURVEY = "https://shop.lynkomni.com.example.org/x"; self.go(); self.wait(60); self.assertEqual(self.card(), 0); self.SURVEY = self.js_share
        self.c.add_init_script("Math.random = () => 0.2"); self.g.evaluate("localStorage.clear()"); self.share = 21; self.go(); self.wait(6); self.assertEqual(self.card(), 1, "the draw was 20 of 100"); self.g.evaluate("localStorage.clear()"); self.share = 20; self.go(); self.wait(6); self.assertEqual(self.card(), 0); self.share = 100; self.go(); self.wait(6); self.assertEqual(self.card(), 0, "drawn once, not on every page")


if __name__ == "__main__": unittest.main()
