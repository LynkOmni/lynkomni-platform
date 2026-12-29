"""The mail and LynkFlow (services/mail_flow.py with mail/src/chats.ts): an email starts an automation the owner switched on, an approved one leaves a
prepared email in the drafts, never sent by itself; and two automatic answers to one customer are shown before they run."""
import json, unittest

from services.mail_stops import seal
from services.platform import Platform

KEY, T, NADIA = "k" * 40, 1_800_014_400, "nadia@far.example"


class MailFlow(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW"); self.p.register("m2", "RW"); self.f, self.w = self.p.flow, self.p.mail_work
        self.w.now = lambda: T; self.w.connect("m1", KEY); self.w.connect("m2", "z" * 40); self.asked, self.says = [], {"ok": True, "made": 1}
        def post(url, head, body):
            self.assertEqual(head["x-mail-seal"], seal(KEY, head["x-mail-time"], body)); self.asked.append(json.loads(body)); return 200, json.dumps(self.says)
        self.p.mail_seen.post = post; self.p.mail_seen.connect("m1", KEY, "https" + "://mail.example.com/api/side/ask"); self.p.shared.set_link("m1", "mail-flow", True, "owner")

    def came(self, business="m1", sealing=KEY, **q):
        body = json.dumps({"ask": "came", "company": "c1", "key": "c1.e1", "mailbox": "sales@shop.example", "at": T * 1000, "from": {"name": "Nadia", "address": NADIA}, "first": True, "files": 0, "lang": "en", **q})
        return self.w.answer(business, body, str(T), seal(sealing, str(T), body))
    def customer(self, name, address):
        r = self.p.crm.create("m1", "ama", "customer", name=name, email=address, source="pos")
        return r

    def test_a_stranger_becomes_a_lead_only_when_a_person_says_so(self):
        self.came(); self.assertEqual(self.f.drafts("m1"), [])                                             # off until the owner switches it on
        self.f.set_on("m1", "mail-new-lead"); self.came(key="c1.e2"); self.came(key="c1.e2"); self.came(key="c1.e3"); d = self.f.drafts("m1"); self.assertEqual(len(d), 1)   # one for each person
        self.assertNotIn("adia", json.dumps([e["payload"] for e in self.p.c.store.of("m1", "AutomationRan")])); self.assertEqual(len(self.p.crm.recs.items()), 0)
        self.f.approve_draft("m1", d[0]["id"], "ama", "owner"); (rid, r), = self.p.crm.recs.items(); self.assertEqual((r["kind"], self.p.vault.get(r["email_ref"]), self.p.vault.get(r["name_ref"])), ("lead", NADIA, "Nadia"))
        self.came(key="c1.e4", first=False); self.came(key="c1.e5"); self.assertEqual(self.f.drafts("m1"), [])                                                        # now LynkCRM knows them

    def test_who_was_added_by_hand_meanwhile_isnt_there_twice(self):
        self.f.set_on("m1", "mail-new-lead"); self.came(); d = self.f.drafts("m1")[0]; self.p.crm.create("m1", "ama", "customer", name="Nadia", email=NADIA)
        self.f.approve_draft("m1", d["id"], "ama", "owner"); self.assertEqual(len(self.p.crm.recs.items()), 1)

    def test_nothing_without_the_yes_and_only_a_proper_question(self):
        with self.assertRaises(PermissionError): self.came("m2", "z" * 40)
        for bad in ({"from": {"address": "nobody"}}, {"first": "yes"}, {"files": None}, {"key": ""}):
            with self.assertRaises(ValueError): self.came(**bad)

    def test_an_approved_automation_leaves_a_draft_for_who_agreed(self):
        a, b = self.customer("Omar", "omar@far.example"), self.customer("", "eve@far.example"); self.p.office_auto._may = lambda m, rid, ch, offer: ch == "email" and offer is True and rid in (a, b)
        c = self.customer("No", "no@far.example"); did = {"drafts": [{"record": a, "channel": "email"}, {"record": b, "channel": "email"}, {"record": c, "channel": "email"}, {"record": c, "channel": "sms"}]}
        self.f._draft("m1", "consented-greetings", did, T); d = self.f.drafts("m1")[0]; self.f.approve_draft("m1", d["id"], "ama", "owner"); self.assertEqual(self.asked, [])      # the business wrote no words yet
        with self.assertRaises(ValueError): self.p.mail_flow.set_words("m1", "consented-greetings", "ama", "Hi", " ")
        with self.assertRaises(ValueError): self.p.mail_flow.set_words("m1", "recurring-invoice-issue", "ama", "Hi", "x")
        self.p.mail_flow.set_words("m1", "consented-greetings", "ama", "Happy birthday {name}", "Dear {name}, all the best from us.", "Sales@shop.example"); self.f._draft("m1", "consented-greetings", did, T); d = self.f.drafts("m1")[0]; self.f.approve_draft("m1", d["id"], "ama", "owner")
        q, = self.asked; self.assertEqual((q["ask"], q["mailbox"]), ("prepare", "sales@shop.example")); self.assertEqual([(x["to"]["address"], x["subject"], x["text"]) for x in q["letters"]], [("omar@far.example", "Happy birthday Omar", "Dear Omar, all the best from us."), ("eve@far.example", "Happy birthday", "Dear, all the best from us.")])
        self.p.shared.set_link("m1", "mail-flow", False, "owner"); self.f._draft("m1", "consented-greetings", did, T); self.f.approve_draft("m1", self.f.drafts("m1")[0]["id"], "ama", "owner"); self.assertEqual(len(self.asked), 1)

    def test_two_automatic_answers_to_one_customer_are_shown(self):
        self.says = {"rows": ["sales@shop.example"]}; self.assertEqual([x for x in self.f.clashes("m1") if x["b"].startswith("mail:")], [])
        self.p.shared.set_link("m1", "mail-chat-inbox", True, "owner"); on = {"closed-hours-reply"}; self.assertEqual(self.p.mail_flow.clashes("m1", on), [{"a": "closed-hours-reply", "b": "mail:sales@shop.example", "trigger": "event:MessageReceived", "why": "two_customer_messages"}])
        self.assertEqual(self.p.mail_flow.clashes("m1", set()), []); self.says = {"rows": "all"}; self.assertEqual(self.p.mail_flow.clashes("m1", on), [])


if __name__ == "__main__":
    unittest.main()
