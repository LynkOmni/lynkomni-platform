"""OUTSIDE SIGN-IN UPDATE (owner 2026-11-29, master blueprint 101, build table 101.8 section 5 row): Continue with Google,
Microsoft and Apple are sub-options after "or", in that order, never on shared staff devices or button phones. A provider only
brings a name and an email: the username, the neutral age check, the legal name in the vault, the phone and its own code, the
passkey and recovery are unchanged. Accounts are found by the provider's number kept as a lookup digest, never by email, never
joined automatically; no event carries a name, an email, the provider's number or a token."""
import json
import os
import unittest

from core import ways_in as WI
from services.outside_partners import SandboxOutsideProvider, challenge_of, pkce_pair
from services.platform import Platform
from tests._signup import confirm_contacts

PW = "river stones under moonlight"   # PASSWORD UPDATE 107: every account has a password
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0 = 1_800_000_000


class Register(unittest.TestCase):
    def test_providers_order_and_main_options(self):
        o = WI.OUTSIDE
        self.assertEqual(list(WI.OUTSIDE_IDS), ["google", "microsoft", "apple"])
        self.assertEqual(o["main"]["sign_up"], ["email", "phone"])
        self.assertEqual(o["main"]["sign_in"], ["email", "username", "phone"])
        self.assertEqual(o["asks"], ["openid", "name", "email"])
        self.assertEqual(o["protocol"]["pkce"], "S256")

    def test_never_on_shared_staff_devices_or_button_phones(self):
        self.assertFalse(WI.outside_shown("shared_staff_device"))
        self.assertFalse(WI.outside_shown("button_phone"))
        self.assertTrue(WI.outside_shown("own_phone"))
        self.assertTrue(WI.outside_shown("computer"))

    def test_the_phone_and_its_code_are_always_required(self):
        for start in (None, "email", "phone", "google", "microsoft", "apple"):
            steps = WI.sign_up_steps(start)
            for need in ("username", "age", "phone", "phone_code", "passkey", "recovery"):
                self.assertIn(need, steps, (start, need))
            self.assertLess(steps.index("phone"), steps.index("phone_code"))
        for p in WI.OUTSIDE_IDS:
            steps = WI.sign_up_steps(p)
            self.assertEqual(steps.index("check_details"), steps.index("age") + 1, "the details are confirmed before going on")
            self.assertNotIn("legal_name", steps[:steps.index("check_details")])

    def test_a_phone_start_asks_the_phone_first(self):
        steps = WI.sign_up_steps("phone")
        self.assertLess(steps.index("phone_code"), steps.index("email"))

    def test_email_proof(self):
        self.assertFalse(WI.email_needs_code("google", True))
        self.assertFalse(WI.email_needs_code("apple", True))
        self.assertTrue(WI.email_needs_code("microsoft", True), "Microsoft's address always gets LynkOmni's code")
        for p in WI.OUTSIDE_IDS:
            self.assertTrue(WI.email_needs_code(p, False))
            self.assertTrue(WI.email_needs_code(p, None))

    def test_names_come_in_lynkomni_format(self):
        n = WI.provider_name("Jean-Claude", "HABIMANA", None)
        self.assertEqual(n["legal"], "Jean-Claude HABIMANA", "given then family; capitals kept as sent (letter-case rule), the person corrects them")
        self.assertEqual(n["display"], "Jean-Claude")
        self.assertEqual(WI.provider_name(None, None, "  Ama   Kwarteng ")["legal"], "Ama Kwarteng")
        self.assertEqual(WI.provider_name("Grace 🙂", "Uwase", None)["legal"], "Grace Uwase", "no emoji in a legal name")
        self.assertEqual(WI.provider_name(None, None, "李小龙")["legal"], "李小龙", "other scripts kept as written")
        self.assertIsNotNone(WI.provider_name(None, None, None)["problem"], "an empty name is asked for")

    def test_ledger_directory_and_payer(self):
        reg = json.load(open(os.path.join(ROOT, "providers/registry.v1.json")))
        item = [i for i in reg["items"] if i["id"] == "outside_sign_in"][0]
        self.assertEqual(item["who_pays"], "none")
        self.assertEqual(item["status"], "sandbox", "off for real people until the owner's set-up is done")
        d = json.load(open(os.path.join(ROOT, "providers/directory.v1.json")))
        ids = [p["id"] for p in d["providers"] if "outside_sign_in" in p["slots"]]
        self.assertEqual(sorted(ids), ["apple_sign_in", "google_sign_in", "microsoft_sign_in"])
        self.assertTrue(any(u["id"] == "outside-sign-in-setup" for u in reg["user_actions"]))

    def test_pkce(self):
        v, c = pkce_pair()
        self.assertEqual(challenge_of(v), c)
        self.assertNotEqual(v, c)


