"""LynkChat's assistant, news draft and rating in the cloud (services/chat_automations.py, core/chat_answers.py). Sample people only; figures worked by hand."""
import json, re, unittest

from core.chat_answers import plain, tokens
from services.emails import SandboxEmailDoor
from services.platform import Platform
from tools import chat_answers_vectors as V

M = 29_600_640                                                           # Monday 13 April 2026, 00:00 UTC, in minutes
T, SHOP = M * 60, "m-shop"


class ChatAutomations(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.k, self.a = self.p.contact, self.p.chat_auto; self.p.billing.set_plan(SHOP, "lynkchat", "pro")
        def do(name, *x): return V.step(self.k.of(SHOP), self.a.answers(SHOP), name, list(x), M)
        V.setup(do); self.assertTrue(self.a.answers(SHOP).on)
    def ask(self, text, conv=None, at=T, who="LOCST-1", lang="en", ch="chat"): return self.k.receive(SHOP, ch, who, text, lang, conv=conv, now=at)["conv"]
    def said(self, conv): return [x["text"] for x in self.k.of(SHOP).of(conv) if x["author"] == "assistant"]
    def ran(self, aid): return [r for r in self.p.flow.history(SHOP) if r["automation"] == aid]
    def close(self, conv, at):
        self.k.move(SHOP, conv, "ama", state="solved", now=at); self.k.move(SHOP, conv, "ama", state="closed", now=at)

    def test_the_kept_cases_are_those_of_the_engine(self):
        self.assertEqual(json.loads(json.dumps(V.story(0, 90))), json.load(open(V.OUT, encoding="utf-8"))["stories"][0])
        self.assertEqual((plain("  ٢ Kg!"), tokens("営業 時間", "ja")), ("2 kg", {"営業", "業時", "時間"}))

    def test_it_answers_at_once_says_what_it_is_and_follows_up(self):
        c = self.ask("What time do you open?"); self.assertEqual(self.said(c), ["I am the shop's assistant, not a person.\nWe open at 8."])
        self.ask("delivery price", c, T + 60); self.assertEqual(self.said(c)[1:], ["Delivery is 1,000."])                    # greeted once only
        self.ask("Thanks", c, T + 120); self.assertEqual((self.k.of(SHOP).convs[c]["state"], len(self.ran("chat-assistant-answer"))), ("solved", 3))
        ev = [e["payload"] for e in self.p.c.store.of(SHOP, "MessagePosted")]; self.assertEqual([e["author"] for e in ev], ["customer", "assistant", "customer", "assistant", "customer"])
        for w in ("open", "Delivery", "LOCST"): self.assertNotIn(w, json.dumps(ev))

    def test_it_passes_on_and_never_speaks_over_a_person(self):
        c = self.ask("I want a refund"); self.assertEqual(self.said(c), ["I am the shop's assistant, not a person.\nA person will answer you."]); self.assertEqual(self.ran("chat-assistant-answer")[0]["did"]["reason"], "person_topic")
        self.k.answer(SHOP, c, "ama", "I am here", now=T + 60); self.ask("What time do you open?", c, T + 120); self.assertEqual(len(self.said(c)), 1)
        d = self.ask("What time do you open?", ch="phone"); self.assertEqual(self.said(d), [])

    def test_off_means_off(self):
        self.p.flow.set_off(SHOP, "chat-assistant-answer"); self.assertEqual(self.said(self.ask("What time do you open?")), []); self.p.flow.set_off(SHOP, "chat-assistant-answer", False)
        self.a.answers(SHOP).switch_on(False, "lea", M); self.assertEqual(self.said(self.ask("What time do you open?", who="LOCST-2")), [])
        self.a.answers(SHOP).switch_on(True, "lea", M); self.p.billing.set_plan(SHOP, "lynkchat", "free"); self.assertEqual(self.said(self.ask("What time do you open?", who="LOCST-3")), [])

    def test_a_quiet_customer_is_counted_apart(self):
        c = self.ask("What time do you open?"); self.p.flow.tick("hourly", [SHOP], now=T + 86400 - 60); self.assertEqual(self.k.of(SHOP).convs[c]["state"], "pending")
        self.p.flow.tick("hourly", [SHOP], now=T + 86400 + 3600); r = self.a.answers(SHOP).report(); self.assertEqual((r["quiet"], r["confirmed"]), (1, 0))

    def follow(self, *people, child=()):
        for x in people: self.p.chat_world.person(x, "Africa/Kigali", x in child); self.p.chat_world.follow(x, SHOP, "news", True)

    def test_news_is_a_draft_until_a_person_sends_it_and_reaches_only_followers(self):
        self.follow("ann", "ben", "eva", "ivo", "kim", "joy", child=("joy",)); self.p.chat_world.person("zoe", "Africa/Kigali")
        r = self.p.flow.user_action(SHOP, "announcement", {"text": "New bread on Friday. Card 4111 1111 1111 1111", "by": "ama"}, now=T)[0]; self.assertEqual(r["readers"], 5)      # Joy is a child
        self.assertEqual(self.a.news_for("ann"), []); self.assertNotIn("4111 1111", self.a.news(SHOP, r["news"])["text"]); self.assertNotIn("bread", json.dumps(self.p.flow.drafts(SHOP)))
        with self.assertRaises(PermissionError): self.a.send_news(SHOP, r["news"], "assistant", M)
        self.assertEqual(self.a.send_news(SHOP, r["news"], "lea", M)["why"], "sender"); self.p.chat_world.sender(SHOP, ["a" * 64], M)
        self.assertTrue(self.a.send_news(SHOP, r["news"], "lea", M + 1)["ok"]); self.assertTrue(self.a.send_news(SHOP, r["news"], "lea", M + 2)["again"])
        self.assertTrue(self.a.news_for("ann")[0]["text"].startswith("New bread on Friday.")); self.assertEqual([self.a.news_for(x) for x in ("joy", "zoe")], [[], []])
        self.p.chat_world.follow("ann", SHOP, "news", False); self.assertEqual(self.a.news_for("ann"), [])

    def test_few_followers_are_never_counted_out_loud(self):
        self.follow("ann"); self.assertIsNone(self.p.flow.user_action(SHOP, "announcement", {"text": "Hello", "by": "ama"}, now=T)[0]["readers"])

    def test_a_rating_is_offered_once_and_shown_from_five(self):
        for n in range(5):
            c = self.ask("I want a refund", who=f"LOCST-{n}"); self.close(c, T + 600); self.assertEqual(self.a.rating_waiting(f"LOCST-{n}", M + 20), [{"business": SHOP, "conversation": c}])
            self.assertFalse(self.a.rate(f"LOCST-{n}", c, 6, M + 20)["ok"]); self.assertFalse(self.a.rate("LOCST-9", c, 5, M + 20)["ok"])
            if n == 4: self.assertEqual(self.a.ratings(SHOP, M, M + 1440), {"asked": 5, "answered": 4, "scores": None})
            self.assertTrue(self.a.rate(f"LOCST-{n}", c, [5, 5, 4, 1, 5][n], M + 20)["ok"]); self.assertFalse(self.a.rate(f"LOCST-{n}", c, 5, M + 21)["ok"])
        self.assertEqual(self.a.ratings(SHOP, M, M + 1440), {"asked": 5, "answered": 5, "scores": [1, 0, 0, 1, 3]})
        c = self.ask("I want a refund", who="LOCST-0", at=T + 29 * 86400); self.close(c, T + 29 * 86400 + 60); self.assertEqual(self.a.rating_waiting("LOCST-0", M + 29 * 1440 + 2), [])      # asked 29 days ago

    def test_no_rating_after_something_harmful_or_beside_a_survey(self):
        c = self.ask("I will kill you"); self.close(c, T + 60); self.assertEqual(self.a.rating_waiting("LOCST-1", M + 2), [])
        self.p.flow.set_on(SHOP, "survey-after-chat"); self.p.survey.open_after = lambda m, w: "sv-1"; self.p.survey.ask_after = lambda *a, **k: None
        d = self.ask("I want a refund", who="LOCST-2"); self.close(d, T + 60); self.assertEqual(self.a.rating_waiting("LOCST-2", M + 2), [])

class SideChatByEmail(unittest.TestCase):
    """A supplier with no account answers by email (CHT-33 beyond LynkOmni): neither side ever sees the customer."""
    def setUp(self):
        self.p = Platform(); self.c = self.p.chat_world; self.p.billing.set_plan(SHOP, "lynkchat", "max"); self.door = SandboxEmailDoor(); self.ref = self.p.vault.put("sup-1", "email", "mill@example.com")
        self.conv = self.c.guest_write(self.c.scan(SHOP, self.c.add_link(SHOP, "window", "Window")["id"], "phone-1", "en", M)["guest"], "1", "Jane here, is the blue rice in?", M)["conv"]
        self.i = self.c.side_open(SHOP, self.conv, "email", self.ref, "fr")["id"]
    def staff(self, text): self.assertTrue(self.c.side_write(self.i, ("staff", SHOP), "ama", text, M)["ok"])
    def lines(self): return [(x["by"], x["text"]) for x in self.c.side_for_staff(SHOP, self.conv)[0]["lines"]]
    def token(self, n=-1): return re.search(r"reply\+(.+)@", self.door.sent[n][1]["Reply-To"])[1]

    def test_the_question_goes_once_and_names_no_customer(self):
        self.assertEqual(self.c.side_mail(self.i, self.door, T), "nothing"); self.staff("Do you have ten bags of rice?\nBefore Friday? PIN 4821"); self.assertEqual(self.c.side_mail(self.i, self.door, T, "Rice Shop"), "sent")
        self.assertEqual(self.c.side_mail(self.i, self.door, T), "nothing"); m = self.door.sent[0][1]; page = m.get_body(("plain",)).get_content()
        self.assertEqual((m["To"], m["Subject"]), ("mill@example.com", "Une question pour vous : répondez simplement à cet e-mail")); self.assertIn("Do you have ten bags of rice? Before Friday?", page)
        for w in ("Jane", "blue", "4821", self.conv): self.assertNotIn(w, m.as_string())

    def test_the_answer_lands_in_its_own_side_chat_once(self):
        self.staff("Ten bags?"); self.c.side_mail(self.i, self.door, T); t = self.token(); body = "Yes, ten bags.\nOn Friday.\n\nOn Monday Rice Shop wrote:\n> Ten bags?"
        for _ in range(2): self.assertEqual(self.p.message_desk.reply_email(t, body, T + 60, event_id="mail-1")["lands_in"], "side_thread")
        self.assertEqual(self.lines(), [("ama", "Ten bags?"), ("supplier", "Yes, ten bags.\nOn Friday.")]); self.assertEqual(len(self.c.read(SHOP, self.conv)), 1)       # the customer's chat has only the customer's words
        ev = json.dumps([e["payload"] for e in self.p.c.store.of(SHOP, "MessageReplied")]); self.assertNotIn("bags", ev); self.assertNotIn("mill", ev)
        self.assertEqual(self.c.side_mail(self.i, self.door, T + 120), "nothing")                                                                                         # the answer itself is never sent back

    def test_old_or_wrong_addresses_and_plans_are_refused(self):
        self.staff("Ten bags?"); self.c.side_mail(self.i, self.door, T); self.assertEqual(self.p.message_desk.reply_email(self.token(), "Yes", T + 91 * 86400)["state"], "refused"); self.assertEqual(self.p.message_desk.reply_email("x", "Yes", T)["state"], "refused")
        self.assertEqual(self.c.side_open(SHOP, self.conv, "email", "mill@example.com")["why"], "vault"); self.p.billing.set_plan(SHOP, "lynkchat", "free"); self.assertEqual(self.c.side_open(SHOP, self.conv, "email", self.ref)["why"], "plan")

    def test_what_could_not_go_is_tried_again(self):
        self.staff("Ten bags?"); down = SandboxEmailDoor(down=True); self.assertEqual(self.c.side_mail(self.i, down, T), "not_taken"); self.assertEqual(self.c.side_mail(self.i, SandboxEmailDoor(found={}), T), "no_proof")
        self.assertEqual(self.c.side_mail(self.i, self.door, T), "sent")

class SenderCases(unittest.TestCase):
    def test_staff_see_counts_and_a_second_look_needs_someone_else(self):
        c = Platform().chat_world; c.sender("prize.club", ["a" * 64], M - 3 * 1440); c.sender("prize.club2", ["a" * 64], M - 1440); c.sender("good.shop", ["b" * 64], M)
        for _ in range(10): c.report("prize.club")
        row = {"sender": "prize.club", "days": 3, "sent": 0, "reports": 10, "linked": 2, "new_people_a_day": 50, "asks_again": False, "decided_by": None}
        self.assertEqual(c.sender_cases(M), [row]); c.decide("prize.club", "sami", True); self.assertEqual(c.sender_cases(M), [])
        c.ask_again("prize.club"); self.assertEqual(c.sender_cases(M), [{**row, "asks_again": True, "decided_by": "sami"}]); self.assertEqual(c.hear("prize.club", "sami", True)["why"], "same_person")
        self.assertTrue(c.hear("prize.club", "eva", True)["ok"]); self.assertEqual(c.sender_cases(M), [])


if __name__ == "__main__":
    unittest.main()
