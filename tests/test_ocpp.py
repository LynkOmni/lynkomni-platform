"""Chargers in the open standard, OCPP 1.6 and 2.0.1 (core/ocpp.py; STATION UPDATE 88.5). Made-up chargers; every figure worked by hand."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import ocpp as O

T = 1_798_531_200                                          # 29 December 2026, 08:00 UTC


class Ocpp(unittest.TestCase):
    def call(self, c, action, p, now=T, mid="m1"):
        back, facts = c.hear(json.dumps([2, mid, action, p]), now); back = json.loads(back)
        return (back[2] if back[0] == 3 else back), facts

    def test_energy_is_whole_watt_hours_and_never_rounded_up(self):
        for v, u, ten, want in (("1234", "Wh", 0, 1234), ("1.2349", "kWh", 0, 1234), ("12.9", "Wh", 0, 12), ("7", "kWh", 0, 7000), ("5", "Wh", 3, 5000), ("1234", "Wh", -1, 123), ("1.5E3", "Wh", 0, 1500), ("-3", "Wh", 0, None), ("NaN", "Wh", 0, None), ("3", "A", 0, None), ("", "Wh", 0, None)):
            self.assertEqual(O.watt_hours(v, u, ten), want, (v, u, ten))

    def test_a_whole_charge_in_1_6(self):
        c = O.ChargePoint("ocpp1.6", lambda tag, t: "Accepted" if tag == "CARD-1" else "Invalid")
        self.assertEqual(self.call(c, "BootNotification", {"chargePointVendor": "Sample", "chargePointModel": "One"})[0], {"currentTime": "2026-12-29T08:00:00Z", "interval": 300, "status": "Accepted"})
        self.assertEqual(self.call(c, "StatusNotification", {"connectorId": 1, "errorCode": "NoError", "status": "Preparing"})[1], [{"kind": "state", "t": T, "point": 1, "state": "plugged_in", "fault": None}])
        r, f = self.call(c, "StartTransaction", {"connectorId": 1, "idTag": "CARD-1", "meterStart": 5000, "timestamp": O.said(T)}); self.assertEqual(r, {"transactionId": 1, "idTagInfo": {"status": "Accepted"}}); self.assertEqual((f[0]["kind"], f[0]["wh"]), ("start", 5000))
        self.assertEqual(self.call(c, "StartTransaction", {"connectorId": 1, "idTag": "CARD-1", "meterStart": 5000, "timestamp": O.said(T)}), (r, []))                      # said again: the same charge
        mv = {"connectorId": 1, "transactionId": 1, "meterValue": [{"timestamp": O.said(T + 900), "sampledValue": [{"value": "7.25", "unit": "kWh", "measurand": O.ENERGY}, {"value": "11000", "measurand": "Power.Active.Import", "unit": "W"}]}, {"timestamp": O.said(T + 1800), "sampledValue": [{"value": "9500"}]}]}
        self.assertEqual([(x["t"] - T, x["wh"]) for x in self.call(c, "MeterValues", mv)[1]], [(900, 7250), (1800, 9500)]); self.assertEqual(self.call(c, "MeterValues", mv)[1], [])
        end = {"transactionId": 1, "meterStop": 12_000, "timestamp": O.said(T + 3600), "reason": "EVDisconnected"}; r, f = self.call(c, "StopTransaction", end); self.assertEqual((r, [(x["kind"], x["wh"], x["why"]) for x in f]), ({}, [("end", 12_000, "EVDisconnected")])); self.assertEqual(self.call(c, "StopTransaction", end)[1], [])
        self.assertEqual(self.call(c, "StopTransaction", {**end, "transactionId": 99})[1][0]["kind"], "unknown_end")                                                         # kept for a person, never thrown away

    def test_what_happened_offline_counts_even_with_an_unknown_card(self):
        c = O.ChargePoint("ocpp1.6", lambda tag, t: "Invalid"); r, f = self.call(c, "StartTransaction", {"connectorId": 2, "idTag": "X", "meterStart": 0, "timestamp": O.said(T - 90_000)}, T)
        self.assertEqual(r["idTagInfo"]["status"], "Invalid"); self.assertEqual((f[0]["t"], f[0]["card_ok"]), (T - 90_000, False))

    def test_a_whole_charge_in_2_0_1(self):
        c = O.ChargePoint("ocpp2.0.1", lambda tag, t: "Accepted")
        ev = lambda kind, seq, t, wh=None, **m: {"eventType": kind, "timestamp": O.said(t), "triggerReason": "Trigger", "seqNo": seq, "transactionInfo": {"transactionId": "tx-9", **m.pop("info", {})}, **({"meterValue": [{"timestamp": O.said(t), "sampledValue": [{"value": wh}]}]} if wh is not None else {}), **m}
        r, f = self.call(c, "TransactionEvent", ev("Started", 0, T, 1000.9, evse={"id": 1}, idToken={"idToken": "A", "type": "ISO14443"})); self.assertEqual(r, {"idTokenInfo": {"status": "Accepted"}}); self.assertEqual([(x["kind"], x["wh"]) for x in f], [("start", 1000)])
        self.assertEqual([x["wh"] for x in self.call(c, "TransactionEvent", ev("Updated", 1, T + 900, 3500))[1]], [3500]); self.assertEqual(self.call(c, "TransactionEvent", ev("Updated", 1, T + 900, 3500))[1], [])
        again = O.ChargePoint("ocpp2.0.1", lambda tag, t: "Accepted").back(json.loads(json.dumps(c.keep())))                                                                 # the station keeper started again
        f = self.call(again, "TransactionEvent", ev("Ended", 2, T + 1800, 6000, info={"stoppedReason": "Remote"}))[1]; self.assertEqual([(x["kind"], x["wh"]) for x in f], [("meter", 6000), ("end", 6000)]); self.assertEqual(self.call(again, "TransactionEvent", ev("Updated", 1, T + 900, 3500))[1], [])

    def test_what_cannot_be_understood_is_refused_and_changes_nothing(self):
        c = O.ChargePoint("ocpp1.6"); self.assertEqual(self.call(c, "Nonsense", {})[0][2], "NotImplemented"); self.assertEqual(self.call(c, "readings", {})[0][2], "NotImplemented"); self.assertEqual(self.call(c, "StartTransaction", {"connectorId": 1})[0][2], "FormationViolation")
        self.assertEqual(self.call(O.ChargePoint("ocpp2.0.1"), "TransactionEvent", {})[0][2], "FormatViolation")
        for bad in ("", "{", "[]", "[2]", "5", "[2,7,\"x\",{}]", "[" * 5000, "x" * 200_001): self.assertEqual(c.hear(bad, T), (None, []))
        self.assertEqual(c.tx, {})
        self.assertEqual(self.call(c, "StartTransaction", {"connectorId": 1, "idTag": "A", "meterStart": 5.5, "timestamp": O.said(T)})[0][2], "FormationViolation")

    def test_one_question_at_a_time_the_newest_share_and_the_stop_first(self):
        c = O.ChargePoint("ocpp1.6"); self.call(c, "StartTransaction", {"connectorId": 1, "idTag": "A", "meterStart": 0, "timestamp": O.said(T)})
        c.ask("power", point=1, charge="1", watts=7400); c.ask("power", point=1, charge="1", watts=3000); m = json.loads(c.next(T)); self.assertEqual(m[2], "SetChargingProfile"); self.assertEqual(m[3]["csChargingProfiles"]["chargingSchedule"]["chargingSchedulePeriod"][0]["limit"], 3000)
        c.ask("power", point=1, charge="1", watts=5000); self.assertIsNone(c.next(T + 5)); self.assertEqual(c.hear(json.dumps([3, "other", {}]), T)[1], []); c.stop_all(); f = c.hear(json.dumps([3, m[1], {"status": "Accepted"}]), T + 6)[1]; self.assertEqual((f[0]["to"], f[0]["done"]), ("power", True))
        m = json.loads(c.next(T + 6)); self.assertEqual((m[2], m[3]), ("RemoteStopTransaction", {"transactionId": 1})); self.assertIsNone(c.next(T + 7)); c.ask("start", point=2, card="A", no=1); self.assertIsNotNone(c.next(T + 36))                          # no answer in 30 seconds: on to the next
        with self.assertRaises(ValueError): c.ask("power", point=1, charge="1", watts=1.5)


if __name__ == "__main__":
    unittest.main()
