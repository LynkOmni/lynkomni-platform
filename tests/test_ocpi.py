"""Drivers of other charging networks in the open standard OCPI 2.2.1 (core/ocpi.py; STATION UPDATE 88.5). Made-up networks, worked by hand."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import ocpi as I, station as S

T = 1_798_531_200                                          # 29 December 2026, 08:00 UTC
TOKEN = {"country_code": "DE", "party_id": "TNM", "uid": "012345678", "type": "RFID", "contract_id": "DE8ACC12E46L89"}
PLACE = {"id": "S1", "name": "Station \"One\"", "address": "Dock Road 1", "city": "Gent", "country": "BEL", "coordinates": {"latitude": "51.047599", "longitude": "3.729944"}, "evse_uid": "E1", "evse_id": "BE*LYN*E1", "connector_id": "1", "connector_standard": "IEC_62196_T2", "connector_format": "SOCKET", "connector_power_type": "AC_3_PHASE"}


def charge(**more):
    bill = S.charge_bill([[T, 0], [T + 3600, 11_342]], dict(bands=[dict(from_min=0, to_min=0, kwh=40_000)], minute=0, start=50, idle_minute=30_000, idle_free_s=600), 0, T + 5400)
    return {"id": "ch-1", "party": ("BE", "LYN"), "currency": "EUR", "tax_bp": 2100, "token": TOKEN, "ref": "R1", "place": PLACE, "start": T, "charged_until": T + 3600, "end": T + 5400, "bill": bill, **more}


class Ocpi(unittest.TestCase):
    def test_the_record_holds_the_bills_own_figures(self):
        # 11.342 kWh at 0.40 = 4.5368 = 4.54; start 0.50; stayed 30 minutes, 10 free: 20 x 0.30 = 6.00; together 11.04; without 21 %: 9.1240 = 9.12
        text = I.write(I.record(charge(), 2)); d = json.loads(text, parse_float=str)
        self.assertEqual((d["total_cost"], d["total_energy"], d["total_energy_cost"]["incl_vat"], d["total_fixed_cost"]["incl_vat"], d["total_parking_cost"]["incl_vat"]), ({"excl_vat": "9.12", "incl_vat": "11.04"}, "11.342", "4.54", "0.50", 6))
        self.assertEqual((d["total_time"], d["total_parking_time"]), ("1.5000", "0.5000")); self.assertEqual([p["dimensions"][0]["type"] for p in d["charging_periods"]], ["ENERGY", "PARKING_TIME"]); self.assertEqual(d["cdr_location"]["name"], 'Station "One"')
        self.assertEqual(I.write(I.record(charge(), 2)), text, "sent again it is the same record"); self.assertNotIn("\ue000", text)

    def test_money_without_cents_and_a_bill_that_does_not_add_up(self):
        self.assertIn('"incl_vat":1104', I.write(I.record(charge(currency="RWF"), 0)))
        b = dict(charge()["bill"], total=1); self.assertRaises(ValueError, I.record, charge(bill=b), 2); self.assertRaises(ValueError, I.record, charge(end=T + 10), 2); self.assertRaises(ValueError, I.record, charge(token={**TOKEN, "uid": ""}), 2)
        self.assertEqual(I.missing(charge(place={**PLACE, "city": ""})), ["place_city"]); self.assertRaises(ValueError, I.write, {"a": 1.5}); self.assertRaises(ValueError, I.write, {"a": "x\ue0001\ue000"})

    def test_only_the_drivers_own_network_says_yes(self):
        ask = lambda d, status=200, code=1000: I.may_charge(status, json.dumps({"status_code": code, "data": d}), "S1", "E1")
        yes = {"allowed": "ALLOWED", "token": TOKEN, "authorization_reference": "R1"}; self.assertEqual(ask(yes), {"ok": True, "why": "allowed", "ref": "R1", "token": TOKEN})
        self.assertTrue(ask({**yes, "location": {"location_id": "S1", "evse_uids": ["E1"]}})["ok"]); self.assertEqual(ask({**yes, "location": {"location_id": "S1", "evse_uids": ["E2"]}})["why"], "not_here"); self.assertEqual(ask({**yes, "location": {"location_id": "S2"}})["why"], "not_here")
        self.assertEqual(ask({"allowed": "NO_CREDIT", "token": TOKEN})["why"], "no_credit")
        for r in (ask(yes, 500), ask(yes, 200, 2004), ask(None), ask({"allowed": "MAYBE"}), I.may_charge(200, "<html>", "S1", "E1"), I.may_charge(200, "[]", "S1", "E1")): self.assertEqual((r["ok"], r["why"]), (False, "no_answer"))

    def test_the_headers(self):
        h = I.headers("example-token", "r1", "c1", ("BE", "LYN"), ("DE", "TNM")); self.assertEqual(h["Authorization"], "Token ZXhhbXBsZS10b2tlbg=="); self.assertEqual((h["OCPI-from-party-id"], h["OCPI-to-country-code"]), ("LYN", "DE")); self.assertNotIn("OCPI-to-party-id", I.headers("x", "r", "c", ("BE", "LYN")))


if __name__ == "__main__":
    unittest.main()
