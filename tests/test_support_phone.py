"""LynkSupport on a basic phone (SUPPORT: help on every device, on every plan)."""
import json, os, subprocess, sys, unittest

from core import channels as C, support_phone as P, support_route as SR
from services.platform import Platform
from services.support_phone import BusinessDesk, LynkOmniDesk, PhoneHelp

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MON = 1799139600.0                                 # Tuesday 5 January 2027, 09:00 UTC
with open(os.path.join(ROOT, "web", "emulators", "button-phone", "strings.en.json"), encoding="utf-8") as _f: EN = json.load(_f)
with open(os.path.join(ROOT, "web", "pos", "strings.en.json"), encoding="utf-8") as _f: EN = {**json.load(_f), **EN}


class Menu(unittest.TestCase):
    def test_the_shared_cases_are_fresh(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "support_phone_vectors.py"), "--check"], capture_output=True).returncode, 0)
    def test_every_subject_of_support_is_on_the_phone_once(self): self.assertEqual(sorted(P.TOPICS), sorted(SR.REG["topics"])); self.assertEqual(len(set(P.TOPICS)), len(P.TOPICS))
    def test_every_page_fits_a_phone(self):
        c = {"name": "LynkSupport", "topics": [(x, EN[f"sup_t_{x}"]) for x in P.TOPICS], "stops": [(x, EN[f"sup_st_{x}"]) for x in SR.R["stops"]], "fast": SR.REG["fast_topics"], "sent": {"number": "LOCASE-0000-0000-0001", "by": "Tue 14:00"}, "left": 2, "pin": lambda t: "ok",
             "tickets": lambda: [{"id": str(i), "number": "LOCASE-0000-0000-0001", "about": EN["sup_t_security"], "step": EN["sup_s_waiting_for_you"], "by": "", "who": "LynkSupport", "said": "word " * 60, "may": "answer"} for i in range(9)]}
        for scr in ("menu", "write", "short", "sent", "pin", "none", "one", "answer", "saved", "stops"):
            self.assertLessEqual(len(C.render(P.page({**P.start(), "screen": scr, "id": "1"}, c), EN)), C.USSD_MAX, scr)
        for off in range(0, len(P.TOPICS), P.PER_PAGE): self.assertLessEqual(len(C.render(P.page({**P.start(), "screen": "topic", "off": off}, c), EN)), C.USSD_MAX)


