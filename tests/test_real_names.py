"""REAL NAME UPDATE (owner 2026-12-01, master blueprint 103, build table 103.9 section 5 row): every person signs up with their
legal name, kept only in the PII vault, and chooses a display name that everyone else sees with the @username. The legal name
passes only through the gate, for a use in catalog/ways-in.v1.json legal_name_uses, after the person is told, and every pass is
listed in Where your legal name went. No event carries either name."""
import json, os, unittest

from core import ways_in as WI
from services.platform import Platform

PW = "river stones under moonlight"   # PASSWORD UPDATE 107: every account has a password
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0, DAY = 1_800_000_000, 86400


class Register(unittest.TestCase):
    def test_the_display_name_step_follows_the_legal_name(self):
        steps = WI.SIGN_UP["steps"]
        self.assertEqual(steps.index("display_name"), steps.index("legal_name") + 1)

    def test_display_name_rules(self):
        self.assertIsNone(WI.display_name_problem("Grace Uwase"))
        self.assertIsNone(WI.display_name_problem("أمل"), "any script")
        self.assertIsNone(WI.display_name_problem("李小龙"))
        self.assertEqual(WI.display_name_problem("   "), "empty")
        self.assertEqual(WI.display_name_problem("A" * 51), "too_long")
        self.assertIsNone(WI.display_name_problem("A" * 50))
        for bad in ("Grace 0788 123 456", "grace@example.org", "www.grace.shop", "Grace http://x"):
            self.assertEqual(WI.display_name_problem(bad), "contact", bad)
        self.assertEqual(WI.display_name_problem("🙂🙂"), "emoji_only")
        self.assertEqual(WI.display_name_problem("LynkOmni Support"), "reserved")
        self.assertEqual(WI.display_name_problem("LynkSupport"), "reserved")
        self.assertEqual(WI.display_name_problem("Grace", checked=["grace"]), "copies_checked")

    def test_the_box_starts_with_the_given_name(self):
        self.assertEqual(WI.display_name_start("Grace Uwase Mukamana"), "Grace")

    def test_every_use_names_its_receiver_and_reason(self):
        uses = WI.W["legal_name_uses"]
        self.assertEqual(len({u["id"] for u in uses}), len(uses))
        for u in uses:
            self.assertTrue(u["receiver"] and u["reason"] and u["section"], u)
        for need in ("phone_owner_check", "employment", "qualified_signature", "vote_roll", "payments", "cards", "legal_request"):
            self.assertIsNotNone(WI.legal_name_use(need), need)
        self.assertIsNone(WI.legal_name_use("marketing"))

    def test_the_universal_rule_is_registered(self):
        u = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8"))
        self.assertIn("real_names", [e["id"] for e in u["everywhere"]])

    def test_no_account_event_may_carry_a_name(self):
        ev = json.load(open(os.path.join(ROOT, "identity", "events.v1.json"), encoding="utf-8"))["events"]
        for t, e in ev.items():
            for f in e["payload"]:
                self.assertNotIn(f, ("name", "legal_name", "display_name", "full_name"), t)


