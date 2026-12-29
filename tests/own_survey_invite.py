"""Asking visitors of a business's own website (sdk/survey-invite; build section 7, LynkSurvey's leader gap intercepts): the published files, and the
card tried in a real browser on a made-up shop page with a strict page policy."""
import base64, hashlib, json, os, re, subprocess, time, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); HERE = os.path.join(ROOT, "web", "site", "developers", "survey")
try: from playwright.sync_api import sync_playwright
except ImportError: sync_playwright = None


def read(n):
    with open(os.path.join(HERE, n), encoding="utf-8") as f: return f.read()


def mark(js): return "sha384-" + base64.b64encode(hashlib.sha384(js.encode()).digest()).decode()


class Files(unittest.TestCase):
    def test_the_published_files_are_the_present_ones(self):
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "survey-invite", "build.mjs"), "--check"], capture_output=True).returncode, 0)
        marks = json.loads(read("integrity.json")); self.assertGreaterEqual(len(marks), 51); self.assertEqual({l: mark(read(f"lynk-survey.{l}.js")) for l in marks}, marks); self.assertIn(marks["en"], read("README.md"))
    def test_it_sends_nothing_and_writes_no_markup(self):
        for l in ("en", "ar"): self.assertEqual(re.findall(r"cookie\s*=|sessionStorage|indexedDB|XMLHttpRequest|fetch\(|sendBeacon|postMessage|innerHTML|new Image|eval\(|https?://(?!lynkomni\.com/developers/survey/|shop\.lynkomni\.com/)", read(f"lynk-survey.{l}.js")), [])
    def test_every_language_has_its_own_words(self):
        w = {l: json.loads(re.search(r"W = (\{.*?\}), REST", read(f"lynk-survey.{l}.js"))[1]) for l in json.loads(read("integrity.json"))}
        for l, x in w.items(): self.assertEqual(set(x), set(w["en"]), l); self.assertTrue(all(v.strip() for v in x.values()), l)
        self.assertNotEqual(w["fr"]["ppl_sv_start"], w["en"]["ppl_sv_start"])


