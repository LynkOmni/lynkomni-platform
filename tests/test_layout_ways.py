"""Each country's own way (core/layout_ways.py, services/layout_ways.py; LL piece 6): all seven, to the cent, and a change without new code."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_ways as Y  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D, T = 20900, 20900 * 86400
NO = {"most_parts": None, "most_days": None, "notice": None, "withdraw_days": None, "partner": None}


def way(f="C", p="D", keep=None, **k): return {"fails": {"way": f, "keep_days": keep}, "parts": {**NO, "way": p, **k}, "confirmed": True, "source": "sample", "on": "2026-12-26"}


class Ways(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.W = self.p.layout_ways

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def test_the_seven_ways(self):
        t = lambda l: [(x["day"] - D, x["amount"], x["how"], x["keep"] - D if x["keep"] else 0) for x in l]  # noqa: E731
        self.assertEqual(t(Y.once(way("A"), 100000, D, D + 60)), [(0, 100000, "online", 60)]); self.assertEqual(t(Y.once(way("B", keep=30), 100000, D, D + 60)), [(0, 10000, "online", 0), (30, 90000, "online", 60)]); self.assertEqual(t(Y.once(way("B", keep=90), 100000, D, D + 60)), [(0, 100000, "online", 60)])
        self.assertEqual(t(Y.once(way("C"), 100000, D, D + 60)), [(0, 10000, "online", 0), (60, 90000, "person", 0)]); self.assertEqual(t(Y.once(way("C"), 100000, D, D + 60, 500)), [(0, 5000, "online", 0), (60, 95000, "person", 0)])
        self.assertEqual(t(Y.in_parts(way("A", "A"), 100000, D, D + 60, 4)), [(0, 25000, "online", 60), (17, 25000, "online", 60), (35, 25000, "online", 60), (53, 25000, "online", 60)])
        self.assertEqual(t(Y.in_parts(way("B", "B", 30, most_parts=3, most_days=40, notice="n", withdraw_days=14), 100000, D, D + 60, 6)), [(0, 25000, "online", 0), (20, 37500, "online", 0), (40, 37500, "online", 60)])
        self.assertIsNone(Y.in_parts(way("A", "C", partner="L"), 100000, D, D + 60, 4)); self.assertEqual(t(Y.in_parts(way("C", "D"), 100000, D, D + 60, 4)), [(0, 10000, "online", 0), (60, 90000, "person", 0)])

    def test_every_pack_has_both_settings_on_the_last_way(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "country_layout_pay.py"), "--check"], capture_output=True).returncode, 0); d = os.path.join(ROOT, "contract", "country-packs")
        for n in os.listdir(d):
            x = json.load(open(os.path.join(d, n), encoding="utf-8"))["layout_pay"]
            if not x["confirmed"]: self.assertEqual((x["fails"]["way"], x["parts"]["way"]), ("C", "D"), n)
            else: self.assertTrue(Y.ok(x) and x["source"] and len(set(x["by"])) == 2, n)

    def test_two_people_change_a_country_and_old_agreements_keep_their_terms(self):
        old = self.W.plan("RW", "RW", 100000, D, D + 60); self.W.agree("a", "ama", old, 6000, now=T); self.refused("source", self.W.propose, "RW", {**way("A"), "source": ""}, "s1"); self.refused("number", self.W.propose, "RW", way("B"), "s1"); self.W.propose("RW", way("A", "A"), "s1", T); self.refused("same_person", self.W.approve, "RW", "s1"); self.assertEqual(self.W.setting("RW")["fails"]["way"], "C")
        self.W.approve("RW", "s2", T); self.assertEqual(self.W.plan("RW", "RW", 100000, D, D + 60)["takes"][0]["amount"], 100000); self.assertEqual(len(self.W.a.get("a")["takes"]), 2)
        self.assertEqual(self.W.of("RW", "KE")["fails"]["way"], "C"); self.W.propose("KE", way("B", "B", 30, most_parts=2, most_days=60, notice="n", withdraw_days=7), "s1", T); self.W.approve("KE", "s2", T); s = self.W.of("RW", "KE"); self.assertEqual((s["fails"]["way"], s["parts"]["way"], s["parts"]["most_parts"]), ("B", "B", 2))

    def test_parts_a_stop_a_miss_and_a_failed_seller_add_up(self):
        self.W.propose("KE", way("B", "B", 30, most_parts=3, most_days=60, notice="You may step back within 7 days.", withdraw_days=7), "s1", T); self.W.approve("KE", "s2", T); p = self.W.plan("KE", "KE", 100001, D, D + 60, 3, True); self.assertTrue(p["in_parts"]); self.refused("notice", self.W.agree, "k", "ama", p, 6000, now=T)
        a = self.W.agree("k", "ama", p, 6000, True, T); self.assertEqual((a["most"], sum(x["share"] for x in a["takes"])), (100001, 6000)); self.assertEqual([x["i"] for x in self.W.due(T)], [0]); self.W.taken("k", 0, a["takes"][0]["amount"]); self.W.taken("k", 0, a["takes"][0]["amount"]); self.assertEqual(self.W.due(T), [])
        d1 = a["takes"][1]["day"]; self.assertEqual([x["i"] for x in self.W.due(d1 * 86400)], [1]); self.refused("amount", self.W.taken, "k", 1, 1); self.W.taken("k", 1, a["takes"][1]["amount"]); d2 = a["takes"][2]["day"]; self.W.taken("k", 2, a["takes"][2]["amount"]); n = self.W.failed("k"); self.assertEqual(n["back"] + n["owes"], 100001); self.assertGreater(n["back"], 0); self.assertGreater(n["owes"], 0); self.assertEqual(d2, D + 53)
        self.W.agree("s", "ama", p, 6000, True, T); self.W.taken("s", 0, p["takes"][0]["amount"]); self.refused("none", self.W.stop, "s", "leo"); self.W.stop("s", "ama"); self.assertEqual(self.W.due(d1 * 86400), []); self.assertEqual(self.W.late(d1 * 86400), ([["s", 1]], [])); self.assertEqual(self.W.late(d1 * 86400), ([], [])); self.assertEqual(self.W.late((d1 + 3) * 86400), ([], [["s", 1]])); self.assertEqual(self.W.late((d1 + 4) * 86400), ([], []))
        self.W.agree("w", "ama", p, 6000, True, T); self.W.taken("w", 0, p["takes"][0]["amount"]); self.refused("late", self.W.withdraw, "w", "ama", T + 8 * 86400); self.assertEqual(self.W.withdraw("w", "ama", T + 6 * 86400), p["takes"][0]["amount"])

    def test_the_seller_decides_whether_parts_are_offered(self):
        self.W.propose("KE", way("A", "A"), "s1", T); self.W.approve("KE", "s2", T); self.assertFalse(self.W.plan("KE", "KE", 100000, D, D + 60, 4)["in_parts"]); self.assertTrue(self.W.plan("KE", "KE", 100000, D, D + 60, 4, True)["in_parts"])

    def test_both_languages_agree(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "layout_ways_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__": unittest.main()
