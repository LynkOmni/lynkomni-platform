"""The website lynkomni.com (build section 5; catalog/site.v1.json): every page comes from the registers. Every product has its page
(or its own host), its prices come only from billing in whole cents, a regulated product is gated by its licensed partner, every
built page has its title and description in every language, the sitemap lists only built pages, and the page part types nothing
by hand (no price, no Lynk name, no address outside the registers)."""
import json, os, re, subprocess, sys, unittest
from decimal import Decimal
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
from services import billing  # noqa: E402
from core.regions import SERVICES  # noqa: E402
import build_data  # noqa: E402

SITE = json.load(open(os.path.join(ROOT, "catalog", "site.v1.json"), encoding="utf-8"))
SEARCH = json.load(open(os.path.join(ROOT, "catalog", "search.v1.json"), encoding="utf-8"))
SRC = re.sub(r"/\*.*?\*/|//[^\n]*", "", open(os.path.join(ROOT, "ts", "src", "site.ts"), encoding="utf-8").read(), flags=re.S)   # the code, without its comments
WORDS = os.path.join(ROOT, "web", "emulators", "website")


class Site(unittest.TestCase):
    def test_files_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "site_files.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_product_and_its_prices_from_billing(self):
        d = build_data.site()["site"]
        self.assertEqual({p["family"] for p in d["products"]}, set(billing.FAMILIES))
        for p in d["products"]:
            prices = billing.FAMILIES[p["family"]][3]
            self.assertEqual(p["cents"], [int(Decimal(str(x)) * 100) for x in prices], p["family"])
            self.assertEqual(p["tiers"], list(billing.FAMILIES[p["family"]][2]))
            self.assertEqual(p["cents"][0], 0, f"{p['family']}: every product starts free")

    def test_gates_are_real_services(self):
        for fam, service in SITE["gates"].items():
            if fam == "rule":
                continue
            self.assertIn(fam, billing.FAMILIES)
            self.assertIn(service, SERVICES)

    def test_built_pages_have_words_in_every_language(self):
        built = [p for p in SEARCH["pages"] if p["status"] == "built"]
        self.assertTrue(any(p["url"] == "https://lynkomni.com/pricing" for p in built))
        self.assertTrue(all(urlparse(p["url"]).hostname == "lynkomni.com" for p in built))   # whole host name, never a prefix
        packs = {f[:-5]: json.load(open(os.path.join(WORDS, "i18n", f), encoding="utf-8"))["texts"] for f in os.listdir(os.path.join(WORDS, "i18n"))}
        self.assertEqual(len(packs), 51)   # 50 languages, Serbian in Cyrillic and Latin
        for p in built:
            if p["kind"] == "product":
                self.assertIn("plain_key", p)                       # the title is the Lynk name and its plain word (names register)
                continue
            for lang, words in packs.items():
                self.assertTrue(words.get(p["title_key"]) and words.get(p["description_key"]), f"{lang}: {p['url']}")

    def test_sitemap_lists_only_built_pages(self):
        text = open(os.path.join(ROOT, "web", "site", "sitemap.xml"), encoding="utf-8").read()
        locs = re.findall(r"<loc>([^<]+)</loc>", text)
        from tools.site_files import docs_urls
        built = [p for p in SEARCH["pages"] if p["status"] == "built"]
        own = [p for p in built if p["kind"] == "product"]                  # each product's own Pricing page is listed too (110.9)
        self.assertEqual(len(locs), (len(built) + len(own) + len(docs_urls())) * 51)      # and LynkDoc's guides, lists and the APIs that answer
        self.assertNotIn("https://lynkomni.com/about/leadership</loc>", text)
        robots = open(os.path.join(ROOT, "web", "site", "robots.txt"), encoding="utf-8").read()
        self.assertIn("Sitemap: https://lynkomni.com/sitemap.xml", robots)

    def test_nothing_typed_by_hand(self):
        self.assertIsNone(re.search(r"\$\s?\d", SRC), "no typed price")
        names = re.findall(r"Lynk[A-Z][A-Za-z]+", SRC)
        self.assertTrue(set(names) <= {"LynkOmni"}, f"no typed product name: {set(names)}")
        self.assertNotIn("parseFloat", SRC)


    def test_a_product_still_being_built_is_never_shown_as_working(self):
        """Lynk Build M, 24 December 2026: the Availability page said LynkCCTV and others worked in every country before they were built."""
        from core import build_sections as B
        homes = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8"))["home_sections"]
        soon = {p["family"] for p in build_data.site()["site"]["products"] if p.get("soon")}
        self.assertEqual(soon, {f for f in homes if f not in ("lynkcheckout", "lynkmpay", "lynkrecover") and homes[f] != "14" and B.status(homes[f]) != "locked"})
        self.assertFalse(soon & {"lynkpos", "lynkacc", "lynkcrm", "lynkfiles"}); self.assertIn("lynkcctv", soon)


if __name__ == "__main__":
    unittest.main()
