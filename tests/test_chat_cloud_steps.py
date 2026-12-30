"""What LynkChat's cloud does by itself since 30 December 2026: the business's rules, joining two chats, hiding a part for good. Sample people only."""
import json, unittest

from services.platform import Platform
from services import contact_centre as C

M = 29_600_640                                                           # Monday 13 April 2026, 00:00 UTC
T = M * 60


class RulesInTheCloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.k = self.p.contact; self.b = self.k.of("m1"); self.r = self.k.rules("m1")
        self.b.add_agent("lea", "Lea", "lead", ["help"]); self.b.add_agent("max", "Max", "lead", ["money"]); self.b.add_agent("ama", "Ama", groups=["help"]); self.b.add_agent("ola", "Ola", "observer")
    def ask(self, text, who="LOCST-1", at=T, **k): return self.k.receive("m1", k.pop("channel", "chat"), who, text, now=at, **k)["conv"]
    def rule(self, when="chat_message", minutes=None, then=None, by="lea", **f): return self.r.add(by, {"name": "Refunds first", "when": when, "minutes": minutes, "if": f, "then": then or {"label": "money"}})
    def on(self, at=M, **k):
        i = self.rule(**k)["id"]; self.assertTrue(self.r.try_("lea", i, at)["ok"]); self.assertTrue(self.r.ask("lea", i)["ok"]); self.assertTrue(self.r.yes("max", i, at)["ok"]); return i

    def test_tried_first_and_switched_on_by_somebody_else(self):
        a, b = self.ask("A refund, please"), self.ask("Hello", "LOCST-2"); self.assertEqual(self.rule(by="ama")["why"], "role"); i = self.rule(words="REFUND")["id"]
        self.assertEqual(self.r.ask("lea", i)["why"], "simulate"); t = self.r.try_("lea", i, M); self.assertEqual((t["runs"], t["acts"]), (1, 1)); self.assertEqual(self.b.convs[a]["tags"], [])
        self.assertTrue(self.r.ask("lea", i)["ok"]); self.assertEqual(self.r.yes("lea", i, M)["why"], "own"); self.assertEqual(self.r.yes("ama", i, M)["why"], "role"); self.assertTrue(self.r.yes("owner", i, M)["ok"])
        self.k._settle("m1", M); self.assertEqual(self.b.convs[a]["tags"], [], "what was there before is left alone"); c = self.ask("My refund?", "LOCST-3"); self.assertEqual(self.b.convs[c]["tags"], ["money"]); self.assertEqual(self.b.convs[b]["tags"], [])

    def test_every_step_once_the_answer_first_and_the_customer_still_waits(self):
        s = self.b.add_saved("Refund", "We look at your refund.", variants={"fr": "Nous regardons votre remboursement."})["id"]
        self.on(words="refund", then={"reply": s, "priority": "high", "label": "money", "note": "Check the receipt", "group": "money"}); c = self.ask("refund", lang="fr"); v = self.b.convs[c]
        self.assertEqual((v["priority"], v["tags"], v["handed"]), ("high", ["money"], "money")); said = [m for m in self.b.of(c) if m["kind"] == "public" and not m["from_customer"]]; self.assertEqual([(m["author"], m["text"]) for m in said], [("assistant", "Nous regardons votre remboursement.")])
        self.assertEqual(len(self.b.unanswered(c)), 1); self.k.receive("m1", "chat", "LOCST-1", "refund again", conv=c, now=T + 60); self.assertEqual(sum(m["author"] == "assistant" for m in self.b.of(c)), 1, "the same answer once to a chat")
        ev = [e["payload"] for e in self.p.c.store.of("m1", "MessagePosted")]; self.assertEqual([e["author"] for e in ev], ["customer", "assistant", "customer"]); self.assertEqual(len(self.p.c.store.of("m1", "ConversationHandedOver")), 1)
        self.assertNotIn("refund again", json.dumps(self.r.runs) + json.dumps(ev))

    def test_no_automatic_answer_while_a_person_has_the_chat(self):
        s = self.b.add_saved("Hi", "We will be with you soon.")["id"]; self.on(when="chat_waiting", minutes=5, then={"reply": s, "label": "waited"}); c = self.ask("Hello"); self.b.assign(c, "ama", M)
        self.b.calendars[0].update(offset=0, days=[1, 2, 3, 4, 5, 6, 7], open=0, close=1440); self.r.look(M + 6); self.assertFalse(any(m["author"] == "assistant" for m in self.b.of(c))); self.assertEqual(self.b.convs[c]["tags"], ["waited"]); self.assertEqual(self.r.look(M + 9), 0, "once for each mark")

    def test_pause_go_on_and_remove(self):
        i = self.on(); self.assertTrue(self.r.pause("max", i)["ok"]); a = self.ask("one"); self.assertEqual(self.b.convs[a]["tags"], []); self.assertTrue(self.r.resume("lea", i, M)["ok"]); self.k._settle("m1", M); self.assertEqual(self.b.convs[a]["tags"], [])
        b = self.ask("two", "LOCST-2"); self.assertEqual(self.b.convs[b]["tags"], ["money"]); self.assertEqual(self.r.list()[0]["ran"], 1); self.assertTrue(self.r.remove("max", i)["ok"]); self.assertEqual(self.r.list(), []); self.assertEqual(self.r.resume("max", i, M)["why"], "state")

    def test_what_cannot_be_right_is_refused(self):
        blank, own = self.b.add_saved("N", "Hello {name}")["id"], self.b.add_saved("O", "Hello", "ama")["id"]; why = lambda **k: self.rule(**k)["why"]
        self.assertEqual([why(then={"reply": blank}), why(then={"reply": own}), why(then={"note": " "}), why(words="x" * 61), why(when="chat_waiting", minutes=7), why(when="chat_solved", then={"priority": "high"}), why(when="chat_message", then={"priority": "now"})], ["blanks", "reply", "nothing", "words", "minutes", "solved", "priority"])

    def test_one_business_never_runs_anothers_rules(self):
        self.on(); self.k.of("m2").add_agent("z", "Z", "lead", ["help"]); c = self.k.receive("m2", "chat", "LOCST-1", "refund", now=T)["conv"]; self.assertEqual(self.k.of("m2").convs[c]["tags"], [])


