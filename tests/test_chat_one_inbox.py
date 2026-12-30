"""One chat, two doors (30 December 2026): a website visitor's words reach the team's inbox and the team's answer reaches the visitor, each once; what
is corrected, hidden, joined or deleted on one side is so on the other; and the inbox is all there after the cloud starts again. Sample people only."""
import json, os, tempfile, unittest

from services.platform import Platform

M, SHOP = 29_600_640, "shop-a"                                           # Monday 13 April 2026, 00:00 UTC
T, CARD = M * 60, "4111 1111 1111 1111"


class Base(unittest.TestCase):
    def start(s):
        s.p = Platform(s.path) if s.path else Platform(); s.c, s.k, s.b = s.p.chat_world, s.p.contact, s.p.contact.of(SHOP)
    path = None
    def setUp(self):
        self.start(); self.p.billing.set_plan(SHOP, "lynkchat", "pro"); self.link = self.c.add_link(SHOP, "website", "Shop")["id"]
        self.c.staff(SHOP, "ama", True, M); self.b.add_agent("ama", "Ama Sample"); self.b.add_agent("lea", "Lea Sample", "lead", ["help"]); self.g = self.visitor("one")
    def visitor(self, device): return self.c.scan(SHOP, self.link, device, "fr", M)["guest"]
    def say(self, text, ref="1", at=M, g=None): return self.c.guest_write(g or self.g, ref, text, at)
    def page(self, conv): return [(m["text"], m["customer"], m["answered"]) for m in self.c.read(SHOP, conv)]
    def team(self, conv): return [(m["text"], m["from_customer"], bool(m["answered_by"])) for m in self.b.of(conv) if m["kind"] == "public"]
    def facts(self, type_): return [e["payload"] for e in self.p.c.store.of(SHOP, type_)]
    def same(self, conv): self.assertEqual([x[0] for x in self.page(conv)], [x[0] for x in self.team(conv)]); self.assertEqual([x[2] for x in self.page(conv) if x[1]], [x[2] for x in self.team(conv) if x[1]])


