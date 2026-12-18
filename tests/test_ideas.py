"""FEEDBACK UPDATE (owner locked 2026-12-17; catalog/ideas.v1.json): Suggest an improvement and Rate this service everywhere through
one shared part. The register is sound and its TypeScript copy current; ratings are for LynkOmni staff only and never on the ideas
board; every message, automation and LynkAssist action it names is registered; every word the shared part uses exists in English;
nothing in the engine keeps floats or brings in another service's engine; every device shell and the website carry the shared part,
and no other screen draws its own suggestion or rating form."""
import glob
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import ideas_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "ideas.v1.json"), encoding="utf-8"))
WORDS = json.load(open(os.path.join(ROOT, "web", "ideas", "strings.en.json"), encoding="utf-8"))


def read(*p):
    return open(os.path.join(ROOT, *p), encoding="utf-8").read()


class Ideas(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(ideas_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "ideas_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_universal_rule(self):
        uni = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8"))
        ids = {e["id"] for e in uni["everywhere"]}
        self.assertIn("feedback", ids)

    def test_ratings_stay_private(self):
        self.assertEqual(REG["rating"]["seen_by"], "lynkomni_staff_only")
        self.assertFalse(REG["board"]["ratings_on_board"])
        self.assertGreaterEqual(REG["staff"]["min_group"], 5)
        self.assertEqual(REG["small_questions"]["max_per_month"], 1)
        for s in ("payment", "pin", "cash_count", "void", "refund", "signature", "fiscal", "private_chat"):
            self.assertIn(s, REG["context"]["screenshot"]["never_on"])

    def test_events_carry_no_words(self):
        self.assertEqual(sorted(REG["events"]["device"]), ["ServiceRated", "SuggestionSent"])
        src = read("ts", "src", "ideaslive.ts")
        for ev in ("SuggestionSent", "ServiceRated"):
            m = re.search(ev + r'"[^\n]*', src)
            self.assertTrue(m, ev)
            self.assertNotRegex(m.group(0), r"\b(title|text|note)\s*:", f"{ev} carries typed words; only a fingerprint may go in an event")

    def test_every_word_exists(self):
        used = set(re.findall(r'["`](fk_[a-z0-9_]+)["`]', read("ts", "src", "ideasview.ts")))
        used |= set(re.findall(r'["`](fk_[a-z0-9_]+)["`]', read("web", "emulators", "website", "app.ts")))
        self.assertEqual(sorted(used - set(WORDS)), [])
        for k in REG["kinds"]:
            self.assertIn(f"fk_kind_{k}", WORDS)
        for s in REG["board"]["statuses"]:
            self.assertIn(f"fk_status_{s}", WORDS)
        for s in REG["board"]["sorts"]:
            self.assertIn(f"fk_sort_{s}", WORDS)
        for w in (REG["rating"]["words"].values() if isinstance(REG["rating"]["words"], dict) else REG["rating"]["words"]):
            self.assertIn(f"fk_star_{w}", WORDS)

    def test_engine_stands_alone(self):
        src = read("ts", "src", "ideaslive.ts")
        imports = re.findall(r'from "\./([a-z0-9.]+)\.js"', src)
        self.assertTrue(set(imports) <= {"ideas.generated", "idformat"}, imports)
        self.assertNotIn("parseFloat", src)
        self.assertNotRegex(src, r"\d\.\d+\s*\*", "money and scores are whole numbers")

    def test_every_device_and_the_website_carry_it(self):
        build = read("web", "build.mjs")
        self.assertIn('"ts/src/ideasview.js"', build)
        shell = read("ts", "src", "deviceshell.ts")
        for part in ("ideasLinksHtml", "ideasSheetHtml", 'k === "fk"'):
            self.assertIn(part, shell)
        site = read("web", "emulators", "website", "app.ts")
        self.assertIn("ideasBoardHtml", site)
        self.assertIn('"/feedback"', site)
        for f in glob.glob(os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-*.html")):
            if os.path.basename(f) in ("lynkomni-gallery.html",):
                continue
            html = open(f, encoding="utf-8").read()
            if "DeviceShell" in html or "deviceshell" in html:
                self.assertIn("fk-links", html, os.path.basename(f))

    def test_no_screen_draws_its_own_form(self):
        own = []
        for f in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts")):
            if os.path.basename(f) in ("ideasview.ts", "ideaslive.ts", "ideas.generated.ts"):
                continue
            if re.search(r'class="fk-(sheet|stars|kinds)[" ]', open(f, encoding="utf-8").read()):
                own.append(os.path.relpath(f, ROOT))
        self.assertEqual(own, [])


if __name__ == "__main__":
    unittest.main()
