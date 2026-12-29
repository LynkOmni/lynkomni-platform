"""REAL NAME UPDATE 103.9, section 9B: a rent agreement and a school enrolment take a legal name only through the gate."""
import json, os, unittest

from services.platform import Platform

T0 = 1_796_000_000


class NamePass(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform(); self.a, self.n = self.p.account, self.p.name_pass
        for m in ("m1", "m2"): self.p.register(m, "RW")
        self.person = self.a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True)["person"]
        self.a.set_legal_name(self.person, "Grace Uwase", self.p.vault.put(self.person, "legal_name", "Grace Uwase")); self.a.set_display_name(self.person, "Grace", now=T0)

    def went(self): return [w["use"] for w in self.a.legal_name_went(self.person)]

    def test_nothing_goes_without_the_persons_own_yes(self):
        for yes in (False, None, "yes", 1):
            with self.assertRaises(PermissionError): self.n.give("m1", "lease", "l1", self.person, yes, T0)
        with self.assertRaises(PermissionError): self.n.read("m1", "lease", "l1", self.person, "owner", T0)
        self.assertEqual((self.went(), [e for e in self.p.c.store.since(self.person) if e["type"] == "LegalNameUseTold"]), ([], []))
        with self.assertRaises(ValueError): self.n.give("m1", "marketing", "l1", self.person, True, T0)

    def test_told_first_and_every_reading_is_on_the_persons_list(self):
        for use, rec, role, no in (("lease", "l1", "manager", "caretaker"), ("school_enrolment", "a1", "office", "teacher")):
            told = self.n.give("m1", use, rec, self.person, True, T0); self.assertEqual((told["use"], told["reason"]), (use, "law")); self.assertIsNone(self.n.give("m1", use, rec, self.person, True, T0))
            before = len(self.went()); self.assertEqual(self.n.read("m1", use, rec, self.person, role, T0), "Grace Uwase"); self.assertEqual(len(self.went()), before + 1)
            with self.assertRaises(PermissionError): self.n.read("m1", use, rec, self.person, no, T0)
            with self.assertRaises(PermissionError): self.n.read("m1", use, "another", self.person, role, T0)
            with self.assertRaises(PermissionError): self.n.read("m2", use, rec, self.person, role, T0)
            self.assertEqual(len(self.went()), before + 1, "a refused reading takes nothing")
        self.assertEqual(self.went(), ["lease", "school_enrolment"])

    def test_it_ends_with_the_agreement(self):
        self.assertFalse(self.n.stop("m1", "lease", "l1", self.person)); self.n.give("m1", "lease", "l1", self.person, True, T0); self.assertTrue(self.n.stop("m1", "lease", "l1", self.person))
        with self.assertRaises(PermissionError): self.n.read("m1", "lease", "l1", self.person, "owner", T0)
        self.assertIsNotNone(self.n.give("m1", "lease", "l1", self.person, True, T0), "a new yes is told again")

    def test_the_name_is_in_no_event_and_nothing_kept_here(self):
        self.n.give("m1", "lease", "l1", self.person, True, T0); self.n.read("m1", "lease", "l1", self.person, "owner", T0)
        for who in (self.person, "m1"): self.assertNotIn("Uwase", json.dumps([e["payload"] for e in self.p.c.store.since(who)]))
        self.assertNotIn("Uwase", json.dumps([dict(v) for _, v in self.n.given.items()]))


if __name__ == "__main__":
    unittest.main()
