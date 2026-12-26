"""Food and drinks brought to somebody's own place (LynkLayout 47; core/seat_orders.py, services/seat_orders.py)."""
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

T, M, AT = 1769817600, "hall", ("event", "e1")


class Seat(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.S = self.p.seat_orders
        for who, r in (("own", "owner"), ("wai", "staff")): self.p.shared.set_role(M, who, r, "x")
        self.at = {"ta": ["ama", "A1"], "tb": ["leo", "A2"]}; self.S.ticket = lambda m, service, ref, person, t: {"place": self.at[t][1], "end": T + 7200} if (m, service, ref) == (M, *AT) and self.at.get(t, [None])[0] == person else None
        self.S.offer(M, "own", *AT, {"pop": {"name": "Popcorn", "price": 300, "left": 2}, "tea": {"name": "Tea", "price": 150, "left": 9}}); self.sold = []; self.S.sold.append(lambda m, o: self.sold.append((m, o["total"], o["pay"])))

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def order(self, who="ama", t="ta", want=None, pay="online", key="k", now=T): return self.S.order(M, *AT, who, t, want or {"pop": 2}, pay, key, now)

    def test_vectors_are_current(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "seat_orders_vectors.py"), "--check"], capture_output=True).returncode, 0)

    def test_only_with_ones_own_ticket_once_and_only_what_is_there(self):
        self.refused("none", self.order, "leo", "ta"); a = self.order(); self.assertEqual((a["state"], a["total"], self.order()["id"]), ("waiting", 600, a["id"])); self.refused("few", self.order, "leo", "tb", {"pop": 1}); self.assertNotIn("pop", self.S.menu(M, *AT)); self.refused("not_allowed", self.S.offer, M, "wai", *AT, {})

    def test_the_kitchen_hears_of_it_when_it_is_paid_and_never_who_sits_there(self):
        a = self.order(); self.assertEqual(self.S.bring(M, "wai", *AT), []); self.S.paid(a["id"], "p1", 600); self.S.paid(a["id"], "p1", 600); l = self.S.bring(M, "wai", *AT); self.assertEqual((l[0]["place"], l[0]["items"], l[0]["cash"]), ("A1", [["Popcorn", 2]], 0))
        self.at["ta"][1] = "C7"; self.S.moved(M, *AT, "ta", "C7"); self.assertEqual(self.S.bring(M, "wai", *AT)[0]["place"], "C7"); self.S.step(M, "wai", a["id"], "making"); self.S.step(M, "wai", a["id"], "given"); self.refused("state", self.S.step, M, "wai", a["id"], "back"); self.assertEqual(self.sold, [(M, 600, "online")]); self.refused("not_allowed", self.S.bring, M, "ama", *AT)

    def test_what_is_not_brought_goes_back_and_a_late_payment_too(self):
        a = self.order(); b = self.order("leo", "tb", {"tea": 2}, "cash", "c"); c = self.order(want={"tea": 1}, key="z"); self.S.paid(c["id"], "p2", 150); self.p.flow.on_tick and self.S.tick(T + 7200); self.S.paid(a["id"], "p3", 600)
        x = {o["id"]: (o["state"], o["owed"]) for o in self.S.mine("ama") + self.S.mine("leo")}; self.assertEqual(x, {a["id"]: ("ended", 600), b["id"]: ("back", 0), c["id"]: ("back", 150)}); self.assertEqual({k: v["left"] for k, v in self.S.menu(M, *AT).items()}, {"pop": 2, "tea": 9})
        self.refused("number", self.S.given_back, a["id"], "r", 599); self.S.given_back(a["id"], "r", 600); self.S.given_back(a["id"], "r", 600); self.assertEqual({o["id"]: o["returned"] for o in self.S.mine("ama")}[a["id"]], 600); self.assertEqual(self.sold, [])

    def test_through_the_door(self):
        D = self.p.layout_door; k = {"service": "event", "ref": "e1", "of": M}; self.assertEqual(set(D.call("ama", "ama", "menu", k, T)["menu"]), {"pop", "tea"}); o = D.call("ama", "ama", "order", {**k, "ticket": "ta", "want": {"tea": 1}, "pay": "cash", "key": "q"}, T)["order"]
        self.assertEqual(len(D.call("wai", M, "bring", k, T)["bring"]), 1); self.assertEqual(D.call("wai", M, "bring_step", {**k, "id": o["id"], "to": "given"}, T)["bring"], []); self.assertEqual(D.call("ama", "ama", "mine", {}, T)["orders"][0]["state"], "given"); self.assertFalse(D.call("ama", M, "bring", k, T)["ok"])


if __name__ == "__main__":
    unittest.main()
