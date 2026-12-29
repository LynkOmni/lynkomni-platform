"""A LynkOmni tracker on a business's own website (sdk/tracker; build section 11, row 72.9): the published files, and the tracker tried in a
real browser on a made-up shop page with a strict page policy, with a real answer of the API."""
import base64, hashlib, json, os, re, subprocess, sys, time, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); HERE = os.path.join(ROOT, "web", "site", "developers", "tracker"); sys.path.insert(0, ROOT)
try: from playwright.sync_api import sync_playwright
except ImportError: sync_playwright = None
from tests.own_rates import Files as RateFiles, InABrowser as RatesInABrowser  # noqa: E402,F401  (LynkExchange's rates on a shop's own page run in the same CI part)


def read(n):
    with open(os.path.join(HERE, n), encoding="utf-8") as f: return f.read()


def mark(js): return "sha384-" + base64.b64encode(hashlib.sha384(js.encode()).digest()).decode()


def answer(events):
    """What the API's tracking.read gives a customer for one order, from the real tracker."""
    from services.tracking import Tracking
    t = Tracking(); [t.apply({"type": k, "payload": v, "at": f"2026-12-25T10:0{i}:00Z"}, owner="m") for i, (k, v) in enumerate(events)]; (kind, record), = t.recs; v = t.view(kind, record, "customer"); return {"id": "o1", "kind": kind, "tracker": v}


class Files(unittest.TestCase):
    def test_the_published_files_are_the_present_ones(self):
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "tracker", "build.mjs"), "--check"], capture_output=True).returncode, 0)
        marks = json.loads(read("integrity.json")); self.assertGreaterEqual(len(marks), 50); self.assertEqual({l: mark(read(f"lynk-tracker.{l}.js")) for l in marks}, marks); self.assertIn(marks["en"], read("README.md"))
    def test_it_keeps_nothing_asks_only_the_shop_and_writes_no_markup(self):
        for l in ("en", "ar"): self.assertEqual(re.findall(r"cookie\s*=|localStorage|sessionStorage|indexedDB|XMLHttpRequest|sendBeacon|postMessage|innerHTML|new Image|eval\(|https?://(?!lynkomni\.com/developers/tracker/)", read(f"lynk-tracker.{l}.js")), [])
    def test_every_language_has_its_own_words(self):
        w = {l: json.loads(re.search(r'W = (\{.*?\}), EVERY', read(f"lynk-tracker.{l}.js"))[1]) for l in json.loads(read("integrity.json"))}
        for l, x in w.items(): self.assertEqual(set(x), set(w["en"]), l); self.assertTrue(all(v and v.strip() for v in x.values()), l); self.assertIn("{time}", x["trk_eta"], l)
        self.assertNotEqual(w["fr"]["trk_delivered"], w["en"]["trk_delivered"])


