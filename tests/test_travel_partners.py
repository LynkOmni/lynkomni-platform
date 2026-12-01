"""Travel booking partners (owner 2026-12-01, master blueprint 64.12): LynkOmni never holds the fare, an order is confirmed only by
the supplier, paid but not delivered is refund_due, and every travel service stays off until its supplier is signed."""
import json, os, unittest

import providers
from core import regions
from services import travel_partners as T

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRAVEL = [s for s in regions.SERVICES if s.startswith("travel_")]


class TravelPartners(unittest.TestCase):
    def test_option_a_with_b_as_backup_and_never_lynkomni(self):
        self.assertEqual(T.money_route({"supplier_takes_card": True}, False), "supplier")
        self.assertEqual(T.money_route({"supplier_takes_card": False}, True), "partner")
        self.assertIsNone(T.money_route({"supplier_takes_card": False}, False), "not sold when nobody licensed can take the money")
        self.assertNotIn("lynkomni", T.ROUTES)
        sup = T.SandboxTravelSupplier("flights")
        hold = sup.hold("sample-flights-1")["hold_id"]
        self.assertFalse(sup.order(hold, "lynkomni", ["vault:p1"], "pay-1")["ok"])

    def test_floor_fraud_and_whole_numbers(self):
        offer = {"supplier_takes_card": True}
        self.assertEqual(T.may_confirm(offer, False, 30000, 27000, 1000, 1500, "approved"), (True, "supplier"))
        self.assertEqual(T.may_confirm(offer, False, 30000, 28000, 1000, 1500, "approved"), (False, "below_floor"))
        self.assertEqual(T.may_confirm(offer, False, 30000, 27000, 1000, 1500, "pending"), (False, "fraud_check"))
        self.assertEqual(T.may_confirm(offer, False, 300.0, 270, 10, 15, "approved"), (False, "amounts_must_be_whole"))
        self.assertEqual(T.may_confirm({}, False, 30000, 27000, 1000, 1500, "approved"), (False, "no_money_route"))

    def test_confirmed_only_by_the_supplier_and_refund_due_when_paid_but_not_delivered(self):
        paid = {"payment": "confirmed", "paid_at": 0}
        self.assertEqual(T.order_state({"payment": None}, 10), "sent")
        self.assertEqual(T.order_state({"payment": "failed"}, 10), "failed")
        self.assertEqual(T.order_state(paid, 10), "accepted")
        self.assertEqual(T.order_state({**paid, "supplier_ref": "ABC123"}, 10), "confirmed")
        self.assertEqual(T.order_state({**paid, "supplier": "failed"}, 10), "refund_due")
        self.assertEqual(T.order_state(paid, T.TICKETING_WAIT_S + 1), "refund_due")
        self.assertEqual(T.order_state({"supplier_ref": "ABC123"}, 10), "sent", "a ticket without a confirmed payment is not confirmed")

    def test_sandboxes_never_claim_success_and_take_only_vault_references(self):
        sup = T.SandboxTravelSupplier("stays")
        self.assertFalse(sup.search({})["ok"], "the currency comes from the search, never from the code")
        offers = sup.search({"currency": "XYZ"})["offers"]
        self.assertTrue(all(o["sample"] and isinstance(o["total_minor"], int) and o["currency"] == "XYZ" for o in offers))
        hold = sup.hold(offers[0]["offer_id"])["hold_id"]
        self.assertFalse(sup.order(hold, "supplier", ["Jane Doe"], "pay-1")["ok"])
        r = sup.order(hold, "supplier", ["vault:p1"], "pay-1")
        self.assertEqual(r["state"], "sent")
        self.assertNotIn("supplier_ref", r)
        self.assertEqual(T.SandboxFraudPartner().check("o1", 100, "XYZ", ["vault:p1"])["decision"], "pending")
        self.assertEqual(T.SandboxTravelMoneyPartner().collect("o1", 100, "XYZ", "pay-1")["state"], "sent")
        self.assertFalse(T.SandboxTravelMoneyPartner().collect("o1", 1.5, "XYZ", "pay-1")["ok"])
        self.assertEqual(T.SandboxCoverPartner().bind("q1", ["vault:p1"])["state"], "sent")

    def test_off_everywhere_until_signed_and_in_the_ledger(self):
        self.assertEqual(sorted(TRAVEL), sorted(list(T.SERVICE.values()) + ["travel_cover", "travel_partner_pay"]))
        for s in TRAVEL:
            self.assertFalse(regions.DEFAULT_FLAGS[s], s)
            self.assertTrue(providers.needs(s, "RW"), s)
            self.assertEqual(providers.availability(s, "RW")["message"], "Coming to your country soon.")
        led = json.load(open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8"))
        later = {x["id"] for x in led["later"]}
        self.assertLessEqual({"travel_country_rules", "travel_phase_gates", "travel_ticketing_wait"}, later)
        acts = {a["id"] for a in led["user_actions"]}
        self.assertLessEqual({"travel-supplier-accounts", "travel-money-partner", "travel-lawyer-review", "travel-iata"}, acts)
        for i in led["items"]:
            if i["id"].startswith("travel_"):
                self.assertNotEqual(i["who_pays"], "lynkomni_own", i["id"])
        src = open(os.path.join(ROOT, "services", "travel_partners.py"), encoding="utf-8").read()
        for name in ("Duffel", "Viator", "Trainline", "Airalo", "Cover Genius"):
            self.assertNotIn(name, src, "partner names live only in the ledger")


if __name__ == "__main__":
    unittest.main()
