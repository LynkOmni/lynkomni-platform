"""Partner Hub Connect (PROVIDER DIRECTORY UPDATE, master blueprint 105; build table 105.7, section 5).

The staff screen at staff.lynkomni.com/partner-hub/connect runs the same connection steps as services/partner_connections.py
(ts/src/partnerhub.ts agrees on contract/vectors/partnerhub.v1.json), never shows or keeps a key, signs each person in with
their own staff PIN and lets only partner managers, security reviewers and the owner act."""
import json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import partner_connections as P  # noqa: E402

APP = open(os.path.join(ROOT, "web", "emulators", "partner-hub", "app.ts"), encoding="utf-8").read()
PART = open(os.path.join(ROOT, "ts", "src", "partnerhub.ts"), encoding="utf-8").read()


class PartnerHubConnect(unittest.TestCase):
    def test_vectors_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "partnerhub_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_ledger_slot_has_its_words(self):
        """The screen shows each service in the reader's language (hub_slot_<id>), never the English ledger name; a new
        ledger slot fails here until its words are in strings.en.json (and so, through the pack check, in every language)."""
        import providers
        words = json.load(open(os.path.join(ROOT, "web", "emulators", "partner-hub", "strings.en.json"), encoding="utf-8"))
        missing = [i["id"] for i in providers.items() if f"hub_slot_{i['id']}" not in words]
        self.assertEqual(missing, [])
        self.assertNotIn("s.name)", APP)
        self.assertNotIn("sl.name)", APP)

    def test_the_address_is_in_the_address_map(self):
        addresses = json.load(open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8"))
        self.assertIn("/partner-hub/connect", addresses["staff_paths"])
        self.assertIn("staff.lynkomni.com/partner-hub/connect", APP)

    def test_keys_are_never_kept_or_shown(self):
        self.assertIn('type="password"', APP)
        self.assertIn("S.typed = {}", APP, "a typed key is dropped as soon as it is saved")
        self.assertNotRegex(PART, r"refs\[name\]\s*=\s*value", "only the secret store reference is kept")
        self.assertIn("secretRef(", PART)

    def test_staff_pin_and_role_check(self):
        self.assertIn("new StaffLock(", APP)
        self.assertRegex(APP, r'duress: "\d{4,8}"')
        self.assertIn("new StaffGate(", APP)
        self.assertIn("GATE.whoRow()", APP)
        roles = json.loads(re.search(r"export const HUB_RULES: HubRules = (\{.*\});", open(os.path.join(ROOT, "ts", "src", "partnerhub.generated.ts"), encoding="utf-8").read()).group(1))["roles"]
        self.assertEqual(roles, list(P.ROLES))

    def test_every_step_is_audited_and_two_different_people_approve(self):
        for action in ("start", "add_keys", "test", "contract", "approve", "unplug"):
            self.assertIn(f'"{action}"', PART)
        self.assertIn("same_person", PART)


if __name__ == "__main__":
    unittest.main()
