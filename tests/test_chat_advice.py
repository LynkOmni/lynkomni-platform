"""Paid advice in LynkChat's cloud (CHAT 61; services/chat_world.py advice_*, core/chat_jobs.py Advice)."""
import json
import unittest

from services.platform import Platform

T = 30_000_000
TALK = {"adviser": "ama", "what": "Kingfisher lessons (sample)", "by": "time", "price": 3000, "currency": "RWF", "minutes": 30, "hours": 0, "licensed": None}


class ChatAdvice(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.w = self.p.chat_world; self.p.billing.set_plan("shop", "lynkchat", "plus"); self.o = self.w.advice_offer("shop", TALK)["id"]

    def sale(self, who="ben", start=T + 60): return self.w.advice_buy(self.o, who, True, T, start)

    def test_paid_first_one_time_once_and_what_was_not_given_goes_back(self):
        self.assertEqual(self.w.advice_offer("free-shop", TALK)["why"], "plan"); s = self.sale()["id"]; self.assertEqual(self.sale("cal", T + 80)["why"], "taken"); self.assertEqual(self.w.advice(s, "arrive", "ama", T + 60)["why"], "time")
        self.assertEqual(self.w.advice_paid(s, "p", True, 2999, T)["why"], "amount"); self.assertTrue(self.w.advice_paid(s, "p", True, 3000, T)["ok"]); self.w.advice(s, "arrive", "ama", T + 60); self.w.advice(s, "arrive", "ben", T + 60)
        self.assertEqual(self.w.advice(s, "finish", "ama", T + 71), {"ok": True}); self.assertEqual(self.w.advice_tick(T + 72), [{"id": s, "amount": 1900, "currency": "RWF"}]); self.assertFalse(self.w.advice_returned(s, "r", 1901)["ok"])
        for _ in range(2): self.assertTrue(self.w.advice_returned(s, "r", 1900)["ok"])
        self.assertEqual(self.w.advice_tick(T + 73), []); self.assertEqual(self.w.advice_view(s, "ben")["back"], 1900); self.assertIsNone(self.w.advice_view(s, "eve"))

    def test_a_cancelled_time_is_free_again_and_a_stopped_offer_sells_nothing(self):
        s = self.sale()["id"]; self.w.advice_paid(s, "p", True, 3000, T); self.assertTrue(self.w.advice(s, "cancel", "ben", T + 5)["ok"]); self.assertEqual(self.w.advice_tick(T + 6)[0]["amount"], 3000); self.assertTrue(self.sale("cal")["ok"])
        self.assertFalse(self.w.advice_stop("other", self.o)["ok"]); self.assertTrue(self.w.advice_stop("shop", self.o)["ok"]); self.assertEqual(self.sale("dee", T + 500)["why"], "missing")

    def test_licensed_advice_is_closed_until_someone_opened_it_and_a_question_is_read_only_once_paid(self):
        law = {**TALK, "by": "question", "hours": 24, "licensed": "law"}; may = lambda k, who: (k, who) == ("law", "ama"); self.assertEqual(self.w.advice_offer("shop", law)["why"], "licence"); o = self.w.advice_offer("shop", law, may)["id"]
        self.assertEqual(self.w.advice_buy(o, "ben", True, T, question="Kingfisher? (sample)")["why"], "licence"); s = self.w.advice_buy(o, "ben", True, T, question="Kingfisher? (sample)", may=may)["id"]; self.assertIsNone(self.w.advice_view(s, "ama")["question"])
        self.w.advice_paid(s, "p", True, 3000, T); self.assertEqual(self.w.advice_view(s, "ama")["question"], "Kingfisher? (sample)"); self.w.advice(s, "answer", "ama", "Yes (sample)", T + 9); self.assertTrue(self.w.advice(s, "clear_up", "ben", "Why? (sample)", T + 10)["ok"]); self.assertEqual(self.w.advice_tick(T + 10 + 1440), [])
        db = self.p.c.store.db
        for (t,) in db.execute("select name from sqlite_master where type='table' and name<>'pii_vault'").fetchall(): self.assertNotIn("Kingfisher", json.dumps(db.execute(f'select * from "{t}"').fetchall(), default=str), t)

    def test_the_clock_ends_a_talk_by_itself(self):
        s = self.sale()["id"]; self.w.advice_paid(s, "p", True, 3000, T); self.p.flow.tick("hourly", ["shop"], (T + 75) * 60); self.assertEqual(self.w.advice_view(s, "ben")["state"], "ready"); self.p.flow.tick("minutely", ["shop"], (T + 75) * 60)
        self.assertEqual((self.w.advice_view(s, "ben")["why"], self.w.advice_view(s, "ben")["owed"]), ("adviser_absent", 3000))

    def test_every_step_is_told_once_without_a_name_or_a_word(self):
        s = self.sale()["id"]; self.w.advice_paid(s, "p", True, 3000, T); self.w.advice(s, "arrive", "ama", T + 60); self.w.advice(s, "arrive", "ben", T + 60); self.w.advice(s, "finish", "ama", T + 71)
        for _ in range(2): self.w.advice_returned(s, "r", 1900)
        self.w.advice_stop("shop", self.o); self.w.advice_stop("shop", self.o); log = [(e["type"], e["payload"]) for e in self.p.c.store.since("shop") if e["type"].startswith("Advice")]
        self.assertEqual([t for t, _ in log], ["AdviceOffered", "AdviceBought", "AdvicePaid", "AdviceEnded", "AdviceMoneyReturned", "AdviceOfferStopped"]); self.assertEqual((log[3][1]["how"], log[3][1]["owed"], log[2][1]["late"]), ("left_early", 1900, False))
        x = json.dumps(log, default=str); self.assertFalse([w for w in ("ama", "ben", "Kingfisher") if w in x])
        self.w.advice_paid(s, "q", True, 3000, T + 99); self.assertEqual(len([1 for e in self.p.c.store.since("shop") if e["type"] == "AdvicePaid"]), 1)


if __name__ == "__main__":
    unittest.main()
