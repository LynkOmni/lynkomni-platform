"""SAVER part 14: LynkSaver applies by itself to whatever comes later. A service without answers stops the build."""
import json, os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import saver, saver_areas as A
from services import billing as B

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "leaders.v1.json"), encoding="utf-8") as f:
    EVERY = set(B.SERVICES) | {e["id"] for e in json.load(f)["entries"]}


class Areas(unittest.TestCase):
    def test_every_registered_service_has_answered(self):
        self.assertEqual(A.missing(EVERY), [], "answer the eight questions in catalog/saver-areas.v1.json")
        self.assertEqual(set(A.REGISTER["services"]) - EVERY, set(), "a service that does not exist")
        self.assertEqual({k: v["why"] for k, v in A.areas().items() if v["state"] == "unclear"}, {})

    def test_a_new_service_without_answers_stops_the_build(self):
        self.assertEqual(A.missing(EVERY | {"lynkexample"}), ["lynkexample"])
        self.assertEqual(A.missing({"lynkexample"}, {"lynkexample": {}}), ["lynkexample"])

    def test_the_answers_decide_by_themselves(self):
        whole = {"several": True, "sold_by": "business", "counts": "x", "when": "sale", "group": "goods", "down": "y", "price_of": "seller", "law": "lawyer"}
        r = A.decide(whole)
        self.assertEqual((r["state"], r["steps"], r["on"]), ("tool", [[2, 500], [3, 1000]], False))   # there from the first day; each seller says yes first
        for k in A.TOOL_ANSWERS:
            self.assertEqual(A.decide({**whole, k: ""})["state"], "unclear", k)
        self.assertEqual(A.decide({**whole, "when": "year"})["state"], "unclear")
        self.assertEqual(A.decide({**whole, "price_of": "partner"})["state"], "never")
        self.assertEqual(A.decide({"several": True, "sold_by": "lynkomni"}), {"state": "own", "steps": [[2, 500], [3, 1000], [4, 1500]], "open": False, "waits": "the final cost check"})
        self.assertEqual(A.decide({})["state"], "unclear")

    def test_a_new_plan_counts_from_its_first_day(self):
        steps = saver.REGISTER["own"]["plans"]["steps"]
        r = saver.plans([{"id": "lynkexample", "tier": "plus", "tiers": {"plus": 1000}}, {"id": "lynkpos", "tier": "plus", "tiers": {"plus": 1500}}], steps)
        self.assertEqual((r["count"], r["pay"]), (2, 2250))                    # 25.00 at 10% off

    def test_every_tool_has_steps_that_pass_the_sum(self):
        for k, v in A.areas().items():
            if v["state"] == "tool":
                self.assertEqual(saver.problems(v["steps"]), [], k)
                self.assertFalse(v["on"], k)

    def test_the_never_list_and_the_countries_stay_shut(self):
        for k in ("lynkbet.bets", "lynkvcard.credit", "lynkexchange.exchanges", "lynkvote.votes", "lynkcheck.checks", "lynkessential.bills", "lynkgate.tolls", "lynkbooking.travel"):
            self.assertEqual(A.areas()[k]["state"], "never", k)
            self.assertFalse(A.open_in(k, "RW", {"RW": [k]}))                  # not even when somebody writes it on the list
        self.assertFalse(A.open_in("lynkpos.sale", "RW"))
        self.assertTrue(A.open_in("lynkpos.sale", "RW", {"RW": ["lynkpos.sale"]}))
        self.assertFalse(A.open_in("lynkpos.sale", "KE", {"RW": ["lynkpos.sale"]}))
        for g in ("medicines", "fuel", "tobacco", "alcohol", "betting", "credit"):
            self.assertIn(g, A.NEVER_GOODS)


if __name__ == "__main__":
    unittest.main()
