"""The address system (owner approved 9 December 2026, master blueprint section 110, v0.182.0): every host and path in
catalog/addresses.v1.json follows the address rules, every old address has its one-step permanent redirect, retired hosts forward
forever, every product has the same word on the website and in the app on both sides, and the 12 word fixes stay applied."""
import os
import re
import sys
import unittest
from urllib.parse import urlsplit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import addresses as A  # noqa: E402


class AddressSystem(unittest.TestCase):
    def test_the_map_has_no_problems(self):
        self.assertEqual(A.problems(), [])

    def test_the_rules_catch_bad_paths(self):
        for bad, why in (("/Pricing", "capital letter"), ("/my_page", "underscore"), ("/pricing/", "trailing slash"), ("/page.html", "file ending or dot"),
                         ("/a/b/c/d/e", "5 levels deep"), ("/users/{email}", "private value email"), ("/reset/{token}", "private value token"), ("/pay/0781234567", "private value in the address"), ("/u/grace@example.com", "private value in the address"),
                         ("/news/2026-12-09", "date")):
            self.assertIn(why, A.path_problems(bad), bad)
        self.assertEqual(A.path_problems("/e/accounting/tax/returns/{LOINV}"), [])
        self.assertEqual(A.path_problems("/{username}/feed.xml"), [])
        self.assertEqual(A.path_problems("/business/settings/forward-by-email"), [], "a page about email is fine")

    def test_old_addresses_move_in_one_step(self):
        cases = {("lynkomni.com", "/vcard"): "/cards", ("lynkomni.com", "/ai"): "/assistant", ("lynkomni.com", "/bet"): "/betting",
                 ("lynkomni.com", "/grow"): "/marketing", ("lynkomni.com", "/rewards"): "/loyalty",
                 ("app.lynkomni.com", "/sell"): "/pos", ("app.lynkomni.com", "/sell/payment"): "/pos/payment",
                 ("app.lynkomni.com", "/e/sell/sales"): "/e/pos/sales", ("app.lynkomni.com", "/business/growth/promotions"): "/marketing/promotions",
                 ("app.lynkomni.com", "/chats/{LOCNV}"): "/chat/{LOCNV}", ("app.lynkomni.com", "/job"): "/jobs",
                 ("job.lynkomni.com", "/anything"): "https://lynkomni.com/jobs", ("booking.lynkomni.com", "/"): "https://lynkomni.com/booking",
                 ("hub.lynkomni.com", "/"): "https://app.lynkomni.com/developers"}
        for (host, path), want in cases.items():
            self.assertEqual(A.redirect(host, path), want, (host, path))
        self.assertIsNone(A.redirect("app.lynkomni.com", "/pos"))
        self.assertIsNone(A.redirect("app.lynkomni.com", "/sellers"), "only whole words move")
        self.assertIsNone(A.redirect("lynkomni.com", "/pricing"))

    def test_every_old_side_prefix_opens_the_same_page_under_e(self):
        """Owner, 27 December 2026: /e is the only prefix of the external side; /external and /ext only redirect, in one step."""
        app = "app.lynkomni.com"
        for old in ("/external", "/ext"):
            for p in A.ADDR["app_paths"]:
                if p.startswith("/e/"):
                    self.assertEqual(A.redirect(app, old + p[2:]), p)
                    self.assertIsNone(A.redirect(app, p), p)                         # one step: where it lands never moves again
            for path, want in ((old, "/e"), (old + "/", "/e"), (old + "/pos?view=all", "/e/pos?view=all"), (old + "/chat/{LOCNV}#last", "/e/chat/{LOCNV}#last"),
                               (old + "/sell/sales?view=today", "/e/pos/sales?view=today"), (old + "/business/growth", "/e/marketing"),
                               (old + "/a-later-service", "/e/a-later-service"), (old + "//elsewhere.example", "/e//elsewhere.example")):
                self.assertEqual(A.redirect(app, path), want, path)
            self.assertNotIn(old, "".join(f" {p}/" for p in A.ADDR["app_paths"]))
        for p in ("/extra", "/externality", "/events", "/e", "/e/pos", "/exchange"):
            self.assertIsNone(A.redirect(app, p), "only whole words move")
        for host in ("lynkomni.com", "account.lynkomni.com", "shop.lynkomni.com"):
            self.assertIsNone(A.redirect(host, "/external/pos"), "the sides are only on the app's address")

    def test_no_page_or_link_uses_an_old_side_prefix(self):
        """Every source file and every built page writes /e. The old prefixes stand only where they are kept as old: the map's own
        list, the code and tests that redirect them, and the dated history. The mail folder is a build of its own."""
        may = {"catalog/addresses.v1.json", "contract/vectors/sides.v1.json", "core/sides.py", "core/addresses.py", "tools/sides_vectors.py", "ts/src/sides.ts",
               "ts/src/sides.generated.ts", "tests/test_sides.py", "tests/test_address_system.py", "docs/lynkomni-changelog.md", "docs/lynkomni-decisions.md", "CLAUDE.md"}
        old = re.compile(r"/ext(?:ernal)?(?=[/\"'`?#),;:\s]|$)")          # a whole first word: not a file's own folder, nor internal/external in a sentence
        before = re.compile(r"(?:^|[^A-Za-z0-9_.*-]|\blynkomni\.com)$")       # what may stand in front of it: nothing, a quote or a space, or LynkOmni's own host
        bad = []
        for at, folders, names in os.walk(ROOT):
            folders[:] = [d for d in folders if d not in (".git", "node_modules", "target", ".gradle", ".build", "__pycache__") and os.path.relpath(os.path.join(at, d), ROOT) not in ("ts/dist", "mail")]
            for n in names:
                rel = os.path.relpath(os.path.join(at, n), ROOT).replace(os.sep, "/")
                if rel in may or not n.endswith((".json", ".py", ".ts", ".mjs", ".js", ".html", ".md", ".css", ".kt", ".swift", ".rs", ".sql", ".yml", ".xml", ".txt")): continue
                with open(os.path.join(ROOT, rel), encoding="utf-8", errors="replace") as f: text = f.read()
                if any(before.search(text[max(0, m.start() - 20):m.start()]) for m in old.finditer(text)): bad.append(rel)
        self.assertEqual(sorted(bad), [], "write /e (catalog/addresses.v1.json storefront prefix)")

    def test_no_redirect_leaves_lynkomni(self):
        for h in A.ADDR["hosts"]:
            if h.get("retired"):
                host = urlsplit(h["forward"]).hostname or ""
                self.assertTrue(host == "lynkomni.com" or host.endswith(".lynkomni.com"), h["host"])

    def test_vote_stays_its_own_host(self):
        vote = next(h for h in A.ADDR["hosts"] if h["host"] == "vote.lynkomni.com")
        self.assertFalse(vote.get("retired"))

    def test_twelve_word_fixes(self):
        self.assertEqual(len(A.SYSTEM["word_fixes"]), 12)
        nows = {f["family"]: f["now"] for f in A.SYSTEM["word_fixes"]}
        for p in A.PRODUCTS:
            if p["family"] in nows:
                self.assertEqual(p["page"], nows[p["family"]])
                self.assertEqual(p["app"], "app.lynkomni.com" + nows[p["family"]])


