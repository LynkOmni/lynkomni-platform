"""EXTERNAL LINKS (owner 2026-12-08): every link that leaves LynkOmni goes only through ts/src/outlink.ts. It opens in a new tab with
no opener and no referrer, only after the notice that the person is leaving LynkOmni (every time). Inside LynkOmni means only the
hosts of catalog/addresses.v1.json. A device with no browser shows the address and its QR. The static part runs everywhere; the
browser part (OutsideLinksInTheBrowser) runs in the CI layout job."""
import json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import outlinks  # noqa: E402

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

PART = os.path.join("ts", "src", "outlink.ts")
EMU = os.path.join(ROOT, "web", "emulators")
DIST = os.path.join(EMU, "dist")


def sources():
    for folder in (os.path.join(ROOT, "ts", "src"), *[os.path.join(EMU, d) for d in os.listdir(EMU) if os.path.isdir(os.path.join(EMU, d)) and d not in ("dist", "__pycache__")]):
        for name in os.listdir(folder):
            if name.endswith((".ts", ".html")) and not name.endswith(".generated.ts"):
                path = os.path.join(folder, name)
                with open(path, encoding="utf-8") as f:
                    yield os.path.relpath(path, ROOT), f.read()


class OutsideLinkRules(unittest.TestCase):
    def test_only_the_part_opens_a_new_tab_or_a_window(self):
        bad = []
        for rel, text in sources():
            if rel == PART:
                continue
            for pattern in (r"[\"'`]_blank", r"window\.open\s*\(", r"rel=[\"']noopener", r"href=[\"']https?://", r"location\.(assign|href\s*=)", r"referrerpolicy"):
                if re.search(pattern, text):
                    bad.append(f"{rel}: {pattern}")
        self.assertEqual(bad, [], "an outside link is drawn only by ts/src/outlink.ts (outLinkHtml or outAddressHtml)")

    def test_the_register_names_the_hosts_and_the_rule(self):
        with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
            a = json.load(f)
        r = a["outside_links"]
        self.assertEqual(r["new_tab"], {"target": "_blank", "rel": "noopener noreferrer", "referrer_policy": "no-referrer"})
        self.assertEqual(r["ask"], "every_time")
        self.assertEqual(set(r["never_on"]), {"payment", "pin", "cash_count", "void", "refund", "signature", "fiscal"})
        self.assertEqual(outlinks.INSIDE, {h["host"] for h in a["hosts"]})
        for page in r["browser_pages"]:
            self.assertTrue(os.path.isdir(os.path.join(EMU, page)), page)

    def test_only_pages_in_a_browser_draw_outside_links_and_each_one_wires_the_notice(self):
        with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
            pages = set(json.load(f)["outside_links"]["browser_pages"])
        for d in sorted(os.listdir(EMU)):
            app = os.path.join(EMU, d, "app.ts")
            if not os.path.isfile(app):
                continue
            with open(app, encoding="utf-8") as f:
                src = f.read()
            draws = "outLinkHtml(" in src or "mainFooterHtml(" in src or "appMainFooter(" in src
            if draws:
                self.assertIn(d, pages, f"{d} has no browser: show the address and its QR with outAddressHtml")
                self.assertIn("wireOutLinks(", src, f"{d}: wire the leaving notice once with wireOutLinks")

    def test_the_footer_takes_the_part_for_its_social_links(self):
        with open(os.path.join(ROOT, "ts", "src", "footer.ts"), encoding="utf-8") as f:
            src = f.read()
        self.assertIn("out(s.href,", src)

    def test_the_generated_rules_and_vectors_are_current(self):
        before = {p: open(os.path.join(ROOT, p), encoding="utf-8").read() for p in ("ts/src/outlink.generated.ts", "contract/vectors/outlinks.v1.json")}
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "outlink_vectors.py")], check=True, capture_output=True, cwd=ROOT)
        for p, text in before.items():
            with open(os.path.join(ROOT, p), encoding="utf-8") as f:
                self.assertEqual(f.read(), text, f"{p} is stale: run python3 tools/outlink_vectors.py")

    def test_the_words_are_in_every_language(self):
        with open(os.path.join(ROOT, "web", "outlink", "strings.en.json"), encoding="utf-8") as f:
            en = json.load(f)
        keys = [k for k in en if k.startswith("ol_")]
        self.assertGreaterEqual(len(keys), 10)
        for name in os.listdir(os.path.join(ROOT, "web", "outlink", "i18n")):
            with open(os.path.join(ROOT, "web", "outlink", "i18n", name), encoding="utf-8") as f:
                pack = json.load(f)
            texts = pack.get("texts", pack)
            for k in keys:
                self.assertIn(k, texts, f"{name}: {k}")

    def test_look_alikes_and_non_web_addresses(self):
        self.assertTrue(outlinks.classify("https://lynk0mni.co/login")["look_alike"])
        self.assertTrue(outlinks.classify("https://lynkomni.com@example.io/")["look_alike"])
        self.assertFalse(outlinks.classify("https://x.com/LynkOmni")["look_alike"])
        self.assertTrue(outlinks.classify("https://pay.lynkomni.com/x")["inside"])
        for u in ("javascript:alert(1)", "data:text/html,x", "//example.org/"):
            self.assertFalse(outlinks.classify(u)["ok"], u)


