"""LynkCheck's check codes (CHECK UPDATE, blueprint 117; core/checkcodes.py, services/check_codes.py)."""
import json
import os
import unittest
import uuid

from core import checkcodes as C
from core import checks as CK

T0, D = 1_800_000_000, 86400


class Shop(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.c = self.p.check_codes; self.m = self.shop("mamas.kitchen", "Mama's Kitchen")

    def shop(self, handle, name):
        m = str(uuid.uuid4()); self.p.business.create(m, name, "shop", "XX", "USD", now=T0); self.p.business.db.execute("update biz set username=? where lynkoid=?", (handle, m)); return m

    def of(self, type_, m=None): return [e["payload"] for e in self.p.c.store.since(m or self.m) if e["type"] == type_]


class Codes(Shop):
    def test_a_typed_code_has_one_form(self):
        self.assertEqual(C.tidy(" ab23 cd45-EF67 "), "AB23-CD45-EF67"); self.assertEqual(C.tidy("ab23cd45ef67"), "AB23-CD45-EF67")
        for bad in ("", None, "AB23-CD45", "AB2O-CD45-EF67", "AB23-CD45-EF678"): self.assertIsNone(C.tidy(bad), bad)

    def test_a_receipt_says_who_when_and_how_much(self):
        x = self.c.issue(self.m, "receipt", {"number": "R-104", "total": 1250, "currency": "USD"}, now=T0)
        for how in (x["code"], x["code"].lower().replace("-", " "), x["token"], x["page"]):
            r = self.c.check(how, now=T0 + 5); self.assertEqual((r["result"], r["native"], r["by"], r["name"], r["at"], r["facts"]["total"]), ("passed", "real", "mamas.kitchen", "Mama's Kitchen", T0, 1250), how)
        r = self.c.check(x["code"], seen={"facts": {"total": 1950}}, now=T0); self.assertEqual((r["result"], r["native"], r["differs"]), ("not_passed", "altered", ["total"]))
        self.assertEqual(self.c.seen(self.m, x["code"]), 5)

    def test_one_changed_letter_is_not_real_and_an_unknown_code_is_not_found(self):
        tok = self.c.issue(self.m, "receipt", {"total": 100}, now=T0)["token"]; body, sig = tok.split(".")
        for bad in (body[:-2] + ("AA" if body[-2:] != "AA" else "BB") + "." + sig, body + "." + ("A" if sig[0] != "A" else "B") + sig[1:], body + "." + sig + "=", body, "x.y", "..", "a.b.c.d"):
            self.assertEqual(self.c.check(bad, now=T0)["native"], "not_real", bad)
        forged = C.token(C.new_key(), {"v": 1, "code": "AB23-CD45-EF67", "what": "receipt", "by": "mamas.kitchen", "name": "Mama's Kitchen", "at": T0, "facts": {"total": 1}})
        self.assertEqual(self.c.check(forged, now=T0)["native"], "not_real"); self.assertEqual(self.c.check("AB23-CD45-EF67", now=T0)["native"], "not_found")

    def test_a_name_is_never_in_the_code_only_whether_it_matches(self):
        x = self.c.issue(self.m, "certificate", {"title": "Food safety"}, holder="Amina  Uwase", now=T0); raw = C.unb64(x["token"].split(".")[0]).decode(); self.assertNotIn("Amina", raw)
        self.assertTrue(self.c.check(x["code"], now=T0)["asks_name"]); self.assertEqual(self.c.check(x["code"], {"name": "amina uwase"}, now=T0)["result"], "passed")
        self.assertEqual(self.c.check(x["code"], {"name": "Grace Uwase"}, now=T0)["differs"], ["name"]); y = self.c.issue(self.m, "certificate", holder="Amina Uwase", now=T0)
        self.assertNotEqual(*(json.loads(C.unb64(z["token"].split(".")[0]))["holder"] for z in (x, y)))                      # two papers of one person cannot be joined
        self.assertNotIn("Amina", json.dumps([e["payload"] for e in self.p.c.store.since(self.m)]))

    def test_replaced_and_cancelled_say_why_and_where_the_new_one_is(self):
        x = self.c.issue(self.m, "certificate", {"title": "A"}, holder="Ana", now=T0)
        with self.assertRaises(PermissionError): self.c.cancel(self.m, "cashier", x["code"], "wrong", T0)
        with self.assertRaises(ValueError): self.c.replace(self.m, "owner", x["code"], "corrected", {"title": "B"}, now=T0)              # the name must be written again
        n = len(self.c.codes); y = self.c.replace(self.m, "owner", x["code"], "corrected", {"title": "B"}, holder="Ana", now=T0 + 9); self.assertEqual(len(self.c.codes), n + 1)
        r = self.c.check(x["code"], now=T0 + 10); self.assertEqual((r["native"], r["result"], r["reason"], r["to"]), ("replaced", "not_passed", "corrected", y["page"]))
        with self.assertRaises(ValueError): self.c.cancel(self.m, "owner", x["code"], "wrong", T0)
        self.c.cancel(self.m, "manager", y["code"], "withdrawn", T0 + 11); self.assertEqual(self.c.check(y["code"], now=T0 + 12)["native"], "cancelled")
        with self.assertRaises(ValueError): self.c.cancel(self.shop("other", "Other"), "owner", x["code"], "wrong", T0)                 # never another business's paper

    def test_a_till_signs_with_no_internet_for_its_own_business_and_time_only(self):
        self.c.issue(self.m, "receipt", {"total": 1}, now=T0); till = C.new_key(); paper = self.c.device_paper(self.m, C.public(till), T0)
        pay = lambda at, by="mamas.kitchen", code="AB23-CD45-EF67": C.token(till, {"v": 1, "code": code, "what": "receipt", "by": by, "name": "Mama's Kitchen", "at": at, "facts": {"total": 700}}, paper)
        self.assertIsNotNone(C.read(pay(T0 + D), self.c.public_keys())); self.assertIsNone(C.read(pay(T0 + 30 * D), self.c.public_keys())); self.assertIsNone(C.read(pay(T0 + D, "other"), self.c.public_keys()))
        self.assertEqual(self.c.take_offline(self.m, pay(T0 + D), T0 + 2 * D), "AB23-CD45-EF67"); self.c.take_offline(self.m, pay(T0 + D), T0 + 2 * D); self.assertEqual(len(self.of("CheckCodeIssued")), 2)
        self.assertEqual(self.c.check("AB23-CD45-EF67", now=T0 + 2 * D)["facts"]["total"], 700)

    def test_a_ticket_is_for_its_gate_and_day_and_used_once(self):
        x = self.c.issue(self.m, "ticket", {"seat": "A1"}, place="gate-1", day="2027-01-15", now=T0); u = lambda where="gate-1", day="2027-01-15", dev="d1", at=T0: self.c.use(self.m, x["code"], where, dev, at, T0, day)
        self.assertEqual((u("gate-2")["native"], u(day="2027-01-16")["native"]), ("wrong_place", "wrong_day")); self.assertEqual((u()["native"], u()["native"]), ("first_use", "first_use"))    # sent twice is one scan
        r = u(dev="d2", at=T0 + 60); self.assertEqual((r["native"], r["used"]), ("used", {"at": T0, "where": "gate-1"})); self.assertEqual(self.c.use(self.shop("o", "O"), x["code"], "gate-1", "d", T0, T0)["native"], "not_found")

    def test_a_new_key_is_known_before_it_signs_and_old_papers_stay_checkable(self):
        a = self.c.issue(self.m, "receipt", {"total": 1}, now=T0); heard = self.c.public_keys(T0 + 341 * D); self.assertEqual(len(heard), 2)            # the next key, 59 days ahead
        b = self.c.issue(self.m, "receipt", {"total": 2}, now=T0 + 402 * D); self.assertIsNotNone(C.read(b["token"], heard)); self.assertIsNone(C.read(b["token"], heard[:1])); self.assertTrue(C.unknown_key(b["token"], heard[:1]))
        self.assertEqual(self.c.check(a["token"], now=T0 + 2000 * D)["native"], "real")

    def test_codes_of_the_plan(self):
        for i in range(100): self.c.seal_file(self.m, b"%d" % i, now=T0)
        with self.assertRaises(PermissionError): self.c.seal_file(self.m, b"one more", now=T0)
        self.c.issue(self.m, "receipt", {"total": 1}, now=T0); self.assertEqual(self.c.used_of_plan(self.m, T0), (100, 100))             # a receipt is never counted
        self.c.seal_file(self.m, b"next month", now=T0 + 32 * D)
        with self.assertRaises(PermissionError): self.c.batch(self.m, "Tea", "B1", 101, now=T0 + 32 * D)
        self.assertEqual(self.c.batches, {})

    def test_a_sealed_file_is_compared_and_never_kept(self):
        x = self.c.seal_file(self.m, b"the plan", "Plan", now=T0); self.assertEqual(self.c.check(x["code"], {"file": C.file_digest(b"the plan")}, now=T0)["result"], "passed")
        self.assertEqual(self.c.check(x["code"], {"file": C.file_digest(b"the plan!")}, now=T0)["differs"], ["file"])

    def test_a_label_scanned_too_often_waits_for_a_person_and_buyers_still_read_it(self):
        b = self.c.batch(self.m, "Tea", "B1", 50, until=T0 + 90 * D, now=T0); x = self.c.item(b, 7)
        for i in range(30): self.assertEqual(self.c.check(x["token"], device=f"d{i % 5}", now=T0)["result"], "passed")
        r = self.c.check(x["code"], device="d1", now=T0); self.assertEqual((r["result"], r["person_decides"], r["facts"]["serial"]), ("please_check", True, 7))
        for _ in range(40): self.c.check(self.c.item(b, 8)["code"], device="one phone", now=T0)                                         # one curious buyer is no sign
        self.assertEqual([(q["code"], q["sign"]) for q in self.c.please_check(self.m)], [(x["code"], "scanned_too_often")]); self.assertEqual(len(self.of("CheckFlagRaised")), 1)
        self.assertEqual(self.p.checks.counts(self.m, T0), {"lynkcheck": 1}); self.assertEqual(self.c.check(self.c.item(b, 9)["code"], now=T0 + 90 * D)["native"], "expired")
        self.assertEqual(len({self.c.item(b, n)["code"] for n in range(1, 51)}), 50)

    def test_no_event_carries_a_code_or_a_figure(self):
        x = self.c.issue(self.m, "receipt", {"total": 987654321}, now=T0); self.c.cancel(self.m, "owner", x["code"], "wrong", T0); log = json.dumps([e["payload"] for e in self.p.c.store.since(self.m)])
        self.assertNotIn(x["code"], log); self.assertNotIn("987654321", log)

    def test_every_answer_is_in_the_register(self):
        for k in ("document.code", "ticket.used_once", "thing.label"): self.assertTrue(CK.kind(k)["native"])
        with self.assertRaises(ValueError): self.c.issue(self.m, "receipt", {"customer": "Ana"}, now=T0)                                  # a fact nobody registered is refused


if __name__ == "__main__": unittest.main()
