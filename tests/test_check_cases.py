"""LynkCheck's flows and cases (CHECK UPDATE, blueprint 117; core/checkcases.py, services/check_cases.py)."""
import json
import unittest

from core import checkcases as K
from tests.test_check_codes import D, T0, Shop


class Desk(Shop):
    def setUp(self):
        super().setUp(); self.k = self.p.check_cases; self.p.billing.set_plan(self.m, "lynkcheck", "pro")
        self.k.add_partner("first", "RW", {"identity": 120, "background": 500, "right_to_work": 80, "address": 60, "over_age": 30}); self.f = self.flow(["identity"])

    def flow(self, steps, **more): return self.k.set_flow(more.pop("m", self.m), "owner", {"name": "New staff", "steps": steps, "keep_months": 12, "payer": "business", **more})
    def ask(self, person="ana", f=None, **more): return self.k.ask(more.pop("m", self.m), more.pop("actor", "hr"), "staff", f or self.f, person, more.pop("country", "RW"), "New job", now=more.pop("now", T0), **more)
    def go(self, person="ana", f=None, **more): c = self.ask(person, f, **more)["check"]; self.k.agree(person, c, now=T0); return c
    def request(self, cid, step="identity"): return self.k.cases[cid]["steps"][step]["request"]
    def answer(self, cid, native="passed", step="identity", **more): return self.k.partner_answer(self.request(cid, step), native, now=more.pop("now", T0 + 60), **more)
    def state(self, cid): return self.k.cases[cid]["state"]