class LanguageFolders(unittest.TestCase):
    def test_a_language_folder_is_never_a_page(self):
        """One address, one page: /hr is LynkHR, so Croatian lives in /hr-hr. A new language or product that clashes fails here."""
        import json, os, re
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(root, "catalog", "addresses.v1.json"), encoding="utf-8") as f: a = json.load(f)
        with open(os.path.join(root, "design", "fonts", "scripts.v1.json"), encoding="utf-8") as f: langs = set(json.load(f)["languages"])
        with open(os.path.join(root, "design", "fonts", "language_waves.v1.json"), encoding="utf-8") as f: waves = f.read()
        langs |= {c for c in re.findall(r'"([a-z]{2,3}(?:-[A-Z][A-Za-z]+)?)"', waves)}      # the languages of the waves still to come too
        words = {p.split("/")[1] for p in list(a["website_paths"]) + list(a["redirects"]) if p != "/"}
        folders = a["system"]["languages"]["folders"]
        self.assertEqual(sorted(x for x in langs if folders.get(x, x.lower()) in words), [], "a language folder that is also a page: add it to system.languages.folders")
        with open(os.path.join(root, "ts", "src", "site.ts"), encoding="utf-8") as f: src = f.read()
        for k, v in folders.items(): self.assertIn(f'{k}: "{v}"', src)

if __name__ == "__main__":
    unittest.main()
