"""The broken-link check of the website (ADDRESS SYSTEM UPDATE 110.9, build section 5): every page of lynkomni.com that is built is
opened, and every link on it that stays on the website must lead to a page that exists: a built page, a page planned for a later
step (it says so plainly) or Names A to Z. A link to anything else would open the not-found page, so it fails here. The designed
not-found and gone pages are checked too."""
import json
import os
import unittest
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-website.html")
try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover - the CI layout job has it
    sync_playwright = None


def known_paths():
    with open(os.path.join(ROOT, "catalog", "search.v1.json"), encoding="utf-8") as f:
        pages = [p for p in json.load(f)["pages"] if urlparse(p["url"]).hostname == "lynkomni.com"]
    built = sorted({p["breadcrumb"][-1] for p in pages if p["status"] == "built"})
    every = {p["breadcrumb"][-1] for p in pages}
    with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
        a = json.load(f)
    redirects = set(a["redirects"])
    gone = set(a["system"].get("gone", {}).get("paths", []))
    return built, every, redirects, gone


GO = "(p) => { const b = document.createElement('button'); b.dataset.go = p; document.body.append(b); b.click(); b.remove(); }"
LINKS = r"""() => { const out = new Set();
  for (const el of document.querySelectorAll('#screen [data-go]')) out.add(el.dataset.go);
  for (const el of document.querySelectorAll('#screen a[href^="/"]')) out.add(el.getAttribute('href'));
  return [...out]; }"""


class Registers(unittest.TestCase):
    def test_gone_addresses_are_never_pages(self):
        built, every, redirects, gone = known_paths()
        self.assertIn("/gps", gone)
        self.assertFalse(gone & every, "a removed address is never a page again")
        self.assertFalse(gone & redirects, "a removed address is gone, a moved one redirects; never both")

    def test_llms_file_is_current_and_names_only_public_names(self):
        text = open(os.path.join(ROOT, "web", "site", "llms.txt"), encoding="utf-8").read()
        self.assertTrue(text.startswith("# LynkOmni\n"))
        for engine in ("LynkMPay", "LynkCart", "LynkRecover"):
            self.assertNotIn(engine, text, "the internal payment engines are never promoted")
        self.assertIn("https://lynkomni.com/names", text)


@unittest.skipUnless(sync_playwright and os.path.isfile(DIST), "needs the browser and the built website")
class EveryLinkLeadsSomewhere(unittest.TestCase):
    def test_a_product_s_name_is_never_broken_in_two(self):
        """Seven product pages said "LynkSuppor" and "t" on the next line on a computer (seen 2026-12-25)."""
        with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f: pages = [p["page"] for p in json.load(f)["products"]]
        broken = """() => { const h = document.querySelector('#screen h1'), n = h && (h.querySelector('.lnm') || h.querySelector('.lname')); if (!n) return 'no name'; const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects().length > 1 || n.getBoundingClientRect().width > h.getBoundingClientRect().width + 1 ? n.textContent : ''; }"""
        with sync_playwright() as p:
            br = p.chromium.launch(); bad = []
            for w in (320, 390, 768, 1280, 1440):
                pg = br.new_page(viewport={"width": w, "height": 900}, reduced_motion="reduce"); pg.goto("file://" + os.path.join(os.path.dirname(DIST), "full", "lynkomni-website.html")); pg.wait_for_selector("html[data-ready]", state="attached", timeout=60000)
                for x in pages:
                    pg.evaluate(GO, x)
                    try: pg.wait_for_selector("#screen h1 .lnm, #screen h1 .lname", timeout=3000)   # names are marked just after the page is drawn
                    except Exception: pass   # the check below says "no name"
                    r = pg.evaluate(broken)
                    if r: bad.append((w, x, r))
                pg.close()
            br.close()
        self.assertEqual(bad, [])

    def test_every_link_on_every_built_page(self):
        built, every, redirects, gone = known_paths()
        bad, others = [], {}
        nf = json.load(open(os.path.join(ROOT, "web", "emulators", "website", "strings.en.json"), encoding="utf-8"))
        with sync_playwright() as p:
            br = p.chromium.launch()
            try:
                pg = br.new_page(viewport={"width": 1280, "height": 900})
                pg.goto("file://" + DIST)
                pg.wait_for_selector("html[data-ready]", state="attached")
                for path in built:
                    pg.evaluate(GO, path)
                    pg.wait_for_timeout(60)
                    for href in pg.evaluate(LINKS):
                        target = href.split("#")[0].split("?")[0] or "/"
                        if target not in every and target not in redirects:
                            others.setdefault(target, path)
                # an address no register lists (a blog post, a blog topic) must still open a real page, never not found
                for target, path in sorted(others.items()):
                    pg.evaluate(GO, target)
                    pg.wait_for_timeout(60)
                    if nf["ws_nf_title"] in pg.inner_text("#screen"):
                        bad.append(f"{path} -> {target}")
                # a link to one part of a page opens that page at that part
                pg.evaluate(GO, "/trust")
                pg.wait_for_timeout(60)
                pg.locator('#screen [data-go="/trust/security#notifications"]').first.click()
                pg.wait_for_timeout(120)
                self.assertTrue(pg.locator("#notifications").is_visible())
                # the designed pages: a removed address says gone, anything unknown says not found, both with ways on
                pg.evaluate(GO, "/gps")
                pg.wait_for_timeout(60)
                self.assertIn(nf["ws_gone_title"], pg.inner_text("#screen"))
                pg.evaluate(GO, "/no-such-page")
                pg.wait_for_timeout(60)
                self.assertIn(nf["ws_nf_title"], pg.inner_text("#screen"))
                self.assertGreaterEqual(pg.evaluate("() => document.querySelectorAll('#screen .ws-wayon [data-go], #screen .ws-wayon a').length"), 3)
            finally:
                br.close()
        self.assertEqual(bad, [], "links to pages that do not exist")


if __name__ == "__main__":
    unittest.main()