class Cases(Desk):
    def test_nothing_starts_before_the_person_agrees(self):
        r = self.ask(); c = r["check"]; self.assertRegex(c, "^LOVER-"); self.assertEqual((r["asks"], r["purpose"], r["fee_cents"], r["keep_months"]), ("Mama's Kitchen", "New job", 0, 12)); self.assertEqual(self.k.requests, {})
        with self.assertRaises(ValueError): self.k.agree("someone.else", c, now=T0)
        self.k.agree("ana", c, now=T0); self.assertEqual(self.answer(c), "taken"); self.assertEqual(self.state(c), "passed"); self.assertEqual(self.answer(c, "failed"), "late"); self.assertEqual(self.state(c), "passed")
        d = self.ask("ben")["check"]; self.k.refuse("ben", d, T0); self.assertEqual(len(self.k.requests), 1)
        with self.assertRaises(ValueError): self.ask("cat", purpose="") if False else self.k.ask(self.m, "hr", "staff", self.f, "cat", "RW", " ", now=T0)

    def test_the_person_pays_only_what_they_saw(self):
        f = self.flow(["identity"], payer="person"); r = self.ask(f=f); self.assertEqual(r["fee_cents"], 132)                          # 120 + 10% = 132
        with self.assertRaises(ValueError): self.k.agree("ana", r["check"], now=T0)
        self.k.agree("ana", r["check"], fee_seen=132, now=T0); self.answer(r["check"]); self.assertEqual([(x["payer"], x["price"], x["share"]) for x in self.k.fees], [("person", 120, 12)]); self.assertEqual(self.k.spent(self.m, T0), 0)

    def test_a_sensitive_answer_never_fails_a_person_by_itself(self):
        self.k.confirm_rule("RW", "background", True, "Law 1", "A. Lawyer"); f = self.flow(["background"]); c = self.go(f=f); self.answer(c, "failed", "background"); self.assertEqual(self.state(c), "review")
        d = lambda who, yes=True, why="explained": self.k.decide(self.m, who, "reviewer", c, yes, why, T0 + 90)
        with self.assertRaises(PermissionError): d("hr")
        with self.assertRaises(PermissionError): d("ana")
        with self.assertRaises(ValueError): d("rita", why="because")
        self.assertEqual(d("rita"), "waiting")
        with self.assertRaises(PermissionError): d("rita")
        self.assertEqual(d("sam", False, "does_not_match"), "waiting"); self.assertEqual(d("tom"), "passed")                               # two of three said the same
        self.assertIsNone(self.k._good("ana", "background", T0 + 90))                                                                      # a reviewer's yes is no proof for another business
        self.k.dispute("ana", c, "Wrong date", T0 + 100); [x] = self.k.desk(self.m, "reviewer"); self.assertEqual((x["dispute"], x["needs"], x["have"]), (True, 2, 0))
        with self.assertRaises(PermissionError): d("tom")
        d("uma"); self.assertEqual(d("vic"), "passed"); self.assertEqual(self.k.mine("ana", T0 + 100)[0]["disputes"], ["explained"])

    def test_stop_and_withdraw(self):
        c = self.go(); self.k.not_me("ana", c, T0 + 5); self.assertEqual(self.answer(c), "dropped"); self.assertEqual(self.k.see(self.m, "boss", "owner", c, now=T0), {"check": c, "state": "stopped"})
        c = self.go("ben"); self.answer(c); self.k.withdraw("ben", c, T0 + 90); self.assertNotIn("steps", self.k.see(self.m, "boss", "owner", c, now=T0)); self.k.tick(T0 + 91); self.assertNotIn(c, self.k.cases)

    def test_no_event_says_who(self):
        c = self.go("ana.uwase", marks={"device": self.k.mark(self.m, "phone-1")}); self.answer(c, "unclear"); log = json.dumps([e["payload"] for e in self.p.c.store.since(self.m)]); self.assertNotIn("ana.uwase", log); self.assertNotIn(self.k.mark(self.m, "phone-1"), log)
        self.assertEqual(self.p.checks.counts(self.m, T0), {"lynkcheck": 1})

    def test_flows_belong_to_the_plan(self):
        o = self.shop("free.shop", "Free Shop"); self.k.set_flow(o, "owner", {"name": "A", "steps": ["identity"], "keep_months": 1, "payer": "business"})
        with self.assertRaises(PermissionError): self.k.from_template(o, "owner", "new_staff")
        with self.assertRaises(PermissionError): self.k.set_cap(o, "owner", 100)
        with self.assertRaises(PermissionError): self.k.set_flow(self.m, "staff", {"name": "A", "steps": ["identity"], "keep_months": 1, "payer": "business"})
        for t in K.CASES["templates"]: self.assertIsNone(K.flow_problem({"name": t, "steps": K.CASES["templates"][t], "keep_months": 12, "payer": "person"}), t)
        f = next(iter(x for x, v in self.k.flows.items() if v["merchant"] == o)); [self.ask(f"p{i}", f, m=o) for i in range(25)]
        with self.assertRaises(PermissionError): self.ask("p26", f, m=o)

    def test_a_flow_put_away_leaves_its_checks_alone(self):
        c = self.go()
        with self.assertRaises(PermissionError): self.k.drop_flow(self.m, "staff", self.f)
        with self.assertRaises(ValueError): self.k.drop_flow("other", "owner", self.f)
        self.k.drop_flow(self.m, "owner", self.f); self.answer(c); self.assertEqual(self.state(c), "passed")
        with self.assertRaises(ValueError): self.ask("ben")

    def test_a_higher_level_asks_more_and_decides_nothing(self):
        f = self.flow(["identity"], more={"medium": ["address"], "high": ["over_age"]}); n = lambda *s: list(self.ask(f=f, signs=s)["steps"]); self.assertEqual((n(), n("many_tries"), n("many_tries", "recent_sim_change")), (["identity"], ["identity", "address"], ["identity", "address", "over_age"]))
        with self.assertRaises(ValueError): self.ask(f=f, signs=["looks_odd"])

    def test_a_quiet_check_is_told_first_and_then_closed(self):
        c = self.ask()["check"]; self.assertEqual(self.k.tick(T0 + 29 * D)["told"], []); self.assertEqual(self.k.tick(T0 + 30 * D)["told"], [c]); self.assertEqual(self.k.tick(T0 + 36 * D)["closed"], []); self.assertEqual(self.k.tick(T0 + 37 * D)["closed"], [c])


