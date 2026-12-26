"""The APIs, chat cards and LynkAssist skills of LynkMotion, LynkTrace, LynkGuard and LynkSentry (section 7B)."""
import copy, os, unittest
os.environ["LYNK_MODE"] = "sandbox"

from identity.arrive_safe import uuid7
from services import assist_register as AR
from tools import move_api_register as MR


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copies_are_fresh(self):
        self.assertEqual(MR.problems(MR.load(MR.SRC)), [])
        self.assertEqual(MR.main(["--check"]), 0)

    def test_what_may_never_be_an_api_is_refused(self):
        for change, word in ((lambda e: e.update(path="/v1/guard/assets/{id}/stop"), "never an API"), (lambda e: e["gives"].append("driver"), "may not give driver"),
                             (lambda e: e["gives"].extend(["lat", "lon"]), "own app"), (lambda e: e.update(scope="sales.read"), "not one of")):
            reg = copy.deepcopy(MR.load(MR.SRC))
            change(next(a for a in reg["apis"] if a["id"] == "guard")["endpoints"][1])
            self.assertTrue(any(word in p for p in MR.problems(reg)), word)


class Skills(unittest.TestCase):
    SKILLS = ("motion_today", "trace_why_late", "guard_what_now", "sentry_hand_over", "sentry_review_draft")

    def test_each_skill_has_its_never_line_and_drafts_wait_for_a_person(self):
        for a in self.SKILLS:
            x = AR.ACTIONS[a]
            self.assertIn("never", x["note"], a)
            self.assertEqual((x["build_section"], x["status"], x["touches"]), ("7B", "built", []), a)
            self.assertEqual(AR.decide(a, "cashier")["needs"], "refused", a)
        self.assertTrue(AR.decide("motion_today", "manager")["run"])
        self.assertEqual(AR.decide("sentry_hand_over", "owner")["needs"], "confirm")


class AlertCard(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.p.register("m1", "RW"); self.c = self.p.office_chat
        self.p.billing.set_plan("m1", "lynkcrm", "pro")
        self.amina, self.jean = (self.p.crm.create("m1", "u1", "customer", name=n) for n in ("Amina", "Jean"))

    def incident(self, kind):
        i = str(uuid7()); self.p.c.store.append("m1", "server", "SentryIncidentOpened", {"incident_id": i, "alert_id": str(uuid7()), "kind": kind}); return i

    def test_only_the_things_own_customer_gets_it_and_it_says_little(self):
        i, conv = self.incident("theft"), self.c.open("m1", self.amina)
        with self.assertRaises(PermissionError):
            self.c.card("m1", conv, "alert", i)                                    # nobody said whose thing it is
        self.c.alert_is_for("m1", "u1", i, self.amina)
        card = self.c.card("m1", conv, "alert", i)
        self.assertEqual((card["service"], card["actions"], set(card["body"])), ("lynksentry", [], {"kind", "opened", "ended"}))
        self.assertIsNone(card["body"]["ended"])
        self.p.c.store.append("m1", "server", "SentryIncidentClosed", {"incident_id": i, "outcome": "handed_to_police"})
        body = self.c.card("m1", conv, "alert", i)["body"]
        self.assertTrue(body["ended"]); self.assertNotIn("police", str(body))
        with self.assertRaises(PermissionError):
            self.c.card("m1", self.c.open("m1", self.jean), "alert", i)

    def test_a_call_for_help_or_a_crash_is_never_a_card(self):
        for kind in ("sos", "crash"):
            with self.assertRaises(ValueError):
                self.c.alert_is_for("m1", "u1", self.incident(kind), self.amina)
        self.p.register("m2", "KE")
        with self.assertRaises(ValueError):
            self.c.alert_is_for("m2", "u2", self.incident("theft"), self.amina)


if __name__ == "__main__":
    unittest.main()