class Cloud(unittest.TestCase):
    def setUp(self): self.p = Platform(); self.at = MON
    def call(self, desk, person="jean", key="s1", pin=None): return PhoneHelp(desk, person, "en", "RW", lambda k: EN[k], lambda s: str(int(s)), pin or (lambda t: {"1234": "ok", "8642": "duress"}.get(t, ("wrong", 2))), key, lambda: self.at)
    def dial(self, s, *keys):
        for k in keys: page = s.reply(k)
        return C.render(page, EN)

    def test_from_the_question_to_solved_and_not_solved_at_lynkomni(self):
        S = self.p.support; S.register_agent("ann", "support_agent", "technical"); S.set_available("ann", True); desk = LynkOmniDesk(self.p)
        said = self.dial(self.call(desk), "1", "1", "2", "The printer stops. My card 4111 1111 1111 1111"); self.assertIn("LOCASE-", said); self.assertIn(str(int(MON) + 8 * 3600), said)
        again = self.call(desk); self.dial(again, "1", "1", "2", "The printer stops"); self.assertEqual(len(desk.mine("jean", EN.get)), 1, "the network repeats its message: still one ticket")
        t = desk.mine("jean", EN.get)[0]; self.assertNotIn("4111 1111", json.dumps(desk.words(t["id"]))); self.assertEqual(S.get(t["id"])["owner"], "ann")
        with self.assertRaises(PermissionError): desk.answer("bob", t["id"], "Hello")
        desk.answer("ann", t["id"], "Switch it off and on. " * 8, MON + 60); s = self.call(desk, key="s2")
        self.assertIn("PIN", self.dial(s, "2")); self.assertNotIn("Switch", self.dial(s, "1111")); self.assertIn("Waiting for you", self.dial(s, "1234"))
        self.assertIn("Switch it off", self.dial(s, "1")); self.assertIn("off and on", self.dial(s, "9")); self.dial(s, "1", "It works now"); self.assertEqual(S.get(t["id"])["state"], "in_progress")
        S.resolve(t["id"], "ann", True); s = self.call(desk, key="s3"); self.assertIn("Not solved", self.dial(s, "2", "1234", "1")); self.dial(s, "1"); self.assertEqual(S.get(t["id"])["state"], "in_progress")

    def test_a_ticket_is_only_its_own_persons_and_duress_shows_none(self):
        desk = LynkOmniDesk(self.p); self.dial(self.call(desk), "1", "4", "4", "A private matter"); cv = desk.mine("jean", EN.get)[0]["id"]
        self.assertEqual(self.dial(self.call(desk, "kofi", "k1"), "2", "1234"), C.render([("spc_none", {}), ("ch_back", {"n": 0})], EN)); self.assertFalse(desk.say("kofi", cv, "me too", "k2", MON))
        s = self.call(desk, key="d1"); self.assertIn(EN["spc_none"], self.dial(s, "2", "8642")); self.assertTrue(s.duress)
        self.assertNotIn("private", json.dumps([e["payload"] for e in self.p.c.store.of("_support", "support.audit")]))

    def test_urgent_goes_without_the_question_how_much_it_stops_and_words_are_never_needed(self):
        desk = LynkOmniDesk(self.p); s = self.call(desk); self.assertIn(EN["spc_write"], self.dial(s, "1", "9", "2")); self.assertIn("LOCASE-", self.dial(s, "1")); self.assertIn(str(int(MON) + 900), C.render(s.page(), EN))

    def test_a_businesss_own_desk_on_the_free_plan(self):
        K = self.p.own_help; self.p.shared.set_role("kivu", "ama", "owner", "platform"); K.start("kivu", "ama", "Ama", ["en"], "Help", "Shop", 0, MON); K.do("kivu", "ama", "add_kind", {"name": "Delivery", "team": "t1", "words": ["late"]}, now=MON)
        desk = BusinessDesk(self.p, "kivu", "Kivu Fresh Market"); s = self.call(desk); self.assertIn("Kivu Fresh Market", C.render(s.page(), EN)); self.assertIn("LOCASE-", self.dial(s, "1", "1", "Where is my order"))
        self.dial(self.call(desk), "1", "1", "Where is my order"); t = K.of("kivu").tickets; self.assertEqual([(x["way"], x["customer"]) for x in t], [("help_page", "jean")])
        self.assertTrue(K.say("kivu", "ama", t[0]["id"], "It comes at three", 9, now=MON + 60)["ok"]); s = self.call(desk, key="s2"); self.assertIn("It comes at three", self.dial(s, "2", "1234", "1")); self.dial(s, "1", "Thank you"); self.assertEqual(t[0]["messages"][-1]["text"], "Thank you")

    def test_a_text_message_never_repeats_a_word_of_a_ticket(self):
        desk = LynkOmniDesk(self.p); txt = lambda t, k: C.render(self.call(desk, key=k).sms(t), EN); self.assertIn("LOCASE-", txt("1 My printer stops", "a")); self.assertNotIn("printer", txt("2", "b")); self.assertIn("Received", txt("2", "c"))
        txt("2 It is the blue one", "d"); self.assertEqual(desk.words(desk.mine("jean", EN.get)[0]["id"])[-1]["text"], "It is the blue one"); self.assertEqual(txt("hello", "e"), EN["spc_sms_help"]); self.assertEqual(txt("1", "f"), EN["spc_sms_help"])


if __name__ == "__main__":
    unittest.main()