class OneStore(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.c = self.p.chat_world; self.c.staff("shop", "ama", True, M); say = lambda conv, ref, by, cust, text, at: self.c._keep("shop", conv, ref, by, cust, text, at)
        say("one", "a1", "cust", True, "Where is my order?", M); say("two", "b1", "cust", True, "My card is 1234 and I wait", M + 1); say("one", "a2", "ama", False, "We look.", M + 2); say("other", "x1", "eve", True, "Hello", M + 3)

    def test_two_chats_of_one_customer_become_one(self):
        self.assertTrue(self.c.task("shop", "two", "b1", "ama", "ama", "Call about 1234", 20_600, 20_556)["ok"]); self.c.pin("shop", "two", "b1", "ama", M); self.assertTrue(self.c.answer_later("shop", "two", "z", "ama", "Tomorrow", M + 900, M + 5)["ok"])
        self.assertEqual(self.c.join("shop", "one", "other", "ama")["why"], "customer"); self.assertEqual(self.c.join("shop", "one", "one", "ama")["why"], "same"); self.assertEqual(self.c.join("shop", "one", "nothing", "ama")["why"], "conversation"); self.assertEqual(self.c.join("shop", "one", "two", "eve")["why"], "agent")
        self.assertTrue(self.c.join("shop", "one", "two", "ama")["ok"]); self.assertEqual([m["ref"] for m in self.c.read("shop", "one")], ["a1", "b1", "a2"]); self.assertEqual(self.c.read("shop", "two"), self.c.read("shop", "one"), "the old name leads to the same chat")
        self.assertEqual([t["conv"] for t in self.c.tasks("shop", "ama")], ["one"]); self.assertEqual(len(self.c.pins("shop", "one", "ama")), 1); self.assertEqual(self.c.join("shop", "one", "two", "ama")["why"], "same")
        self.assertEqual(self.c._one("select count(*) from cw_later where state='waiting'")[0], 0, "a planned answer to the old chat does not go out")
        self.c._keep("shop", "two", "b2", "cust", True, "Still here", M + 9); self.assertEqual(self.c.read("shop", "one")[-1]["text"], "Still here"); self.assertTrue(self.c.answer("shop", "two", "a3", "ama", "Good news", M + 10)["ok"])
        self.assertTrue(self.c.forget("shop", "one")["ok"]); self.assertEqual({m["text"] for m in self.c.read("shop", "one")}, {""}, "forgetting takes the words of both"); self.assertEqual(self.c.read("shop", "other")[0]["text"], "Hello")

    def test_a_lead_hides_a_part_for_good(self):
        self.c.task("shop", "two", "b1", "ama", "ama", "Call about 1234", 20_600, 20_556); h = lambda role="lead", part="1234", why="card", ref="b1": self.c.hide("shop", role, "two", ref, part, why, M + 5)
        from core import chat_desk as D
        why = D.RULE["hide_reasons"][0]; self.assertEqual(h("agent", why=why)["why"], "role"); self.assertEqual(h(why="because")["why"], "reason"); self.assertEqual(h(part="9999", why=why)["why"], "part"); self.assertEqual(h(ref="zz", why=why)["why"], "conversation")
        self.assertTrue(h(why=why)["ok"]); m = self.c.read("shop", "two")[0]; self.assertEqual((m["text"], m["hidden"]), ("My card is ••• and I wait", M + 5)); self.assertEqual(self.c.tasks("shop", "ama")[0]["text"], "Call about •••")
        self.assertFalse(self.c.find("shop", "ama", {"words": ["1234"], "month": None, "year": None, "channel": "", "state": "", "lang": "en"})["hits"])


if __name__ == "__main__":
    unittest.main()
