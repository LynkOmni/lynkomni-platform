"""What a visitor finds in a business's chat besides writing (30 December 2026): a notice until its day, the business in its own words, the place in
line, the approved answers to search in, several matters, first words of a link and the business's own websites. Sample people only."""
import json, unittest

from core import chat_visit as VI
from tests.test_chat_one_inbox import SHOP, Base, M, T

TODAY = "2026-04-13"


class Visit(Base):
    def site(self, **x): return self.c.set_site(SHOP, {"picture": "sign", "side": "right", "size": "medium", **x}, TODAY)
    def see(self, at=M, **k): return self.c.visit(self.g, at, **k)

    def test_a_notice_ends_by_itself_and_the_business_speaks_for_itself(self):
        self.assertTrue(self.site(notice={"text": " Closed on Friday ", "ends": "2026-04-14"}, about="Fresh bread", address="12 Market Street")["ok"])
        v = self.see(); self.assertEqual((v["notice"], v["about"], v["address"], v["files"], v["find"], v["line"], v["matters"], v["own"]), ("Closed on Friday", "Fresh bread", "12 Market Street", True, True, None, [], True))
        self.assertEqual(self.see(M + 1440)["notice"], "Closed on Friday"); self.assertEqual(self.see(M + 2880)["notice"], ""); self.assertTrue(v["hours"]["days"])
        for bad, why in (({"notice": {"text": "x", "ends": "2026-04-12"}}, "day"), ({"notice": {"text": "x", "ends": "2026-08-01"}}, "day"), ({"notice": {"text": "x" * 201, "ends": TODAY}}, "notice"), ({"about": "x" * 301}, "about"), ({"pages": ["contact"]}, "page"), ({"hosts": ["shop"]}, "host"), ({"pages": [f"/{n}" for n in range(11)]}, "page")):
            self.assertEqual(self.site(**bad), {"ok": False, "why": why})
        self.assertEqual(self.c.site(SHOP)["notice"]["text"], "Closed on Friday", "a refused setting changes nothing"); self.assertTrue(self.site()["ok"]); self.assertIsNone(self.c.site(SHOP)["notice"]); self.assertFalse(self.c.visit("nobody", M)["ok"])

    def test_the_notice_is_read_in_the_visitors_language_only_when_the_engine_is_sure(self):
        class Eng:
            name = "sample"
            def translate(s, texts, source, target): return [f"{target}: {x}" for x in texts]
        self.site(notice={"text": "Closed on Friday", "ends": TODAY}); self.assertEqual(self.see(lang="en")["notice"], "Closed on Friday"); self.c.words = Eng()
        got = self.see(lang="fr")["notice"]; self.assertIn("Closed on Friday", got); self.assertEqual(self.see(lang="en")["notice"], "Closed on Friday")
        class Broken:
            name = "broken"
            def translate(s, *a): raise RuntimeError("down")
        self.c.words = Broken(); self.assertEqual(self.see(lang="fr")["notice"], "Closed on Friday")

    def test_the_place_in_line_goes_forward_only_and_ends_when_somebody_has_the_chat(self):
        a, b = self.visitor("a"), self.visitor("b"); first = self.say("Hello", g=a)["conv"]; self.say("Hello", g=b, at=M + 1); self.say("Hello", at=M + 2)
        self.assertEqual(self.see(M + 3)["line"], {"place": 3, "minutes": None}); self.k.answer(SHOP, first, "ama", "Hello", now=T + 240); self.assertEqual(self.see(M + 5)["line"]["place"], 2)
        c = self.see()["matters"][0]["conv"]; self.k.answer(SHOP, c, "ama", "Hello", now=T + 360); self.assertIsNone(self.see(M + 7)["line"])

    def test_two_matters_are_two_chats_of_one_visitor(self):
        self.assertEqual(self.c.new_matter(self.g, "An invoice")["why"], "first_matter"); one = self.say("Is my cake ready?")["conv"]
        self.assertEqual(self.c.new_matter(self.g, " ")["why"], "empty"); self.assertEqual(self.c.new_matter(self.g, "x" * 61)["why"], "long"); self.assertTrue(self.c.new_matter(self.g, "An invoice")["ok"]); self.assertEqual(len(self.b.convs), 1, "it opens with its first message")
        two = self.say("Please send it", "2", M + 2)["conv"]; self.assertNotEqual(one, two); self.assertEqual(self.b.convs[self.b.pages[two]]["subject"], "An invoice"); self.assertEqual([(m["subject"], m["on"]) for m in self.see()["matters"]], [("", False), ("An invoice", True)])
        self.assertTrue(self.c.go_matter(self.g, one)["ok"]); self.assertFalse(self.c.go_matter(self.visitor("x"), one)["ok"]); self.assertEqual(self.say("And the candles?", "3", M + 4)["conv"], one); self.same(one); self.same(two)
        self.k.answer(SHOP, one, "ama", "Yes", now=T + 300); self.k.answer(SHOP, two, "ama", "Sent", now=T + 300); self.assertEqual([len(self.page(x)) for x in (one, two)], [3, 2]); self.same(one); self.same(two)
        self.assertNotIn("An invoice", json.dumps([e["payload"] for t in ("ConversationOpened", "GuestChatOpened", "MessagePosted") for e in self.facts_(t)]))
        self.assertTrue(self.c.forget(SHOP, two)["ok"]); self.assertNotIn("An invoice", "\n".join(self.p.c.store.db.iterdump()).replace("pii", "")); self.assertEqual(len([x for x in self.page(one) if x[0]]), 3, "the other matter stays")
    def facts_(self, t): return self.p.c.store.of(SHOP, t)

    def test_the_business_writes_first_once_and_keeps_nothing(self):
        hi = {"text": " Can we help you choose? ", "page": "/cakes", "after": 15}; self.assertEqual(self.site(greet={**hi, "page": "cakes"})["why"], "greet_page"); self.assertEqual(self.site(greet={**hi, "after": 3})["why"], "choice"); self.assertEqual(self.site(greet={**hi, "text": "x" * 161})["why"], "greet"); self.assertTrue(self.site(greet=hi)["ok"])
        before = list(self.p.c.store.db.iterdump()); g = lambda *a, **k: self.c.greeting(SHOP, *a, **k); self.assertEqual([g("/cakes/new", 15, M), g("/cakes", 14, M), g("/", 99, M)], ["Can we help you choose?", "", ""])
        self.b.calendars[0] = {**self.b.calendars[0], "days": [2], "open": 480, "close": 1080}; self.assertEqual([g("/cakes", 99, M), g("/cakes", 99, M + 1440 + 480), g("/cakes", 99, M + 1440 + 1080)], ["", "Can we help you choose?", ""]); self.assertEqual(before, list(self.p.c.store.db.iterdump()), "showing it is kept nowhere")
        c = self.c.guest_write(self.g, "1", "Yes please", M + 2000, greeted=True)["conv"]; self.assertEqual(self.b.convs[self.b.pages[c]]["subject"], "Can we help you choose?"); self.assertEqual([x[0] for x in self.page(c)], ["Yes please"]); self.assertTrue(self.site()["ok"]); self.assertEqual(g("/cakes", 99, M + 1440 + 480), "")

    def test_only_so_many_open_matters_and_a_pause_holds_for_all_of_them(self):
        self.say("One")
        for n in range(2, 6): self.assertTrue(self.c.new_matter(self.g, f"Matter {n}")["ok"]); self.say("Hello", str(n), M + n * 2)
        self.assertEqual(self.c.new_matter(self.g, "One more")["why"], "matters"); c = self.see()["matters"][0]["conv"]; self.k.answer(SHOP, c, "ama", "Done", now=T + 900); [self.k.move(SHOP, c, "ama", state=x, now=T + 900) for x in ("solved", "closed")]; self.assertTrue(self.c.new_matter(self.g, "One more")["ok"])
        h = self.visitor("h"); self.say("Hi", g=h)
        for n in range(1, 5): r = self.say("You are an idiot", f"h{n}", M + n * 2, h)
        self.assertFalse(r["ok"]); self.c.new_matter(h, "Another"); self.assertFalse(self.say("Hello again", "h9", M + 9, h)["ok"])

    def test_first_words_wait_in_the_box_and_are_never_sent(self):
        self.assertEqual(self.c.add_link(SHOP, "window", "Table 4", "x" * 201)["why"], "first"); i = self.c.add_link(SHOP, "window", "Table 4", " I am at table 4 ")["id"]; r = self.c.scan(SHOP, i, "d", "en", M)
        self.assertEqual(r["first"], "I am at table 4"); self.assertEqual(self.c.scan(SHOP, i, "d", "en", M + 1)["first"], "I am at table 4"); self.assertEqual(len(self.b.convs), 0)
        self.say("Hello", g=r["guest"]); self.assertNotIn("first", self.c.scan(SHOP, i, "d", "en", M + 2)); self.assertNotIn("first", self.c.scan(SHOP, self.link, "e", "en", M))

    def test_only_approved_answers_are_found_and_what_was_looked_for_is_kept_nowhere(self):
        a = self.p.chat_auto.answers(SHOP); self.assertEqual(self.c.find_answers(self.g, "sunday"), []); card = {"id": "k1", "title": "Sunday", "texts": {"fr": {"ask": ["Quand ouvrez-vous le dimanche"], "answer": "De 8 h à 12 h"}}}
        a.live, a.on = {"cards": [card]}, True; self.assertEqual([x["answer"] for x in self.c.find_answers(self.g, "ouvrez dimanche zebra")], ["De 8 h à 12 h"]); self.assertEqual(self.c.find_answers(self.g, "météo"), []); self.assertNotIn("zebra", "\n".join(self.p.c.store.db.iterdump()))
        self.site(find=False); self.assertEqual(self.c.find_answers(self.g, "dimanche"), []); self.site(); a.on = False; self.assertEqual(self.c.find_answers(self.g, "dimanche"), [])

    def test_a_visitor_from_another_website_is_told_and_never_refused(self):
        self.assertTrue(self.site(hosts=["https://www.Shop.example/a"], pages=["/contact"], hide_closed=True, files=False)["ok"]); x = self.c.site(SHOP); self.assertEqual((x["hosts"], x["pages"], x["hide_closed"], x["files"]), (["shop.example"], ["/contact"], True, False))
        self.assertTrue(self.see(came_from="https://shop.example/x")["own"]); self.assertFalse(self.see(came_from="https://other.example")["own"]); self.assertTrue(self.see()["own"]); self.assertTrue(self.say("Hello")["ok"])

    def test_the_rules_say_what_they_do(self):
        self.assertNotRegex(json.dumps(VI.RULE["code_when"]), r"cookie|localStorage|fetch|XMLHttp|sendBeacon|https?:"); self.assertNotRegex(VI.RULE["code_when"], r"</?[a-z]")


class VisitKept(Base):
    """The matters are all there after the cloud starts again."""
    see = Visit.see
    def test_after_a_new_start(self):
        import os, tempfile
        with tempfile.TemporaryDirectory() as d:
            self.path = os.path.join(d, "x.db"); self.setUp(); one = self.say("First")["conv"]; self.c.new_matter(self.g, "An invoice"); two = self.say("Second", "2", M + 2)["conv"]; self.start()
            self.assertEqual([m["subject"] for m in self.see()["matters"]], ["", "An invoice"]); self.assertEqual(set(self.b.pages), {one, two}); self.k.answer(SHOP, one, "ama", "Yes", now=T + 300); self.same(one); self.same(two); self.p.c.store.db.close()


if __name__ == "__main__": unittest.main()
