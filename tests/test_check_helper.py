"""LynkAssist beside LynkCheck's reviewers (blueprint 117; core/checkcases.py explain and draft_flow, services/assist_checks.py): it explains and
drafts, never decides about a person, never says yes or no and keeps nothing by itself."""
import json
import unittest

from core import checkcases as K
from services.assist_checks import CHECK_ACTIONS, CheckAssist
from services import assist_register as AR
from tests.test_check_cases import Desk
from tests.test_check_codes import T0


class Rules(unittest.TestCase):
    def test_every_step_has_a_place_to_look_and_every_need_real_steps(self):
        self.assertEqual(set(K.HELPER["look"]), set(K.STEPS)); self.assertLessEqual(set(K.HELPER["needs_for"]), set(K.CASES["templates"]))
        for n in K.HELPER["needs"].values(): self.assertLessEqual({*n["steps"], *n["high"]}, set(K.STEPS))

    def test_it_never_advises_scores_or_guesses(self):
        r = K.explain([("identity", "please_check"), ("child_clearance", "please_check"), ("reference", "passed")], ["shared_face"])
        self.assertEqual(set(r), {"clear", "open", "signs", "level", "disputed", "people", "left"}); self.assertEqual((r["people"], r["left"]), (2, 2))
        self.assertEqual(r["open"], [{"step": "identity", "why": "unclear", "look": "paper"}, {"step": "child_clearance", "why": "sensitive", "look": "law"}])
        for bad in ([("face", "passed")], []), ([("identity", "maybe")], []), ([("identity", "passed")], ["accent"]):
            with self.assertRaises(ValueError): K.explain(*bad)

    def test_a_draft_is_always_a_flow_that_may_be_saved(self):
        for t in K.CASES["templates"]:
            for needs in ((), tuple(K.HELPER["needs"])) if t in K.HELPER["needs_for"] else ((),):
                d = K.draft_flow(t, needs, True); self.assertIsNone(K.flow_problem({"name": "x", "steps": d["steps"], "more": d.get("more"), "keep_months": 12, "payer": "business"})); self.assertEqual(set(d["why"]) & set(K.CASES["templates"][t]), set())
        with self.assertRaises(ValueError): K.draft_flow("new_tenant", ["money"])


class Cloud(Desk):
    def helper(self, role="reviewer", by="rita", m=None): return CheckAssist(self.p, m or self.m, "boss", by, role)

    def test_registered_and_built(self):
        for a in CHECK_ACTIONS: self.assertEqual((AR.ACTIONS[a]["status"], AR.ACTIONS[a]["area"]), ("built", "checks"))
        for never in ("check_decide", "check_pass", "check_refuse", "score_person"): self.assertNotIn(never, AR.ACTIONS)

    def test_an_explanation_changes_nothing_and_is_written_down(self):
        c = self.go(); self.answer(c, "unclear"); self.assertEqual(self.state(c), "review"); before, looks = json.dumps(self.k.cases[c], default=str), len(self.k.looks)
        r = self.helper().do("d1", "rita", "staff", "check_explain", check=c, at=T0 + 90)["result"]
        self.assertEqual((r["decides"], r["open"], r["left"]), ("person", [{"step": "identity", "why": "unclear", "look": "paper"}], 1)); self.assertEqual(json.dumps(self.k.cases[c], default=str), before); self.assertEqual(len(self.k.looks), looks + 1)
        self.assertNotIn("ana", json.dumps(r))
        self.k.withdraw("ana", c, T0 + 95); self.assertEqual(self.helper().do("d1", "rita", "staff", "check_explain", check=c, at=T0 + 99)["result"], {"label": "explains", "decides": "person", "state": "withdrawn"})

    def test_on_a_split_two_must_still_say_the_same(self):
        self.k.confirm_rule("RW", "background", True, "Law 1", "A. Lawyer"); c = self.go(f=self.flow(["background"])); self.answer(c, "failed", "background")
        left = lambda: self.helper().do("d1", "rita", "staff", "check_explain", check=c, at=T0 + 90)["result"]["left"]
        self.assertEqual(left(), 2); self.k.decide(self.m, "rita", "reviewer", c, True, "explained", T0 + 90); self.k.decide(self.m, "sam", "reviewer", c, False, "does_not_match", T0 + 91); self.assertEqual(left(), 1)

    def test_who_may_not_see_it_is_told_nothing(self):
        c = self.go(); self.answer(c, "unclear")
        with self.assertRaises(PermissionError): self.helper("staff", "amina").do("d1", "amina", "staff", "check_explain", check=c, at=T0 + 90)
        self.assertFalse(self.k.looks[-1]["seen"])

    def test_the_checked_person_hears_only_how_to_fix_their_own(self):
        c = self.go(); self.answer(c, "failed"); r = self.helper("person", "ana").do("p1", "ana", "person", "check_explain", check=c, at=T0 + 90)["result"]
        self.assertEqual((r["state"], [x["step"] for x in r["fix"]]), ("not_passed", ["identity"]))
        with self.assertRaises(PermissionError): self.helper("person", "ben").do("p1", "ben", "person", "check_explain", check=c, at=T0 + 90)

    def test_a_draft_needs_a_yes_and_is_kept_nowhere(self):
        h, flows = self.helper("owner", "boss"), len(self.k.flows)
        self.assertEqual(h.do("d1", "boss", "owner", "check_draft_flow", template="new_staff")["state"], "not_done")
        r = h.do("d1", "boss", "owner", "check_draft_flow", confirmed=True, template="new_staff", needs=["money"])["result"]; self.assertEqual((r["kept"], r["more"], r["why"]), (False, {"high": ["background"]}, {"background": "money"})); self.assertEqual(len(self.k.flows), flows)
        self.p.billing.set_plan(self.m, "lynkcheck", "plus"); self.assertNotIn("more", h.do("d1", "boss", "owner", "check_draft_flow", confirmed=True, template="new_staff", needs=["money"])["result"])
        self.assertEqual(h.do("d1", "amina", "staff", "check_draft_flow", confirmed=True, template="new_staff")["state"], "not_done")


if __name__ == "__main__": unittest.main()
