"""PASSWORD UPDATE (owner 2026-12-02, master blueprint section 107): email, phone number and password are the standard way in, with
passkeys, 2FA and recovery codes added; the rules follow NIST SP 800-63B-4. Crucial actions ask again even when signed in, and
always show all three options (password, passkey, 2FA): any one is enough."""
import json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import ways_in as WI
from core.secrethash import password_hash, password_matches
from identity.breached import SandboxBreachedPasswords
from tests.test_ways_in import Account as _Base

T0 = 1_800_000_000
PW = "river stones under moonlight"   # PASSWORD UPDATE 107: every account has a password


class Rules(unittest.TestCase):
    def test_nist_rules_from_the_register(self):
        p = WI.PASSWORD
        self.assertEqual((p["min_alone"], p["min_with_two_factor"], p["max"]), (15, 8, 128))
        self.assertFalse(p["mix_required"]); self.assertTrue(p["spaces_allowed"] and p["paste_allowed"] and p["show_button"])
        self.assertEqual(p["stored_as"], "argon2id")
        for never in ("plain_text", "in_event", "by_email", "by_text", "forced_routine_change", "hint_or_question"):
            self.assertIn(never, p["never"])
        self.assertEqual(p["wrong_tries"]["never"], "wipe_or_lock_forever")

    def test_length_not_a_mix_makes_a_password_strong(self):
        self.assertTrue(WI.password_check("kigali sunrise 77")["ok"])
        self.assertEqual(WI.password_check("Ab1!cD2@")["problems"], ["too_short"])        # a mix alone is not enough
        self.assertTrue(WI.password_check("short2fa", two_factor=True)["ok"])                 # 8 with 2FA on
        self.assertEqual(WI.password_check("kigali sunrise 77 " * 8)["problems"], ["too_long"])
        self.assertEqual(WI.password_length("café"), 4)                                  # counted after NFC

    def test_common_compromised_and_personal(self):
        for weak in ("password1234567", "qwertyuiopasdfgh", "aaaaaaaaaaaaaaaa", "abcabcabcabcabcabc", "1234567890123456", "               "):
            self.assertIn("common", WI.password_check(weak)["problems"], weak)
        self.assertIn("compromised", WI.password_check("kigali sunrise 77", compromised=True)["problems"])
        r = WI.password_check("grace.uwase walks daily", personal=["grace.uwase"])
        self.assertTrue(r["ok"]); self.assertEqual(r["flags"], ["personal"]); self.assertEqual(r["meter"], "fair")
        self.assertEqual(WI.password_check("kigali sunrise 77", "kigali sunrise 78")["problems"], ["mismatch"])

    def test_waits_after_wrong_tries_never_a_wipe(self):
        self.assertEqual([WI.password_wait(n) for n in (4, 5, 10)], [0, 300, 3600])

    def test_kept_only_as_argon2id(self):
        h = password_hash(PW)
        self.assertTrue(h.startswith("$argon2id$")); self.assertNotIn("moonlight", h)
        self.assertTrue(password_matches(PW, h)); self.assertFalse(password_matches(PW + " ", h))
        self.assertFalse(password_matches(PW, "plain"))

    def test_the_breach_list_stand_in_answers_without_keeping_anything(self):
        b = SandboxBreachedPasswords(extra=("my old leaked password",))
        self.assertTrue(b.is_compromised("my old leaked password"))
        self.assertFalse(b.is_compromised(PW))

    def test_step_up_always_shows_all_three_any_one_is_enough(self):
        self.assertEqual([o["option"] for o in WI.step_up_options([])], ["password", "passkey", "two_factor"])
        self.assertEqual([o["ready"] for o in WI.step_up_options(["password", "security_key"])], [True, False, True])
        for a in ("password_change", "contact_change", "payout_change", "turn_off_two_factor", "data_download", "close_account"):
            self.assertTrue(WI.step_up_needed(a))
        self.assertFalse(WI.step_up_needed("view_balance"))

    def test_every_step_up_action_and_problem_has_words(self):
        words = json.load(open(os.path.join(ROOT, "web", "waysin", "strings.en.json"), encoding="utf-8"))
        for a in WI.STEP_UP["actions"]:
            self.assertIn(f"wy_su_act_{a}", words)
        for o in WI.STEP_UP["options"]:
            self.assertIn(f"wy_su_opt_{o}", words)
        for p in WI.PASSWORD["refused"] + WI.PASSWORD["flagged"]:
            self.assertIn(f"wy_pw_{p}", words)
        for lv in WI.PASSWORD["meter"]:
            self.assertIn(f"wy_pw_lv_{lv}", words)
        self.assertNotIn("wy_never_password", words)


