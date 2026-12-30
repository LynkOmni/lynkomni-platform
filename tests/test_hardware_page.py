"""The Hardware page (DRIVER UPDATE, build row 95.8): one register, one view, the same rules in both languages, and the paper order draft."""
import json, os, subprocess, sys, time, unittest, uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import hardware as H
from services.platform import Platform


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return f.read()


class HardwarePage(unittest.TestCase):
    def test_register_is_sound_and_shared_cases_are_current(self):
        self.assertEqual(H.problems(), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "hardware_vectors.py"), "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_only_an_owner_or_manager_changes_and_only_the_owner_allows_again(self):
        self.assertEqual([H.may_change(r) for r in ("owner", "manager", "cashier", "")], [True, True, False, False])
        self.assertEqual([H.may_allow_again(r) for r in ("owner", "manager", "cashier")], [True, False, False])

    def test_a_missing_reading_is_never_guessed(self):
        self.assertEqual(H.warnings({}, 1000, 1000), [])
        self.assertEqual(H.warnings({"paper_percent": 10, "heat_c": 60}, 1000, 1000), ["hot", "paper_low"])
        self.assertEqual(H.warnings({"paper_percent": 11}, 0, 24 * 3600), []); self.assertEqual(H.warnings({}, 0, 24 * 3600 + 1), ["quiet"])

    def test_a_changed_profile_is_not_trusted(self):
        s = {"width_mm": 80, "scripts": ["Latn", "Arab"]}; p = {"settings": s, "signature": H.signature(s)}
        self.assertFalse(H.abilities(p)["plain"]); self.assertEqual(H.print_as(H.abilities(p), "Arab"), "text")
        p["settings"] = {**s, "width_mm": 58}; self.assertTrue(H.abilities(p)["plain"]); self.assertEqual(H.print_as(H.abilities(p), "Arab"), "picture")

    def test_the_page_is_drawn_only_by_the_shared_view_and_every_word_exists(self):
        en = json.loads(read("web", "hardware", "strings.en.json"))
        need = [f"dv_p_{p}" for p in H.REGISTER["places"]] + [f"dv_f_{w}" for w in H.REGISTER["warnings"]["order"]] + [f"dv_w_{w}" for w in H.REGISTER["warnings"]["order"] if w != "battery_low"]
        self.assertEqual([k for k in need if k not in en], [])
        for page in ("merchant-phone", "owner-web"):
            app = read("web", "emulators", page, "app.ts")
            [self.assertRegex(app, rf'late<typeof {f}>\("{f}"\)\(') for f in ("hardwarePageHtml", "hardwareAct")]; self.assertNotIn('class="dv-', app.replace('<h2 class="dv-top">', ""))

    def test_low_paper_drafts_one_order_and_sends_nothing(self):
        p = Platform(); m = str(uuid.uuid4()); now = time.time()
        low = {"device_ref": "receipt_printer", "paper_percent": 8, "width_mm": 80}
        ran = p.flow.metric("paper_low", m, low, "receipt_printer:1", now=now); self.assertEqual(len(ran), 1)
        self.assertEqual(p.flow.metric("paper_low", m, low, "receipt_printer:1", now=now), [])          # the same warning is never drafted twice
        p.flow.metric("paper_low", m, {**low, "paper_percent": 60}, "receipt_printer:2", now=now)
        drafts = [e for e in p.c.store.of(m, "DraftCreated")]
        self.assertEqual([(e["payload"]["kind"], e["payload"]["lines"]) for e in drafts], [("reorder", ["paper_width_mm:80"])])


if __name__ == "__main__":
    unittest.main()
