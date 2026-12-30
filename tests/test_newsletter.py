import unittest
from services.platform import Platform

class T(unittest.TestCase):
    def setUp(self): self.p = Platform(); self.n = self.p.newsletter
    def test_double_opt_in_and_honest_states(self):
        r = self.n.subscribe("Amina@Example.com", "fr", "RW", {"product", "merchant"}, True, now=1000)
        self.assertEqual(r["status"], "check_your_email"); self.assertEqual(self.n.state("amina@example.com"), "pending")      # not subscribed until confirmed
        self.assertEqual(self.n.confirm(r["mail"]["confirm_token"], now=1100)["status"], "subscribed"); self.assertEqual(self.n.state("amina@example.com"), "confirmed")
        with self.assertRaises(PermissionError): self.n.confirm(r["mail"]["confirm_token"], now=1200)                         # single use
    def test_consent_validation_honeypot_and_no_enumeration(self):
        with self.assertRaises(ValueError): self.n.subscribe("a@b.co", "en", "RW", set(), False)                                # no consent, no subscription
        with self.assertRaises(ValueError): self.n.subscribe("not-an-email", "en", "RW", set(), True)
        with self.assertRaises(ValueError): self.n.subscribe("a@b.co", "en", "RW", {"spam"}, True)
        self.assertEqual(self.n.subscribe("bot@b.co", "en", "RW", set(), True, honeypot="x"), {"status": "check_your_email"}); self.assertIsNone(self.n.state("bot@b.co"))
        first = self.n.subscribe("c@d.co", "en", "RW", set(), True, now=1000); self.n.confirm(first["mail"]["confirm_token"], now=1001)
        again = self.n.subscribe("c@d.co", "en", "RW", set(), True, now=9000); self.assertEqual(again, {"status": "check_your_email"})   # same answer for a known address
        self.assertEqual(self.n.subscribe("c@d.co", "en", "RW", set(), True, now=9010), {"status": "check_your_email"})
    def test_one_click_unsubscribe_and_deletion(self):
        r = self.n.subscribe("e@f.co", "en", "KE", {"company"}, True, now=1000); self.n.confirm(r["mail"]["confirm_token"], now=1001)
        t = self.n.unsubscribe_token("e@f.co", now=1002); self.assertEqual(self.n.unsubscribe(t, now=2000)["status"], "unsubscribed"); self.assertEqual(self.n.state("e@f.co"), "unsubscribed")
        self.assertEqual(self.n.unsubscribe(t, now=3000)["status"], "unsubscribed")                                                   # the link keeps working
        self.n.delete("e@f.co"); self.assertIsNone(self.n.state("e@f.co"))
    def test_the_reader_chooses_pauses_and_leaves_without_signing_in(self):
        n = self.n; r = n.subscribe("Joy@f.co", "en", "KE", {"company"}, True, now=1000); n.confirm(r["mail"]["confirm_token"], now=1001); c = n.choices_token("joy@f.co", now=1002)
        self.assertEqual(n.choices(c, now=1003), {"state": "confirmed", "language": "en", "topics": ["company"], "often": "every_issue", "paused_until": None}); self.assertNotIn("joy", str(n.choices(c, now=1003)))
        x = n.choose(c, topics={"developer", "blog"}, often="monthly", language="fr", pause_days=30, now=2000); self.assertEqual((x["topics"], x["often"], x["language"], x["paused_until"]), (["blog", "developer"], "monthly", "fr", 2000 + 30 * 86400))
        self.assertFalse(n.may_send("joy@f.co", "blog", now=3000)); self.assertTrue(n.may_send("joy@f.co", "blog", now=2000 + 30 * 86400)); self.assertIsNone(n.choose(c, pause_days=0, now=3000)["paused_until"]); self.assertTrue(n.may_send("joy@f.co", "blog", now=3000)); self.assertFalse(n.may_send("joy@f.co", "company", now=3000))
        for bad in ({"topics": set()}, {"topics": {"spam"}}, {"often": "daily"}, {"pause_days": 7}):
            with self.assertRaises(ValueError): n.choose(c, now=3000, **bad)
        with self.assertRaises(PermissionError): n.choices("made up", now=3000)
        n.unsubscribe(n.unsubscribe_token("joy@f.co", now=3000), now=3001)
        with self.assertRaises(ValueError): n.choose(c, often="weekly", now=3002)
if __name__ == "__main__":
    unittest.main()
