"""Saved posts (build section 7; LynkBlog improvement 25): the registers, the page and the words agree."""
import json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return json.load(f)
def src(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return f.read()
BLOG, STORE = load("catalog", "blog.v1.json"), load("catalog", "storage.v1.json")


class SavedPosts(unittest.TestCase):
    def test_the_shelf_is_a_registered_item_on_the_account_site_only(self):
        item = next(i for i in STORE["items"] if i["id"] == BLOG["saved"]["storage_item"])
        self.assertEqual((item["place"], item["kind"], item["synced"], item["hosts"], item["owner"]), ("local_storage", "your_choice", False, ["account.lynkomni.com"], "ts/src/savedposts.ts"))
        self.assertEqual(item["cleared"], "clear_my_settings")          # the person's own choice: Clear my settings removes it
        self.assertLess(item["max_bytes"], STORE["budgets"]["local_storage_bytes"])
        self.assertIn(f'"{item["key"]}"', src("ts", "src", "savedposts.ts"))
        self.assertGreaterEqual(BLOG["saved"]["most"], 1); self.assertEqual(BLOG["saved"]["notes"], ["updated", "moved", "gone"])

    def test_the_page_is_in_every_register_a_person_page_needs(self):
        from identity.account import PAGES
        self.assertIn("saved", PAGES); self.assertIn('"saved"', re.search(r"export const PAGES = \[(.*?)\]", src("ts", "src", "account.ts")).group(1))
        self.assertIn("saved", load("catalog", "person-app.v1.json")["places"]["me"])
        self.assertIn('"/saved"', src("catalog", "addresses.v1.json"))
        self.assertIn("page_saved", load("web", "emulators", "account-site", "strings.en.json"))
        self.assertIn("ws_ck_saved_posts", load("web", "emulators", "website", "strings.en.json"))

    def test_every_word_the_screen_uses_exists_and_none_is_left_over(self):
        words = load("web", "blog", "strings.en.json"); code = src("ts", "src", "savedposts.ts") + src("web", "emulators", "account-site", "app.ts")
        used = set(re.findall(r'"(lb_[a-z0-9_]+)"', code))
        self.assertEqual(sorted(used - set(words)), [])
        self.assertEqual(sorted(k for k in words if k.startswith("lb_sv_") and k not in used), [])

    def test_the_part_keeps_only_through_the_storage_part_and_sends_nothing(self):
        code = src("ts", "src", "savedposts.ts")
        for banned in ("localStorage", "sessionStorage", "indexedDB", "fetch(", "XMLHttpRequest", "sendBeacon", "<a ", "href="):
            self.assertNotIn(banned, code, banned)
        self.assertIn('from "./storage.js"', code)
        self.assertIn("import type { BlBlock, BlSaved }", code)          # the engine's types only: packs are made by LynkBlog's engine

    def test_the_gap_is_marked_built(self):
        e = next(x for x in load("catalog", "leaders.v1.json")["entries"] if x["id"] == "blog")
        g = next(g for g in e["gaps"] if "Saved posts screen" in g["lynkomni"])
        self.assertTrue(g.get("built"), g)


if __name__ == "__main__":
    unittest.main()
