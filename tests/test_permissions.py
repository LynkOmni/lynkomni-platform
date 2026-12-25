"""PERMISSIONS UPDATE (owner 2026-12-08, master blueprint section 109): device and browser access, and staff roles."""
import glob
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import permissions as PM  # noqa: E402

# The browser and device calls that ask a person for an access: only ts/src/permissions.ts may make them
ASKS = re.compile(r"getUserMedia|navigator\.geolocation|Notification\.requestPermission|navigator\.permissions|navigator\.bluetooth|NDEFReader|navigator\.contacts|clipboard\.readText|DeviceMotionEvent\.requestPermission")


class PermissionRules(unittest.TestCase):
    def test_register_is_whole(self):
        for k, v in PM.KINDS.items():
            for f in ("query", "used_by", "instead", "where"):
                self.assertIn(f, v, f"{k} needs {f}")
        for screen in ("payment", "pin", "cash_count", "void", "refund", "signature", "fiscal", "ballot"):
            self.assertIn(screen, PM.REG["never_on"])
        self.assertEqual(PM.REG["roles"]["owner_role_by"], ["owner"])

    def test_decisions(self):
        self.assertEqual(PM.decide("camera", "own"), "card")
        self.assertEqual(PM.decide("camera", "own", screen="pin"), "later")
        self.assertEqual(PM.decide("camera", "shared"), "manager")
        self.assertEqual(PM.decide("camera", "own", state="blocked"), "instead")
        self.assertEqual(PM.decide("location", "button_phone"), "instead")
        with self.assertRaises(ValueError): PM.decide("face", "own")

    def test_a_position_at_work_needs_all_four(self):
        self.assertEqual(PM.work_says(False, True, True), "device_off")
        self.assertEqual(PM.work_says(True, False, True), "no_consent")
        self.assertEqual(PM.work_says(True, True, False), "off_shift")
        self.assertEqual(PM.work_says(True, True, True, "while_using", False), "phone_refused")
        self.assertEqual([PM.work_says(True, True, True, x) for x in ("always", "while_using", "none")], ["yes", "only_while_open", "phone_refused"])
        self.assertTrue(set(PM.REG["at_work"]["keeps"]) < set(PM.REG["at_work"]["says"]))

    def test_role_changes(self):
        self.assertEqual(PM.role_change("a", "owner", "a", "owner", "staff"), "own_role")
        self.assertEqual(PM.role_change("m", "manager", "o", "owner", "staff"), "owner_only")
        self.assertEqual(PM.role_change("m", "manager", "s", "staff", "owner"), "owner_only")
        self.assertEqual(PM.role_change("s", "staff", "t", "staff", "manager"), "not_allowed")
        self.assertIsNone(PM.role_change("m", "manager", "s", "staff", "accountant"))
        self.assertIn("staff_role_change", json.load(open(os.path.join(ROOT, "catalog", "ways-in.v1.json")))["step_up"]["actions"])

    def test_vectors_are_current(self):
        before = open(os.path.join(ROOT, "contract", "vectors", "permissions.v1.json")).read()
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "permissions_vectors.py")], check=True, capture_output=True)
        self.assertEqual(before, open(os.path.join(ROOT, "contract", "vectors", "permissions.v1.json")).read(), "run python3 tools/permissions_vectors.py")

    def test_only_the_gate_asks(self):
        found = []
        for p in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "**", "*.ts"), recursive=True):
            if p.endswith(os.path.join("ts", "src", "permissions.ts")) or "/dist/" in p:
                continue
            if ASKS.search(open(p, encoding="utf-8").read()):
                found.append(os.path.relpath(p, ROOT))
        self.assertEqual(found, [], "ask for a device or browser access only through ts/src/permissions.ts AccessGate")

    def test_every_word_and_rule(self):
        en = json.load(open(os.path.join(ROOT, "web", "permissions", "strings.en.json")))
        for k in PM.KINDS:
            for pre in ("pm_k_", "pm_why_", "pm_in_" + PM.KINDS[k]["instead"]):
                key = pre if pre.startswith("pm_in_") else pre + k
                self.assertIn(key, en)
        for r in PM.BASE_ROLES:
            self.assertIn(f"pm_role_{r}", en)
        uni = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json")))
        self.assertIn("permissions", [r["id"] for r in uni["everywhere"]])
        self.assertIn("/permissions", json.load(open(os.path.join(ROOT, "catalog", "addresses.v1.json")))["account_paths"])

    def test_every_device_has_its_access(self):
        """Every device emulator carries the device kit's "This device's access" (owner or manager only on staff devices with a
        PIN); the owner's computer and own phone show their own Permissions page beside the team's roles."""
        kit = open(os.path.join(ROOT, "ts", "src", "emkit.ts"), encoding="utf-8").read()
        self.assertIn('"access"', kit); self.assertIn("deviceAccessHtml(t, this.access, this.mayChangeAccess())", kit)
        for e in glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts")):
            src = open(e, encoding="utf-8").read()
            if "new EmKit(" in src and ("new StaffLock(" in src):
                self.assertIn("KIT.role = ", src, f"{e}: a staff device tells the kit who is signed in")
        for e in ("owner-web", "merchant-phone", "account-site"):
            src = open(os.path.join(ROOT, "web", "emulators", e, "app.ts"), encoding="utf-8").read()
            self.assertIn("permissionsPageHtml", src, e)

    def test_role_change_in_the_cloud(self):
        from services.platform import Platform
        p = Platform()
        sh = p.shared
        sh.set_role("m1", "o1", "owner", "system")
        sh.set_role("m1", "s1", "staff", "o1")
        with self.assertRaises(PermissionError): sh.change_role("m1", "o1", "s1", "manager", "no-token")
        with self.assertRaises(PermissionError): sh.change_role("m1", "s1", "s1", "manager", "x")
        self.assertEqual(sh.role("m1", "s1"), "staff")


if __name__ == "__main__":
    unittest.main()
