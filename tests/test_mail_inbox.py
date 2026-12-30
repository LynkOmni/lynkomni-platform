"""The emails of a shared mailbox in LynkChat's inbox (services/mail_inbox.py with mail/src/chats.ts): one conversation, one answer, from both sides,
only after a yes, sent once, and no event, app or list names the customer."""
import json, unittest

from services.mail_stops import seal
from services.platform import Platform

KEY, T, NADIA = "k" * 40, 1_800_014_400, "nadia@far.example"
URL = "https" + "://mail.example.com/api/side/ask"


class Inbox(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW"); self.p.register("m2", "RW")
        self.w, self.i, self.k = self.p.mail_work, self.p.mail_inbox, self.p.contact
        self.w.now = lambda: T; self.w.connect("m1", KEY); self.w.connect("m2", "z" * 40)
        self.asked, self.says = [], {"ok": True, "waits": False}
        def post(url, head, body):
            self.assertEqual(head["x-mail-seal"], seal(KEY, head["x-mail-time"], body)); self.asked.append(json.loads(body))
            if self.says is None: raise OSError("away")
            return 200, json.dumps(self.says)
        self.p.mail_seen.post = post; self.p.mail_seen.connect("m1", KEY, URL)
        self.b = self.k.of("m1"); self.b.add_agent("lea", "Lea", "lead", ["help"]); self.b.add_agent("ama", "Ama", groups=["help"]); self.b.add_agent("kofi", "Kofi", groups=["help"])
        self.i.mate("m1", "lea", "ama", "Ama@shop.example"); self.i.mate("m1", "lea", "kofi", "kofi@shop.example")
        self.p.shared.set_link("m1", "mail-chat-inbox", True, "owner")

    def ask(self, business="m1", sealing=KEY, **q):
        q = {"ask": "chat", "key": "c1.e1", "company": "c1", "mailbox": "sales", "at": T * 1000, "from": {"name": "Nadia", "address": NADIA}, "subject": "The chair", "text": "Is it in blue?", "lang": "en", "files": [], "conv": "", "mine": None, **q}
        body = json.dumps(q); return self.w.answer(business, body, str(T), seal(sealing, str(T), body))
    def words(self, conv): return [(x["author"] if not x["from_customer"] else "customer", x["text"]) for x in self.b.customer_view(conv)]
    def events(self): return [e["payload"] for e in self.p.c.store.of("m1", "ConversationOpened", "MessagePosted")]

    def test_an_email_is_one_message_of_one_conversation(self):
        c = self.ask()["conv"]; self.assertEqual(self.ask()["conv"], c)                                   # told twice, there once
        self.assertEqual(self.ask(key="c1.e2", conv=c, text="And in green?", files=["plan.pdf"])["conv"], c)
        self.assertEqual(self.words(c), [("customer", "Is it in blue?"), ("customer", "And in green?\n[plan.pdf]")])
        self.assertEqual((self.b.convs[c]["channel"], self.b.convs[c]["subject"]), ("email", "The chair"))
        self.assertEqual(len(self.events()), 3)                                                           # opened, and two messages
        for w in ("nadia", "Nadia", "blue", "chair"): self.assertNotIn(w, json.dumps(self.events()))
        guest = self.b.convs[c]["customer"]; self.assertEqual(self.p.vault.get(guest), NADIA); self.assertNotIn(NADIA, json.dumps(self.k.shown("m1", self.b.convs[c], now=T, words=True)))
        self.assertEqual(self.b.convs[self.ask(key="c1.e3", subject="A table")["conv"]]["customer"], guest)  # the same person, another conversation
        known = self.p.crm.create("m1", "ama", "customer", name="Omar", email="omar@far.example")
        self.assertEqual(self.b.convs[self.ask(key="c1.e4", **{"from": {"name": "O", "address": "Omar@far.example"}})["conv"]]["customer"], known)

    def test_an_email_without_words_and_one_with_a_card_number(self):
        c = self.ask(text="", files=[])["conv"]; self.assertEqual(self.words(c), [("customer", "The chair")])
        d = self.ask(key="c1.e9", text="Take 4111 1111 1111 1111 please")["conv"]; self.assertNotIn("4111 1111", self.words(d)[0][1])

    def test_an_answer_from_the_mail_answers_here_once(self):
        c = self.ask()["conv"]; self.b.assign(c, "kofi", T // 60)
        for _ in range(2): self.assertEqual(self.ask(key="c1.a1", conv=c, text="Yes, in blue.", mine={"name": "Ama", "address": "ama@shop.example"})["conv"], c)
        self.assertEqual(self.words(c)[1:], [("ama", "Yes, in blue.")]); self.assertEqual(self.b.unanswered(c), []); self.assertEqual(self.asked, [])   # it isn't sent again
        self.ask(key="c1.a2", conv=c, text="And cheap.", mine={"name": "Somebody", "address": "new@shop.example"}); self.assertEqual(self.words(c)[-1], ("mail", "And cheap."))
        with self.assertRaises(ValueError): self.ask(key="c1.a3", conv="nowhere", mine={"name": "", "address": ""})

    def test_an_answer_written_here_leaves_as_an_email_first(self):
        c = self.ask()["conv"]; r = self.k.answer("m1", c, "ama", "Yes, in blue.", now=T + 60); self.assertTrue(r["ok"]); q = self.asked[0]
        self.assertEqual({x: q[x] for x in ("ask", "company", "mailbox", "conv", "text", "person", "again")}, {"ask": "answer", "company": "m1", "mailbox": "sales", "conv": c, "text": "Yes, in blue.", "person": "ama@shop.example", "again": False})
        self.assertEqual(self.b.unanswered(c), []); self.k.answer("m1", c, "ama", "She is kind", kind="note", now=T + 120); self.assertEqual(len(self.asked), 1)      # a note stays here
        # the mail is away: nothing is written down as sent, and the same press again has the same key
        self.ask(key="c1.e2", conv=c, text="Thanks! And the price?"); self.says = None; n = len(self.words(c)); a = self.k.answer("m1", c, "ama", "It is 40.", now=T + 200); self.assertEqual((a["ok"], a["why"], len(self.words(c))), (False, "mail_away", n))
        self.says = {"ok": True, "waits": False}; self.assertTrue(self.k.answer("m1", c, "ama", "It is 40.", now=T + 260)["ok"]); self.assertEqual(self.asked[-1]["key"], self.asked[-2]["key"]); self.assertNotEqual(self.asked[-1]["key"], self.asked[0]["key"])

    def test_every_no_of_the_mail_is_said_and_nothing_stands_here(self):
        c = self.ask()["conv"]
        for said, why in (({"ok": False, "no": "answered", "who": "Kofi"}, "answered_meanwhile"), ({"ok": False, "no": "leak"}, "mail_leak"), ({"ok": False, "no": "not_yours"}, "mail_person"), ({"ok": False, "no": "full"}, "mail_full"), ({"ok": False, "no": "gone"}, "mail_gone"), ({"ok": False, "no": "<b>"}, "mail_away"), ({"ok": "yes"}, "mail_away"), ({"ok": True, "waits": True}, "mail_waits")):
            self.says = said; r = self.k.answer("m1", c, "ama", "Yes.", now=T + 60); self.assertEqual((r["ok"], r["why"]), (False, why)); self.assertEqual(bool(r.get("held")), why == "answered_meanwhile")
        self.assertEqual(len(self.words(c)), 1); self.assertEqual(len(self.b.unanswered(c)), 1)
        self.says = {"ok": True, "waits": False}; self.b.add_agent("eve", "Eve", groups=["help"]); n = len(self.asked)
        self.assertEqual(self.k.answer("m1", c, "eve", "Hello", now=T + 60)["why"], "mail_person"); self.assertEqual(len(self.asked), n)                    # nobody said who Eve is in the mail
        with self.assertRaises(ValueError): self.k.answer("m1", c, "app", "Hello", now=T + 9000)                                                              # an app has no mailbox
        self.p.shared.set_link("m1", "mail-chat-inbox", False, "owner"); self.assertEqual(self.k.answer("m1", c, "ama", "Hello", now=T + 60)["why"], "mail_off")

    def test_held_here_before_the_mail_is_asked(self):
        c = self.ask()["conv"]; self.b.assign(c, "kofi", T // 60); r = self.k.answer("m1", c, "ama", "Yes.", now=T + 60); self.assertEqual((r["why"], self.asked), ("assigned_to_other", []))
        self.assertTrue(self.k.answer("m1", c, "ama", "Yes.", confirm=True, now=T + 60)["ok"]); self.assertTrue(self.asked[0]["again"])

    def test_without_the_yes_nothing_comes_and_another_business_sees_nothing(self):
        with self.assertRaises(PermissionError): self.ask("m2", "z" * 40)
        with self.assertRaises(PermissionError): self.ask("m1", "z" * 40)
        for bad in ({"text": 7}, {"key": ""}, {"files": "x"}, {"from": "nadia"}, {"mine": "ama"}, {"at": "now"}):
            with self.assertRaises(ValueError): self.ask(**bad)
        self.ask(); self.assertEqual(self.k.of("m2").convs, {})
        with self.assertRaises(PermissionError): self.i.mate("m1", "ama", "kofi", "x@shop.example")
        with self.assertRaises(ValueError): self.i.mate("m1", "lea", "kofi", "ama@shop.example")

    def test_a_quiet_email_gets_no_second_reminder_from_the_chats(self):
        c = self.ask()["conv"]; self.b.add_saved("Still there?", "Did this help you?"); self.k.reminders["m1"] = {"saved": self.b.saved[0]["id"], "after": 60}
        self.k.answer("m1", c, "ama", "Yes.", now=T + 60); self.b.set_state(c, "pending", "ama", T // 60 + 2)
        self.assertEqual(self.k.remind("m1", T + 3 * 86400), []); self.assertEqual(len(self.asked), 1)


if __name__ == "__main__":
    unittest.main()