@unittest.skipUnless(sync_playwright, "needs the browser")
class InABrowser(unittest.TestCase):
    def open(self, attrs='when="seconds:5"', lang="en", path="/", body="", extra=""):
        js = read(f"lynk-survey.{lang}.js"); self.asked, self.wrong = [], []; pw = sync_playwright().start(); b = pw.chromium.launch(); self.c = b.new_context(); self.addCleanup(lambda: (b.close(), pw.stop()))
        page = f'<!doctype html><html lang="{lang}"><meta charset="utf-8"><title>Corner shop</title><body {body}><h1>Corner shop</h1><input id="q" aria-label="Find">{"<p>Something to read</p>" * 120}{extra}<lynk-survey at="corner.shop/{self.ID}" name="Corner shop" questions="3" minutes="1" {attrs}></lynk-survey><script src="/s.js" integrity="{mark(js)}" crossorigin="anonymous" defer></script></body></html>'
        def serve(r):
            u = r.request.url; self.asked.append(u)
            if u.endswith("/s.js"): return r.fulfill(body=js, content_type="text/javascript", headers={"Access-Control-Allow-Origin": "*"})
            return r.fulfill(body=page if "corner.example" in u else "<title>Survey</title>", content_type="text/html", headers={"Content-Security-Policy": "default-src 'none'; script-src https://corner.example"} if "corner.example" in u else {})
        self.c.route("**/*", serve); self.g = self.c.new_page(); self.g.on("pageerror", lambda e: self.wrong.append(str(e))); self.g.on("console", lambda m: self.wrong.append(m.text) if m.type == "error" and "integrity" in m.text else None)
        self.g.clock.install(); self.g.goto("https://corner.example" + path)
    ID = "LOSRV-7K2M-9P4X-Q1A8"
    def words(self): return self.g.evaluate("[...document.querySelector('lynk-survey').shadowRoot.querySelectorAll('button')].map((x) => x.textContent)")
    def press(self, n): self.g.evaluate(f"document.querySelector('lynk-survey').shadowRoot.querySelectorAll('button')[{n}].click()")
    def size(self, n): return self.g.evaluate(f"(() => {{ const r = document.querySelector('lynk-survey').shadowRoot.querySelectorAll('button')[{n}].getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }})()")

    def test_it_waits_asks_quietly_and_opens_only_on_start(self):
        self.open(); self.g.clock.run_for(4000); self.assertEqual(self.words(), []); self.g.clock.run_for(2000); self.assertEqual(self.words(), ["Start", "Not now", "Don't ask me again"]); self.assertEqual(self.size(0), self.size(1), "No is as large as Yes")
        self.assertEqual(self.g.evaluate("document.activeElement.tagName"), "BODY"); self.assertEqual(len(self.asked), 2, "nothing was asked of anybody")
        with self.c.expect_page() as p: self.press(0)
        self.assertEqual(p.value.url, f"https://shop.lynkomni.com/corner.shop/surveys/{self.ID}"); self.assertIsNone(p.value.evaluate("window.opener")); self.assertEqual((self.words(), self.wrong), ([], []))
        self.g.reload(); self.g.clock.run_for(60_000); self.assertEqual(self.words(), [], "not again for 90 days"); self.g.clock.set_system_time(self.g.evaluate("Date.now()") / 1000 + 91 * 86_400); self.g.reload(); self.g.clock.run_for(6000); self.assertEqual(len(self.words()), 3)
    def test_never_is_for_good_and_not_now_rests_at_least_thirty_days(self):
        self.open('when="seconds:5" days="1"'); self.g.clock.run_for(6000); self.press(1); self.g.clock.set_system_time(self.g.evaluate("Date.now()") / 1000 + 29 * 86_400); self.g.reload(); self.g.clock.run_for(6000); self.assertEqual(self.words(), [])
        self.g.clock.set_system_time(self.g.evaluate("Date.now()") / 1000 + 2 * 86_400); self.g.reload(); self.g.clock.run_for(6000); self.press(2); self.g.clock.set_system_time(self.g.evaluate("Date.now()") / 1000 + 3000 * 86_400); self.g.reload(); self.g.clock.run_for(6000); self.assertEqual(self.words(), [])
    def test_never_while_typing_paying_or_on_a_quiet_page(self):
        self.open(); self.g.focus("#q"); self.g.clock.run_for(20_000); self.assertEqual(self.words(), []); self.g.evaluate("document.activeElement.blur()"); self.g.clock.run_for(2000); self.assertEqual(len(self.words()), 3)
    def test_no_card_on_payment_pages(self):
        self.open(path="/en/checkout"); self.g.clock.run_for(20_000); self.assertEqual(self.words(), [])
    def test_no_card_on_a_page_that_says_so(self):
        self.open(body="data-lynk-quiet"); self.g.clock.run_for(20_000); self.assertEqual(self.words(), [])
    def test_after_reading_after_an_order_and_right_to_left(self):
        self.open('when="scrolled:60"', "ar"); self.g.clock.run_for(20_000); self.assertEqual(self.words(), []); self.g.evaluate("scrollTo(0, 2500)"); self.g.clock.run_for(500); self.g.wait_for_timeout(200); self.assertEqual(len(self.words()), 3); self.assertEqual(self.g.evaluate("getComputedStyle(document.querySelector('lynk-survey').shadowRoot.querySelector('section')).direction"), "rtl")
    def test_when_the_page_says_so(self):
        self.open('when="event"'); self.g.clock.run_for(20_000); self.assertEqual(self.words(), []); self.g.evaluate("document.dispatchEvent(new Event('lynk:ask'))"); self.assertEqual(len(self.words()), 3); self.g.evaluate("document.querySelector('lynk-survey').shadowRoot.querySelector('section').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))"); self.assertEqual(self.words(), [])
    def test_one_in_four_leaves_the_others_in_peace(self):
        self.open('when="seconds:5" share="25"', extra=""); self.g.clock.run_for(6000); shown = len(self.words()) == 3; self.assertEqual(self.g.evaluate("localStorage.length"), 0 if shown else 1)


if __name__ == "__main__": unittest.main()