class Account(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform(); self.a = self.p.account

    def begin(self, username="grace.k"):
        person = self.a.begin_sign_up(username, "en", T0, adult_confirmed=True)["person"]
        r = self.a.set_legal_name(person, "Grace Uwase", self.p.vault.put(person, "legal_name", "Grace Uwase"))
        return person, r

    def finish(self, person, username="grace.k"):
        for kind in ("email", "phone"):
            self.a.confirm_contact(person, self.a.send_contact_code(person, T0, kind=kind), T0, kind=kind)
        self.a.finish_sign_up(person, f"pk-{username}", "phone", f"pii_p_{username}", f"pii_e_{username}", password=PW, now=T0)

    def test_sign_up_asks_for_the_display_name_after_the_legal_name(self):
        person, r = self.begin()
        self.assertEqual(r, {"next": "display_name", "start": "Grace"})
        for kind in ("email", "phone"):
            self.a.confirm_contact(person, self.a.send_contact_code(person, T0, kind=kind), T0, kind=kind)
        with self.assertRaises(PermissionError):
            self.a.finish_sign_up(person, "pk", "phone", "pii_p", "pii_e", password=PW, now=T0)
        self.assertEqual(self.a.set_display_name(person, "Grace", latin=None, now=T0), {"next": "email"})
        self.a.finish_sign_up(person, "pk", "phone", "pii_p", "pii_e", password=PW, now=T0)
        self.assertEqual(self.a.display_name(person, T0)["name"], "Grace")

    def test_kept_as_typed_with_an_optional_latin_spelling(self):
        person, _ = self.begin()
        self.a.set_display_name(person, "  Amani   Kiza  ", now=T0)
        self.assertEqual(self.a.display_name(person, T0)["name"], "Amani Kiza")
        person2, _ = self.begin("amal.k")
        self.a.set_display_name(person2, "أمل", latin="Amal", now=T0)
        self.assertEqual(self.a.display_name(person2, T0), {"name": "أمل", "latin": "Amal", "was_called": None})
        with self.assertRaises(ValueError):
            self.a.set_display_name(person2, "Amal", latin="amal@example.org", now=T0 + 1)

    def test_three_changes_in_thirty_days_and_the_was_called_note(self):
        person, _ = self.begin()
        self.a.set_display_name(person, "Grace", now=T0); self.finish(person)
        for i, n in enumerate(("Grace U", "Grace Uw", "Grace Uwa")):
            self.a.set_display_name(person, n, now=T0 + (i + 1) * DAY)
        with self.assertRaises(PermissionError):
            self.a.set_display_name(person, "Too Many", now=T0 + 4 * DAY)
        self.assertEqual(self.a.display_name(person, T0 + 4 * DAY)["was_called"], "Grace Uw")
        self.assertIsNone(self.a.display_name(person, T0 + 3 * DAY + 15 * DAY)["was_called"], "the note lasts 14 days")
        self.a.set_display_name(person, "Grace Again", now=T0 + 32 * DAY)
        self.assertTrue(self.a.past_display_names(person, T0 + 32 * DAY))
        changes = [e for e in self.p.c.store.since(person) if e["type"] == "DisplayNameChanged"]
        self.assertEqual(len(changes), 4, "the first one is part of AccountCreated")
        for e in changes:
            self.assertNotIn("Grace", json.dumps(e["payload"]))

    def test_the_gate_refuses_anything_outside_a_registered_use(self):
        person, _ = self.begin(); self.a.set_display_name(person, "Grace", now=T0); self.finish(person)
        with self.assertRaises(PermissionError):
            self.a.legal_name_for(person, "marketing", "m1", T0)
        with self.assertRaises(PermissionError):
            self.a.legal_name_for(person, "employment", "m1", T0)          # not told first
        told = self.a.tell_legal_name_use(person, "employment", "m1", T0)
        self.assertEqual(told["receiver"], "employer")
        self.assertEqual(self.a.legal_name_for(person, "employment", "m1", T0), "Grace Uwase")
        went = self.a.legal_name_went(person)
        self.assertEqual([(w["use"], w["receiver"]) for w in went], [("employment", "employer")])
        for e in self.p.c.store.since(person):
            self.assertNotIn("Uwase", json.dumps(e["payload"], ensure_ascii=False), e["type"])

    def test_a_typo_is_fixed_only_within_seven_days(self):
        person, _ = self.begin()
        self.a.fix_legal_name(person, "Grace Uwase", "pii_fixed", now=T0 + DAY)
        with self.assertRaises(PermissionError):
            self.a.fix_legal_name(person, "Grace Other", "pii_other", now=T0 + 8 * DAY)


class Services(unittest.TestCase):
    """LynkHR, LynkFiles signatures and the LynkVote roll take a LynkOmni account's legal name only through the gate."""
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform(); self.p.register("m1", "RW"); self.a = self.p.account
        self.person = self.a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True)["person"]
        self.a.set_legal_name(self.person, "Grace Uwase", self.p.vault.put(self.person, "legal_name", "Grace Uwase"))
        self.a.set_display_name(self.person, "Grace", now=T0)

    def test_after_a_week_only_the_partner_changes_it_and_the_mark_is_off_until_asked_for(self):
        a, person = self.a, self.person; ref = lambda: a.db.execute("select legal_ref from acct_signup where person=?", (person,)).fetchone()[0]; old = ref()
        with self.assertRaises(PermissionError): a.set_checked_mark(person, True)
        with self.assertRaises(ValueError): a.ask_legal_name_change(person, "G1", "ref-2", now=T0 + 30 * DAY)
        lover = a.ask_legal_name_change(person, "Grace Uwase Keza", "ref-2", now=T0 + 30 * DAY)
        with self.assertRaises(PermissionError): a.ask_legal_name_change(person, "Grace Uwase", "ref-3", now=T0 + 30 * DAY)
        self.assertEqual([a.partner_name_answer(lover, False), a.partner_name_answer(lover, True), ref()], ["failed", "failed", old])
        again = a.ask_legal_name_change(person, "Grace Uwase Keza", "ref-2", now=T0 + 31 * DAY); self.assertEqual([a.partner_name_answer(again, True), ref()], ["confirmed", "ref-2"])
        self.assertFalse(a.checked_mark(person)); a.partner_identity_answer(a.request_identity_check(person)["lover"], True, "P"); self.assertFalse(a.checked_mark(person))
        a.set_checked_mark(person, True); self.assertTrue(a.checked_mark(person)); a.set_checked_mark(person, False); self.assertFalse(a.checked_mark(person))

    def test_lynkhr_staff_record(self):
        sid = self.p.hr.add("m1", "owner", "casual", "2026-11-01", {"person": self.person})
        self.assertEqual(self.p.vault.get(self.p.hr.staff.get(sid)["name_ref"]), "Grace Uwase")
        self.assertEqual([w["use"] for w in self.a.legal_name_went(self.person)], ["employment"])
        self.assertTrue([e for e in self.p.c.store.since(self.person) if e["type"] == "LegalNameUseTold"])

    def test_lynkvote_roll(self):
        vid = self.p.vote.create("m1", "owner", "election_one_seat", "plurality", ["A", "B"])
        code = self.p.vote.add_account_voter("m1", vid, "v-1", self.person)
        self.assertTrue(code)
        self.assertEqual([w["use"] for w in self.a.legal_name_went(self.person)], ["vote_roll"])
        with self.assertRaises(ValueError):
            self.p.vote.add_account_voter("m1", vid, "v-1", self.person)

    def test_lynkfiles_simple_signature_never_reads_the_legal_name(self):
        rid = b"%PDF-1.4 test"
        doc = self.p.files.store("m1", "owner", "invoice", "LOINV-TEST", "contract", rid)
        with self.assertRaises(ValueError):
            self.p.files.request_signatures("m1", doc, "owner", [{"person": self.person}])
        self.assertEqual(self.a.legal_name_went(self.person), [])


if __name__ == "__main__":
    unittest.main()
