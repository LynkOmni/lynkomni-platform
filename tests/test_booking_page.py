"""LynkBooking's customer page (section 8): the typed search works in every interface language, and no page of it shows another website's or leader's name."""
import json, os, shutil, subprocess, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class TypedSearch(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node") and os.path.isfile(os.path.join(ROOT, "ts", "dist", "src", "bookfind.js")), "needs node and the built TypeScript")
    def test_every_language_is_understood(self):
        r = subprocess.run(["node", os.path.join(ROOT, "tools", "booking_page_words.mjs")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_services_have_a_name_words_and_an_icon(self):
        find = json.load(open(os.path.join(ROOT, "catalog", "booking-find.v1.json"), encoding="utf-8"))
        words = json.load(open(os.path.join(ROOT, "web", "bookcust", "strings.en.json"), encoding="utf-8"))
        self.assertEqual(len(find["services"]), 16)
        for s in find["services"]:
            self.assertTrue(words[f"bc_s_{s['id']}"] and words[f"bc_w_{s['id']}"] and s["icon"], s["id"])


if __name__ == "__main__":
    unittest.main()
