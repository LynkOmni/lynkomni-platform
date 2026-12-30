"""Printing by email in the cloud (services/print_mail.py): who may send, guests whose permission ends, and papers taken once."""
import unittest

from services.print_mail import DAY, REG, PrintMail

T, PDF, PNG, EXE = 1_800_000_000, b"%PDF-1.7 x", b"\x89PNG\r\n\x1a\n1", b"MZ\x90\x00"


class Mail(unittest.TestCase):
    def setUp(self): self.s = PrintMail(); self.s.switch("m", True, "owner"); self.s.person("m", "ana", "Ana@Example.org ")
    def test_a_known_address_prints_and_a_paper_is_taken_once(self):
        s = self.s; self.assertEqual(s.address("shop.one"), "shop.one+print@in.lynkomni.com"); self.assertEqual(s.arrived("m", "ana@example.org", [PDF, PNG, EXE, b"hello"], T), {"waiting": 2, "refused": 2})
        self.assertNotIn(PDF.hex(), str(s.papers)); l = s.take("m", T + 1); self.assertEqual([(p["by"], p["guest"], p["data"]) for p in l], [("ana", False, PDF), ("ana", False, PNG)]); self.assertEqual(s.take("m", T + 1), [])
        s.arrived("m", "ana@example.org", [PDF], T); self.assertEqual(s.take("m", T + REG["hold_hours"] * 3600), [], "nobody fetched it in time"); self.assertEqual(s.arrived("m", "ana@example.org", [PDF] * 11, T)["waiting"], 0)
    def test_an_unknown_sender_is_refused_and_only_counted(self):
        self.assertEqual(self.s.arrived("m", "x@example.org", [PDF], T), {"waiting": 0, "refused": 1}); self.assertEqual(self.s.arrived("other", "ana@example.org", [PDF], T)["waiting"], 0); self.assertEqual(self.s.refused, {"m": 1, "other": 1}); self.assertNotIn("example.org", str(vars(self.s)))
    def test_a_guest_prints_until_the_permission_ends(self):
        s = self.s; s.invite("m", "ana", "guest@example.org", 1, T); self.assertEqual(s.arrived("m", "guest@example.org", [PDF], T + DAY - 1)["waiting"], 1); self.assertTrue(s.take("m", T + DAY - 1)[0]["guest"]); self.assertEqual(s.arrived("m", "guest@example.org", [PDF], T + DAY)["waiting"], 0)
        for bad in (("ana", "guest2@example.org", 2), ):
            with self.assertRaises(ValueError): s.invite("m", *bad, T)
        s.invite("m", "ana", "g3@example.org", 7, T)
        with self.assertRaises(ValueError): s.invite("m", "ben", "G3@example.org", 7, T)
        with self.assertRaises(PermissionError): s.switch("m", False, "staff")
        s.switch("m", False, "manager"); self.assertEqual(s.arrived("m", "ana@example.org", [PDF], T)["waiting"], 0)
        with self.assertRaises(ValueError): s.invite("m", "ana", "g4@example.org", 7, T)


if __name__ == "__main__": unittest.main()
