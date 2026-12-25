"""Who may deliver for shops (services/deliverers.py; blueprint 104.8 and 117; section 7B)."""
import json
import os
import unittest

from contract.tools.validate_contract import uuid7
from merchant.delivery import SandboxDeliveryPartner
from services.deliverers import DAY, REG, Deliverers, verify_in_sandbox
from services.platform import Platform

T = 1_800_000_000


class WhoMayDeliver(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform()
        self.d = self.p.deliverers = Deliverers(self.p, now=lambda: T, countries={"RW": {"individuals": True, "record_check": True}})

    def full(self, did, kind="company", now=T, but=()):
        for c in self.d.needs(self.d.rows.get(did)):
            if c in but:
                continue
            how = REG["checks"][c]["how"]
            if how == "partner":
                self.d.partner_answer(did, c, self.d.ask(did, c, "vault:x", now=now), "yes", now=now)
            elif how == "paper":
                self.d.paper(did, c, "vault:p", now + 90 * DAY, "ann", "verifier", True, now=now)
            else:
                self.d.own(did, c, now=now)

    def two(self, did, now=T):
        self.d.approve(did, "ann", "verifier", now=now)
        return self.d.approve(did, "ben", "verifier_lead", now=now)

    def test_a_country_nobody_confirmed_takes_companies_only_and_checks_no_record(self):
        self.assertEqual(self.d.offer("KE"), {"company": True, "rider": False, "record_check": False, "confirmed": False})
        with self.assertRaisesRegex(LookupError, "Coming to your country soon."):
            self.d.sign_up("rider", "KE", "vault:a", True)
        with self.assertRaises(PermissionError):
            self.d.sign_up("company", "KE", "vault:a", False)
        c = self.d.sign_up("company", "KE", "vault:a", True)
        r = self.d.sign_up("company_rider", "RW", "vault:b", True, company=c)
        self.assertEqual(self.d.rows.get(r)["country"], "KE", "a company's rider is where the company is")
        self.assertNotIn("record", self.d.needs(self.d.rows.get(r)))
        self.assertIn("record", self.d.needs(self.d.rows.get(self.d.sign_up("rider", "RW", "vault:c", True))))
        self.assertEqual(Deliverers(self.p).offer("RW")["rider"], False, "the real register confirms no country yet")

    def test_every_check_and_two_different_people_come_first(self):
        c = self.d.sign_up("company", "RW", "vault:a", True)
        self.full(c, but=("insurance",))
        with self.assertRaises(ValueError):
            self.d.approve(c, "ann", "verifier")
        self.d.paper(c, "insurance", "vault:i", T - 1, "ann", "verifier", True)
        self.assertEqual((self.d.check(c, "insurance"), self.d.state(c)["result"]), ("no", "please_check"), "a paper that ended is no paper")
        self.d.paper(c, "insurance", "vault:i", T + 90 * DAY, "ann", "verifier", True)
        with self.assertRaises(PermissionError):
            self.d.approve(c, "ann", "support")
        self.assertEqual(self.d.approve(c, "ann", "verifier"), "waiting")
        self.assertFalse(self.d.may_deliver(c))
        with self.assertRaises(PermissionError):
            self.d.approve(c, "ann", "verifier")
        self.assertEqual(self.d.approve(c, "ben", "verifier"), "verified")
        self.assertTrue(self.d.may_deliver(c) and self.d.state(c)["mark"])

    def test_only_the_partners_own_answer_counts_and_a_doubt_is_no_accusation(self):
        c = self.d.sign_up("company", "RW", "vault:a", True)
        ref = self.d.ask(c, "owners", "vault:o")
        self.assertEqual(self.d.ask(c, "owners", "vault:o"), ref, "asked twice, sent once")
        self.d.partner_answer(c, "owners", "another", "yes")
        self.assertEqual(self.d.check(c, "owners"), "sent")
        self.d.partner_answer(c, "owners", ref, "not_sure")
        self.d.partner_answer(c, "owners", ref, "yes")
        s = self.d.state(c)
        self.assertEqual((self.d.check(c, "owners"), s["result"], s["acts_alone"]), ("not_sure", "please_check", False))
        with self.assertRaises(ValueError):
            self.d.own(c, "owners")

    def test_an_ended_paper_stops_new_orders_and_a_new_one_needs_two_people_again(self):
        c = self.d.sign_up("company", "RW", "vault:a", True)
        self.full(c)
        self.two(c)
        # licence and insurance end after 90 days: warned 30, 14, 7 and 1 day before, two papers each time
        warned = [n for n in range(90) if self.d.ending(T + n * DAY)]
        self.assertEqual((warned, len(self.d.ending(T + 60 * DAY))), ([60, 76, 83, 89], 2))
        self.assertTrue(self.d.may_deliver(c, T + 90 * DAY - 1))
        end = T + 90 * DAY
        self.assertEqual((self.d.may_deliver(c, end), self.d.state(c, end)["state"], self.d.state(c, end)["left"]), (False, "paused", ["licence", "insurance"]))
        for paper in ("licence", "insurance"):
            self.d.paper(c, paper, "vault:n", end + 400 * DAY, "ann", "verifier", True, now=end)
        self.assertFalse(self.d.may_deliver(c, end))
        self.two(c, end)
        self.assertTrue(self.d.may_deliver(c, end))
        self.assertEqual(self.d.check(c, "registration", T + 365 * DAY), "ended", "every check is made again after a year")

    def test_a_person_opens_a_new_check_after_new_owners_or_a_report(self):
        c = self.d.sign_up("company", "RW", "vault:a", True)
        self.full(c)
        self.two(c)
        with self.assertRaises(ValueError):
            self.d.recheck(c, "a feeling", "ann", "verifier")
        self.d.recheck(c, "owners_changed", "ann", "verifier")
        self.assertEqual((self.d.state(c)["state"], self.d.state(c)["left"]), ("paused", ["registration", "owners", "payout_account"]))
        self.d.recheck(c, "serious_report", "ann", "verifier")
        self.assertEqual(len(self.d.state(c)["left"]), 6)
        self.d.remove(c, "ann", "verifier", "Closed by its owners")
        self.assertEqual(self.d.state(c)["state"], "removed")

    def test_a_companys_rider_is_checked_too_before_a_parcel_is_picked_up(self):
        c, other = (verify_in_sandbox(self.d, i, now=T) for i in ("c1", "c2"))
        r = self.d.sign_up("company_rider", "RW", "vault:r", True, company=c)
        self.assertFalse(self.d.may_ride(c, r))
        self.full(r)
        self.two(r)
        self.assertEqual((self.d.may_ride(c, r), self.d.may_ride(other, r), self.d.may_deliver(r)), (True, False, False))
        m, d = "11111111-1111-4111-8111-111111111111", uuid7()
        self.p.business.create(m, "Shop", "shop", "XX", "USD", now=T)
        D = self.p.deliveries
        for x in (c, "nobody"):
            D.add_partner(x, SandboxDeliveryPartner(x))
        ask = lambda who, i: D.handle_request(m, {"event_id": uuid7(), "type": "DeliveryRequested", "payload": {"delivery_id": i, "order_id": uuid7(), "partner_id": who, "own_rider": False, "price": 1500, "currency": "USD"}}, now=T)
        self.assertEqual([q["partner_id"] for q in D.quotes(m, {}, now=T)], [c], "a partner nobody checked is never offered")
        self.assertEqual(ask("nobody", uuid7())["reason"], "partner_declined")
        self.assertEqual([o["verified"] for o in self.d.offers([{"id": c, "verified": False}, {"id": "nobody", "verified": True}, {}], T)], [True, False, False])
        code = ask(c, d)["code"]
        with self.assertRaises(PermissionError):
            D.partner_step(m, d, "picked_up", T)
        with self.assertRaises(PermissionError):
            D.assign_rider(d, "someone", T)
        D.assign_rider(d, r, T)
        D.partner_step(m, d, "picked_up", T)
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(5):
            with self.assertRaisesRegex(PermissionError, "code_wrong"):
                D.partner_step(m, d, "delivered", T, code=wrong)
        with self.assertRaisesRegex(PermissionError, "code_locked"):
            D.partner_step(m, d, "delivered", T, code=code)
        fresh = D.new_code(m, d)
        # its papers may end on the way: the parcel is still delivered
        self.d.recheck(c, "serious_report", "ann", "verifier")
        D.partner_step(m, d, "delivered", T, code=fresh)
        self.assertEqual(D.track(d)["step"], "delivered")

    def test_no_event_carries_who_they_are(self):
        c = self.d.sign_up("company", "RW", "vault:secret-name", True)
        self.full(c)
        self.two(c)
        text = json.dumps([e["payload"] for e in self.p.c.store.since(c)])
        self.assertIn("verified", text)
        self.assertNotIn("vault:", text)


if __name__ == "__main__":
    unittest.main()
