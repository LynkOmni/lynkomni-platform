"""Why it does not show, pasted rows, and an agency with its clients (LynkAds; build section 12). Worked by hand."""
import unittest

from core import ad_manage as M
from tests.test_ad_automations import BRIEF, T0, World as Base

D = T0 // 86400


class Rules(unittest.TestCase):
    def test_the_first_true_reason(self):
        c = {"start": 10, "end": 20, "total": 500, "spent": 100, "stopping": False, "why": [], "rows": [{"state": "confirmed", "hours": [[[0], 480, 1020]]}]}
        s = lambda d=15, m=600, **k: M.state({**c, **k}, d, m)  # noqa: E731
        self.assertEqual([s(), s(m=1020), s(d=9), s(d=21), s(spent=500), s(why=["busy"]), s(stopping=True, why=["busy"])], ["shows", "hours", "later", "ended", "used", "rests", "stopped"])
        self.assertEqual([s(rows=[{"state": x, "hours": []}]) for x in ("sent", "failed")], ["waits", "refused"])
        self.assertEqual([M.too_dear(*x) for x in ((200, 0, 200), (201, 0, 200), (1000, 5, 200), (1001, 5, 200), (9999, 0, None))], [False, True, False, True, False])

    def test_rows_from_a_spreadsheet(self):
        k = {"tiktok": "tiktok", "facebook": "meta", "instagram": "meta"}; day = 20_812                 # 25 December 2026
        r = M.rows('Name;Words;Platforms;Budget;First;Last\nBread;"Fresh; warm";Facebook, Instagram;1,200.50;2026-12-26;2026-12-31\nMilk;Cold milk;Mars;10;2026-12-24;2026-12-31\n;;;;;', k, day)
        self.assertEqual(r[0], {"row": 2, "name": "Bread", "words": "Fresh; warm", "places": ["meta"], "total": 120_050, "first": "2026-12-26", "last": "2026-12-31", "wrong": []})
        self.assertEqual([x["wrong"] for x in r[1:]], [["known", "past"], ["name", "words", "platform", "least", "date"]]); self.assertEqual(M.rows("A,B,facebook/tiktok,1.99,2026-12-26,2026-12-26", k, day)[0]["wrong"], ["least"])


class Agency(Base):
    def setUp(self):
        super().setUp(); t = self.p.ad_sales.team; self.c = self.x.control; self.p.register("cl", "RW"); self.x.business("cl", "free", limit=10_000); t("ann", "ag"); t("max", "ag"); t("cli", "cl"); t("cl2", "cl"); self.x.business("ag", "pro")
        self.assertEqual(self.x.connect("cli", "google", "client-acct"), "")

    def test_nothing_opens_before_the_client_says_yes(self):
        c = self.c; self.assertEqual(c.client("ann", "cl"), ""); self.assertEqual(c.overview("ann"), [{"client": "cl", "role": "", "campaigns": 0, "spent": 0, "results": 0}])
        with self.assertRaises(PermissionError): c.work_for("ann", "cl")
        with self.assertRaises(PermissionError): c.client_says("cl2", "ag", "manager")                 # only the client's owner
        with self.assertRaises(PermissionError): c.client("max", "cl")                                 # somebody who only looks at the agency
        c.client_says("cli", "ag", "maker"); c.work_for("ann", "cl"); self.assertEqual((self.x._org("ann"), c.role("ann")), ("cl", "maker"))       # an owner at the agency is what the client allowed
        r = c.start("ann", 3_000, lambda: self.x.start("ann", "For the client", BRIEF, ["google_search"], 3_000)); self.assertEqual(r[0], "asked"); self.assertEqual(c.decide("cli", c.open("cli")[0]["n"], True), "")
        i = next(k for k, v in self.x.camps.items() if v["name"] == "For the client"); self.assertEqual(self.x.camps[i]["org"], "cl"); self.assertEqual(c.history("cli")[0]["who"], "ann"); self.assertEqual(c.overview("ann")[0]["campaigns"], 1)
        with self.assertRaises(PermissionError): self.x._mine("ann", self.i)                           # another business stays closed
        c.client_says("cli", "ag", "")
        self.assertEqual(self.x._org("ann"), "ag")
        with self.assertRaises(PermissionError): self.x._mine("ann", i)                                # taken back: closed at once

    def test_the_clients_own_limits_hold_and_lynkomni_sees_the_client(self):
        c = self.c; c.client("ann", "cl"); c.client_says("cli", "ag", "manager"); c.work_for("ann", "cl")
        with self.assertRaises(ValueError): self.x.start("ann", "Too much", BRIEF, ["google_search"], 10_001)
        h = c.hand("ann"); self.assertEqual(self.p.ad_sales.desk.teams[h], "cl"); self.assertEqual(c.hand("cli"), "cli"); self.x.business("ag", "free"); self.p.ad_sales.team("zoe", "z"); self.assertEqual(c.client("ann", "z"), "plan")

    def test_state_and_bring_in(self):
        r = self.x.bring_in("una", "Bread,Fresh bread,Google + LynkOmni,5,2030-01-01,2030-01-09", 20_812); self.assertEqual((r[0]["places"], r[0]["wrong"]), (["google", "lynkomni"], []))
        self.assertEqual(self.x.state("una", self.i, T0 // 60), "shows"); self.x.control.pause("una", self.i); self.assertEqual(self.x.state("una", self.i, T0 // 60), "rests")


if __name__ == "__main__": unittest.main()
