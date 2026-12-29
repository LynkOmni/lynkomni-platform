"""More sellers around a layout (core/layout_sell.py, services/layout_sellers.py; LL piece 9)."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_sell as LS  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D, T = 20900, 20900 * 86400
NEED = {"people": 100, "w": 1500, "h": 1500}
BOOK = {"kind": "wedding", "name": "Garden Rings", "answers": {}, "parts": [{"id": "p1", "kind": "table", "x": 0, "y": 0, "name": "1", "chairs": 9, "shape": "round"}], "sections": [], "guests": [{"name": "Ama"}], "at_table": {"Ama": "p1"}}


class Sellers(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.S = self.p.layout_sellers; self.O = self.p.layout_orders; self.M = self.p.layout_money
        for m in ("market", "stage", "table", "designer", "planner", "crew", "hall"): self.p.shared.set_role(m, "own", "owner", "x")
        self.S.adult = lambda m, now=None: m == "crew"

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def buy(self, ref, x, day=D + 10, who="ama", now=T):
        o = self.O.make(ref, who, day, NEED, "Lakeside", {"a": x}, now=now); o = self.O.send(ref, who, now)
        if o["parts"][0]["state"] == "asked": a = self.O.asked(x["seller"], "own")[-1]; self.O.reply(x["seller"], "own", a["ref"], a["terms"]["share"], now=now)
        n = sum(p["amount"] for p in self.O._get(ref)["order"]["parts"]); due = self.O.pay(ref, who, n, now); self.O.paid(ref, f"pay-{ref}", due, now) if due else None; return self.O._get(ref)["order"]["parts"][0]

    def test_a_market_lets_its_stalls(self):
        k = self.S.stalls("market", "own", "sat", {"A1": 5000, "A2": 5000, "B1": 8000}, D + 10, free_days=3, keep_bp=5000); x = {"earning": "E4", "seller": "market", "list": k, "places": ["A1", "B1"]}
        p = self.buy("s1", x); self.assertEqual((p["state"], p["amount"]), ("booked", 13000)); self.assertEqual(self.M.count()["USD"]["expected"], 780); self.assertEqual(self.S.free(k, T), {"A2": 5000})
        self.refused("cannot", self.O.make, "s2", "leo", D + 10, NEED, "", {"a": {**x, "places": ["A1"]}}, now=T)                    # a stall is let once
        self.assertEqual(self.buy("s3", {**x, "places": ["A2"], "source": "own_link"}, who="leo")["state"], "booked"); self.assertEqual(self.M.count()["USD"]["expected"], 780)       # its own stallholder: 0%
        self.assertEqual(self.S.tick(T + 10 * 86400), 0); self.assertEqual(self.S.tick(T + 11 * 86400), 2); c = self.M.count()["USD"]; self.assertEqual((c["income"], c["lines"]["booking"], c["by"]), (780, 780, {"E4": 780}))

    def test_a_stall_given_up_is_free_again(self):
        k = self.S.stalls("market", "own", "sat", {"A1": 5000}, D + 10, free_days=3, keep_bp=5000); self.buy("s1", {"earning": "E4", "seller": "market", "list": k, "places": ["A1"]}); self.O.cancel("s1", "ama", "a", T); self.assertEqual(self.O.owed("s1"), [["a", 5000]])
        self.assertEqual(self.S.free(k, T), {"A1": 5000}); self.O.given_back("s1", "a", "r", 5000, T); self.assertEqual(self.M.count()["USD"]["expected"], 0)

    def test_free_places_are_offered_only_after_a_yes_and_never_a_wheelchair_place(self):
        pl = [["1", 2000, False], ["2", 2000, False], ["3", 2000, True], ["4", 2000, False]]; self.assertEqual(self.S.today(D, T), []); k = self.S.fill("stage", "own", "tonight", "E5e", pl, D, T + 7200, keep=1)
        self.assertEqual(self.S.today(D, T), [{"id": k, "kind": "E5e", "places": 2, "from": 2000, "until": T + 7200}]); x = {"earning": "E5e", "seller": "stage", "list": k, "places": ["1", "2"]}
        self.refused("cannot", self.O.make, "w", "leo", D, NEED, "", {"a": {**x, "places": ["3"]}}, now=T); self.buy("e1", x, D); self.assertEqual(self.M.count()["USD"]["expected"], 80 + 50); self.assertEqual(self.S.today(D, T), [])
        self.assertEqual(self.S.free(k, T + 7200), {}); self.S.off("stage", "own", "tonight"); self.S.tick(T + 86400 + 1); self.assertEqual(self.M.count()["USD"]["income"], 130)

    def test_a_free_event_costs_nothing(self):
        k = self.S.fill("stage", "own", "free", "E5e", [["1", 0, False]], D, T + 7200); p = self.buy("e2", {"earning": "E5e", "seller": "stage", "list": k, "places": ["1"]}, D); self.assertEqual(p["state"], "booked"); self.S.tick(T + 2 * 86400)
        self.assertEqual(sum(v["income"] + v["expected"] for v in self.M.count().values()), 0)

    def test_a_restaurant_pays_for_seated_guests_only(self):
        k = self.S.fill("table", "own", "t", "E5t", [[f"T{i}", 0, False] for i in range(4)], D, T + 7200); x = {"earning": "E5t", "seller": "table", "list": k}
        self.buy("r1", {**x, "places": ["T0", "T1", "T2"]}, D); self.buy("r2", {**x, "places": ["T3"]}, D, who="leo"); self.assertEqual(self.M.count(), {}); self.S.seated("table", "own", "r1", "a", T + 3600)
        c = self.M.count()["USD"]; self.assertEqual((c["income"], c["channels"]["2"]), (75, 75)); self.S.tick(T + 3 * 86400); self.assertEqual(self.M.count()["USD"]["income"], 75)     # who stayed away costs nothing

    def test_a_template_is_the_designers_own_and_max_never_pays_above_fifty_dollars(self):
        self.S.ready = lambda: [{**BOOK, "parts": [{**BOOK["parts"][0], "chairs": 8, "id": "z", "x": 9}]}]; self.refused("ready_one", self.S.template, "designer", "own", "t0", {**BOOK, "parts": [{**BOOK["parts"][0], "chairs": 8}]}, 900)
        k = self.S.template("designer", "own", "t1", BOOK, 1000); x = {"earning": "E6", "seller": "designer", "list": k}; self.refused("start_now", self.O.make, "x", "ama", D, NEED, "", {"a": x}, now=T); p = self.buy("t", {**x, "start_now": True}, D); self.assertEqual(p["amount"], 1000)
        self.assertEqual(self.M.count()["USD"]["income"], 0); b = self.S.open_template("t", "ama", "a", T); self.assertEqual((b["guests"], b["parts"][0]["chairs"]), ([], 9)); self.assertNotIn("Ama", json.dumps(b)); self.assertEqual(self.M.count()["USD"]["income"], 80)
        self.refused("state", self.O.cancel, "t", "ama", "a", T); self.p.billing.storefront_tier = lambda m: "max"; k = self.S.template("designer", "own", "t2", BOOK, 1000000); self.buy("u", {"earning": "E6", "seller": "designer", "list": k, "start_now": True}, D); self.assertEqual(self.M._sale("u|a#0" if self.M.t.get("u|a") is None else "u|a")["share"], 5000)

    def test_a_planner_earns_when_the_host_accepts_the_work(self):
        k = self.S.planner("planner", "own", "p", 20000, 5, 5000); p = self.buy("p", {"earning": "E7", "seller": "planner", "list": k}, D + 20); self.assertEqual(p["state"], "booked"); self.refused("none", self.S.accept, "p", "leo", "a"); self.assertEqual(self.M.count()["USD"]["income"], 0)
        self.S.accept("p", "ama", "a", T); self.assertEqual(self.M.count()["USD"]["income"], 1600)

    def test_workers_are_adults_and_never_promised_twice(self):
        self.refused("adults", self.S.crew, "planner", "own", "c", {"waiter": 1000}, {"waiter": 5}); k = self.S.crew("crew", "own", "c", {"waiter": 1500, "security": 2000}, {"waiter": 5, "security": 2}); x = {"earning": "E15", "seller": "crew", "list": k, "quarters": 20}
        p = self.buy("c1", {**x, "people": {"waiter": 4, "security": 0 + 1}}); self.assertEqual(p["amount"], (4 * 1500 + 2000) * 5); self.assertEqual(self.M.count()["USD"]["expected"], 3200)
        self.refused("cannot", self.O.make, "c2", "leo", D + 10, NEED, "", {"a": {**x, "people": {"waiter": 2}}}, now=T); self.assertEqual(self.buy("c3", {**x, "people": {"waiter": 2}}, D + 11, "leo")["state"], "booked"); self.refused("hours", self.O.make, "c4", "leo", D + 12, NEED, "", {"a": {**x, "quarters": 3, "people": {"waiter": 1}}}, now=T)
        self.S.adult = lambda m, now=None: False; self.refused("cannot", self.O.make, "c5", "leo", D + 13, NEED, "", {"a": {**x, "people": {"waiter": 1}}}, now=T)

    def test_a_halls_own_page_costs_it_nothing(self):
        H = {"most": 260, "w": 3000, "h": 2600, "price": 100000, "free_days": 30, "keep_bp": 3000}; a, b = self.O.hall("hall", "own", "a", H), self.O.hall("hall", "own", "b", {**H, "try": True}); self.refused("none", self.S.try_hall, "h", a, "ama", D + 60, NEED)
        self.S.try_hall("h", b, "ama", D + 60, NEED, now=T); x = self.O.asked("hall", "own")[0]; self.assertEqual((x["terms"]["share"], x["terms"]["price"]), (0, 100000)); self.O.reply("hall", "own", x["ref"], 0, now=T); self.O.pay("h", "ama", 100000, T); self.O.paid("h", "p", 100000, T); self.O.done("h", "hall", T)
        self.assertEqual(self.M.count()["USD"]["income"], 0)

    def test_who_may_switch_it_on(self):
        self.p.shared.set_role("market", "cash", "staff", "own"); self.refused("not_allowed", self.S.stalls, "market", "cash", "x", {"A": 1}, D); self.refused("number", self.S.stalls, "market", "own", "x", {"A": 0}, D)

    def test_the_figures_shown_before(self):
        self.assertEqual(LS.figures(40, 5000, 300), {"one": 5000, "share": 300, "gets": 4700, "all": 200000, "all_share": 12000, "all_gets": 188000}); self.assertEqual(LS.workers({"waiter": 1001}, {"waiter": 1}, 5), 1251)


if __name__ == "__main__": unittest.main()
