"""LynkCheck proves who owns a business and LynkSaver may then count that owner's companies together (SAVER 7 number 13 and 10.10)."""
import unittest
from datetime import date

from tests import test_johnny_chk as C


class Owner(C.Cases):
    def checked(self, m, tree):
        f = self.flow(["owners"], m=m); r = self.ask(m, f, m=m, country="KE"); self.k.agree(m, r["check"], now=C.T0)
        for x in self.k.owners(r["check"], "system", "Company", tree, self.flow(["identity"], m=m), lambda p: "RW", C.T0): self.k.agree(x["who"], x["check"], now=C.T0); self.answer(x["check"])
        return r["check"]

    def test_the_same_person_behind_two_companies(self):
        self.k.add_partner("registry", "KE", {"owners": 300, "identity": 90}); other = self.shop("green.homes", "Green Homes"); d = self.p.plans
        for m in (self.m, other): self.p.billing.set_plan(m, "lynkcheck", "plus")
        d.role = lambda a, p: "owner" if p == "ana" else None
        self.assertEqual(d.see_join(self.m, "ana", other, date(2027, 1, 1))["why"], "owner_not_proven")
        a = self.checked(self.m, {"Company": [("Ana", 8000), ("Ben", 2000)]}); self.assertEqual(self.state(a), "passed"); self.assertIsNotNone(d.owner_of(self.m))
        self.checked(other, {"Company": [("Holding", 10000)], "Holding": [("Ana", 6000), ("Cat", 4000)]}); self.assertEqual(d.see_join(self.m, "ana", other, date(2027, 1, 1))["state"], "seen")   # 60% through a holding is still Ana
        self.assertNotIn("Ana", str(self.p.c.store.of(self.m, "plan.owner")))

    def test_nobody_owns_more_than_half(self):
        self.k.add_partner("registry", "KE", {"owners": 300, "identity": 90}); self.checked(self.m, {"Company": [("Ana", 5000), ("Ben", 5000)]}); self.assertIsNone(self.p.plans.owner_of(self.m))


for _n in [n for n in dir(C.Cases) if n.startswith("test_")]: setattr(Owner, _n, None)

if __name__ == "__main__": unittest.main()