class TwoDoors(Base):
    def test_a_visitors_words_reach_the_team_and_the_answer_the_visitor_once(self):
        c = self.say("Where is my order?")["conv"]; self.assertTrue(self.say("Where is my order?")["again"]); v = self.b.convs[c]
        self.assertEqual((v["customer"], v["channel"], v["lang"], len(self.b.convs)), (self.g, "chat", "fr", 1)); r = self.k.answer(SHOP, c, "ama", "It leaves today.", now=T + 60); self.assertTrue(r["ok"])
        self.k.answer(SHOP, c, "ama", "He is a kind man", "note", now=T + 60); self.assertEqual(self.page(c), [("Where is my order?", True, True), ("It leaves today.", False, False)]); self.same(c)
        self.assertEqual([e["author"] for e in self.facts("MessagePosted")], ["customer", "business"]); self.assertEqual(len(self.facts("ConversationOpened")), 1); self.assertEqual(self.facts("GuestChatOpened")[0]["conversation_id"], self.facts("ConversationOpened")[0]["conversation_id"])
        self.assertNotIn("kind man", json.dumps(self.page(c))); self.assertFalse(self.k.answer(SHOP, c, "ama", "See", files=["f1"], now=T + 120)["ok"], "a visitor's page takes words only: said, not lost")

    def test_an_answer_from_a_device_stands_in_the_inbox_and_goes_once(self):
        c = self.say("Hello")["conv"]
        for _ in range(3): self.assertTrue(self.c.answer(SHOP, c, "d1", "ama", "Good morning", M + 1)["ok"])
        self.assertEqual(len(self.team(c)), 2); self.same(c); self.assertEqual(self.b.convs[c]["state"], "open"); self.assertEqual([e["author"] for e in self.facts("MessagePosted")], ["customer", "business"])
        self.say("And tomorrow?", "2", M + 2); held = self.c.answer(SHOP, c, "d2", "ama", "Yes", M + 3, seen="1|x"); self.assertEqual(held.get("held", False), not held["ok"]); self.same(c)

    def test_card_numbers_are_covered_once_for_both(self):
        c = self.say(f"My card is {CARD}")["conv"]; self.c.answer(SHOP, c, "d1", "ama", f"Never write {CARD} here", M + 1); self.same(c)
        self.assertNotIn(CARD, json.dumps([self.page(c), self.team(c)])); self.assertNotIn(CARD, "\n".join(self.p.c.store.db.iterdump()))

    def test_a_closed_chat_opens_a_new_one_for_the_team_and_stays_one_for_the_visitor(self):
        c = self.say("First")["conv"]; self.k.answer(SHOP, c, "ama", "Done", now=T); [self.k.move(SHOP, c, "ama", state=x, now=T) for x in ("solved", "closed")]; self.say("Second", "2", M + 5)
        new = [x for x in self.b.convs if x != c]; self.assertEqual(len(new), 1); self.assertEqual(self.b.convs[new[0]]["follows"], c); self.k.answer(SHOP, new[0], "ama", "Here again", now=T + 600)
        self.assertEqual([x[0] for x in self.page(c)], ["First", "Done", "Second", "Here again"])

    def test_a_paused_visitor_is_not_heard_and_the_team_sees_why(self):
        for n in range(1, 5): r = self.say("You are an idiot", str(n), M + n)
        self.assertFalse(r["ok"]); c = self.c._one("select conv from cw_guest where guest=?", self.g)[0]; self.same(c); self.assertTrue(self.c.told(SHOP, c))

    def test_correcting_and_taking_back_from_either_side(self):
        c = self.say("I want tow")["conv"]; key = f"{self.g}|1"; self.assertTrue(self.c.change(SHOP, c, key, self.g, "I want two", M + 1)["ok"]); self.assertEqual(self.team(c)[0][0], "I want two")
        a = self.k.answer(SHOP, c, "ama", "Tow for you", now=T + 60)["id"]; self.assertTrue(self.k.desk(SHOP, c, "ama", "correct", "Two for you", a, now=T + 60)["ok"]); self.same(c); self.assertTrue(self.c.read(SHOP, c)[1]["edited"])
        self.assertTrue(self.k.desk(SHOP, c, "ama", "take_back", None, a, now=T + 60)["ok"]); self.same(c); self.assertEqual(self.page(c), [("I want two", True, False), ("", False, False)])
        self.c.answer(SHOP, c, "d1", "ama", "Yes", M + 2); self.assertTrue(self.c.change(SHOP, c, "d1", "ama", None, M + 2)["ok"]); self.same(c); self.assertEqual(len(self.b.unanswered(c)), 1); self.assertEqual(len(self.facts("MessageEdited")), 4)
        self.assertTrue(self.c.change(SHOP, c, key, self.g, None, M + 3)["ok"]); self.assertEqual(self.b.unanswered(c), [], "words taken back wait for nobody"); self.assertEqual(self.c.unanswered(SHOP, M, M + 9), [])

    def test_hiding_from_either_side_also_in_a_task(self):
        from core import chat_desk as D
        why = D.RULE["hide_reasons"][0]; c = self.say("My door code is 77-KL, my dog is Rex")["conv"]; key = f"{self.g}|1"; self.c.task(SHOP, c, key, "ama", "ama", "Door 77-KL and Rex", 20_600, 20_556)
        m = self.b.of(c)[0]["id"]; self.assertTrue(self.k.desk(SHOP, c, "lea", "hide", "77-KL", m, now=T, why=why)["ok"]); self.assertNotIn("77-KL", json.dumps([self.page(c), self.team(c), self.c.tasks(SHOP, "ama")])); self.same(c)
        self.assertTrue(self.c.hide(SHOP, "lead", c, key, "Rex", why, M)["ok"]); self.assertNotIn("Rex", json.dumps([self.page(c), self.team(c), self.c.tasks(SHOP, "ama")])); self.assertNotIn("Rex", "\n".join(self.p.c.store.db.iterdump()))

    def test_forgetting_takes_the_words_of_the_inbox_too_and_its_notes(self):
        c = self.say("I live at 5 Rose Lane")["conv"]; self.k.answer(SHOP, c, "ama", "Rose Lane is hard to find", "note", now=T); self.k.answer(SHOP, c, "ama", "We come to Rose Lane", now=T); self.assertTrue(self.c.forget(SHOP, c)["ok"])
        self.assertNotIn("Rose", "\n".join(self.p.c.store.db.iterdump())); self.assertEqual(len(self.b.of(c)), 3, "that there was a chat stays for the counts")

    def test_what_lynkomni_knows_already_is_said_once_and_the_apps_and_rules_reach_the_visitor(self):
        s = self.b.add_saved("Refund", "We look at your refund.")["id"]; r = self.k.rules(SHOP); i = r.add("lea", {"name": "Refund", "when": "chat_message", "minutes": None, "if": {"words": "refund"}, "then": {"reply": s}})["id"]
        r.try_("lea", i, M); r.ask("lea", i); self.assertTrue(r.yes("owner", i, M)["ok"]); c = self.say("My refund?")["conv"]; self.assertEqual([x[0] for x in self.page(c)], ["My refund?", "We look at your refund."]); self.same(c); self.assertFalse(self.page(c)[0][2], "an automatic answer is not the team's")
        self.k.answer(SHOP, c, "app", "Your refund left today.", now=T); self.assertEqual(self.page(c)[-1][0], "Your refund left today."); self.same(c)

    def test_a_known_problem_is_answered_once_on_both_sides_never_where_a_person_has_the_chat(self):
        self.c.staff(SHOP, "lea", True, M); X = {"fr": {"ask": ["delivery late"], "say": "We are working on it.", "done": "Back to normal."}}; i = self.c.known_save(SHOP, "ama", "Late", X)["id"]; self.assertTrue(self.c.known_on(SHOP, "lea", "lead", i, 4, M, ("ama", "lea"))["ok"])
        c = self.say("My delivery is late")["conv"]; self.assertEqual([x[0] for x in self.page(c)], ["My delivery is late", "We are working on it."]); self.same(c); self.assertEqual([e["author"] for e in self.facts("MessagePosted")], ["customer", "assistant"])
        two = self.visitor("two"); d = self.say("Hello", g=two)["conv"]; self.b.assign(d, "ama", M); self.assertNotIn("known", self.say("My delivery is late", "2", M + 1, two)); self.assertEqual(self.c.known_fixed(SHOP, "lea", "lead", i, M + 2)["told"], 1); self.assertEqual(self.page(c)[-1][0], "Back to normal."); self.same(c); self.same(d)

    def test_two_chats_of_one_visitor_joined_on_either_side(self):
        c = self.say("First")["conv"]; two = self.visitor("two"); d = self.say("Second", at=M + 1, g=two)["conv"]                     # the same person on a second phone, known to the shop as one customer
        with self.c.db: self.c.db.execute("update cw_msg set by_whom=? where conv=?", (self.g, d)); self.c.db.execute("update cw_guest set guest=? where guest=?", (two, two))
        self.b.convs[d]["customer"] = self.g; self.assertTrue(self.c.join(SHOP, c, d, "ama", M + 2)["ok"]); self.assertEqual(self.b.convs[d]["joined"], c); self.same(c)
        self.k.answer(SHOP, c, "ama", "For both", now=T + 180); self.assertEqual([x[0] for x in self.page(c)], ["First", "Second", "For both"]); self.assertEqual(self.say("More", "2", M + 4, two)["conv"], c); self.assertEqual(self.page(c)[-1][0], "More"); self.assertIn("More", [x[0] for x in self.team(c)])

    def test_what_a_nearby_device_carried_stands_on_both_sides(self):
        c = self.say("Hello")["conv"]; packet = json.dumps({"v": 1, "heard": [{"ref": "h1", "conv": c, "text": "Are you open?", "at": M + 1}], "answers": [{"ref": "a1", "conv": c, "text": "Until six", "at": M + 2, "person": "ama", "seen": "h1"}]})
        for _ in range(2): self.assertTrue(self.c.from_mesh(SHOP, "dev", packet))
        self.assertEqual([x[0] for x in self.page(c)], ["Hello", "Are you open?", "Until six"]); self.same(c)

    def test_other_customers_and_other_shops_are_left_alone(self):
        c = self.say("Hello")["conv"]; x = self.k.receive(SHOP, "email", "LOCST-1", "By email", now=T)["conv"]; self.k.answer(SHOP, x, "ama", "Hi", now=T); self.assertEqual(len(self.page(c)), 1); self.assertEqual(self.c.read(SHOP, x), []); self.assertEqual(self.k.of("shop-b").convs, {})