@unittest.skipIf(sync_playwright is None or not os.path.isfile(os.path.join(DIST, "lynkomni-website.html")), "needs the browser and the built pages (CI layout job)")
class OutsideLinksInTheBrowser(unittest.TestCase):
    """On every page that draws outside links: each one carries the new-tab rules, a click shows the notice and never leaves at
    once, Stay closes it and gives the focus back, Continue opens a new tab with noopener and noreferrer."""
    def test_every_outside_link_asks_first(self):
        with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
            pages = json.load(f)["outside_links"]["browser_pages"]
        with sync_playwright() as p:
            b = p.chromium.launch()
            checked = 0
            for page in pages:
                path = os.path.join(DIST, f"lynkomni-{page}.html")
                if not os.path.isfile(path):
                    continue
                pg = b.new_page(viewport={"width": 1280, "height": 900})
                pg.add_init_script("window.__opened = []; window.open = (u, n, f) => { window.__opened.push([u, n, f]); return null; };")
                pg.goto("file://" + path)
                pg.wait_for_selector("html[data-ready]", state="attached")
                pg.wait_for_timeout(300)
                links = pg.locator("a[data-outlink]")
                bad = pg.evaluate("""(inside) => [...document.querySelectorAll('a[href^="http"]')].filter((a) => !a.hasAttribute('data-outlink') && !inside.includes(new URL(a.href).hostname)).map((a) => a.href)""", sorted(outlinks.INSIDE))
                self.assertEqual(bad, [], f"{page}: outside links not drawn by the part")
                if links.count() == 0:
                    pg.close()
                    continue
                a = links.first
                for attr, want in (("target", "_blank"), ("rel", "noopener noreferrer"), ("referrerpolicy", "no-referrer")):
                    self.assertEqual(a.get_attribute(attr), want, f"{page}: {attr}")
                a.evaluate("(el) => el.click()")      # a page's own first-visit card may lie over the footer

                self.assertTrue(pg.locator(".ol-ask").is_visible(), f"{page}: the notice shows first")
                self.assertEqual(pg.evaluate("window.__opened.length"), 0, f"{page}: nothing opens before Continue")
                pg.evaluate("""() => document.querySelector('.ol-ask [data-ol="stay"]').click()""")
                self.assertEqual(pg.locator(".ol-ask").count(), 0)
                self.assertEqual(pg.evaluate("window.__opened.length"), 0, f"{page}: Stay opens nothing")
                a.evaluate("(el) => el.click()")
                pg.evaluate("""() => document.querySelector('.ol-ask [data-ol="go"]').click()""")
                opened = pg.evaluate("window.__opened")
                self.assertEqual(len(opened), 1, page)
                self.assertEqual(opened[0][1:], ["_blank", "noopener,noreferrer"], page)
                checked += 1
                pg.close()
            b.close()
        self.assertGreaterEqual(checked, 2, "the website and at least one more page show outside links")


if __name__ == "__main__":
    unittest.main()
