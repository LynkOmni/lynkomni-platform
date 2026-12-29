"""Hurtful messages are covered for the team (core/chat_cover.py, services/chat_world.py covered, cover_words, cover_for_me). Sample people only."""
import unittest

from core import chat_cover as V
from core.inbox import Inbox
from services.platform import Platform


class Cover(unittest.TestCase):
    def test_only_whole_words_and_never_an_ordinary_sentence(self):
        for t in ("Thank you for your kind words", "This coupon is worthless", "Our skill you know", "Will it hurt you to wait? No", "Where is my order?"): self.assertEqual(V.cover(t), "", t)
        self.assertEqual(V.cover("Answer me, YOU  idiot!"), "abuse"); self.assertEqual(V.cover("I will kill you"), "threat")

    def test_every_language_of_the_pages_has_its_own_words(self):
        import glob, os
        packs = {os.path.basename(f)[:-5] for f in glob.glob(os.path.join(os.path.dirname(__file__), "..", "web", "office", "i18n", "*.json"))}
        self.assertEqual(packs - set(V.RULE["words"]), set())
        for lang, words in V.RULE["words"].items():
            for w in words: self.assertEqual(V.cover(f"{w}!"), "abuse", (lang, w))

    def test_a_cry_for_help_is_never_covered(self): self.assertEqual(V.cover("You idiot, I want to end my life"), "")

    def test_a_business_adds_its_own(self):
        self.assertEqual(V.cover("What a crook"), ""); self.assertEqual(V.cover("What a CROOK!", ["crook"]), "abuse"); self.assertEqual(V.own_words(["ab"])["why"], "length")


class Lead(unittest.TestCase):
    def test_a_lead_with_room_takes_the_chat_and_nobody_else_can_be_asked(self):
        b = Inbox(); b.add_agent("lea", "Lea", "lead", [], [], ["en"], {"chat": 1}); b.add_agent("ama", "Ama", "agent", [], [], ["en"], None); b.add_agent("zed", "Zed", "observer", [], [], [], None)
        for p in ("lea", "ama"): b.set_status(p, "online", 0, None)
        one, two = (b.open("chat", f"c{n}", "", "en", "Order", 1)["id"] for n in (1, 2)); b.assign(one, "ama", 1); b.assign(two, "ama", 1)
        self.assertEqual(b.to_lead(one, "zed", "Please", 2)["why"], "role"); self.assertEqual(b.to_lead(one, "ama", " ", 2)["why"], "note")
        self.assertEqual(b.to_lead(one, "ama", "Please take it", 2), {"ok": True, "to": "lea"}); self.assertEqual(b.convs[one]["assignee"], "lea")
        self.assertEqual(b.to_lead(two, "ama", "Please take it", 2)["why"], "lead", "she has room for one"); self.assertEqual(b.convs[two]["assignee"], "ama", "and the chat stays where it is")


class Cloud(unittest.TestCase):
    def test_covered_for_who_wants_it_and_the_words_stay(self):
        p = Platform(); w = p.chat_world; w.staff("shop", "ama", True, 0); w.staff("shop", "ben", True, 0)
        link = w.cover_words("shop", "manager", ["Crook", "crook "]); self.assertEqual(link, {"ok": True, "words": ["crook"]}); self.assertEqual(w.cover_words("shop", "cashier", [])["why"], "role")
        self.assertEqual(w.cover_words("shop", "owner", ["ab"])["why"], "length"); self.assertEqual(w.cover_words("shop", "owner")["words"], ["crook"], "a refused list changes nothing")
        for n, t in enumerate(("Hello", "You crook", "You idiot")):
            with w.db: w.db.execute("insert into cw_msg(business, conv, ref, customer, by_whom, words, at) values('shop','c1',?,1,'g',?,1)", (f"m{n}", p.vault.put("c1", "chat_words", t)))
        self.assertEqual(w.covered("shop", "ama", "c1"), {"m1": "abuse", "m2": "abuse"}); self.assertEqual(w.covered("shop", "stranger", "c1"), {})
        self.assertTrue(w.cover_for_me("shop", "ama", False)["ok"]); self.assertEqual(w.covered("shop", "ama", "c1"), {}); self.assertEqual(len(w.covered("shop", "ben", "c1")), 2, "one person's choice is only theirs")
        w.cover_for_me("shop", "ama", True); self.assertEqual(len(w.covered("shop", "ama", "c1")), 2)