class AfterARestart(Base):
    def setUp(self): self.path = os.path.join(tempfile.mkdtemp(), "chat.db"); super().setUp()
    def again(self): self.p.c.store.db.commit(); self.start()

    def test_the_whole_inbox_is_there_again(self):
        c = self.say("Where is my order?", at=M)["conv"]; e = self.k.receive(SHOP, "email", "LOCST-1", "By email", subject="A box", ref="mail-1", now=T)["conv"]; self.k.status(SHOP, "ama", "online", now=T)
        self.k.desk(SHOP, c, "ama", "give", "ama", now=T); self.k.desk(SHOP, c, "ama", "label", "parcel", now=T); self.k.answer(SHOP, c, "ama", "Secret plan", "note", now=T); a = self.k.answer(SHOP, c, "ama", "It leaves today.", now=T)["id"]
        self.b.add_queue("lea", "q1", "Parcels", ["help"], channels=["chat"]); saved = self.b.add_saved("Quiet", "Are you still there?")["id"]; self.k.set_reminder(SHOP, "lea", saved, 60); self.k.desk(SHOP, None, "lea", "state_add", {"name": "Waiting for the bank", "base": "pending"}, now=T)
        was = json.loads(json.dumps([self.b.convs, self.b.msgs, self.b.agents, self.b.queues, self.b.saved, self.b.states, self.b.lists, self.b.targets, self.b.calendars])); self.again()
        self.assertEqual(json.loads(json.dumps([self.b.convs, self.b.msgs, self.b.agents, self.b.queues, self.b.saved, self.b.states, self.b.lists, self.b.targets, self.b.calendars])), was); self.assertEqual(self.k.reminders[SHOP], {"saved": saved, "after": 60})
        self.assertEqual(self.k.receive(SHOP, "email", "LOCST-1", "By email", ref="mail-1", now=T)["conv"], e, "the same email twice is still one message"); self.assertEqual(len(self.b.of(e)), 1); self.assertTrue(self.say("Where is my order?")["again"])
        self.assertTrue(self.k.desk(SHOP, c, "ama", "correct", "It leaves tonight.", a, now=T)["ok"]); self.assertEqual(self.page(c)[-1][0], "It leaves tonight."); self.say("Thanks", "2", M + 1); self.assertEqual(len(self.b.convs), 2); self.same(c); self.again(); self.same(c)

    def test_the_rules_and_the_assistant_go_on_where_they_were(self):
        r = self.k.rules(SHOP); i = r.add("lea", {"name": "Refund", "when": "chat_message", "minutes": None, "if": {"words": "refund"}, "then": {"label": "money"}})["id"]; r.try_("lea", i, M); r.ask("lea", i); self.assertTrue(r.yes("owner", i, M)["ok"])
        c = self.say("My refund?")["conv"]; self.assertEqual(self.b.convs[c]["tags"], ["money"]); x = self.p.chat_auto.answers(SHOP); self.assertTrue(x.set_words("fr", {k: "Bonjour" for k in ("hello", "which", "handover")} | {"person": ["humain"], "topics": ["avocat"], "thanks": ["merci"]}, "lea", M)["ok"])
        had = (self.k.rules(SHOP).list(), x.draft, x.log[:], x.hands); self.b.drop_label(c, "money", "ama"); self.again(); y = self.p.chat_auto.answers(SHOP); self.assertEqual((self.k.rules(SHOP).list(), y.draft, list(y.log), y.hands), had)
        self.k._settle(SHOP, M + 1); self.assertEqual(self.b.convs[c]["tags"], [], "what a rule did is not done twice"); d = self.say("refund", g=self.visitor("two"))["conv"]; self.assertEqual(self.b.convs[d]["tags"], ["money"]); self.assertEqual(self.k.rules(SHOP).list()[0]["ran"], 2)

    def test_the_clock_finds_a_shop_nobody_opened_since(self):
        c = self.k.receive(SHOP, "chat", "LOCST-1", "Hello", now=T)["conv"]; self.k.status(SHOP, "ama", "online", now=T); self.again(); self.k.boxes.clear(); self.assertTrue(self.k.has(SHOP)); self.assertFalse(self.k.has("shop-z"))
        self.k.due(SHOP, T + 30 * 86400); n = len(self.facts("AlertSent")); self.assertTrue(n); self.again(); self.k.due(SHOP, T + 30 * 86400); self.assertEqual(len(self.facts("AlertSent")), n, "a late reply is told once, also over a restart"); self.assertIn(c, self.b.convs)

    def test_no_words_and_no_names_in_a_plain_table(self):
        c = self.say("Quinces please")["conv"]; self.k.answer(SHOP, c, "ama", "Quinces tomorrow", now=T); self.k.answer(SHOP, c, "ama", "Quinces note", "note", now=T); self.b.add_saved("Quinces", "Quinces are out"); self.p.chat_auto.answers(SHOP)
        for (t,) in self.p.c.store.db.execute("select name from sqlite_master where type='table'").fetchall():
            if t != "pii_vault": self.assertNotRegex(json.dumps(self.p.c.store.db.execute(f"select * from {t}").fetchall(), default=str), r"Quinces|Ama Sample|Lea Sample", t)


if __name__ == "__main__":
    unittest.main()
