"""LynkCheck's free page lynkomni.com/verify, Report a fake and Where checks work (CHECK UPDATE, build section 5, build table 117.16)."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import checks as CK, verify as V  # noqa: E402


def _read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return f.read()


class IsItReal(unittest.TestCase):
    def one(self, text): return [(f["native"], f["result"]) for f in V.find(text)]
    def test_shared_cases_are_up_to_date(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "verify_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
    def test_only_our_own_addresses_pass(self):
        self.assertEqual(self.one("https://app.lynkomni.com/pos"), [("link_ours", "passed")])
        for bad in ("https://lynkomni.com@evil.example/", "https://lynkomni.com.evil.example/", "http://1ynkomni.com", "javascript:alert(1)"):
            self.assertEqual({r for _, r in self.one(bad)}, {"not_passed"}, bad)
        self.assertEqual(self.one("https://example.org"), [("link_outside", "please_check")])
    def test_a_right_sender_is_never_called_real(self):
        self.assertEqual(self.one("receipts@notify.lynkomni.com"), [("email_ours", "please_check")])
        self.assertEqual(self.one("prize@lynkomni.com"), [("email_outside", "not_passed")])
        self.assertNotIn("marvin@cruxomni.com", V.OURS + tuple(json.loads(_read("contract", "vectors", "verify.v1.json"))))
        self.assertNotIn("marvin@", _read("ts", "src", "verify.generated.ts"))
    def test_a_well_written_code_only_waits(self):
        good = next(f for c in json.loads(_read("contract", "vectors", "verify.v1.json"))["cases"] for f in c["found"] if f["native"] == "code_written_right")
        self.assertEqual(good["result"], "waiting"); self.assertFalse(CK.acts_alone("waiting"))
    def test_the_worst_comes_first_and_nothing_is_endless(self):
        got = V.find("https://lynkomni.com https://lynk-omni.example " + " ".join(f"a{i}.example" for i in range(50)))
        self.assertEqual(got[0]["native"], "link_look_alike"); self.assertEqual(len(got), V.MAX_FOUND)
        self.assertEqual(V.find(None), [])
    def test_every_outcome_has_its_words(self):
        words = json.loads(_read("web", "emulators", "website", "strings.en.json"))
        for n, r in CK.kind(V.KIND)["native"].items():
            self.assertIn(f"ws_vf_{n}", words); self.assertIn(f"ws_vf_r_{r}", words)


class ReportAFake(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform()
    def test_the_reporter_and_the_words_stay_private(self):
        words = "A caller on Monday asked for my PIN"
        ran = self.p.flow.user_action("person_1", "report_fake", {"what": "person", "where": words, "person": "person_1"})
        self.assertEqual(len(ran), 1)
        r = self.p.fake_reports.report("message", words, "person_1")
        self.assertTrue(r["report"].startswith("LORPT-")); self.assertTrue(r["case"].startswith("LOCASE-"))
        self.assertNotIn(words, json.dumps([dict(e) for e in self.p.c.store.of("_safety", "safety.report")], default=str))
        self.assertEqual(set(self.p.safety.status_for_reporter(r["report"])), {"id", "status"})
        with self.assertRaises(PermissionError): self.p.safety.view(r["report"], "someone_else")
    def test_a_visitor_needs_no_account(self):
        r = self.p.fake_reports.report("link", "A poster at the market")
        self.assertIsNone(r["case"])
        for what, where in (("else", "x"), ("link", "  ")):
            with self.assertRaises(ValueError): self.p.fake_reports.report(what, where)


class WhereChecksWork(unittest.TestCase):
    def test_partner_checks_follow_the_provider_gates_and_free_checks_are_never_billed(self):
        from core.regions import SERVICES
        src = _read("ts", "src", "site.ts")
        for gate in ("phone_owner_match", "hr_checks", "tenant_screening", "supplier_screening", "payments"):
            self.assertIn(gate, SERVICES); self.assertIn(f'"{gate}"]', src)
        for k in ("message.origin", "device.fit"): self.assertFalse(CK.billed(k))
        self.assertIn('checkResult("device.fit"', src)


if __name__ == "__main__": unittest.main()
