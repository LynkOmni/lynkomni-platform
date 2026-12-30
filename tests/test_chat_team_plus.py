"""The team's side of the second walk (30 December 2026): planned news, the big screen, working hours, the status of several people, proposed labels
and the customer's orders beside the chat. Sample people only."""
import json, unittest

from tests.test_chat_one_inbox import SHOP, Base, M, T

DAY = 1440


class Team(Base):
    def setUp(self):
        super().setUp(); self.b.add_agent("ben", "Ben Sample"); self.b.add_agent("eye", "Eye Sample", "observer"); self.k.status(SHOP, "ama", "online", now=T)
    def do(self, by, step, value=None, conv=None, at=M): return self.k.team(SHOP, by, step, value, conv, now=at * 60)
    def one(self, i): return self.b.agents[i]["status"]

    def test_hours_end_softly_and_nobody_is_shown_who_is_not_there(self):
        h = {"days": [1, 2, 3, 4, 5], "open": 480, "close": 1020, "offset": 0}; self.assertEqual(self.do("ama", "hours", {"person": "ama", "hours": h})["why"], "role"); self.assertEqual(self.do("lea", "hours", {"person": "ama", "hours": {**h, "close": 400}})["why"], "hours")
        self.b.set_status("ama", "offline", M); self.assertTrue(self.do("lea", "hours", {"person": "ama", "hours": h})["ok"]); self.b.tick(M + 479); self.b.tick(M + 480); self.assertEqual(self.one("ama"), "offline", "her hours began, but LynkChat is not open")
        self.assertTrue(self.do("ama", "here", {"yes": True}, at=M + 490)["online"]); self.assertEqual(self.one("ama"), "online"); c = self.say("Hello", at=M + 1015)["conv"]; self.b.route(M + 1015); self.assertTrue(self.b.accept(c, "ama", M + 1015)["ok"]); self.b._active("ama", M + 1019)
        self.b.tick(M + 1019); self.b.tick(M + 1020); self.assertEqual((self.one("ama"), self.b.convs[c]["assignee"]), ("online", "ama"), "she finishes what she began"); d = self.say("Me too", at=M + 1021, g=self.visitor("two"))["conv"]; self.b.route(M + 1021); self.assertIsNone(self.b.convs[d]["offered"], "no new chat")
        self.b.set_state(c, "solved", "ama", M + 1022); self.b.tick(M + 1023); self.assertEqual(self.one("ama"), "offline"); self.b.tick(M + DAY + 480); self.assertEqual(self.one("ama"), "online", "she is there, so the next day begins by itself")
        self.assertNotRegex(json.dumps(self.b.agents["ama"]), "late|early", "being late is written nowhere")

    def test_a_status_by_hand_counts_and_shifts_stand_before_hours(self):
        self.do("lea", "hours", {"person": "ama", "hours": {"days": [1], "open": 0, "close": 60, "offset": 0}}); self.b.tick(M + 1); self.do("lea", "shifts", {"person": "ama", "shifts": [[M + 100, M + 200]]}); self.assertEqual(self.do("ama", "shifts", {"person": "ama", "shifts": None})["why"], "role")
        self.b.tick(M + 2); self.b._active("ama", M + 90); self.b.set_status("ama", "online", M + 90); self.b.tick(M + 91); self.assertEqual(self.one("ama"), "online"); self.b.tick(M + 100); self.b._active("ama", M + 200); self.b.tick(M + 200); self.assertEqual(self.one("ama"), "offline")

    def test_several_people_at_once_and_each_is_told(self):
        self.assertEqual(self.do("ama", "status_many", {"people": ["ben"], "status": "away"})["why"], "role"); r = self.do("lea", "status_many", {"people": ["ama", "ben", "ben", "lea", "eye", "zoe"], "status": "away"}); self.assertEqual((r["done"], [x[0] for x in r["left"]]), (["ama", "ben", "lea"], ["eye", "zoe"]))
        self.assertEqual(self.b.agents["ama"]["told"]["by"], "lea"); self.assertIsNone(self.b.agents["lea"].get("told")); self.assertEqual(self.facts("AlertSent")[-1]["detail"], {"to": ["ama", "ben"], "by": "lea"}); self.do("ama", "told_read"); self.assertIsNone(self.b.agents["ama"]["told"])

    def test_labels_only_by_the_businesss_own_words_and_a_person_adds_them(self):
        c = self.say("I want my money back")["conv"]; self.assertEqual(self.do("ama", "proposed", conv=c)["labels"], []); self.assertEqual(self.do("ama", "label_words", {"label": "Refund", "words": ["money back"]})["why"], "role"); self.do("lea", "label_words", {"label": "Refund", "words": ["refund", " money  back "]})
        self.assertEqual(self.do("ama", "proposed", conv=c)["labels"], ["Refund"]); self.assertEqual(self.b.convs[c]["tags"], []); self.do("ama", "not_label", {"label": "refund"}, c); self.assertEqual(self.do("ama", "proposed", conv=c)["labels"], []); d = self.say("Refund please", g=self.visitor("d"))["conv"]; self.b.add_label(d, "Refund", "ama"); self.assertEqual(self.do("ama", "proposed", conv=d)["labels"], [])

    def test_the_big_screen_has_numbers_only(self):
        self.k.status(SHOP, "ama", "offline", now=T); self.say("My name is Zebra"); r = self.do("ama", "big", at=M + 7); self.assertEqual((r["waiting"], r["longest"], r["online"]), (1, 7, 0)); self.assertNotRegex(json.dumps(r), "Zebra|Ama|Lea|ama|lea")

    def test_orders_stand_beside_a_known_customers_chat_and_never_a_visitors(self):
        o = {"merchant": SHOP, "buyer": "aline", "code": "K7", "step": "placed", "total": 500, "currency": "USD", "placed_at": T, "way": "pickup", "pay": "cash"}; self.p.market.orders["o1"] = o; self.p.market.orders["o2"] = {**o, "merchant": "other", "code": "X"}; self.p.market.orders["o3"] = {**o, "buyer": "bo", "code": "Y"}
        c = self.b.open("chat", "aline", SHOP, "en", "", M)["id"]; r = self.k.orders(SHOP, "ama", c, now=T + 5); self.assertEqual(([x["code"] for x in r["rows"]], r["at"], r["from"]), (["K7"], T + 5, "LynkMarket")); self.assertNotIn("aline", json.dumps(r)); self.assertEqual(self.k.orders(SHOP, "ama", self.say("Hi")["conv"])["rows"], []); self.assertFalse(self.k.orders(SHOP, "nobody", c)["ok"])

    def test_planned_news_and_offers_at_each_readers_own_hour(self):
        w = self.c; w.sender(SHOP, [], M) if hasattr(w, "sender") else w.db.execute("insert into cw_sender(id, since) values(?,?)", (SHOP, M))
        for n, z in (("aya", "Asia/Tokyo"), ("ben", "Africa/Douala"), ("cy", "America/New_York")): w.person(n, z); w.follow(n, SHOP, "news", True); w.follow(n, SHOP, "offers", True)
        wall = M + DAY + 540; self.assertEqual(w.plan_news(SHOP, "agent", "news", "x", wall, "ama", M)["why"], "role"); self.assertEqual(w.plan_news(SHOP, "lead", "news", "x", M, "lea", M)["why"], "past"); n = w.plan_news(SHOP, "lead", "news", "We moved to Zebra Street", wall, "lea", M)["id"]; o = w.plan_news(SHOP, "lead", "offers", "Bread at half price", wall, "lea", M)["id"]
        self.assertEqual(w.news_tick(wall - 541), []); self.assertEqual([x["person"] for x in w.news_tick(wall - 540)], ["aya"]); self.assertEqual(w.news_tick(wall - 540), []); self.assertEqual([len(w.news_for(x, wall - 540)) for x in ("aya", "ben")], [1, 0])
        self.assertEqual([w.offers_for(x, wall - 540) for x in ("aya", "ben")], [[{"business": SHOP, "text": "Bread at half price", "at": wall - 540}], []]); w.follow("ben", SHOP, "offers", False); self.assertEqual(w.news_tick(wall - 60), []); self.assertEqual(w.news_for("ben", wall - 60)[0]["text"], "We moved to Zebra Street"); self.assertTrue(w.stop_news(SHOP, "lead", o)["ok"]); self.assertEqual(w.news_tick(wall + 400), []); self.assertFalse(w.stop_news(SHOP, "lead", o)["ok"])
        w.news_tick(wall + 720); self.assertEqual({x["id"]: (x["state"], x["sent"]) for x in w.planned(SHOP)}, {n: ("sent", 3), o: ("stopped", 1)}); self.assertNotIn("Zebra", "\n".join(json.dumps(e["payload"]) for e in self.p.c.store.of(SHOP, "ChatOfferSent")))


if __name__ == "__main__": unittest.main()
