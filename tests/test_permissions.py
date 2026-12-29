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


class OwnRoles(unittest.TestCase):
    """109.6 for large organisations: built on a base role, only ever less, through the same rule."""
    def setUp(self):
        from services.platform import Platform
        self.p = p = Platform(); self.sh = p.shared; self.e = p.enterprise
        for who, r in (("o1", "owner"), ("m1", "manager"), ("s1", "staff"), ("s2", "staff")): self.sh.set_role("biz", who, r, "system")
        p.account.ways.step_up_valid = lambda token, action, now=None: token == "ok" and action == "staff_role_change"
        self.e.on = lambda m, family="lynkacc": True
        self.role = {"name": "Shift leader", "base": "manager", "perms": {"inv": ["view", "approve"], "crm": ["view"]}}
    def test_it_does_exactly_what_was_chosen_and_never_opens_more(self):
        rid = self.e.build_role("biz", "o1", self.role, "ok"); self.assertEqual(self.sh.change_role("biz", "m1", "s1", rid, "ok"), rid)
        got = {(a, x) for a in ("acc", "inv", "crm", "stat", "pos") for x in ("view", "prepare", "approve", "post", "export", "admin") if self.sh.may("biz", "s1", a, x)}
        self.assertEqual(got, {("inv", "view"), ("inv", "approve"), ("crm", "view")}); self.assertEqual((self.sh.role("biz", "s1"), self.sh.held("biz", "s1")), ("staff", rid))
        with self.assertRaises(PermissionError): self.sh.change_role("biz", "s1", "s2", "manager", "ok")
        with self.assertRaises(PermissionError): self.sh.change_role("biz", "s1", "s1", "owner", "ok")
        self.e.build_role("biz", "o1", {**self.role, "perms": {"crm": ["view"]}}, "ok", role_id=rid); self.assertFalse(self.sh.may("biz", "s1", "inv", "view"), "changing the role changes everybody who has it at once")
    def test_refused(self):
        for bad, why in (({"base": "owner"}, ["base"]), ({"perms": {}}, ["nothing"]), ({"name": " "}, ["name"]), ({"perms": {"crm": ["export"]}}, ["more"]), ({"perms": {"acc": ["prepare", "approve"]}}, ["both"])):
            with self.assertRaises(ValueError) as c: self.e.build_role("biz", "o1", {**self.role, **bad}, "ok")
            self.assertEqual(c.exception.args[0], why)
        for who, token in (("s1", "ok"), ("o1", "no")):
            with self.assertRaises(PermissionError): self.e.build_role("biz", who, self.role, token)
        self.e.on = lambda m, family="lynkacc": family != "lynkcrm"
        with self.assertRaises(PermissionError): self.e.build_role("biz", "o1", self.role, "ok")
    def test_a_role_somebody_has_stays_and_another_business_never_uses_it(self):
        rid = self.e.build_role("biz", "o1", self.role, "ok"); self.sh.change_role("biz", "o1", "s1", rid, "ok")
        with self.assertRaises(PermissionError): self.e.drop_role("biz", "o1", rid, "ok")
        self.sh.change_role("biz", "o1", "s1", "staff", "ok"); self.sh.set_role("other", "x", "owner", "system"); self.sh.set_role("other", "y", "staff", "x")
        with self.assertRaises(PermissionError): self.sh.change_role("other", "x", "y", rid, "ok")
        self.e.drop_role("biz", "o1", rid, "ok"); self.assertEqual(self.e.own_roles("biz"), {})


if __name__ == "__main__":
    unittest.main()
