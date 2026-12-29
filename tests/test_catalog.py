import os
"""One product catalog, one address map and one contacts map (review P1, A0 and M0, agreed 2026-11-07).
The footer, billing, visuals and every email address in the code must agree with them."""
import json, pathlib, re, sys, unittest
from urllib.parse import urlsplit
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from services import billing

def load(name): return json.loads((ROOT / "catalog" / name).read_text())
PRODUCTS, ADDR, CONTACTS = load("products.v1.json"), load("addresses.v1.json"), load("contacts.v1.json")
FOOTER = (ROOT / "ts" / "src" / "footer.ts").read_text()
HOSTS = {h["host"] for h in ADDR["hosts"]}
PATHS = set(ADDR["website_paths"]) | set(ADDR["redirects"])

def known(href):
    if href.startswith("https://"): return urlsplit(href).hostname in HOSTS     # the whole host name, never a piece of the address
    if urlsplit("https://" + href).hostname == "account.lynkomni.com": return True
    return href in PATHS

class Catalog(unittest.TestCase):
    def test_every_billing_family_once_with_its_picture(self):
        fams = [p["family"] for p in PRODUCTS["products"]]
        self.assertEqual(sorted(fams), sorted(billing.FAMILIES)); self.assertEqual(len(fams), len(set(fams)))
        needs = {n["id"] for n in json.loads((ROOT / "visuals" / "needs.v1.json").read_text())["needs"]}
        for p in PRODUCTS["products"]:
            self.assertIn(p["illustration"], needs, p["family"])
            self.assertTrue(known(p["page"]), p["page"])

    def test_footer_products_match_the_catalog(self):
        """Every product with a footer place is in the footer once, linked to its page, in the column that suits it (Products,
        Solutions or Developers); the Products column holds only products."""
        shown = re.findall(r'brand\("([a-z]+)", "Lynk\w+", "([^"]+)"\)', FOOTER)
        pages = {}
        for p in PRODUCTS["products"]:
            if p["footer_id"]:
                pages.setdefault(p["footer_id"], set()).add(p["page"])
        # LynkMotion's three ladders (Land, Sea, Air) share one footer link, to their common page /motion (LOCATION UPDATE, 2026-11-26)
        want = {fid: (ps.pop() if len(ps) == 1 else os.path.commonpath(sorted(ps))) for fid, ps in pages.items()}
        for fid, page in want.items():
            self.assertEqual([h for i, h in shown if i == fid], [page], fid)
        start = FOOTER.index('id: "products"'); col = FOOTER[start:FOOTER.index("{ id:", start)]
        self.assertTrue(set(re.findall(r'brand\("([a-z]+)"', col)) <= set(want))

    def test_every_footer_link_is_a_known_address(self):
        for href in re.findall(r'(?:brand|txt)\([^)]*"((?:/|https://)[^"]*)"\)', FOOTER):
            self.assertTrue(known(href.split("#")[0]), href)   # a part of a page (#choices) belongs to its page's address

    def test_every_product_app_place_is_in_the_address_map(self):
        """Blueprint 43 D: one address map. A product's place in the Business app must be a registered app path,
        and a product on its own host must be a registered host."""
        for p in PRODUCTS["products"]:
            app = p["app"]
            if app.startswith("https://"): self.assertIn(urlsplit(app).hostname, HOSTS, p["family"]); self.assertIn(urlsplit(app).path, ("", "/"), p["family"])
            else:
                self.assertEqual(urlsplit("https://" + app).hostname, "app.lynkomni.com", app)
                self.assertIn(app[len("app.lynkomni.com"):], ADDR["app_paths"], p["family"])

    def test_redirects_land_on_real_pages(self):
        for old, new in ADDR["redirects"].items():
            self.assertIn(new, ADDR["website_paths"], old)
            self.assertNotIn(old, ADDR["website_paths"], old)

class Contacts(unittest.TestCase):
    def test_the_agreed_counts(self):
        self.assertEqual(len(CONTACTS["inbound"]), 32)           # the 28 Google Groups (blueprint section 39), the 3 company addresses agreed on 28 November 2026 and ideas@ (FEEDBACK UPDATE, 17 December 2026)
        self.assertEqual(len(CONTACTS["senders"]), 9)            # 8 on mail. and 1 on news.
        self.assertTrue(all(s["address"].endswith(("@notify.lynkomni.com", "@news.lynkomni.com")) for s in CONTACTS["senders"]))

    def test_every_shown_address_has_a_page(self):
        for c in CONTACTS["inbound"]:
            if c["shown_on"]: self.assertTrue(known(c["shown_on"]), c)

    def test_no_reply_is_only_for_codes_and_alerts(self):
        nr = [s for s in CONTACTS["senders"] if s["address"].startswith("no-reply@")]
        self.assertEqual(len(nr), 1); self.assertIn("sign-in codes and security alerts only", nr[0]["sends"])

    def test_every_address_in_the_code_is_in_the_map(self):
        listed = {c["address"] for c in CONTACTS["inbound"]} | {s["address"] for s in CONTACTS["senders"]} | {CONTACTS["owner_inbox"], CONTACTS["emergency_admin"]}
        pat = re.compile(r"\b[a-z][a-z-]*@(?:mail\.|news\.|in\.)?(?:lynkomni|cruxomni)\.com\b")
        for p in CONTACTS["patterns"]:                       # reply and email-in addresses are patterns (CONNECT UPDATE 71.7)
            listed |= set(pat.findall(p["address"]))
        for f in list(ROOT.glob("services/*.py")) + list(ROOT.glob("ts/src/*.ts")) + list(ROOT.glob("providers/*.json")) + list(ROOT.glob("brand/*.py")):
            for a in pat.findall(f.read_text(errors="ignore")):
                self.assertIn(a, listed, f"{a} in {f.name}")

class BlueprintNumbers(unittest.TestCase):
    def test_numbers_come_from_the_code(self):
        sys.path.insert(0, str(ROOT / "tools")); import blueprint_numbers as bn
        n = bn.numbers()
        self.assertEqual(n["billing_families"], len(billing.FAMILIES)); self.assertTrue(n["version"].startswith("v0."))
        self.assertIn("stage3", n["ecosystem_revenue"])

if __name__ == "__main__": unittest.main()
