"""A seller's one monthly LynkOmni bill (core/seller_bill.py, services/seller_bill.py; LL piece 7): the cash example, disputes, small amounts, 7 and 30 days."""
import os
import subprocess
import sys
import unittest
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D = 86400
DEC, JAN = (int(datetime(*x, tzinfo=timezone.utc).timestamp()) for x in ((2026, 12, 10), (2027, 1, 1)))


class Bill(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.B, self.M = self.p.seller_bill, self.p.layout_money
        for m in ("hall", "chairs", "cake", "rooms", "rides"): self.p.shared.set_role(m, "own", "owner", "x"); self.p.shared.set_role(m, "st", "staff", "x")

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def cash(self, ref, m="chairs", e="E1h", n=60000, at=DEC): o = self.M.offer(ref, m, e, n, "USD", "cash", now=at); self.M.yes(ref, m, "own", o["share"], at); self.M.cash(ref, m, "own", at); self.M.done(ref, at)

    def test_115_at_the_sale_and_36_on_the_bill(self):
        for m, e, n in (("hall", "E2", 100000), ("cake", "E1g", 15000), ("rooms", "E3s", 50000), ("rides", "E3r", 10000)): o = self.M.offer(m, m, e, n, "USD", now=DEC); self.M.yes(m, m, "own", o["share"], DEC); self.M.paid(m, "p" + m, n, DEC); self.M.done(m, DEC)
        self.cash("chairs"); c = self.M.count()["USD"]; self.assertEqual((c["channels"]["1"], c["channels"]["2"]), (11500, 3600)); self.refused("early", self.B.close, "2026-12", DEC); self.p.flow.on_tick and self.B.tick(JAN); l = self.B.of("chairs", "own"); self.assertEqual([(b["month"], b["due"], len(b["lines"])) for b in l], [("2026-12", 3600, 1)]); self.assertEqual(self.B.of("hall", "own"), []); self.assertEqual(self.B.close("2026-12", JAN + D), [])
        self.refused("amount", self.B.paid, l[0]["id"], "bank", 1); self.B.paid(l[0]["id"], "bank", 3600, JAN + D); self.B.paid(l[0]["id"], "bank", 3600, JAN + D); self.assertEqual((self.M.state("chairs"), self.M.count()["USD"]["received"]), ("received", 3600)); self.refused("not_allowed", self.B.of, "chairs", "st")

    def test_small_amounts_wait_and_what_went_back_comes_off(self):
        self.cash("a", n=5000); self.B.tick(JAN); self.assertEqual(self.B.of("chairs", "own"), []); self.cash("b", n=5000, at=JAN + D); self.M.given_back("b", "r", 2500, JAN + 2 * D); self.cash("c", n=5000, at=JAN + 3 * D); feb = JAN + 31 * D; self.B.tick(feb); b = self.B.of("chairs", "own")[0]; self.assertEqual((b["due"], len(b["lines"])), (300 + 300 - 150 + 300, 4))
        self.M.given_back("c", "r2", 5000, feb + D); self.B.tick(feb + 28 * D); self.assertEqual(len(self.B.of("chairs", "own")), 1); self.assertEqual(self.M.count()["USD"]["income"], 450)

    def test_a_disputed_line_waits_and_the_rest_is_paid(self):
        self.cash("a"); self.cash("b", n=20000); self.B.tick(JAN); i = self.B.of("chairs", "own")[0]["id"]; self.B.dispute(i, "chairs", "own", "a", "It was cancelled"); self.assertEqual(self.B.of("chairs", "own")[0]["due"], 1200); self.refused("none", self.B.dispute, i, "chairs", "own", "a", "again"); self.refused("none", self.B.dispute, i, "hall", "own", "b", "x"); self.B.paid(i, "p1", 1200, JAN + D)
        self.assertFalse(self.B.stopped("chairs", JAN + 60 * D)); self.B.settle(i, "a", True, JAN + 60 * D); self.assertEqual(self.B.of("chairs", "own")[0]["due"], 3600); self.assertFalse(self.B.stopped("chairs", JAN + 80 * D)); self.assertTrue(self.B.stopped("chairs", JAN + 91 * D)); self.B.paid(i, "p2", 3600, JAN + 92 * D); self.assertFalse(self.B.stopped("chairs", JAN + 200 * D))

    def test_reminders_once_each_and_no_new_customers_after_thirty_days(self):
        self.cash("a"); self.B.tick(JAN); told = [self.B.tick(JAN + d * D) for d in (3, 7, 7, 14, 22, 23, 29)]; self.assertEqual(told, [0, 1, 0, 1, 1, 0, 0]); O = self.p.layout_orders; need = {"people": 10, "w": 100, "h": 100}; x = self.p.supply.put("chairs", "own", {"id": "chair", "item": "chair", "name": "Chair", "have": 50, "price": 300}, JAN)["id"]
        make = lambda ref, t: O.make(ref, "ama", t // D + 20, need, "", {"p": {"earning": "E1h", "seller": "chairs", "things": {x: 10}}}, now=t); make("w", JAN + 20 * D); O.send("w", "ama", JAN + 20 * D); self.refused("not_verified", make, "w2", JAN + 31 * D); O.reply("chairs", "own", "w|p", 180, now=JAN + 21 * D); self.assertEqual(O.pay("w", "ama", 3000, JAN + 21 * D), 3000); O.paid("w", "x", 3000, JAN + 31 * D); self.assertEqual(O._get("w")["order"]["parts"][0]["state"], "booked")

    def test_other_sources_use_the_same_bill(self):
        self.cash("a"); self.B.add("chairs", "saver", "cut-1", 900, "USD", DEC); self.B.add("chairs", "saver", "cut-1", 900, "USD", DEC); self.B.add("chairs", "saver", "cut-2", 700, "EUR", DEC); self.B.tick(JAN); l = self.B.of("chairs", "own"); self.assertEqual(sorted((b["cur"], b["due"]) for b in l), [("EUR", 700), ("USD", 4500)])

    def test_a_part_that_stays_unpaid_ends_by_the_rule(self):
        W, O = self.p.layout_ways, self.p.layout_orders; no = {"most_parts": None, "most_days": None, "notice": None, "withdraw_days": None, "partner": None}; W.propose("RW", {"fails": {"way": "A", "keep_days": None}, "parts": {**no, "way": "A"}, "source": "sample", "on": "2026-12-26"}, "s1", DEC); W.approve("RW", "s2", DEC); O.splits = lambda m: True; self.p.c.profile = lambda m: {"country": "RW"}
        h = O.hall("hall", "own", "a", {"most": 200, "w": 900, "h": 900, "price": 100000, "free_days": 50, "keep_bp": 5000}); O.make("w", "ama", DEC // D + 60, {"people": 10, "w": 100, "h": 100}, "", {"h": {"earning": "E2", "seller": "hall", "hall": h}}, now=DEC); O.send("w", "ama", DEC); O.reply("hall", "own", "w|h", 6000, now=DEC); n = O.pay("w", "ama", 100000, DEC, "RW", {"h": 3}); O.paid("w", "p1", n, DEC); day = W.a.get("w|h")["takes"][1]["day"]
        W.tick(day * D); W.tick((day + 2) * D); self.assertEqual(O._get("w")["order"]["parts"][0]["state"], "booked"); W.tick((day + 3) * D); p = O._get("w")["order"]["parts"][0]; self.assertEqual((p["state"], p["taken"], p["owed"]), ("cancelled", 25000, 0)); self.assertEqual(self.M.count()["USD"]["income"], 1500)

    def test_both_languages_agree(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "seller_bill_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__": unittest.main()
