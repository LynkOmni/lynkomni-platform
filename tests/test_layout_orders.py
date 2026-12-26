"""One order with several sellers from a layout (core/layout_order.py, services/layout_orders.py; LL piece 5)."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D, T = 20900, 20900 * 86400
NEED = {"people": 200, "w": 2400, "h": 1800}
HALL = {"most": 260, "w": 3000, "h": 2600, "price": 100000, "free_days": 30, "keep_bp": 3000, "metres": 3200, "stars": 48}


class Orders(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.O = self.p.layout_orders; self.M = self.p.layout_money
        for m in ("hall", "hall2", "chairs", "chairs2", "cake", "rooms", "rides", "van"): self.p.shared.set_role(m, "own", "owner", "x")
        self.hall = self.O.hall("hall", "own", "a", HALL); self.O.hall("hall2", "own", "b", {**HALL, "most": 150}); self.big = self.O.hall("hall2", "own", "c", {**HALL, "most": 400, "price": 135000})
        self.ch = self.p.supply.put("chairs", "own", {"id": "chair", "item": "chair", "name": "Chair", "have": 200, "price": 300, "gap": 1}, T)["id"]; self.ch2 = self.p.supply.put("chairs2", "own", {"id": "chair", "item": "chair", "name": "Chair", "have": 500, "price": 325}, T)["id"]
        self.said = []; fixed = {"E1g": 15000, "E3s": 50000, "E3r": 10000, "E14": 8000}
        for e, n in fixed.items(): self.O.door(e, lambda what, part, o, n=n: {"amount": n, "free_days": 2, "keep_bp": 10000} if what == "price" else self.said.append((part["id"], what)))
        self.p.deliverers.may_deliver = lambda who, now=None: who == "van"

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def make(self, ref="w", day=D + 60, who="ama", **k):
        return self.O.make(ref, who, day, NEED, "Lakeside", {"hall": {"earning": "E2", "seller": "hall", "hall": self.hall}, "chairs": {"earning": "E1h", "seller": "chairs", "things": {self.ch: 200}}, "cake": {"earning": "E1g", "seller": "cake"}, "rooms": {"earning": "E3s", "seller": "rooms"},
                                                             "rides": {"earning": "E3r", "seller": "rides"}, "van": {"earning": "E14", "seller": "van", "of": "chairs"}}, now=T, **k)

    def agree(self, ref="w"):
        self.O.send(ref, "ama", T)
        for m in ("hall", "chairs", "cake", "rooms", "rides", "van"):
            for x in self.O.asked(m, "own"):
                if x["ref"].startswith(ref + "|") and x["state"] == "asked": self.O.reply(m, "own", x["ref"], x["terms"]["share"], now=T)

    def test_five_sellers_one_order_and_one_part_given_back_alone(self):
        lay = self.p.saved_layouts.save("ama-m", "own", {"kind": "wedding", "name": "W", "parts": [], "sections": [], "guests": [], "at_table": {}}, T) if self.p.shared.set_role("ama-m", "own", "owner", "x") else None
        self.make(layout=("ama-m", lay)); self.assertEqual(self.O.asked("hall", "own"), []); self.agree(); self.refused("changed", self.O.pay, "w", "ama", 1, T); self.assertEqual(self.O.pay("w", "ama", 243000, T), 243000)
        self.O.paid("w", "pay-1", 243000, T); self.O.paid("w", "pay-1", 243000, T); c = self.M.count()["USD"]; self.assertEqual(c["expected"], 6000 + 3600 + 1200 + 4000 + 300 + 800); self.assertEqual(self.p.supply.free(self.ch, D + 60, D + 60, T), 0)
        o = self.O.fail("w", "chairs", "own", "chairs", T + 5); self.assertEqual({p["id"]: p["state"] for p in o["parts"]}, {"hall": "booked", "chairs": "failed", "cake": "booked", "rooms": "booked", "rides": "booked", "van": "failed"}); self.assertEqual(self.O.owed("w"), [["chairs", 60000], ["van", 8000]]); self.assertEqual(self.p.supply.free(self.ch, D + 60, D + 60, T), 200)
        self.O.given_back("w", "chairs", "r1", 60000, T + 9); self.O.given_back("w", "chairs", "r1", 60000, T + 9); self.O.given_back("w", "van", "r2", 8000, T + 9); self.assertEqual(self.O.owed("w"), []); self.assertEqual(self.M.state("w|chairs"), "back"); self.assertEqual(self.M.count()["USD"]["expected"], 11500)
        self.O.replace("w", "ama", "chairs", "chairs2", {"earning": "E1h", "seller": "chairs2", "things": {self.ch2: 200}}, T + 10); self.assertEqual(self.O.asked("chairs2", "own"), []); self.O.send("w", "ama", T + 11); x = self.O.asked("chairs2", "own")[0]; self.assertEqual((x["terms"]["price"], x["terms"]["share"]), (65000, 3900))
        self.O.reply("chairs2", "own", x["ref"], 3900, now=T + 12); self.assertEqual(self.O.pay("w", "ama", 65000, T + 13), 65000); self.O.paid("w", "pay-2", 65000, T + 14); self.assertEqual(self.M.count()["USD"]["expected"], 15400)
        self.assertEqual(self.p.saved_layouts.shown("ama-m", "own", T + 40 * 86400)[0]["state"], "needed")

    def test_a_seller_sees_counts_date_and_area_and_only_after_send(self):
        self.make(); self.O.send("w", "ama", T); x = self.O.asked("chairs", "own"); self.assertEqual(len(x), 1); self.assertNotIn("ama", json.dumps(x)); self.assertEqual(set(x[0]), {"ref", "earning", "day", "last", "area", "people", "things", "state", "terms"}); self.assertEqual(x[0]["terms"], {"price": 60000, "charge": 0, "share": 3600, "gets": 56400})
        self.refused("changed", self.O.reply, "chairs", "own", "w|chairs", 1); self.refused("none", self.O.reply, "hall", "own", "w|chairs", 3600); self.refused("none", self.O.pay, "w", "leo", 1)

    def test_a_hall_is_let_once_and_found_by_fit(self):
        self.assertEqual(self.O.halls(NEED, D + 60), [self.hall, self.big]); self.make(); self.agree(); self.assertEqual(self.O.halls(NEED, D + 60), [self.big]); self.assertEqual(self.O.halls(NEED, D + 61), [self.hall, self.big]); self.refused("cannot", self.make, "w2", who="leo")
        self.assertEqual(self.O.halls({**NEED, "w": 2600, "h": 2900}, D + 70), [self.hall, self.big]); self.assertEqual(self.O.halls({**NEED, "w": 3100}, D + 70), [])

    def test_no_sellers_no_and_the_day_is_free_again(self):
        self.make(); self.O.send("w", "ama", T); o = self.O.reply("chairs", "own", "w|chairs", 0, False, T); self.assertEqual([p["state"] for p in o["parts"] if p["id"] in ("chairs", "van")], ["refused", "refused"]); self.assertEqual(self.p.supply.free(self.ch, D + 60, D + 60, T), 200); self.assertIn(("van", "release"), self.said)

    def test_the_answer_that_comes_too_late_owes_back_what_is_gone(self):
        self.make(); self.agree(); self.O.pay("w", "ama", 243000, T); late = T + 86400; self.p.supply.tick(late); self.p.supply.hold("other", self.ch, 200, D + 60, D + 60, late); self.p.supply.confirm("other", late); self.O.paid("w", "pay-1", 243000, late); self.assertEqual(self.O.owed("w"), [["chairs", 60000], ["van", 8000]])

    def test_cancelling_by_the_rule_shown_before_and_what_is_kept(self):
        self.make(day=D + 10); self.agree(); self.O.pay("w", "ama", 243000, T); self.O.paid("w", "p", 243000, T); o = self.O.cancel("w", "ama", "hall", T); self.assertEqual(self.O.owed("w"), [["hall", 70000]]); self.O.given_back("w", "hall", "r", 70000, T + 5); self.assertEqual((self.M.state("w|hall"), self.M.count()["USD"]["income"]), ("earned", 1800)); self.assertEqual(o["parts"][0]["state"], "cancelled")

    def test_what_has_no_seller_or_no_check_is_said(self):
        self.refused("soon", self.O.make, "x", "ama", D + 9, NEED, "", {"p": {"earning": "E3p", "seller": "cake"}}, now=T); self.refused("cannot", self.O.make, "x", "ama", D + 9, NEED, "", {"p": {"earning": "E14", "seller": "rides"}}, now=T); self.O.verified = lambda m, now=None: m != "cake"; self.refused("not_verified", self.make); self.refused("days", self.make, day=D - 1)

    def test_paid_in_person_is_booked_by_the_yes(self):
        self.O.make("c", "ama", D + 9, NEED, "", {"p": {"earning": "E1h", "seller": "chairs", "things": {self.ch: 10}, "pay": "cash"}}, now=T); self.O.send("c", "ama", T); self.O.reply("chairs", "own", "c|p", 180, now=T); self.assertEqual(self.O.pay("c", "ama", 3000, T), 0); self.assertEqual(self.O._get("c")["order"]["parts"][0]["state"], "booked"); self.assertEqual(self.p.supply.free(self.ch, D + 9, D + 9, T + 86400), 190)

    def test_in_parts_in_two_countries_a_later_part_and_a_failed_seller_to_the_cent(self):
        no = {"most_parts": None, "most_days": None, "notice": None, "withdraw_days": None, "partner": None}; W = self.p.layout_ways; W.propose("RW", {"fails": {"way": "B", "keep_days": 30}, "parts": {**no, "way": "A"}, "source": "sample", "on": "2026-12-26"}, "s1", T); W.approve("RW", "s2", T); self.O.splits = lambda m: m == "hall"
        self.p.c.profile = lambda m: {"country": "RW"}; self.make(); self.agree(); x = self.O.plans("w", "RW", {"hall": 4}, T); self.assertEqual([k["amount"] for k in x["hall"]["takes"]], [25000] * 4); self.assertFalse(x["chairs"]["in_parts"]); due = self.O.pay("w", "ama", 243000, T, "RW", {"hall": 4}); self.assertEqual(due, 25000 + 14300)
        self.O.not_paid("w"); self.assertEqual(self.O.pay("w", "ama", 243000, T, "RW", {"hall": 4}), due); self.O.paid("w", "p1", due, T); self.assertEqual(self.M.count()["USD"]["expected"], 1500 + 990); l = [k for k in W.due(T + 54 * 86400) if k["ref"] == "w|hall"]; self.assertEqual(len(l), 3)
        for k in l: self.O.take("w", "hall", k["i"], f"p{k['i'] + 1}", k["amount"], T + 54 * 86400); self.O.take("w", "hall", k["i"], f"p{k['i'] + 1}", k["amount"], T + 54 * 86400)
        self.assertEqual(self.M.count()["USD"]["expected"], 6000 + 990); o = self.O.fail("w", "hall", "own", "hall", T + 55 * 86400); hall = o["parts"][0]; self.assertEqual((hall["taken"], hall["owed"], self.O._get("w")["owes"]["hall"]), (100000, 100000, 50000))
        self.O.given_back("w", "hall", "r1", 50000, T + 55 * 86400); self.O.given_back("w", "hall", "r2", 50000, T + 56 * 86400); self.assertEqual((self.O.owed("w"), self.M.count()["USD"]["expected"]), ([], 990))

    def test_both_languages_agree(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "layout_order_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__": unittest.main()
