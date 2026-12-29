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
        self.assertIn("eyeFieldHtml(t, { id: `hubKey-", APP, "a key is typed as dots, with the one eye (ts/src/eye.ts)")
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

    # ---- every way to connect, and the portal in sections (owner, 2026-12-24)
    def test_every_provider_of_every_service_can_be_connected(self):
        from providers import directory, ways
        self.assertEqual(ways.problems(), [])
        for p in directory.directory()["providers"]:
            for w in ways.ways_of(p["how"]):
                self.assertTrue(ways.fields(w, p["auth"]), (p["id"], w))
        words = json.load(open(os.path.join(ROOT, "web", "emulators", "partner-hub", "strings.en.json"), encoding="utf-8"))
        for w in ways.register()["ways"]:
            self.assertTrue(w["label"] or f"hub_way_{w['id']}" in words, w["id"])

    def test_every_need_and_every_product_has_its_section(self):
        import providers
        secs = json.load(open(os.path.join(ROOT, "providers", "sections.v1.json"), encoding="utf-8"))
        products = [p["family"] for p in json.load(open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8"))["products"]]
        ids = [s["id"] for s in secs["sections"]]
        self.assertEqual(ids[0], "general")
        self.assertEqual(sorted(ids[1:] + list(secs["bundles"])), sorted(products))
        placed = [x for s in secs["sections"] for x in s["slots"]]
        self.assertEqual(set(placed), {i["id"] for i in providers.items()})
        for s in secs["sections"]:
            self.assertEqual(len(s["slots"]), len(set(s["slots"])), s["id"])

    def test_the_address_a_person_types_never_leads_inside(self):
        import socket
        from providers import ways
        for inside in ("10.0.0.1", "127.0.0.1", "169.254.169.254", "::1", "fd00::1", "192.168.1.4", "100.64.0.1"):
            fake = lambda h, p, type=None, a=inside: [(0, 0, 0, "", ("8.8.8.8", p)), (0, 0, 0, "", (a, p))]
            with self.assertRaises(PermissionError, msg=inside):
                ways.public_address("inside.example.com", 443, fake)
        self.assertEqual(ways.public_address("ok.example.com", 443, lambda h, p, type=None: [(0, 0, 0, "", ("8.8.8.8", p))]), "8.8.8.8")
        self.assertNotIn("urlopen", open(os.path.join(ROOT, "providers", "ways.py"), encoding="utf-8").read(), "a redirect is never followed")
        self.assertTrue(socket.getaddrinfo)

    def test_a_call_never_uses_old_encryption(self):
        import ssl
        from unittest import mock
        from providers import ways
        seen = []
        class Stop(Exception):
            pass
        def wrap(ctx, *a, **k):
            seen.append(ctx.minimum_version)
            raise Stop
        with mock.patch.object(ways.socket, "create_connection"), mock.patch.object(ssl.SSLContext, "wrap_socket", wrap), self.assertRaises(Stop):
            ways.real_call("https://ok.example.com/", {}, lambda h, p, type=None: [(0, 0, 0, "", ("8.8.8.8", p))])
        self.assertEqual(seen, [ssl.TLSVersion.TLSv1_2])

    def test_a_test_says_only_what_it_proved(self):
        from providers import ways
        api = {"base_url": "https://a.example.com/", "test_path": "/ping", "secret_key": "k"}
        seen = []
        def answer(status):
            return lambda url, h: (seen.append((url, h)), status)[1]
        self.assertEqual(ways.check("api", "bearer_secret", api, answer(200))["detail"], "keys_accepted")
        self.assertEqual((seen[0][0], seen[0][1]["Authorization"]), ("https://a.example.com/ping", "Bearer k"))
        for status in (301, 401, 403, 404, 500):
            self.assertFalse(ways.check("api", "bearer_secret", api, answer(status))["ok"], status)
        self.assertEqual(ways.check("api", "signed_jwt", api, answer(401)), {"ok": True, "detail": "partly"})   # it answered; the keys were not sent
        self.assertFalse(ways.check("api", "signed_jwt", api, answer(500))["ok"])
        self.assertEqual(ways.check("sftp", "sftp_key", {"host": "a.example.com", "port": "22"}, reach=lambda h, p: True)["detail"], "partly")
        def down(*a):
            raise OSError("no answer")
        self.assertFalse(ways.check("sftp", "sftp_key", {"host": "a.example.com", "port": "22"}, reach=down)["ok"])
        self.assertFalse(ways.check("feed", "none", {"feed_url": "https://a.example.com/f.xml"}, down)["ok"])
        self.assertEqual(ways.check("person", "none", {})["detail"], "partly")

    def test_a_working_address_alone_never_switches_a_service_on(self):
        hub = P.PartnerConnections(clock=lambda: 1_800_000_000, call=lambda u, h: 200)
        a, b = ("ana", "partner_manager"), ("ben", "security_reviewer")
        cid = hub.start(*a, "wave", "momo_mtn", "SN")["connection"]
        for env in ("test", "live"):
            hub.add_keys(*a, cid, env, {"base_url": "https://a.example.com", "test_path": "/ping", "secret_key": "very-secret"})
            self.assertTrue(hub.test(*a, cid, env)["ok"])
        hub.contract(*a, cid, "LODOC-SAMPLE")
        with self.assertRaisesRegex(ValueError, "steps must be built"):
            hub.approve(*b, cid)
        self.assertFalse(hub.is_live("momo_mtn", "SN"))
        self.assertNotIn("very-secret", json.dumps([hub.view(cid), hub.audit(cid)]) + "".join(hub.db.iterdump()))
        hub.choose_way(*a, cid, "webhooks")
        self.assertEqual((hub.secrets._v, hub.view(cid)["test_ok"], hub.view(cid)["contract"]), ({}, False, False), "another way starts again and the old keys are gone")

    def test_unplugging_removes_the_keys(self):
        hub = P.PartnerConnections(clock=lambda: 1_800_000_000)
        cid = hub.start("ana", "partner_manager", "wave", "momo_mtn", "SN")["connection"]
        hub.add_keys("ana", "partner_manager", cid, "test", {"secret_key": "s"})
        hub.unplug("ana", "partner_manager", cid, "ended")
        self.assertEqual(hub.secrets._v, {})


if __name__ == "__main__":
    unittest.main()
