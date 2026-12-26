"""LynkOmni's own books for a layout's shares, and the page's figures (services/layout_books.py, core/layout_money.py; LL piece 8)."""
import os
import random
import sys
import unittest
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_money as LM  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D, DEC, JAN = 86400, *(int(datetime(*x, tzinfo=timezone.utc).timestamp()) for x in ((2026, 12, 10), (2027, 1, 1, 6)))
PARTS = (("hall", "E2", 100000, "online"), ("chairs", "E1h", 60000, "cash"), ("cake", "E1g", 15000, "online"), ("rooms", "E3s", 50000, "online"), ("rides", "E3r", 10000, "online"))


class Books(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.M, self.K = self.p.layout_money, self.p.layout_books
        for m, *_ in PARTS: self.p.shared.set_role(m, "own", "owner", "x")
        was = self.p.c.profile; self.p.c.profile = lambda m: {**(was(m) or {}), "country": "US", "currency": "USD"} if m == "company" else was(m); self.p.billing.set_plan("company", "lynkinv", "max"); self.p.billing.set_plan("company", "lynkacc", "max"); self.K.company = "company"; self.j = []; post = self.p.books._post_journal
        self.p.books._post_journal = lambda m, k, l, by, *a, **kw: (self.j.append([m, k, [list(x) for x in l]]), post(m, k, l, by, *a, **kw))[1]

    def wedding(self):
        for m, e, n, how in PARTS:
            o = self.M.offer(m, m, e, n, "USD", how, now=DEC); self.M.yes(m, m, "own", o["share"], DEC)
            if how == "cash": self.M.cash(m, m, "own", DEC)
            else: self.M.paid(m, "p" + m, n, DEC)
            self.M.done(m, DEC + D)

    def balance(self):
        b = {}
        for _, _, l in self.j:
            for a, d, c in l: b[str(a)] = b.get(str(a), 0) + d - c
        return {k: v for k, v in b.items() if v}

    def test_each_share_is_posted_once_and_the_bill_is_never_a_second_income(self):
        self.wedding(); self.assertEqual(self.K.post()["posted"], 5); self.assertEqual(self.K.post()["posted"], 0); self.assertEqual(self.balance(), {"1010": 11500, "1160": 3600, "4000": -15100}); self.p.seller_bill.tick(JAN); self.assertEqual(self.balance(), {"1010": 11500, "1100": 3600, "4000": -15100})
        i = self.p.seller_bill.of("chairs", "own")[0]["id"]; self.p.seller_bill.paid(i, "bank-1", 3600, JAN + D); self.p.seller_bill.paid(i, "bank-1", 3600, JAN + D); self.assertEqual(self.M.paid_out("po-1", [[m, s] for m, s in (("hall", 6000), ("cake", 1200), ("rooms", 4000), ("rides", 300))], JAN), []); self.K.post(); b = self.balance(); self.assertEqual((b["4000"], sum(b.get(k, 0) for k in ("1010", "1020")), b.get("1100", 0), b.get("1160", 0)), (-15100, 15100, 0, 0)); self.assertEqual(self.K.match(LM.day_of(JAN + 9 * D)), [])

    def test_a_refund_a_wrong_payout_and_a_month_that_does_not_close(self):
        self.wedding(); self.K.post(); self.M.given_back("hall", "r", 100000, DEC + 3 * D); self.assertEqual(self.K.match(LM.day_of(JAN)), [{"what": "books", "ref": "booking USD", "by": -6000}]); self.K.close(LM.day_of(JAN)); self.assertEqual(self.balance()["4000"], -9100)
        self.M.paid_out("po", [["cake", 1100]], DEC + 4 * D); self.assertEqual(self.K.match(LM.day_of(JAN)), [{"what": "payout", "ref": "cake", "by": 100}]); self.assertRaises(Refused, self.K.close, LM.day_of(JAN)); self.K.settled(LM.day_of(DEC + 4 * D), "cake"); self.assertTrue(self.K.close(LM.day_of(JAN)))

    def test_days_add_up_to_months_and_the_year(self):
        r = random.Random(4); l = []
        for i in range(120):
            n = r.randint(100, 90000); e = LM.entry(f"o{i}", r.choice(["E2", "E1h", "E1g", "E14"]), r.choice(["online", "cash"]), r.choice(["USD", "RWF"]), n, n // 12, DEC - r.randint(0, 340) * D, r.choice(["RW", "KE"]))
            if r.random() < .8: e = LM.earn(e, e["at"] + r.randint(0, 40) * D)
            if r.random() < .3: e = LM.refund(e, r.randint(1, n), e["at"] + r.randint(0, 60) * D)
            if r.random() < .5: e = LM.receive(e, LM.left(e), e["at"] + r.randint(1, 50) * D)
            l.append(e)
        rows = LM.rows(l); self.assertNotIn("o1", str(rows)); a, z = LM.period("year", LM.day_of(DEC)); year = LM.view(rows, a, z)
        for size in ("day", "month"):
            d, sums = a, {}
            while d < z:
                x, y = LM.period(size, d); self.assertEqual(x, d)
                for v in LM.view(rows, x, y):
                    for c in ("earned", "received", "back", "income"): sums[(v["cur"], c)] = sums.get((v["cur"], c), 0) + v[c]
                d = y
            for v in year: self.assertEqual([v[c] for c in ("earned", "received", "back", "income")], [sums.get((v["cur"], c), 0) for c in ("earned", "received", "back", "income")])
        everything = LM.view(rows, 0, 10 ** 6); c = LM.count(l); self.assertEqual({v["cur"]: v["income"] for v in everything}, {k: v["income"] for k, v in c.items()}); self.assertEqual({v["cur"]: v["expected"] for v in everything}, {k: v["expected"] for k, v in c.items()})
        for by in ("earning", "channel", "land"): self.assertEqual(sum(v["income"] for v in LM.view(rows, a, z, by)), sum(v["income"] for v in year))

    def test_nothing_is_posted_before_the_company_has_books(self):
        self.K.company = None; self.wedding(); self.assertEqual(self.K.post(), {"posted": 0, "waits": 0}); self.assertEqual(self.j, [])


if __name__ == "__main__": unittest.main()