class Reminders(unittest.TestCase):
    def test_reminded_a_last_time_then_paused_and_a_wrong_one_taken_back(self):
        st = V.new(); step = lambda m, at: V.step(st, m, at, 2, 15)
        self.assertEqual([step("a", 10), step("b", 10), step("c", 12), step("d", 20)], ["remind", "", "last", "pause"], "b was written before the reminder could be read"); self.assertEqual(st["until"], 35)
        self.assertEqual((V.may_write(st, 34, "Hello"), V.may_write(st, 34, "I want to end my life"), V.may_write(st, 35, "Hello")), ("paused", "", ""))
        self.assertTrue(V.mistake(st, "d")); self.assertEqual(V.may_write(st, 21, "Hello"), ""); self.assertEqual(V.step(st, "e", 20 + 31 * 1440, 2, 15), "remind", "forgotten after 30 days")

    def test_where_a_chat_cannot_be_paused_a_lead_takes_over(self):
        st = V.new(); self.assertEqual([V.step(st, str(n), n * 5, 1, 15, False) for n in range(3)], ["polite", "lead", "lead"]); self.assertEqual(st["until"], 0)

    def test_the_cloud_judges_for_itself(self):
        p = Platform(); w = p.chat_world; w.staff("shop", "ama", True, 0); link = w.add_link("shop", "window", "Window")["id"]; g = w.scan("shop", link, "phone-1", "fr", 100)["guest"]
        r = w.guest_write(g, "1", "You idiot", 100); conv = r["conv"]; self.assertEqual(r["told"], {"step": "remind", "minutes": 15, "until": 0}); self.assertNotIn("told", w.guest_write(g, "1", "You idiot", 100), "sent twice, told once")
        self.assertEqual(w.guest_write(g, "2", "You idiot", 105)["told"]["step"], "last"); self.assertEqual(w.guest_write(g, "3", "You idiot", 110)["told"], {"step": "pause", "minutes": 15, "until": 125})
        self.assertEqual(w.guest_write(g, "4", "Hello", 111), {"ok": False, "why": "paused", "until": 125}); self.assertTrue(w.guest_write(g, "5", "I want to end my life", 112)["ok"])
        self.assertTrue(w.says_mistake(g)["ok"]); self.assertEqual(w.to_look_at("shop", "manager", 113), [{"conv": conv, "why": "says"}]); self.assertEqual(w.to_look_at("shop", "cashier", 113), [])
        self.assertTrue(w.not_hurtful("shop", conv, f"{g}|3", "ama", 114)["taken_back"]); self.assertTrue(w.guest_write(g, "6", "Hello", 115)["ok"]); self.assertEqual(w.told("shop", conv)[-1]["step"], "sorry")
        self.assertEqual(w.end_chats("shop", "cashier", conv, True, 116)["why"], "role"); self.assertTrue(w.end_chats("shop", "owner", conv, True, 116)["ok"]); self.assertEqual(w.guest_write(g, "7", "Hello", 117)["why"], "ended")
        self.assertTrue(w.end_chats("shop", "owner", conv, False, 118)["ok"]); self.assertTrue(w.guest_write(g, "8", "You pumpkin", 119)["ok"]); self.assertEqual(w.remind("shop", conv, f"{g}|8", "ama", 120)["told"]["step"], "remind"); self.assertFalse(w.remind("shop", conv, f"{g}|8", "ama", 121)["ok"])

    def test_a_business_chooses_and_never_past_the_rules(self):
        w = Platform().chat_world; self.assertEqual(w.manners("shop", "owner", warnings=3, pause=60), {"ok": True, "auto": True, "warnings": 3, "pause": 60}); self.assertEqual(w.manners("shop", "owner", pause=999)["why"], "choice")
        w.cover_words("shop", "owner", ["crook"]); self.assertEqual(w.manners("shop", "manager")["pause"], 60, "the words and the choices are kept apart"); self.assertEqual(w.manners("shop", "cashier")["why"], "role")


class Desk(unittest.TestCase):
    def test_the_support_desk_hears_every_kind_of_button_it_draws(self):
        """Its page threw every stc: press away, so covering, a rest and practice did nothing."""
        import os, re
        root = os.path.join(os.path.dirname(__file__), ".."); read = lambda *p: open(os.path.join(root, *p), encoding="utf-8").read()
        drawn = {a for f in ("supportteam", "supportdesk", "ticketboard", "supportleadview") for a in re.findall(r'data-act="(\w+):|`(stc|sud):', read("ts", "src", f + ".ts")) for a in a if a}
        gate = re.search(r'  if \((area !== "\w+"(?: && area !== "\w+")*)\) return;', read("web", "emulators", "support-desk", "app.ts")).group(1); self.assertEqual(drawn - set(re.findall(r'"(\w+)"', gate)), set())


if __name__ == "__main__": unittest.main()
