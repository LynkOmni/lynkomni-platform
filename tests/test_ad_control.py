"""Roles, a second person, history with undo and a business's own rules (LynkAds; build section 12). Worked by hand."""
import json, unittest

from core import ad_control as C
from core.ad_reach import Reach
from services.control import COMPANY
from tests.test_ad_automations import BRIEF, T0, World as Base, ran

DAY = 86400; D = T0 // DAY


class Rules(unittest.TestCase):
    def test_a_budget_goes_down_only_as_the_platforms_confirm(self):
        r = Reach(10_000, {"a": 6_000, "b": 4_000}); [r.answer(k, True) for k, _ in r.ask()]; r.spent("a", 1_000)
        # $60: $10 is spent, $50 is shared 5,000 to 4,000: 2,778 and 2,222
        self.assertEqual(r.resize(6_000), ""); self.assertEqual((r.p["a"]["want"], r.p["b"]["want"], r.total), (3_778, 2_222, 10_000)); self.assertEqual(sorted(r.ask()), [["a", 3_778], ["b", 2_222]])
        r.answer("a", True); self.assertEqual(r.total, 7_778); r.answer("b", False, "busy"); self.assertEqual(r.total, 7_778); r.ask(); r.answer("b", True); self.assertEqual((r.total, r.goal), (6_000, None))
        self.assertEqual(r.resize(999), "spent"); self.assertEqual(r.resize(12_000), ""); self.assertEqual(r.total, 12_000)

    def test_who_may(self):
        self.assertEqual([C.may(x, "budget") for x in ("owner", "manager", "maker", "reader", "boss")], ["yes", "yes", "ask", "no", "no"])
        self.assertEqual([C.may(x, "stop") for x in ("owner", "manager", "maker", "reader")], ["yes", "yes", "yes", "no"]); self.assertEqual(C.may("manager", "settings"), "no")
        self.assertEqual([C.needs("owner", n, 50_000) for n in (-1, 0, 50_000, 50_001)], [False, False, False, True]); self.assertFalse(C.needs("owner", 9**9, None)); self.assertTrue(C.needs("maker", 1, None))

    def test_a_rule_waits_for_its_full_days(self):
        days = {100 + n: {"a": [300 * (n + 1), n + 1]} for n in range(5)}; r = {"if": "cost", "over": 299, "days": 3, "then": "tell"}
        self.assertEqual([C.hits(r, days, 100, t) for t in (102, 103, 105)], [False, True, True]); self.assertFalse(C.hits({**r, "over": 300}, days, 100, 105))
        self.assertTrue(C.hits({**r, "if": "day"}, days, 100, 105)); self.assertFalse(C.hits({**r, "if": "none"}, days, 100, 105)); self.assertTrue(C.hits({**r, "if": "none", "over": 900}, {k: {"a": [v["a"][0], 0]} for k, v in days.items()}, 100, 105))
        self.assertEqual(C.lowered(10_000, 4_000, 100), 8_800); self.assertIsNone(C.lowered(4_100, 4_000, 100)); self.assertEqual(C.rule_wrong({"if": "raise", "over": 0, "days": 31, "then": "raise"}), ["if", "then", "over", "days"])