@unittest.skipUnless(sync_playwright, "needs the browser")
class InABrowser(unittest.TestCase):
    PAGE = '<!doctype html><html lang="%s"><meta charset="utf-8"><title>Corner shop</title><body style="font-family:serif;color:rgb(20,60,90)"><h1>Corner shop</h1><lynk-tracker src="/mine/1/tracker" name="Order 1042"></lynk-tracker><script src="/t.js" integrity="%s" crossorigin="anonymous"></script></body></html>'
    def open(self, lang="en"):
        js = read(f"lynk-tracker.{lang}.js"); self.asked, self.wrong, self.now, self.status = [], [], None, 200; self.pw = sync_playwright().start(); self.b = self.pw.chromium.launch(); c = self.c = self.b.new_context(); self.addCleanup(lambda: (self.b.close(), self.pw.stop()))
        def serve(r):
            u = r.request.url; self.asked.append(u)
            if u == "https://corner.example/": return r.fulfill(body=self.PAGE % (lang, mark(js)), content_type="text/html", headers={"Content-Security-Policy": "default-src 'none'; script-src https://corner.example; connect-src https://corner.example; style-src-attr 'unsafe-inline'"})
            if u.endswith("/t.js"): return r.fulfill(body=js, content_type="text/javascript", headers={"Access-Control-Allow-Origin": "*"})
            return r.fulfill(status=self.status, body=json.dumps(self.now), content_type="application/json")
        c.route("**/*", serve); self.g = c.new_page(); self.g.on("pageerror", lambda e: self.wrong.append(str(e))); self.g.on("console", lambda m: self.wrong.append(m.text) if m.type == "error" and "Content Security" in m.text else None)
    def until(self, what):
        for _ in range(100):                                                                                    # the shop's page policy lets nobody evaluate text in a loop, so it is asked from here
            if self.g.evaluate(what): return
            time.sleep(0.05)
        self.fail(what)
    def go(self, v): self.now = v; self.g.goto("https://corner.example/"); self.until("document.querySelector('lynk-tracker').shadowRoot.querySelector('li')")
    def steps(self): return self.g.evaluate("[...document.querySelector('lynk-tracker').shadowRoot.querySelectorAll('li')].map((x) => [x.firstChild.textContent, 'done' in x.dataset, x.getAttribute('aria-current')])")
    def test_an_order_on_the_shops_own_page_in_its_own_look(self):
        self.open(); self.go(answer([("OrderSentToKitchen", {"order_id": "o1", "lines": [{"line_no": 1}, {"line_no": 2}]}), ("KitchenItemReady", {"order_id": "o1", "line_no": 1})])); s = self.steps()
        self.assertEqual([x[0] for x in s[:2]], ["Order placed", "Being prepared"]) if s[0][0] == "Order placed" else self.assertTrue(s[0][1]); self.assertIn("2026", self.g.evaluate("document.querySelector('lynk-tracker').shadowRoot.querySelector('time').textContent")); self.assertEqual(sum(x[2] == "step" for x in s), 1); self.assertFalse(s[-1][1])
        self.assertEqual(self.g.evaluate("[getComputedStyle(document.querySelector('lynk-tracker').shadowRoot.querySelector('h3')).fontFamily, getComputedStyle(document.querySelector('lynk-tracker').shadowRoot.querySelector('li')).color, document.querySelector('lynk-tracker').shadowRoot.querySelector('h3').textContent]"), ["serif", "rgb(20, 60, 90)", "Order 1042"])
        self.assertTrue(all(u.startswith("https://corner.example/") for u in self.asked), self.asked); self.assertEqual((self.c.cookies(), self.g.evaluate("localStorage.length + sessionStorage.length"), self.wrong), ([], 0, []))
    def test_it_follows_and_stops_at_the_end_and_stays_when_the_shop_does_not_answer(self):
        a = [("OrderSentToKitchen", {"order_id": "o1", "lines": [{"line_no": 1}]})]; self.open(); self.g.clock.install(); self.go(answer(a)); self.g.evaluate("() => { window.moved = []; window.lost = 0; addEventListener('lynk:moved', (e) => moved.push(e.detail.ended)); addEventListener('lynk:unreachable', () => lost++); }")
        self.status = 503; self.g.clock.run_for(61_000); self.until("lost === 1"); self.assertTrue(self.steps()[0][1])                                             # what was shown stays
        self.status = 200; self.now = answer(a + [("KitchenItemReady", {"order_id": "o1", "line_no": 1}), ("PickupHandedOver", {"order_id": "o1"})]); self.g.clock.run_for(121_000); self.until("moved.length === 1"); self.assertEqual(self.g.evaluate("moved"), [True])
        n = len(self.asked); self.g.clock.run_for(600_000); self.assertEqual(len(self.asked), n, "an ended item is not asked for again")
    def test_right_to_left_and_a_false_answer(self):
        self.open("ar"); v = answer([("OrderSentToKitchen", {"order_id": "o1", "lines": [{"line_no": 1}]})]); v["tracker"]["steps"].append({"id": "<img src=x onerror=alert(1)>", "done": True}); self.go(v)
        self.assertEqual(self.g.evaluate("getComputedStyle(document.querySelector('lynk-tracker').shadowRoot.querySelector('ol')).direction"), "rtl"); self.assertEqual(self.g.evaluate("document.querySelector('lynk-tracker').shadowRoot.querySelectorAll('img').length"), 0); self.assertNotIn("img", str(self.steps())); self.assertEqual(self.wrong, [])


if __name__ == "__main__": unittest.main()
