"""LynkCheck's one check engine (CHECK UPDATE, owner 23 December 2026; master blueprint section 117; catalog/checks.v1.json):
the register is sound, its tiers agree with billing, the shared cases are up to date, and the already built checks of
LynkAttend, LynkQueue, LynkSurvey, sign-up and the phone owner check answer through the engine (the catch-up of v0.275.0)."""
import json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import checks as C  # noqa: E402
from services import billing  # noqa: E402


class Register(unittest.TestCase):
    def test_the_register_is_sound(self):
        self.assertEqual(C.problems(), [])
        self.assertEqual(C.RESULTS, ("passed", "not_passed", "please_check"))

    def test_please_check_and_waiting_never_act_by_themselves(self):
        self.assertFalse(C.acts_alone("please_check")); self.assertFalse(C.acts_alone("waiting"))
        self.assertTrue(C.acts_alone("passed")); self.assertTrue(C.acts_alone("not_passed"))
        for k in C.REGISTER["kinds"]:
            for native in k["native"]:
                o = C.outcome(k["id"], native)
                self.assertEqual(o["person_decides"], o["result"] == "please_check", k["id"])
                if o["result"] in ("please_check", "waiting"): self.assertFalse(o["acts_alone"], k["id"])

    def test_a_service_never_checks_outside_the_register(self):
        with self.assertRaises(KeyError): C.result("made.up", "yes")
        with self.assertRaises(ValueError): C.result("queue.ticket", "maybe")

    def test_checks_inside_another_services_plan_are_never_billed_twice(self):
        for k in C.REGISTER["kinds"]:
            self.assertEqual(C.billed(k["id"]), k["service"] == "lynkcheck" and k["billed"] != "always_free", k["id"])               # only LynkCheck's own kinds count against its plan
        self.assertIn("inside_own_plan", C.REGISTER["always_free"])

    def test_partner_checks_are_never_offline_and_name_a_ledger_item(self):
        import providers
        made = {x["id"] for x in providers.catalog_items()}                  # the slots of the services catalog are ledger items too
        with open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8") as f:
            ledger = f.read()
        for k in C.REGISTER["kinds"]:
            if k["how"] == "partner":
                self.assertEqual(k["offline"], "never", k["id"])
                self.assertTrue(f'"{k["partner"]}"' in ledger or k["partner"] in made, k["id"])

    def test_every_kind_names_code_that_exists_and_asks_the_engine(self):
        for k in C.REGISTER["kinds"]:
            path = k["code"].split(" ")[0]
            self.assertTrue(os.path.exists(os.path.join(ROOT, path)), k["id"])
        for path in ("people/attendance.py", "people/queue.py", "people/keeper.py", "people/survey.py", "identity/account.py", "identity/phone_owner.py"):
            with open(os.path.join(ROOT, path), encoding="utf-8") as f:
                self.assertRegex(f.read(), r"from core import .*checks as CK", path)

    def test_tiers_agree_with_billing_and_the_family_is_registered(self):
        self.assertEqual(C.REGISTER["tiers"]["family"], "lynkcheck")
        for feature in C.REGISTER["tiers"]["features"]:
            self.assertIn(feature, billing.FEATURES["lynkcheck"][0], feature)
        self.assertIn(C.REGISTER["partner_share"]["fee"], billing.SERVICE_FEES)
        self.assertEqual(billing.SERVICE_FEES["check_partner_share_bps"], 1000)

    def test_shared_cases_are_up_to_date(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "checks_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_no_names_of_other_companies_and_no_score_on_a_person(self):
        text = json.dumps(C.REGISTER)
        for word in ("Persona", "Sumsub", "Veriff", "Checkr"): self.assertNotIn(word, text)
        self.assertIn("A score that rates a person", C.REGISTER["never"])


class CatchUp(unittest.TestCase):
    """The built checks answer through the engine; nothing else about them changed."""
    def test_door_queue_and_survey_answers_carry_the_engines_result(self):
        self.assertEqual(C.result("attend.check_in", "flagged"), "please_check")
        self.assertEqual(C.result("attend.was_this_you", "not_me"), "please_check")
        self.assertEqual(C.result("attend.visitor", "allow"), "passed"); self.assertEqual(C.result("attend.visitor", "refuse"), "not_passed")
        self.assertEqual(C.result("queue.ticket", "valid"), "passed"); self.assertEqual(C.result("queue.ticket", "not_valid"), "not_passed")
        self.assertEqual(C.result("survey.answer", "set_aside"), "not_passed")
        self.assertEqual(C.result("survey.results", "changed_since"), "not_passed")

    def test_account_checks_wait_for_the_partner(self):
        for kind in ("account.age_id", "account.identity", "account.phone_owner"):
            self.assertEqual(C.result(kind, "sent"), "waiting", kind)
        self.assertEqual(C.result("account.phone_owner", "go"), "passed")
        self.assertEqual(C.result("account.phone_owner", "wait"), "waiting")   # a recent SIM change waits, whatever the answer
        self.assertEqual(C.result("account.phone_owner", "fix"), "not_passed")

    def test_bets_and_payments_ask_the_same_engine(self):
        self.assertEqual([C.result("ticket.bet", x) for x in ("pay", "pending", "scanned_again", "not_valid")], ["passed", "waiting", "please_check", "not_passed"])
        self.assertEqual([C.result("provider.detail", x) for x in ("name_known", "known", "no_name", "not_known")], ["passed", "passed", "please_check", "not_passed"])

    def test_the_cloud_gathers_one_list_and_a_persons_own_checks(self):
        from services.platform import Platform
        p = Platform()
        self.assertEqual(p.checks.please_check("m-none"), [])
        self.assertEqual(p.checks.counts("m-none"), {})
        self.assertEqual(p.checks.ask("survey.answer", "please_check")["acts_alone"], False)
        self.assertEqual(p.checks.of_person("nobody"), [])

    def test_the_list_reads_services_through_their_own_functions(self):
        with open(os.path.join(ROOT, "services", "checks.py"), encoding="utf-8") as f:
            code = f.read()
        self.assertNotRegex(code, r"\.db\.execute|select .* from")


if __name__ == "__main__":
    unittest.main()