class Account(_Base):
    def person(self, username):
        return self.sign_up(username, device=f"d-{username}", network=f"n-{username}")

    def test_sign_up_needs_a_password_and_the_passkey_is_optional(self):
        from tests._signup import confirm_contacts
        s = self.a.begin_sign_up("nadia.r", "en", T0, adult_confirmed=True, country="CM", device="d-n", network="n-n")
        confirm_contacts(self.a, s["person"], T0)
        with self.assertRaises(PermissionError):
            self.a.finish_sign_up(s["person"], None, "phone", "pii_p_n", "pii_e_n", now=T0)
        with self.assertRaises(ValueError):
            self.a.finish_sign_up(s["person"], None, "phone", "pii_p_n", "pii_e_n", password="password123456789", now=T0)
        done = self.a.finish_sign_up(s["person"], None, "phone", "pii_p_n", "pii_e_n", password=PW, now=T0)
        self.assertIsNone(done["locrd"])                                                    # no passkey yet: that is fine
        self.assertTrue(self.a.ways.has_password(s["person"]))
        self.assertNotIn("PasskeyEnrolled", [e["type"] for e in self.p.c.store.since(s["person"])])

    def test_wrong_passwords_wait_and_a_breached_one_asks_for_a_change(self):
        p, _ = self.person("grace.k")
        w = self.a.ways
        for _ in range(5):
            self.assertFalse(w.check_password(p, "not my password at all", T0)["ok"])
        r = w.check_password(p, PW, T0 + 1)
        self.assertFalse(r["ok"]); self.assertGreater(r["wait_s"], 0)                        # waits, never wiped
        self.assertTrue(w.check_password(p, PW, T0 + 301)["ok"])
        w.breached = SandboxBreachedPasswords(extra=(PW,))
        r = w.check_password(p, PW, T0 + 400)
        self.assertTrue(r["ok"] and r["change_needed"])
        types = [e["type"] for e in self.p.c.store.of(p, "PasswordChangeNeeded", "PasswordSet")]
        self.assertEqual(types, ["PasswordSet", "PasswordChangeNeeded"])
        for e in self.p.c.store.of(p, "PasswordChangeNeeded", "PasswordSet"):
            self.assertNotIn("moonlight", json.dumps(e))                                     # never in an event

    def test_a_change_needs_a_step_up_and_the_step_up_counts_for_one_action(self):
        p, _ = self.person("ama.k")
        w = self.a.ways
        with self.assertRaises(PermissionError):
            w.set_password(p, "copper kettle on a windy hill", "copper kettle on a windy hill", how="change", now=T0)
        opts = w.step_up_options(p, "password_change")["options"]
        self.assertEqual([o["option"] for o in opts], ["password", "passkey", "two_factor"])
        self.assertEqual([o["ready"] for o in opts], [True, True, False])                     # 2FA still shows, not set up
        with self.assertRaises(PermissionError):
            w.step_up(p, "password_change", "two_factor", "123456", T0)
        self.assertFalse(w.step_up(p, "password_change", "password", "wrong words entirely", T0)["ok"])
        r = w.step_up(p, "password_change", "password", PW, T0 + 1)
        self.assertTrue(r["ok"])
        self.assertTrue(w.step_up_valid(r["token"], "password_change", T0 + 2))
        self.assertFalse(w.step_up_valid(r["token"], "payout_change", T0 + 2))               # one action only
        self.assertFalse(w.step_up_valid(r["token"], "password_change", T0 + 400))           # a short time only
        w.set_password(p, "copper kettle on a windy hill", "copper kettle on a windy hill", how="change", stepup_token=r["token"], now=T0 + 3)
        self.assertTrue(w.check_password(p, "copper kettle on a windy hill", T0 + 4)["ok"])
        passed = [e for e in self.p.c.store.of(p, "StepUpPassed")]
        self.assertEqual(passed[-1]["payload"]["option"], "password")

    def test_a_passkey_also_passes_a_step_up(self):
        p, done = self.person("kofi.m")
        r = self.a.ways.step_up(p, "close_account", "passkey", done["locrd"], T0)
        self.assertTrue(r["ok"])
        self.assertFalse(self.a.ways.step_up(p, "close_account", "passkey", "LOCRD-not-mine", T0)["ok"])

    def test_two_factor_stays_on_while_the_password_is_short(self):
        p, _ = self.person("lina.s")
        w = self.a.ways
        w.add_authenticator(p, T0)
        w.db.execute("update wi_password set meets_alone=0 where person=?", (p,)); w.db.commit()
        with self.assertRaises(PermissionError):
            w.turn_off_extra(p, "authenticator", True, T0)


if __name__ == "__main__":
    unittest.main()
