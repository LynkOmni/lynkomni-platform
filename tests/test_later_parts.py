"""LITE UPDATE 96: the office and work views (LynkAcc, LynkInv, LynkCRM, LynkStat, LynkHR, LynkProj, LynkFiles) and their engines
are a page's later part. web/build.mjs joins them into a second script after the other languages, so the first screen never
waits for them, and the first part reaches them only through ts/src/later.ts (v0.188.6)."""
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
APPS = ("merchant-phone", "owner-web")
ACCOUNT = "account-site"        # its later part: learning, wallet, cards, names, picture, ideas and LynkAssist's chat
KIOSK = "lynk-kiosk"         # its later part: My learning at a learning station
WEBSITE = "website"        # its later part is LynkDoc: nobody downloads the documentation before opening one of its pages
# Pages whose later part is something else: the names it hands over, the classes that must be in it and never in the first part.
OTHERS = {"booking-page": ("bwOpen, fpOpen, hsOpen, lrOpen, cpOpen, cabOpen, mpOpen", ("class BookWay", "class FlightView", "class StayPart", "class RidePart", "class CarPart", "class CabPart", "class ShowPart", "class OutPart", "class CarePart", "class RoomPart", "class MixPart"))}   # LynkBooking's map (LynkMap) and flights run after its first screen
CHAT = ("account-site",)      # its later part is LynkAssist's chat (LynkRian), reached through ts/src/later.ts as well
LATER = ("riandemo", "rianview", "officeview", "workview", "portlive", "deskdemo", "marketdesk", "adpagesview", "adstudio", "hwlive", "hwview", "printview")


def read(*p):
    return open(os.path.join(ROOT, *p), encoding="utf-8").read()


class LaterParts(unittest.TestCase):
    def test_apps_never_import_the_later_part_as_running_code(self):
        for app in (*APPS, ACCOUNT):
            src = read("web", "emulators", app, "app.ts")
            for m in LATER:
                running = re.findall(r'^import (?!type )[^;]*from "[^"]*/' + m + r'\.js";', src, re.M)
                self.assertEqual(running, [], f"{app} imports {m} as running code: reach it through ts/src/later.ts (late, madeLater)")
            self.assertIn('from "../../../ts/src/later.js"', src, f"{app} reaches the office and work views through ts/src/later.ts")

    def test_the_built_pages_run_the_later_part_after_the_first_screen(self):
        for app in APPS:
            html = read("web", "emulators", "dist", f"lynkomni-{app}.html")
            scripts = re.findall(r"<script\b[^>]*>(.*?)</script\b[^>]*>", html, re.S | re.I)   # tags in any case, any attributes
            first = next(s for s in scripts if s.startswith("const DATA"))
            later = next((s for s in scripts if "globalThis.__lynkLateRun = " in s), None)
            self.assertIsNotNone(later, f"{app}: no later part")
            self.assertNotIn("class OfficeView", first, f"{app}: the office views are in the first part")
            self.assertIn("class OfficeView", later)
            for name in ("class AdPages", "class AdStudio", "class LiveDriverFleet"):      # LynkAds and the practice printing: nobody waits for them before the first screen
                self.assertNotIn(name, first, f"{app}: {name} is in the first part"); self.assertIn(name, later, app)
            self.assertIn("globalThis.__lynkLate = {", later)
            self.assertLess(html.index('id="lynk-langs"'), html.index("globalThis.__lynkLateRun = "), f"{app}: the later part comes after the other languages")
            self.assertLess(len(first), len(html) // 4, f"{app}: the first part should stay small")

    def test_the_website_carries_the_documentation_as_its_later_part(self):
        src = read("web", "emulators", WEBSITE, "app.ts"); self.assertEqual(re.findall(r'^import (?!type )[^;]*from "[^"]*/(?:docs(?:live|view)|votedemo)\.js";', src, re.M), [])
        for page in (("lynkomni-website.html",), ("full", "lynkomni-website.html")):
            scripts = re.findall(r"<script\b[^>]*>(.*?)</script\b[^>]*>", read("web", "emulators", "dist", *page), re.S | re.I); first = next(s for s in scripts if s.startswith("const DATA")); later = next(s for s in scripts if "globalThis.__lynkLateRun = " in s)
            for name in ("class DocsView", "const DEVDOCS", "class DemoVote", "const VOTE = "): self.assertNotIn(name, first); self.assertIn(name, later)

    def test_a_page_with_its_own_later_part_keeps_it_out_of_the_first_screen(self):
        for app, (names, held) in OTHERS.items():
            self.assertFalse(re.search(r'^import (?!type )[^;]*from "[^"]*/(bookway|bookwaypage|flightview|flightlive|flightpage|bookstay|homelive|bookride|linelive|bookcar|carlive|bookcab|cablive|xferlive|bookhub|bookshow|bookout|bookcare|bookroom|bookmix|bookmixed|tourlive|tablelive|apptlive|courselive|spacelive|eventlive|cinemalive)\.js";', read("web", "emulators", app, "app.ts"), re.M), app)
            scripts = re.findall(r"<script\b[^>]*>(.*?)</script\b[^>]*>", read("web", "emulators", "dist", f"lynkomni-{app}.html"), re.S | re.I)
            first = next(s for s in scripts if s.startswith("const DATA")); later = next(s for s in scripts if "globalThis.__lynkLateRun = " in s)
            handed = {x.strip() for m in re.findall(r"globalThis\.__lynkLate = \{([^}]*)\}", later) for x in m.split(",")}
            self.assertLessEqual({x.strip() for x in names.split(",")}, handed, app)      # the names, in whatever order they were joined
            for part in held:
                self.assertNotIn(part, first, app); self.assertIn(part, later, app)

    def test_the_account_carries_a_persons_own_pages_as_its_later_part(self):
        src = read("web", "emulators", ACCOUNT, "app.ts"); parts = ("academylearn", "mywallet", "mycards", "mynames", "myown", "myrewards", "ideasview", "brandview", "riandemo", "rianview")
        for m in parts: self.assertEqual(re.findall(r'^import (?!type )[^;]*from "[^"]*/' + m + r'\.js";', src, re.M), [], m)
        scripts = re.findall(r"<script\b[^>]*>(.*?)</script\b[^>]*>", read("web", "emulators", "dist", "lynkomni-account-site.html"), re.S | re.I); first = next(s for s in scripts if s.startswith("const DATA")); later = next(s for s in scripts if "globalThis.__lynkLateRun = " in s)
        for name in ("class LearnView", "class MyWallet", "class MyCards", "class MyNames", "class MyPicture", "class IdeasHost", "class RianView"): self.assertNotIn(name, first); self.assertIn(name, later)

    def test_the_kiosk_brings_learning_only_when_a_learner_comes(self):
        scripts = re.findall(r"<script\b[^>]*>(.*?)</script\b[^>]*>", read("web", "emulators", "dist", f"lynkomni-{KIOSK}.html"), re.S | re.I); first = next(s for s in scripts if s.startswith("const DATA")); later = next(s for s in scripts if "globalThis.__lynkLateRun = " in s)
        for name in ("class LearnView", "class LiveAcademy"): self.assertNotIn(name, first); self.assertIn(name, later)

    def test_pages_without_office_views_have_no_later_part(self):
        for f in os.listdir(DIST):
            if f.endswith(".html") and not any(a in f for a in (*APPS + tuple(OTHERS), WEBSITE, *CHAT, ACCOUNT, KIOSK)):
                self.assertNotIn("__lynkLateRun", read("web", "emulators", "dist", f), f)


if __name__ == "__main__":
    unittest.main()