class Control(Base):
    def setUp(self):
        super().setUp(); self.c = self.x.control; t = self.p.ad_sales.team; t("max", "m1"); t("kim", "m1"); t("rea", "m1"); t("bo", "m2")
        for p, r in (("max", "manager"), ("kim", "maker"), ("rea", "reader")): self.assertEqual(self.c.give("una", p, r), "")
    def total(self): return self.x.camps[self.i]["reach"].total

    def test_a_second_person_for_big_money(self):
        c = self.c; self.assertEqual(c.second("una", 5_000), ""); self.assertEqual(c.budget("max", self.i, 25_000), ""); self.assertEqual(self.total(), 25_000)      # exactly $50 more
        self.assertEqual(c.budget("max", self.i, 30_001), "asked"); self.assertEqual(self.total(), 25_000); n = c.open("una")[0]["n"]; self.assertEqual([c.decide(w, n, True) for w in ("max", "kim", "bo")], ["own", "role", "gone"])
        self.assertEqual(c.decide("una", n, True), ""); self.assertEqual(self.total(), 30_001); h = c.history("una", self.i)[0]; self.assertEqual((h["who"], h["second"], h["was"], h["now"]), ("max", "una", 25_000, 30_001))
        self.assertEqual(c.budget("kim", self.i, 30_002), "asked"); self.assertEqual(c.budget("una", self.i, 29_000), ""); self.assertEqual(c.decide("una", c.open("una")[0]["n"], True), "gone"); self.assertEqual(self.total(), 29_000)      # it changed meanwhile
        self.assertEqual(c.second("una", None), "asked"); self.assertEqual(c.lines["m1"], 5_000); self.assertEqual(c.decide("max", c.open("max")[0]["n"], True), ""); self.assertIsNone(c.lines["m1"])      # looser needs a second person too
        with self.assertRaises(PermissionError): c.budget("rea", self.i, 100)
        with self.assertRaises(PermissionError): c.second("max", 1)
        self.assertEqual(c.give("una", "una", "reader"), "last_owner")

    def test_a_start_waits_too_and_an_old_question_ends(self):
        c = self.c; c.second("una", 5_000); before = len(self.x.camps); go = lambda: self.x.start("max", "Big", BRIEF, ["google_search"], 9_000)  # noqa: E731
        self.assertEqual(c.start("max", 9_000, go)[0], "asked"); self.assertEqual(len(self.x.camps), before); self.assertEqual(c.decide("una", c.open("una")[0]["n"], True), ""); self.assertEqual(len(self.x.camps), before + 1)
        c.start("max", 9_000, go); n = c.open("una")[0]["n"]; import time; self.assertEqual(c.decide("una", n, True, time.time() + 8 * DAY), "gone"); self.assertEqual(len(self.x.camps), before + 1)

    def test_history_and_undo(self):
        c = self.c; c.budget("una", self.i, 15_000); n = c.history("una", self.i)[0]["n"]; self.assertEqual(c.undo("max", n), ""); self.assertEqual(self.total(), 20_000); self.assertEqual(c.undo("max", n), "gone")
        c.pause("kim", self.i); n = c.history("una")[0]["n"]; c.pause("una", self.i, False); self.assertEqual(c.undo("una", n), "changed"); c.stop("kim", self.i); self.assertEqual(c.undo("una", c.history("una")[0]["n"]), "never")
        self.assertEqual(c.history("bo"), []); self.assertEqual([h["who"] for h in c.history("una", self.i)], ["kim", "una", "kim", "max", "una"]); log = self.p.c.store.of(COMPANY, "adcontrol.changed"); self.assertGreaterEqual(len(log), 8); self.assertNotIn("Bread", json.dumps([e["payload"] for e in log]))

    def test_own_rules_only_lower_or_pause(self):
        c = self.c; n, bad = c.rule("max", {"if": "none", "over": 900, "days": 3, "then": "lower"}); self.assertEqual(bad, []); g = next(iter(self.x.world["google"].camps.values()))
        for d in range(3): g["spent"] = 300 * (d + 1); self.x.day(self.i, D + d)
        go = lambda d: ran(self.p.flow.tick("daily", ["m1"], now=T0 + d * DAY), "ads-own-rules")  # noqa: E731
        self.assertIsNone(go(2)); r = go(3); self.assertEqual(r["did"], [{"rule": n, "campaign": self.i, "did": "lower"}]); self.assertEqual(self.total(), 900 + 19_100 * 80 // 100); self.assertIsNone(go(4))      # once for its three days
        h = c.history("una", self.i)[0]; self.assertEqual(h["who"], f"rule:{n}"); self.assertEqual(c.undo("una", h["n"]), ""); self.assertEqual(self.total(), 20_000)
        c.drop("max", n); m, _ = c.rule("max", {"if": "none", "over": 900, "days": 3, "then": "pause"}, self.i); self.assertEqual(go(8), None if self.x.camps[self.i]["why"] else go(8)); self.x.business("m1", "free"); self.assertEqual(c.rule("max", {"if": "none", "over": 1, "days": 1, "then": "tell"})[1], ["plan"])


if __name__ == "__main__": unittest.main()
