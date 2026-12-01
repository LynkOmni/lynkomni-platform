"""Back and Forward everywhere (NAVIGATION UPDATE, master blueprint section 102; universal rule "history").
core/history.py is the reference; ts/src/history.ts agrees on contract/vectors/history.v1.json (ts/test/history.test.ts)."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import history as H  # noqa: E402
from core import interfaces as I  # noqa: E402


class Rules(unittest.TestCase):
    def test_register_and_vectors_are_current(self):
        self.assertEqual(H.validate(), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "history_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_views_replace_and_places_push(self):
        h = H.History("/crm")
        for kind in ("tab", "filter", "search", "sort", "expand", "theme", "language"):
            self.assertEqual(h.move(kind, f"/crm?{kind}=1")["did"], "replace", kind)
        self.assertEqual(len(h.entries), 1)
        self.assertEqual(h.move("turn", "/crm")["did"], "none", "turning the screen never adds history")
        self.assertEqual(h.move("record", "/crm/x")["did"], "push")

    def test_finished_flows_never_lead_back_into_a_step(self):
        for flow in H.RULES["done_replaces"]:
            h = H.History("/home")
            h.move("step", "/a", flow=flow); h.move("step", "/b", flow=flow)
            h.complete(flow, "/done")
            self.assertEqual([e["address"] for e in h.entries], ["/home", "/done"], flow)
        with self.assertRaises(ValueError):
            H.History("/").complete("browse", "/x")

    def test_focus_screens_cover_every_protected_screen(self):
        for s in ("payment", "pin", "cash_count", "void", "signature", "ballot", "recovery"):
            self.assertEqual(H.leave_check(s)["ask"], "focus", s)
        self.assertIsNone(H.leave_check("home"))

    def test_no_secret_ever_reaches_history(self):
        for name in H.RULES["never_in_address"]:
            self.assertEqual(H.History("/").move("page", f"/x?{name}=1")["did"], "refused", name)
        self.assertEqual(H.address_problems("/invoicing?view=overdue&q=pin+pad"), [])

    def test_shared_devices_keep_no_recent_and_sign_out_clears_it(self):
        s = H.History("/queue", device="tablet", shared=True)
        s.move("page", "/queue/kiosk")
        self.assertEqual(s.recent(), [])
        p = H.History("/home"); p.move("page", "/stock")
        self.assertEqual(p.recent(), ["/stock", "/home"])
        p.clear("sign_out", "/sign-in")
        self.assertEqual((p.recent(), p.can_back()), ([], False))

    def test_back_and_forward_are_device_keys(self):
        keys = I.REGISTER["keys"]
        self.assertEqual(keys["back"]["physical"], H.RULES["keys"]["back"][0])
        self.assertEqual(keys["forward"]["physical"], H.RULES["keys"]["forward"][0])
        self.assertEqual(H.key_action("ArrowLeft", alt=True), "back")
        self.assertIsNone(H.key_action("ArrowLeft"), "an arrow alone moves focus, never the page")

    def test_universal_rule(self):
        u = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8"))
        self.assertIn("history", [e["id"] for e in u["everywhere"]])


    def test_every_emulator_is_on_the_trail_or_says_why(self):
        """Every emulator is listed once (navigation register history.screens): on the trail, one place with its reason, or due
        with the step it joins in. One on the trail really joins: it uses ScreenTrail, deviceTrail or BrowserTrail and calls
        seen() after its draws (or the website's own trail), and a staff device clears the trail when it locks."""
        sc = H.RULES["screens"]
        here = sorted(d for d in os.listdir(os.path.join(ROOT, "web", "emulators")) if os.path.isfile(os.path.join(ROOT, "web", "emulators", d, "app.ts")))
        listed = sc["on_trail"] + list(sc["one_place"]) + list(sc["own_way"]) + list(sc["due"])
        self.assertEqual(sorted(listed), here, "each emulator is listed exactly once")
        self.assertEqual(len(listed), len(set(listed)))
        for e in sc["on_trail"]:
            src = open(os.path.join(ROOT, "web", "emulators", e, "app.ts"), encoding="utf-8").read()
            with self.subTest(emulator=e):
                self.assertRegex(src, r"\b(deviceTrail|ScreenTrail|BrowserTrail)\b")
                self.assertTrue("seen()" in src or "BrowserTrail" in src, "calls seen() after every draw")
                if "StaffGate(" in src or "StaffLock" in src:
                    self.assertRegex(src, r'clear\("(staff_lock|visit_end)"\)', "a Lock leaves nothing behind")
        for e, why in {**sc["one_place"], **sc["own_way"], **sc["due"]}.items():
            self.assertGreater(len(why), 30, e)


if __name__ == "__main__":
    unittest.main()
