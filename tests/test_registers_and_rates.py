"""The two vehicle registers and the central bank's daily rates (services/emission_registers.py, services/reference_rates.py), on answers written by
hand: no test leaves the machine. Every figure is worked beside it."""
import json, unittest
from core import books
from services import emission_registers as E, reference_rates as R

LINES = {"USD": "1.0850", "JPY": "169.50", "GBP": "0.84320", "CHF": "0.9405", "KES": "140.25", "ZAR": "19.8000", "INR": "91.0", "CNY": "7.8", "BRL": "6.1", "SEK": "11.2"}
def file(day="2026-12-24", lines=None): return ('<?xml version="1.0" encoding="UTF-8"?><gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref"><gesmes:subject>Reference rates</gesmes:subject><Cube><Cube time="%s">%s</Cube></Cube></gesmes:Envelope>' % (day, "".join(f'<Cube currency="{c}" rate="{r}"/>' for c, r in (LINES if lines is None else lines).items()))).encode()
class Wire:
    def __init__(s, status=200, body=b""): s.status, s.body, s.asked = status, body, []
    def __call__(s, *a): s.asked.append(a); return s.status, {}, s.body


class Registers(unittest.TestCase):
    def nl(self, rows, status=200, key=None): w = Wire(status, json.dumps(rows).encode()); return E.DutchRegister(key, w).ask("NL", "ab-12-cd"), w
    def test_the_dutch_register_and_two_fuels(self):
        got, w = self.nl([{"brandstof_omschrijving": "Benzine", "uitlaatemissieniveau": "EURO 6 D"}]); self.assertEqual(got, {"ok": True, "emission": "low", "source": "RDW"}); self.assertIn("kenteken=AB12CD", w.asked[0][1]); self.assertNotIn("X-App-Token", w.asked[0][2])
        self.assertEqual(self.nl([{"brandstof_omschrijving": "Elektriciteit"}])[0]["emission"], "zero"); self.assertEqual(self.nl([{"brandstof_omschrijving": "Elektriciteit"}, {"brandstof_omschrijving": "Diesel", "emissiecode_omschrijving": "4"}])[0]["emission"], "standard", "the dirtier fuel counts")
        self.assertEqual([self.nl(x)[0]["emission"] for x in ([], [{"brandstof_omschrijving": "Diesel"}])], ["unknown", "unknown"]); self.assertEqual(self.nl([], key=lambda: "t")[1].asked[0][2]["X-App-Token"], "t")
    def test_the_british_register(self):
        w = Wire(200, json.dumps({"registrationNumber": "AB12CDE", "fuelType": "DIESEL", "euroStatus": "EURO 5", "make": "ACME", "taxStatus": "Taxed"}).encode()); r = E.BritishRegister(lambda: "k", w, "test")
        self.assertEqual(r.ask("GB", "ab12 cde"), {"ok": True, "emission": "standard", "source": "DVLA"}, "nothing else about the vehicle is kept"); m, u, h, b = w.asked[0]; self.assertEqual((m, u, h["x-api-key"], json.loads(b)), ("POST", "https://uat.driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles", "k", {"registrationNumber": "AB12CDE"}), "the plate is in the body, never in the address")
        w.body = json.dumps({"fuelType": "HYBRID ELECTRIC", "euroStatus": "EURO 6"}).encode(); self.assertEqual(r.ask("GB", "AB12CDE")["emission"], "low"); w.body = json.dumps({"fuelType": "ELECTRICITY"}).encode(); self.assertEqual(r.ask("GB", "AB12CDE")["emission"], "zero")
    def test_no_answer_is_never_a_class_and_never_says_the_plate(self):
        for status, why in ((429, "try_later"), (503, "try_later"), (403, "keys_refused")): self.assertEqual(E.BritishRegister(lambda: "k", Wire(status)).ask("GB", "AB12CDE"), {"ok": False, "reason": why})
        self.assertEqual(E.BritishRegister(lambda: "k", Wire(404, b"{}")).ask("GB", "AB12CDE")["emission"], "unknown"); self.assertEqual(E.BritishRegister(lambda: "k", Wire(200, b"<html>")).ask("GB", "AB12CDE")["reason"], "no_answer")
        def down(*a): raise OSError("AB12CDE could not be asked")
        self.assertEqual(E.BritishRegister(lambda: "k", down).ask("GB", "AB12CDE"), {"ok": False, "reason": "no_answer"}); self.assertEqual([E.DutchRegister().ask(*x)["reason"] for x in (("GB", "AB12CDE"), ("NL", "-"), ("NL", None))], ["another_country", "nothing_asked", "nothing_asked"])


