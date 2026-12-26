"""COOKIE UPDATE (owner 2026-11-29, master blueprint 99, build table 99.6 section 5 row): everything a page or app keeps on a device
is in catalog/storage.v1.json; nothing else is kept; public hosts set no cookie; the one sign-in cookie is __Host-, Secure, HttpOnly,
SameSite Lax (Strict on staff and partner doors) and under 200 bytes; ts/src/storage.ts is the only code that touches browser
storage; Clear my settings never clears drafts, queued records or sign-in; the Cookies page is drawn from the register in every
language; every country pack carries its storage notes."""
import glob, json, os, re, subprocess, sys, unittest

from core import storage as ST

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = [f for f in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts"))]
TOUCH = re.compile(r"\b(localStorage|sessionStorage|indexedDB|document\.cookie|caches\.open|navigator\.storage)\b")


class Register(unittest.TestCase):
    def test_register_is_sound_and_generated_files_are_current(self):
        self.assertEqual(ST.problems(), [])
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "storage_register.py"), "--check"], check=True)
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "country_storage.py"), "--check"], check=True)

    def test_only_the_storage_part_touches_browser_storage(self):
        bad = [os.path.relpath(f, ROOT) for f in CODE if os.path.basename(f) not in ("storage.ts", "storageseal.ts") and TOUCH.search(open(f, encoding="utf-8").read())]
        self.assertEqual(bad, [], "keep things on a device only through ts/src/storage.ts keepValue and keptValue")

    def test_every_key_the_code_keeps_is_registered(self):
        keys = set()
        for f in CODE:
            src = open(f, encoding="utf-8").read()
            keys |= set(re.findall(r'"(lynkomni\.[a-z0-9_.]+)"', src)) - {"lynkomni.com", "lynkomni.php"}
            keys |= {k + "x" for k in re.findall(r'`(lynk\.[a-z]+\.)\$\{', src)}
        self.assertTrue(keys)
        unlisted = sorted(k for k in keys if not ST.item_for("local_storage", k))
        self.assertEqual(unlisted, [])

    def test_never_list_and_kinds(self):
        for n in ("third_party_cookies", "tracking_pixels", "fingerprinting", "cross_site_tracking", "advertising_cookies", "selling_data"):
            self.assertIn(n, ST.R["never"])
        self.assertFalse([i for i in ST.R["items"] if i["kind"] == "optional"], "nothing optional until the owner agrees it")
        cleared = {i["id"] for i in ST.clearable()}
        for keep in ("signin", "draft", "queue", "app_files"):
            self.assertNotIn(keep, cleared, "Clear my settings never clears sign-in, drafts or queued records")


class Cookies(unittest.TestCase):
    def test_signin_cookie(self):
        c = ST.signin_cookie("app.lynkomni.com", "q" * 43)
        for part in ("__Host-lynk_s=", "Secure", "HttpOnly", "Path=/", "SameSite=Lax"):
            self.assertIn(part, c)
        self.assertNotIn("Domain", c)
        self.assertLess(len(c.encode()), 200)
        self.assertIn("SameSite=Strict", ST.signin_cookie("staff.lynkomni.com", "q" * 43))
        self.assertIn("SameSite=Strict", ST.signin_cookie("partners.lynkomni.com", "q" * 43))
        self.assertIn("Max-Age=0", ST.clear_cookie("account.lynkomni.com"))
        for bad in ("lynkomni.com", "shop.lynkomni.com", "pay.lynkomni.com", "api.lynkomni.com"):
            with self.assertRaises(ValueError):
                ST.signin_cookie(bad, "q" * 43)
        with self.assertRaises(ValueError):
            ST.signin_cookie("app.lynkomni.com", "x" * 300)
        with self.assertRaises(ValueError):
            ST.signin_cookie("app.lynkomni.com", "a=b; Domain=lynkomni.com")

    def test_public_pages_never_set_a_cookie(self):
        self.assertTrue(ST.headers_allowed("lynkomni.com", ST.public_headers()))
        self.assertFalse(ST.headers_allowed("lynkomni.com", {"Set-Cookie": "x=1"}))
        self.assertFalse(ST.headers_allowed("app.lynkomni.com", {"Set-Cookie": "_ga=1"}))
        self.assertTrue(ST.headers_allowed("app.lynkomni.com", {"Set-Cookie": ST.signin_cookie("app.lynkomni.com", "q" * 43)}))
        with open(os.path.join(ROOT, "web", "site", "_headers"), encoding="utf-8") as f:
            self.assertNotIn("set-cookie", f.read().lower())


class Page(unittest.TestCase):
    def test_cookies_page_words_in_every_language(self):
        en = json.load(open(os.path.join(ROOT, "web", "emulators", "website", "strings.en.json"), encoding="utf-8"))
        need = [f"ws_ck_{i['id']}" for i in ST.R["items"]] + [f"ws_ck_never_{n}" for n in ST.R["never"]] + [f"ws_ck_kind_{k}" for k in ST.KINDS] + \
               [f"ws_ck_place_{i['place']}" for i in ST.R["items"]] + [f"ws_ck_keep_{i['keep']}" for i in ST.R["items"]] + ["ws_ck_none_optional", "ws_ck_clear"]
        self.assertEqual([k for k in need if k not in en], [])
        for f in glob.glob(os.path.join(ROOT, "web", "emulators", "website", "i18n", "*.json")):
            texts = json.load(open(f, encoding="utf-8"))["texts"]
            self.assertEqual([k for k in need if k not in texts], [], f)

    def test_the_page_is_built_and_linked(self):
        site = json.load(open(os.path.join(ROOT, "catalog", "site.v1.json"), encoding="utf-8"))
        self.assertIn("/legal/cookies", site["built"])
        src = open(os.path.join(ROOT, "ts", "src", "site.ts"), encoding="utf-8").read()
        self.assertIn('path === "/legal/cookies") return cookiesHtml', src)
        foot = open(os.path.join(ROOT, "ts", "src", "footer.ts"), encoding="utf-8").read()
        self.assertIn('"/legal/cookies#choices"', foot, "Privacy choices in the footer")


if __name__ == "__main__":
    unittest.main()