class Report(Desk):
    def test_the_report_counts_and_never_names(self):
        for i in range(5): self.answer(self.go(f"p{i}"), now=T0 + 60 * (i + 1))                                                  # passes after 1, 2, 3, 4 and 5 minutes: the middle is 3
        x = self.go("left"); self.k.withdraw("left", x, T0 + 9); n = self.ask("no")["check"]; self.k.refuse("no", n, T0); r = self.k.report(self.m, "owner")
        self.assertEqual((r["cases"], r["passed_bp"], r["minutes"], r["before_yes"], r["stops"], r["fee_cents"]), (7, 10_000, 3, 1, {"identity": 1}, 660))   # 5 x (120 + 12)
        self.assertEqual(r["flows"], [{"flow": "New staff", "cases": 7, "passed_bp": 10_000, "minutes": 3, "shown": True}]); self.assertNotIn("p1", json.dumps(r))
        with self.assertRaises(PermissionError): self.k.report(self.m, "staff")
        self.p.billing.set_plan(self.m, "lynkcheck", "plus")
        with self.assertRaises(PermissionError): self.k.together(self.m, "owner")


class Rules(unittest.TestCase):
    def test_fee_rounds_half_up(self): self.assertEqual([K.fee(x, 1000) for x in (0, 4, 5, 125, 999)], [(0, 0, 0), (4, 0, 4), (5, 1, 6), (125, 13, 138), (999, 100, 1099)])
    def test_practice_asks_nobody(self):
        f = {"name": "Staff", "steps": ["identity", "reference"], "more": {"medium": ["address"], "high": ["background"]}, "countries": {"KE": ["background"]}, "keep_months": 12, "payer": "business"}
        go = lambda c, signs, who: (lambda r: (r["level"], [x["step"] for x in r["steps"]], r["law"], r["result"]))(K.practice(f, c, signs, who))
        self.assertEqual(go("RW", [], "clear"), ("low", ["identity", "reference"], [], "passed")); self.assertEqual(go("RW", ["shared_device"], "wrong"), ("medium", ["identity", "reference", "address"], [], "not_passed"))
        self.assertEqual(go("KE", ["shared_device", "many_tries"], "wrong"), ("high", ["background", "address"], ["background"], "please_check"))   # a sensitive step never fails anyone by itself
        with self.assertRaises(ValueError): K.practice({**f, "keep_months": 0}, "RW", [], "clear")

    def test_control(self):
        h = {"top": [("a", 6000), ("x", 4000)], "x": [("y", 5000), ("b", 5000)], "y": [("c", 9000), ("a", 1000)], "z": []}
        # a: 60% + 40% x 50% x 10% = 62%; b: 20%; c: 40% x 50% x 90% = 18%
        self.assertEqual(K.in_control("top", h), [{"who": "a", "share_bp": 6200, "why": "share"}]); self.assertEqual([x["who"] for x in K.in_control("top", h, 1800)], ["a", "b", "c"])
        self.assertEqual(K.in_control("t", {"t": [("u", 5100)], "u": [("p", 5100), ("q", 4900)]}), [{"who": "p", "share_bp": 2601, "why": "share"}]); self.assertEqual(K.in_control("t", {"t": [("u", 5100)], "u": [("v", 5100)], "v": [("p", 5100)]}), [{"who": "p", "share_bp": 1326, "why": "control"}])
        self.assertEqual(K.in_control("t", {"t": [("u", 9000), ("p", 1000)], "u": [("t", 9000), ("q", 1000)]}), [])                          # a circle ends
        with self.assertRaises(ValueError): K.in_control("t", {"t": [("u", 9000), ("p", 2000)]})
    def test_together(self):
        g = K.together({"1": {"device": "d"}, "2": {"device": "d", "face": "f"}, "3": {"face": "f"}, "4": {"device": "e"}, "5": {"device": "e"}, "6": {}}); self.assertEqual(g, [{"cases": ["1", "2", "3"], "shared": ["device", "face"]}])


if __name__ == "__main__": unittest.main()
