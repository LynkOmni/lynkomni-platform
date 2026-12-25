"""A cardholder's own side of LynkVCard (SERVICES UPDATE 67.11). Every figure is worked by hand."""
import json, os, unittest
from datetime import datetime, timezone

from core import card_side as K

T0 = datetime(2027, 1, 10, 12, tzinfo=timezone.utc).timestamp(); DAY = 86400


class CardSide(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.v = self.p.vcard; self.s = self.p.card_side; self.p.register("m1", "RW"); self.v.attest_kyb("m1", "IssuerX", now=T0 - 100 * DAY)
        self.p.billing.set_plan("m1", "lynkvcard", "max"); self.c = self.v.request_card("m1", "k1", "owner", type="supplier", expiry_days=400, now=T0 - 95 * DAY)["card"]
        self.p.person_side.set_holder("m1", self.c, "ann"); self.v._set(self.c, state="active", balance=10_000_000, expiry=T0 + 400 * DAY)
    def pay(self, amount=1000, shop="Films", t=T0, **k): return self.v.authorize(self.c, shop, "5732", amount, "RWF", now=t, **k)

    def test_rules_refuse_and_a_looser_one_needs_a_fresh_check(self):
        s = self.s; self.assertTrue(self.pay(how="online")["approved"])
        tight = {**K.OPEN, "online": False, "abroad": False, "each": 5000, "month": 7000}; s.set_rules("ann", self.c, tight, now=T0)
        self.assertEqual([self.pay(1000, how="online").get("reason"), self.pay(1000, how="shop", place="KE").get("reason"), self.pay(5001, how="shop").get("reason")], ["cardholder's rule: online", "cardholder's rule: abroad", "cardholder's rule: each"])
        self.assertTrue(self.pay(5000, how="shop", place="RW")["approved"]); self.assertEqual(self.pay(1001, how="shop")["reason"], "cardholder's rule: month")   # 1000 + 5000 spent
        self.assertTrue(self.pay(1000)["approved"])                                          # exactly 7000; the issuer said nothing of how
        self.assertTrue(self.pay(5000, t=T0 + 22 * DAY)["approved"])                          # 1 February: a new month
        for bad in ({**tight, "each": 6000}, {**tight, "month": None}, {**tight, "online": True}):
            with self.assertRaises(PermissionError): s.set_rules("ann", self.c, bad, now=T0)
        s.set_rules("ann", self.c, {**tight, "each": 4000}, now=T0); s.set_rules("ann", self.c, K.OPEN, True, T0)
        for bad in ({**tight, "each": 0}, {**tight, "each": 10.5}, {"online": True}, {**tight, "shop": 1}):
            with self.assertRaises(ValueError): s.set_rules("ann", self.c, bad, True, T0)
        with self.assertRaises(PermissionError): s.set_rules("ben", self.c, tight, now=T0)

    def test_what_takes_money_regularly_and_stopping_it(self):
        for d, a in ((-61, 900), (-31, 900), (0, 1200)): self.assertTrue(self.pay(a, t=T0 + d * DAY)["approved"])   # 10 November, 10 December, 10 January
        self.pay(500, "Kiosk"); r = self.s.regular("ann", self.c, T0)
        self.assertEqual(r, [{"shop": "Films", "period": "month", "next": "2027-02-10", "amount": 1200, "currency": "RWF", "rose": True, "stopped": False, "estimate": True}])
        self.s.stop_shop("ann", self.c, " films", T0); self.assertEqual(self.pay(1200)["reason"], "stopped by the cardholder"); self.assertTrue(self.pay(500, "Kiosk")["approved"])
        self.assertEqual([(x["stopped"], x["next"]) for x in self.s.regular("ann", self.c, T0)], [(True, None)])
        self.s.allow_shop("ann", self.c, "FILMS", T0); self.assertTrue(self.pay(1200)["approved"])

    def test_a_trip_waits_for_the_issuer(self):
        s = self.s; i = s.tell_trip("ann", self.c, ["KE", "UG"], "2027-01-20", "2027-01-31", T0); self.assertEqual(s.trips_of("ann", self.c, T0)[0]["state"], "sent")
        self.assertEqual([s.trip_answer(i, True, T0), s.trip_answer(i, False, T0)], ["confirmed", "confirmed"]); self.assertEqual(s.trips_of("ann", self.c, T0 + 22 * DAY), [])
        for c, a, b, why in (([], "2027-01-20", "2027-01-21", "countries"), (["KE", "KE"], "2027-01-20", "2027-01-21", "countries"), (["ZZ"], "2027-01-20", "2027-01-21", "countries"), (["KE"], "2027-01-20", "2027-01-19", "days"),
                             (["KE"], "2027-01-01", "2027-01-09", "days"), (["KE"], "2027-02-30", "2027-03-01", "days"), (["KE"], "2027-01-20", "2027-04-20", "long"), (["KE"], "2027-07-10", "2027-07-11", "days")):
            with self.assertRaisesRegex(ValueError, why): s.tell_trip("ann", self.c, c, a, b, T0)
        s.tell_trip("ann", self.c, ["KE"], "2027-01-20", "2027-04-19", T0)                    # 12 + 28 + 31 + 19 = 90 days
        s.end_trip("ann", i, T0); self.assertEqual(len(s.trips_of("ann", self.c, T0)), 1)

    def test_a_dispute_is_followed_and_never_promised(self):
        s = self.s; txn = self.pay(1000)["txn"]; old = self.pay(1000, t=T0 - 90 * DAY)["txn"]; case = s.dispute("ann", "d1", self.c, txn, "not_received", "It never came", T0)
        self.assertEqual(s.dispute("ann", "d2", self.c, txn, "twice", now=T0), case); self.assertEqual(s.cases_of("ann", self.c)[0]["state"], "sent")
        self.assertEqual([s.dispute_answer(case, "accepted"), s.dispute_answer(case, "confirmed", "no_refund"), s.dispute_answer(case, "confirmed", "refund")], ["accepted", "confirmed", "confirmed"])
        self.assertEqual(s.cases_of("ann", self.c), [{"id": case, "txn": txn, "reason": "not_received", "state": "confirmed", "outcome": "no_refund"}])
        with self.assertRaises(PermissionError): s.dispute("ann", "d3", self.c, old, "twice", now=T0 + 31 * DAY)               # 121 days
        s.dispute("ann", "d4", self.c, old, "twice", now=T0 + 30 * DAY)                                                      # 120 days
        with self.assertRaises(KeyError): s.dispute("ann", "d5", self.c, "none", "twice", now=T0)
        log = json.dumps([e["payload"] for e in self.p.c.store.since("m1", 0) if e["type"] == "CardSideChanged"]); [self.assertNotIn(x, log) for x in ("ann", "It never", "Films", "KE")]


class Copies(unittest.TestCase):
    def test_the_device_copies_are_current(self):
        import subprocess, sys
        r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools", "card_side_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
