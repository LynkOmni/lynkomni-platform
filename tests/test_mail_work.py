"""An email becomes work (services/mail_work.py with mail/src/works.ts): one record for one key, tickets and tasks at once, orders,
invoices and bookings as drafts a person finishes; the line is sealed; no event carries the words, the name or the address."""
import base64, json, os, unittest
from unittest import mock
from concurrent.futures import ThreadPoolExecutor

from services.mail_stops import seal
from services.mail_work import DRAFTS, HOST, KINDS
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY, T, DAY = "k" * 40, 1_800_014_400, 86_400_000


class Work(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW"); self.p.register("m2", "RW")
        self.w = self.p.mail_work; self.w.now = lambda: T; self.w.connect("m1", KEY)
        self.p.crm.ent = lambda m, was=self.p.crm.ent: {**was(m), "cases": m == "m1"}

    def ask(self, q, business="m1", key=KEY, at=None):
        body, at = json.dumps(q), str(at or T)
        return self.w.answer(business, body, at, seal(key, at, body))

    def make(self, kind, key=None, **d):
        draft = {"kind": kind, "name": "Kofi Mensah", "address": "kofi@far.example", "title": "Two pallets", "note": "As we said on the phone.", "day": 20_500 * DAY, "time": 600, "amount": 125_050, "currency": "EUR", **d}
        return self.ask({"ask": "make", "key": key or f"c1/e1/{kind}", "company": "c1", "mailbox": "ama@shop.example", "by": {"name": "Ama", "address": "ama@shop.example"}, "at": T * 1000, "draft": draft})

    def test_the_business_says_what_an_email_can_become(self):
        self.assertEqual(self.ask({"ask": "kinds", "company": "c1"}), {"kinds": list(KINDS), "currency": "RWF"})
        self.w.connect("m2", "z" * 40)
        self.assertNotIn("ticket", self.ask({"ask": "kinds"}, "m2", "z" * 40)["kinds"])

    def test_a_ticket_and_a_task_are_there_at_once(self):
        a, b = self.make("ticket"), self.make("task")
        self.assertRegex(a["number"], r"^LOCASE-"); self.assertRegex(b["number"], r"^LOTSK-")
        self.assertEqual(len(self.p.crm.cases.items()), 1)
        t = self.p.projects.tasks[b["number"]]
        self.assertEqual((t["title"], t["due"]), ("Two pallets", 20_500))
        self.make("task", "c1/e2/task"); self.assertEqual(len(self.p.projects.projects.items()), 1)

    def test_an_order_an_invoice_and_a_booking_wait_as_drafts(self):
        for kind in DRAFTS:
            n = self.make(kind)["number"]; w = self.w.waiting("m1", kind)
            self.assertEqual([(x["number"], x["title"], x["amount_minor"], x["currency"], x["day"], x["time"], x["by"]) for x in w], [(n, "Two pallets", 125_050, "EUR", 20_500, 600, "ama@shop.example")])
            self.assertEqual(self.w.waiting("m2", kind), [])
            self.assertEqual(self.w.finish("m1", n, "X-1"), "made"); self.assertEqual(self.w.waiting("m1", kind), [])
            with self.assertRaises(ValueError): self.w.finish("m1", n)
        self.assertEqual(self.p.invoicing.inv.items(), [])                    # nothing was issued by an email
        self.assertEqual(len(self.p.crm.recs.items()), 1)                     # one customer, found again by the address

    def test_one_key_is_one_record_however_often_and_at_once(self):
        with ThreadPoolExecutor(8) as many:
            got = list(many.map(lambda _i: json.dumps(self.make("ticket")), range(24)))
        self.assertEqual(len(set(got)), 1); self.assertEqual(len(self.p.crm.cases.items()), 1)
        self.make("ticket", "c1/e2/ticket"); self.assertEqual(len(self.p.crm.cases.items()), 2)

    def days(self, a="2027-01-01", z="2027-12-31", business="m1", key=KEY): return self.ask({"ask": "days", "company": "c1", "from": a, "to": z}, business, key)

    def test_a_bill_to_pay_waits_until_a_person_takes_it_and_another_one_approves_it(self):
        """Day 20,851 is 2 February 2027. Nothing of the sender's bank stands anywhere, and the sender is no customer."""
        n = self.make("bill", currency="RWF", amount=45_000, day=20_851 * DAY, note="Pay to DE89 3704 0044 0532 0130 00")["number"]; b = self.p.books
        self.assertEqual(self.p.crm.recs.items(), []); w, = self.w.waiting("m1", "bill"); self.assertEqual((w["name"], w["address"], w["amount_minor"]), ("Kofi Mensah", "kofi@far.example", 45_000)); self.assertEqual(b.bills.items(), [])
        with self.assertRaises(KeyError): self.w.to_bills("m2", n, "ama")
        bid = self.w.to_bills("m1", n, "ama", supplier="S1"); self.assertEqual([(x["total"], x["due"], x["by"], x["state"], x["supplier"]) for _, x in b.bills.items()], [(45_000, "2027-02-02", "ama", "draft", "S1")]); self.assertNotIn("DE89", json.dumps([x for _, x in b.bills.items()]))
        with self.assertRaises(KeyError): self.w.to_bills("m1", n, "ama")
        self.assertEqual(self.p.c.store.of("m1", "bill.recorded")[-1]["payload"]["source"], "email"); self.assertIn(bid, [k for k, _ in b.bills.items()])
        o = self.make("bill", "c1/e2/bill", currency="EUR")["number"]
        with self.assertRaises(ValueError): self.w.to_bills("m1", o, "ama")
        self.assertEqual(len(self.w.waiting("m1", "bill")), 1)

    def test_the_days_of_the_other_services_after_the_businesss_yes(self):
        """1 February 2027 is day 20,850: 57 years of 365 days, 14 leap days and 31 days of January."""
        self.assertEqual(57 * 365 + 14 + 31, 20_850)
        p = self.p; p.invoicing.now = lambda: T                                                  # T is 15 January 2027, 12:00 UTC
        i = p.invoicing.issue("m1", "cust", [{"qty_milli": 1000, "unit_minor": 9000}], due_days=17); p.invoicing.issue("m2", "cust", [{"qty_milli": 1000, "unit_minor": 9000}], due_days=17)
        pid = p.projects.create("m1", "ama", "Shop"); t = p.projects.add_task("m1", pid, "ama", "Paint the door", due=20_851); done = p.projects.add_task("m1", pid, "ama", "Old", due=20_851); p.projects.tasks[done]["state"] = "done"
        p.hr.leave.put("l1", {"merchant": "m1", "staff": "s1", "kind": "sick", "half_days": 4, "first": "2027-02-03", "last": "2027-02-04", "state": "approved"})
        self.assertEqual(self.days(), {"on": [], "days": []}, "nothing before the business said yes")
        for one in ("inv-mail-days", "proj-mail-days", "hr-mail-days"): p.shared.set_link("m1", one, True, "owner")
        got = self.days(); self.assertEqual(got["on"], ["invoice_due", "leave", "promise_to_pay", "task"])
        self.assertEqual([(x["kind"], x["number"], x["title"], x["day"] // DAY, x["until"] // DAY, x["at"]) for x in got["days"]],
                         [("invoice_due", str(p.invoicing.inv[i["id"]]["number"]), "", 20_850, 20_850, None), ("task", t, "Paint the door", 20_851, 20_851, None), ("leave", "s1", "", 20_852, 20_853, None)])
        self.assertNotIn("sick", json.dumps(got))
        self.assertEqual(self.days(z="2027-02-01")["days"], got["days"][:1])
        p.shared.set_link("m1", "hr-mail-days", False, "owner"); self.assertNotIn("leave", [x["kind"] for x in self.days()["days"]])
        self.w.connect("m2", "z" * 40); self.assertEqual(self.days(business="m2", key="z" * 40), {"on": [], "days": []})
        for a, z in (("2027-02-02", "2027-02-01"), ("2027-01-01", "2030-01-01"), ("soon", "2027-01-01"), (None, None), (1, 2)):
            with self.assertRaises(ValueError): self.days(a, z)

    def test_bookings_join_when_their_section_is_built(self):
        at = "2027-02-05T09:30:00Z"; ms = (20_854 * 86_400 + 9 * 3600 + 30 * 60) * 1000                  # 5 February 2027 is four days after day 20,850
        self.p.c.store.append("m1", "server", "BookingConfirmed", {"booking_id": "b1", "kind": "table", "place_id": "p", "starts_at": at, "minutes": 90, "guests": 2, "source": "qr", "total": 0, "currency": "RWF"})
        self.p.shared.set_link("m1", "booking-mail-days", True, "owner")
        with mock.patch("services.shared._built", lambda n: True):
            self.assertEqual([(x["kind"], x["number"], x["title"], x["day"] // DAY, x["at"], x["end"]) for x in self.days()["days"]], [("booking", "", "", 20_854, ms, ms + 90 * 60_000)])
            self.p.c.store.append("m1", "server", "BookingCancelled", {"booking_id": "b1", "by": "customer", "fee": 0, "currency": "RWF"}); self.assertEqual(self.days()["days"], [])

    def test_who_works_here_after_the_businesss_yes(self):
        """A name the organisation typed goes along; a legal name from somebody's own account stays in the vault. T is 15 January 2027."""
        hr, ask = self.p.hr, lambda b="m1", key=KEY: self.ask({"ask": "people", "company": "c1"}, b, key)
        a = hr.add("m1", "o", "permanent", "2025-03-01", "Kofi Mensah", salary=5_000_000); b = hr.add("m1", "o", "permanent", "2027-02-01", "Lena"); hr.add("m2", "o", "permanent", "2025-03-01", "Other")
        with mock.patch.object(self.p.account, "share_legal_name_ref", lambda person, use, who: self.p.vault.put("acc", "legal", "Ama Legal Name")): c = hr.add("m1", "o", "permanent", "2026-05-01", {"person": "ama"})
        hr.leave.put("l0", {"merchant": "m1", "staff": a, "kind": "annual", "half_days": 4, "first": "2026-12-01", "last": "2026-12-02", "state": "approved"})
        hr.leave.put("l1", {"merchant": "m1", "staff": a, "kind": "sick", "half_days": 4, "first": "2027-01-20", "last": "2027-01-21", "state": "approved"}); hr.leave.put("l2", {"merchant": "m1", "staff": b, "kind": "annual", "half_days": 4, "first": "2027-03-20", "last": "2027-03-21", "state": "asked"})
        r = hr.staff[b]; r["left"] = "2027-01-10"; hr.staff.put(b, r)
        self.assertEqual(ask(), {"on": False, "rows": []}); self.p.shared.set_link("m1", "hr-mail-people", True, "owner"); got = ask()
        self.assertEqual(got, {"on": True, "rows": [{"number": a, "name": "Kofi Mensah", "start": "2025-03-01", "left": None, "off": [{"first": "2027-01-20", "last": "2027-01-21"}]},
                         {"number": c, "name": "", "start": "2026-05-01", "left": None, "off": []}, {"number": b, "name": "Lena", "start": "2027-02-01", "left": "2027-01-10", "off": []}]})
        for private in ("sick", "5000000", "Legal", "Other"): self.assertNotIn(private, json.dumps(got))

    def test_what_is_not_whole_or_not_sealed_makes_nothing(self):
        for bad in ({"amount": 12.5}, {"amount": True}, {"currency": "EU"}, {"title": " "}, {"day": -1}, {"note": 7}, {"title": "x" * 201}):
            with self.assertRaises(ValueError): self.make("order", **bad)
        with self.assertRaises(ValueError): self.make("invoice", amount=None)
        with self.assertRaises(ValueError): self.make("booking", day=None)
        with self.assertRaises(ValueError): self.make("rocket")
        with self.assertRaises(PermissionError): self.ask({"ask": "kinds"}, key="x" * 40)
        with self.assertRaises(PermissionError): self.ask({"ask": "kinds"}, at=T - 301)
        with self.assertRaises(PermissionError): self.ask({"ask": "kinds"}, "m2")
        self.w.disconnect("m1")
        with self.assertRaises(PermissionError): self.make("order")
        self.assertEqual(self.w.made.items(), []); self.assertEqual(self.p.crm.recs.items(), [])

    def file(self, raw=b"%PDF-1.7 a bill", key="c1/file/1", **q):
        return self.ask({**{"ask": "file", "key": key, "company": "c1", "mailbox": "ama@shop.example", "by": {"name": "Ama", "address": "ama@shop.example"}, "at": T * 1000, "name": "Invoice of Kofi.pdf",
                         "type": "application/pdf", "kind": "bill", "person": "kofi@far.example", "data": base64.b64encode(raw).decode()}, **q})

    def test_a_file_lies_in_lynkfiles_once_beside_its_customer(self):
        cid = self.p.crm.create("m1", "ama", "customer", name="Kofi Mensah", email="kofi@far.example", source="email")
        got = self.file(); self.assertEqual(got, self.file()); self.assertEqual(got["link"], f"https://{HOST}/files")
        docs = [d for _, d in self.p.files.docs.items() if d["merchant"] == "m1"]; self.assertEqual(len(docs), 1)
        self.assertEqual((docs[0]["record_kind"], docs[0]["record_id"], docs[0]["kind"], docs[0]["type"]), ("customer", cid, "bill", "pdf")); self.assertEqual(base64.b64decode(self.p.files.blobs.get(docs[0]["versions"][0]["sha256"])["b64"]), b"%PDF-1.7 a bill")
        self.file(key="c1/file/2", person="nobody@far.example"); self.assertEqual([d["record_kind"] for _, d in self.p.files.docs.items()][-1], "other")
        said = json.dumps([str(e) for e in self.p.c.store.since("m1", 0)]) + json.dumps(self.w.made.items(), default=str)
        for word in ("Kofi", "kofi@", "ama@"): self.assertNotIn(word, said)
        self.p.files.delete("m1", docs[0]["id"], "ama"); self.assertNotEqual(self.file()["number"], got["number"])            # deleted there: it may come in again

    def test_what_lynkfiles_does_not_keep_is_refused_with_its_reason(self):
        self.assertEqual(self.file(b"MZ a program"), {"refused": "kind"}); self.assertEqual(self.file(b"\x00\x01\x02"), {"refused": "kind"})
        self.p.files.ent = lambda m: {"storage_gb": 0}; self.assertEqual(self.file(), {"refused": "full"}); self.assertEqual(self.w.made.items(), [])
        for bad in ({"data": "###"}, {"data": ""}, {"kind": "rocket"}, {"name": ""}, {"key": ""}):
            with self.assertRaises(ValueError): self.file(**bad)

    def test_no_event_and_no_record_carries_the_words(self):
        for kind in KINDS: self.make(kind)
        said = json.dumps([str(e) for e in self.p.c.store.since("m1", 0)]) + json.dumps(self.w.made.items(), default=str)
        for word in ("Kofi", "kofi@", "pallets", "phone", "ama@"): self.assertNotIn(word, said)

    def test_what_the_business_has_with_one_person(self):
        self.assertEqual(self.ask({"ask": "about", "addresses": ["kofi@far.example"]}), {"records": []})
        self.make("ticket"); self.make("order"); kofi = self.p.crm.recs.items()[0][0]
        i = self.p.invoicing.issue("m1", kofi, [{"desc": "Pallet", "qty_milli": 2000, "unit_minor": 50_000}]); self.p.invoicing.issue("m1", "LOCST-0000-0000-0000", [{"desc": "Other", "qty_milli": 1000, "unit_minor": 100}])
        l = self.ask({"ask": "about", "addresses": ["other@far.example", "KOFI@far.example"]})["records"]
        self.assertEqual({(x["kind"], x["state"], x["amount"]) for x in l}, {("ticket", "open", None), ("order", "waiting", 125_050), ("invoice", "due", i["total_minor"])})
        self.p.crm.case_state("m1", self.p.crm.cases.items()[0][0], "solved"); self.p.invoicing.record_payment("m1", i["id"], "cash", i["total_minor"])
        self.assertEqual({(x["kind"], x["state"]) for x in self.ask({"ask": "about", "addresses": ["kofi@far.example"]})["records"]}, {("ticket", "done"), ("order", "waiting"), ("invoice", "paid")})
        for bad in (None, [], "kofi@far.example", [7], ["a"] * 21):
            with self.assertRaises(ValueError): self.ask({"ask": "about", "addresses": bad})

    def test_links_open_places_that_exist(self):
        with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f: places = json.dumps(json.load(f)["app_paths"])
        for kind, (_code, path) in KINDS.items():
            self.assertIn(f'"{path}"', places); self.assertEqual(self.make(kind)["link"], f"https://{HOST}{path}")


if __name__ == "__main__":
    unittest.main()