class Rates(unittest.TestCase):
    def test_a_day_s_rate_in_whole_numbers_for_the_smallest_units(self):
        x = R.ReferenceRates(Wire(200, file())); self.assertEqual(x.fetch(), "2026-12-24"); r = x.on("USD", "EUR", "2026-12-24"); self.assertEqual((r["num"], r["den"], r["source"]), (200, 217, "European Central Bank"))             # 1 / 1.085 = 200/217
        y = x.on("EUR", "JPY", "2026-12-24"); self.assertEqual((y["num"], y["den"]), (339, 200))                                    # 169.50 yen for 100 cents: 1.695 a cent
        b = books.revalue([{"id": "i1", "foreign_minor": 100_00, "booked_minor": 90_00, "side": "owed_to_us"}], r["num"], r["den"]); self.assertEqual((b["items"][0]["new_minor"], b["gain"]), (92_17, 2_17))       # 10,000 x 200 / 217 = 9,216.6
        self.assertEqual(x.on("USD", "KES", "2026-12-24")["num"] / x.on("USD", "KES", "2026-12-24")["den"], 140.25 / 1.085)
    def test_a_weekend_takes_friday_and_never_a_later_day(self):
        x = R.ReferenceRates(Wire(200, file("2026-12-24"))); x.fetch(); self.assertEqual(x.on("USD", "EUR", "2026-12-27")["day"], "2026-12-24"); self.assertIsNone(x.on("USD", "EUR", "2026-12-30")); self.assertIsNone(x.on("USD", "EUR", "2026-12-23")); self.assertIsNone(x.on("USD", "RWF", "2026-12-24"), "no rate is said, never guessed")
    def test_a_strange_file_changes_nothing_and_a_kept_day_never_changes(self):
        w = Wire(200, file()); x = R.ReferenceRates(w); x.fetch(); was = x.day("2026-12-24")
        for bad in (b"", b"<a/>", file(lines={"USD": "1.1"}), file(lines={**LINES, "USD": "-1"}), file(lines={**LINES, "USD": "0"}), file(lines={**LINES, "usd": "1"}), file("24-12-2026"), b"<!DOCTYPE x>" + file(), b" " * 200_001):
            w.body = bad; self.assertIsNone(x.fetch(), bad[:60])
        w.body = file(lines={**LINES, "USD": "9"}); x.fetch(); self.assertEqual(x.day("2026-12-24"), was); w.status = 503; self.assertIsNone(x.fetch())

    def test_the_books_take_the_day_s_rate_with_its_source_or_say_there_is_none(self):
        from services.platform import Platform
        p = Platform(); m = "01a00000-0000-7000-8000-0000000000b1"; p.register(m, "FR"); p.billing.set_plan(m, "lynkacc", "max"); it = [{"id": "i1", "foreign_minor": 100_00, "booked_minor": 90_00, "side": "owed_to_us"}]
        with self.assertRaises(ValueError): p.books.revalue_on(m, it, "USD", "EUR", "2026-12-26", "ama")
        p.books.rates._send = Wire(200, file()); p.books.rates.fetch(); r = p.books.revalue_on(m, it, "USD", "EUR", "2026-12-26", "ama"); self.assertEqual((r["gain"], r["rate"]["day"], r["rate"]["source"]), (2_17, "2026-12-24", "European Central Bank")); self.assertTrue(r["journal"])


if __name__ == "__main__": unittest.main()
