"""The personal side of the LynkOmni app (INTERFACE UPDATE 73.9, section 7): the five places, the one Scan and the pay focus frame."""
import json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import person_app as P  # noqa: E402


def src(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


class PersonApp(unittest.TestCase):
    def test_register_agrees_with_the_menus_and_the_address_map(self):
        self.assertEqual(P.problems(), [])

    def test_generated_files_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "person_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_account_page_is_in_exactly_one_place(self):
        pages = re.findall(r'"([a-z]+)"', re.search(r"export const PAGES = \[(.*?)\]", src("ts", "src", "account.ts")).group(1))
        placed = [p for v in P.APP["places"].values() for p in v]
        self.assertEqual(sorted(pages), sorted(placed), "a new account page joins one of the five places in the same change")
        self.assertEqual(P.place_of("orders"), "track")
        self.assertIsNone(P.place_of("pay"), "a payment is a focus screen, never a place")

    def test_a_code_never_opens_what_it_should_not(self):
        for text in ("javascript:alert(1)", "http://pay.lynkomni.com/listings/LOLST-2026-1222-0014", "https://staff.lynkomni.com/partner-hub", "https://pay.lynkomni.com/listings/LOLST-2026-1222-0015",
                     "https://pay.lynkomni.com/listings/LOLST-2026-1222-0014?amount=1", "https://me@pay.lynkomni.com/listings/LOLST-2026-1222-0014"):
            self.assertEqual(P.read_code(text)["kind"], "unknown", text)
        fake = P.read_code("https://lynkomni.com.example.com/listings/LOLST-2026-1222-0014")
        self.assertEqual((fake["kind"], fake["look_alike"]), ("outside", True))

    def test_planned_kinds_name_an_open_section(self):
        from core import build_sections as B
        for kind, section in P.SCAN["planned"].items():
            self.assertNotEqual(B.status(section), "locked", f"{kind} is promised to section {section}, which is locked")

    def test_only_the_provider_confirms_a_payment(self):
        moves = P.APP["pay"]["moves"]
        self.assertEqual(moves["review"], ["waiting"], "the device only sends")
        self.assertEqual(moves["done"], [])
        app = src("web", "emulators", "account-site", "app.ts")
        self.assertIn('S.pay.step === "done" ? "PaymentConfirmed" : "PaymentFailed", "server"', app)
        self.assertNotIn('"cash"', re.search(r"const payWays = .*", app).group(0), "cash is never offered for a remote payment")

    def test_the_frame_is_drawn_only_by_the_shared_part(self):
        app = src("web", "emulators", "account-site", "app.ts")
        for part in ("personBarHtml", "placeMenuHtml", "oneScanHtml", "focusHeadHtml", "payHtml"):
            self.assertIn(part, app)
        self.assertNotIn("navigation(items", app, "the account site draws no menu of its own")


if __name__ == "__main__":
    unittest.main()
