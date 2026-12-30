"""The Suppliers' Calendar in the cloud (services/supply_calendar.py; LL piece 3): never promised twice."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import supply_calendar as SC  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D, T = 20454, 20454 * 86400


class Supply(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.S = self.p.supply; self.p.shared.set_role("s1", "own", "owner", "x")
        self.c = self.S.put("s1", "own", {"id": "chair", "item": "chair", "name": "White chair", "have": 300, "price": 200, "gap": 1}, T)["id"]

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why); return c.exception.places

    def test_the_last_hundred_chairs_go_to_one_host(self):
        self.S.hold("o0", self.c, 200, D + 5, D + 6, T); self.S.confirm("o0", T); self.S.hold("ama", self.c, 100, D + 6, D + 6, T); self.assertEqual(self.refused("few", self.S.hold, "leo", self.c, 100, D + 6, D + 6, T + 60), [0])
        self.S.confirm("ama", T + 120); self.S.confirm("ama", T + 121); self.assertEqual(self.refused("few", self.S.hold, "leo", self.c, 1, D + 7, D + 7, T + 200), [0]); self.assertEqual(self.S.free(self.c, D + 8, now=T), 300)          # the day after is for cleaning

    def test_a_hold_runs_out_and_a_late_answer_takes_only_what_is_free(self):
        self.S.hold("ama", self.c, 300, D + 5, D + 5, T); self.S.hold("ama", self.c, 300, D + 5, D + 5, T); self.refused("used", self.S.hold, "ama", self.c, 10, D + 5, D + 5, T); t = T + 31 * 60; self.S.hold("leo", self.c, 300, D + 5, D + 5, t); self.refused("few", self.S.confirm, "ama", t); self.S.release("leo"); self.assertEqual(self.S.confirm("ama", t)["state"], "booked"); self.S.hold("nia", self.c, 1, D + 20, D + 20, t); self.assertEqual(self.S.tick(t + 9999), 1)

    def test_broken_things_never_drop_a_promise(self):
        self.S.hold("ama", self.c, 250, D + 5, D + 6, T); self.S.confirm("ama", T); r = self.S.put("s1", "own", {"id": "chair", "item": "chair", "name": "White chair", "have": 300, "out": 100, "price": 200, "gap": 1}, T); self.assertEqual(r["short"], [D + 5]); self.assertEqual(self.S.free(self.c, D + 5, now=T), 0); self.assertIn("ama", self.S.u)

    def test_what_makes_no_sense_and_who_may(self):
        for n, a, b, why in ((0, D, D, "number"), (1.5, D, D, "number"), (1, D + 3, D + 2, "days"), (1, D, D + 60, "days"), (1, D - 1, D, "late")): self.refused(why, self.S.hold, "x", self.c, n, a, b, T)
        self.refused("not_allowed", self.S.put, "s1", "zoe", {"id": "a", "item": "chair", "name": "A", "have": 1, "price": 1}); self.refused("number", self.S.put, "s1", "own", {"id": "a", "item": "chair", "name": "A", "have": 1, "price": 1.5}); self.refused("number", self.S.put, "s1", "own", {"id": "a", "item": "gun", "name": "A", "have": 1, "price": 1})

    def test_the_cheapest_who_has_enough(self):
        self.p.shared.set_role("s2", "own", "owner", "x"); self.S.put("s2", "own", {"id": "chair", "item": "chair", "name": "Blue chair", "have": 100, "price": 150}); self.assertEqual([o["total"] for o in self.S.offers("chair", 100, D + 1, D + 2, now=T)], [30000, 40000]); self.assertEqual([o["by"] for o in self.S.offers("chair", 101, D + 1, D + 2, now=T)], ["s1"]); self.assertNotIn("ref", str(self.S.month(self.c, D, 31, T)))

    def test_every_day_counted_one_by_one_says_the_same(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "supply_calendar_vectors.py"), "--check"], capture_output=True).returncode, 0)
        with open(os.path.join(ROOT, "contract", "vectors", "supply.v1.json"), encoding="utf-8") as f: cases = json.load(f)["cases"]
        for c in cases:
            x, l = c["thing"], [u for u in c["uses"] if SC.live(u, c["now"])]
            for (a, b), n in zip(c["asks"], c["free"]): self.assertEqual(n, max(0, min(x["have"] - x["out"] - sum(u["n"] for u in l if u["from"] <= d <= u["to"] + x["gap"]) for d in range(a, b + x["gap"] + 1))))


if __name__ == "__main__":
    unittest.main()