class Flow(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform()
        self.a = self.p.account
        self.o = self.a.outside

    def round_trip(self, provider, index=0, now=T0):
        r = self.o.start(provider, now=now)
        code = self.o.providers[provider].choose(r["state"], index)
        return self.o.finish(r["state"], code, now=now + 5)

    def signed_up(self, username, ticket):
        s = self.a.begin_sign_up(username, "en", T0, adult_confirmed=True)
        p = s["person"]
        confirm_contacts(self.a, p, T0)
        self.a.finish_sign_up(p, "pk-1", "Phone", "pii_1", "pii_2", backup_contact="bk-1", password=PW, now=T0)
        self.o.link_after_sign_up(p, ticket, now=T0)
        return p

    def stepup(self, p):
        tok = self.a.sign_in(p, "account", "Phone", "Kigali", T0)
        code = self.a.auth.begin_stepup(p, T0)
        return self.a.auth.complete_stepup(p, tok, code, T0)

    def test_new_person_checks_details_then_links_and_signs_in_again(self):
        r = self.round_trip("google")
        self.assertEqual(r["result"], "check_details")
        self.assertEqual((r["legal"], r["display"]), ("Grace Uwase", "Grace"))
        self.assertFalse(r["email_needs_code"], "Google's verified address counts")
        self.assertIn("phone_code", r["next"])
        p = self.signed_up("grace.k", r["ticket"])
        self.assertEqual(self.o.linked(p), ["google"])
        again = self.round_trip("google")
        self.assertEqual(again, {"result": "signed_in", "person": p, "provider": "google"})

    def test_unverified_and_microsoft_emails_get_lynkomnis_code(self):
        self.assertTrue(self.round_trip("google", 1)["email_needs_code"])
        self.assertTrue(self.round_trip("microsoft", 0)["email_needs_code"])

    def test_microsoft_work_and_personal_are_kept_apart(self):
        a = self.round_trip("microsoft", 0)
        p = self.signed_up("ama.k", a["ticket"])
        b = self.round_trip("microsoft", 1)
        self.assertEqual(b["result"], "check_details", "same number, other tenant: a different account")
        self.assertNotEqual(b.get("person"), p)

    def test_never_found_or_joined_by_email(self):
        r = self.round_trip("google")
        p = self.signed_up("grace.k", r["ticket"])
        same_email = SandboxOutsideProvider("apple", [{"sub": "a-9", "email": "grace.sample@example.com", "email_verified": True, "given_name": "Grace", "family_name": "Uwase"}])
        self.o.providers["apple"] = same_email
        r2 = self.round_trip("apple")
        self.assertEqual(r2["result"], "check_details", "the same email never signs into the Google account")
        with self.assertRaises(PermissionError):
            self.o.link_after_sign_up(p + "-not-active", r2["ticket"], now=T0)

    def test_state_is_used_once_expires_and_the_nonce_must_match(self):
        r = self.o.start("google", now=T0)
        code = self.o.providers["google"].choose(r["state"])
        self.o.finish(r["state"], code, now=T0 + 1)
        with self.assertRaises(PermissionError):
            self.o.finish(r["state"], code, now=T0 + 2)
        r = self.o.start("google", now=T0)
        code = self.o.providers["google"].choose(r["state"])
        with self.assertRaises(PermissionError):
            self.o.finish(r["state"], code, now=T0 + WI.OUTSIDE["protocol"]["state_lifetime_s"] + 1)
        r = self.o.start("google", now=T0)
        code = self.o.providers["google"].choose(r["state"])
        self.o.providers["google"].pending[code]["nonce"] = "someone-else"
        with self.assertRaises(PermissionError):
            self.o.finish(r["state"], code, now=T0 + 1)

    def test_cancelled_at_the_provider(self):
        r = self.o.start("apple", now=T0)
        self.assertEqual(self.o.finish(r["state"], None, now=T0 + 1), {"result": "cancelled"})

    def test_refused_on_shared_devices_and_flooding(self):
        with self.assertRaises(PermissionError):
            self.o.start("google", device_kind="shared_staff_device", now=T0)
        with self.assertRaises(PermissionError):
            self.o.start("google", device_kind="button_phone", now=T0)
        n = WI.OUTSIDE["flood"]["per_network_minute"]
        for i in range(n):
            self.o.start("google", network="net-1", now=T0 + i * 0.1)
        with self.assertRaises(PermissionError):
            self.o.start("google", network="net-1", now=T0 + 3)
        self.o.start("google", network="net-1", now=T0 + 70)

    def test_link_and_unlink_need_a_fresh_check_and_keep_a_way_in(self):
        p = self.signed_up("grace.k", self.round_trip("google")["ticket"])
        r = self.round_trip("apple", 1)
        with self.assertRaises(PermissionError):
            self.o.link(p, r["ticket"], "not-a-check", now=T0)
        su = self.stepup(p)
        self.o.link(p, r["ticket"], su, now=T0)
        self.assertEqual(self.o.linked(p), ["apple", "google"])
        with self.assertRaises(PermissionError):
            self.o.unlink(p, "google", "not-a-check", now=T0)
        self.o.unlink(p, "apple", su, now=T0)
        self.assertEqual(self.o.providers["apple"].revoked[-1][:10], "sbx-apple-", "Apple's link is cancelled at Apple")
        self.assertEqual(self.o.linked(p), ["google"])

    def test_a_provider_account_links_to_one_lynkomni_account(self):
        p = self.signed_up("grace.k", self.round_trip("google")["ticket"])
        r = self.o.start("google", now=T0)
        code = self.o.providers["google"].choose(r["state"])
        self.assertEqual(self.o.finish(r["state"], code, now=T0 + 1)["person"], p)

    def test_deleting_the_account_cancels_the_links(self):
        p = self.signed_up("nadia.r", self.round_trip("apple", 0)["ticket"])
        tok = self.a.sign_in(p, "account", "Phone", "Kigali", T0)
        su = self.a.auth.complete_stepup(p, tok, self.a.auth.begin_stepup(p, T0), T0)
        closes = self.a.request_close(p, su, T0)
        self.assertTrue(self.a.close_if_due(p, closes + 1))
        self.assertEqual(self.o.linked(p), [])
        self.assertEqual(len(self.o.providers["apple"].revoked), 1)
        self.assertEqual(self.round_trip("apple", 0)["result"], "check_details", "a new person, never the old account")

    def test_no_event_or_table_carries_a_name_email_number_or_token(self):
        p = self.signed_up("grace.k", self.round_trip("google")["ticket"])
        su = self.stepup(p)
        self.o.link(p, self.round_trip("apple", 0)["ticket"], su, now=T0)
        evs = self.p.c.store.of(p, "OutsideSignInLinked", "OutsideSignInUnlinked")
        self.assertEqual({e["payload"]["provider"] for e in evs}, {"google", "apple"})
        blob = json.dumps([e["payload"] for e in evs]) + json.dumps(self.a.db.execute("select digest,person,provider,linked from acct_outside").fetchall())
        for secret in ("g-1001", "a-3001", "grace.sample", "privaterelay", "Grace", "Uwase", "sbx-apple-"):
            self.assertNotIn(secret, blob, secret)


if __name__ == "__main__":
    unittest.main()
