"""The full pages of LynkBooking in the cloud (services/booking_orders.py): several bookings in one order, the price before the yes, and money only on the partner's word.
Every figure is worked by hand beside it."""
import json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.test_bookings_cloud import D, H, T0, Base  # noqa: E402

ADDS = [{"kind": "photo", "name": "Photo", "price": 1500, "per": "order", "most": 2}, {"kind": "drink", "name": "Drink", "price": 400, "per": "guest", "most": 1}]


class Orders(Base):
    def setUp(self):
        super().setUp(); self.n = 0
        self.tour = self.ok(self.m, "service", place=self.place, name="Walk", way="tickets", kind="tour", price=3000, currency="USD", more={"adds": ADDS, "cash": False, "rule": "standard", "late_bp": 5000, "no_show_bp": 10000})["id"]
        self.days = [self.ok(self.m, "session", service=self.tour, **{"from": T0 + d * D, "minutes": 120, "room": 4})["id"] for d in (10, 17, 24)]
    def ask(self, n, guests=2, **x): return {"service": self.tour, "ask": {"session": self.days[n], "guests": guests, **x}}
    def pay(self, code, member=None):
        self.n += 1; C = self.p.checkout; C.provider_answer(C.ask(code, now=self.t + 5, **({"member": member} if member else {})), True, reference=f"S-{self.n}", now=self.t + 6)
    def state(self, who="cu1"): return [b["state"] for b in self.ok(who, "mine")["bookings"]]

    def test_three_days_are_one_order_and_one_payment(self):
        l = [self.ask(0, adds=[{"kind": "photo", "n": 1}]), self.ask(1), self.ask(2)]
        r = self.ok("cu1", "order", list=l, key="k1"); self.assertEqual(r["total"], 3 * 6000 + 1500)
        self.assertEqual(self.ok("cu1", "order", list=l, key="k1"), r, "the same press twice is one order")
        self.assertEqual(self.do("cu2", "order_pay", order=r["order"])["why"], "none", "another person's order")
        p = self.ok("cu1", "order_pay", order=r["order"]); self.assertEqual((p["amount"], self.state()), (19500, ["held"] * 3))
        self.pay(p["pay"]); self.assertEqual(self.state(), ["confirmed"] * 3)
        self.assertEqual([x["amount"] for t, x in self.log() if t == "BookingPaid"], [7500, 6000, 6000]); self.assertEqual(self.do("cu1", "order_pay", order=r["order"])["why"], "nothing_due")

    def test_all_of_it_or_nothing(self):
        self.ok("cu2", "hold", service=self.tour, ask={"session": self.days[2], "guests": 3})
        r = self.do("cu1", "order", list=[self.ask(0), self.ask(1), self.ask(2)], key="k1"); self.assertEqual((r["why"], r["at"]), ("full", 2)); self.assertEqual(self.state(), [])
        self.ok("cu3", "order", list=[self.ask(0, 4), self.ask(1, 4)], key="k2")                  # the places of the first try are free again
        self.assertEqual(self.do("cu1", "order", list=[self.ask(0), {"service": "sv0", "ask": {"guests": 1}}], key="k3")["why"], "order"); self.assertEqual(self.do("cu1", "order", list=[], key="k4")["why"], "order")

    def test_three_friends_pay_a_third_each(self):
        r = self.ok("cu1", "order", list=[self.ask(0), self.ask(1)], key="k"); p = self.ok("cu1", "order_pay", order=r["order"], n=3)
        for n in "123": self.assertEqual(self.state(), ["held"] * 2); self.pay(p["pay"], n)
        self.assertEqual(self.state(), ["confirmed"] * 2)                                          # 12,000 in three parts of 4,000

    def booked(self, *l):
        r = self.ok("cu1", "order", list=list(l), key=f"b{self.n}"); self.pay(self.ok("cu1", "order_pay", order=r["order"])["pay"]); return r

    def test_the_cost_of_cancelling_is_seen_first(self):
        r = self.booked(self.ask(0, adds=[{"kind": "photo", "n": 1}]), self.ask(1)); o = r["order"]; self.t = T0 + 9 * D + 12 * H                    # 12 hours before the first: half of 6,000 and the whole photo are kept; the second is free
        c = self.ok("cu1", "cost", order=o); self.assertEqual((c["fee"], c["back"]), (3000 + 1500, 9000)); self.assertEqual(self.do("cu1", "order_cancel", order=o, back=13500)["why"], "changed"); self.assertEqual(self.state(), ["confirmed"] * 2)
        self.ok("cu1", "order_cancel", order=o, back=9000); self.assertEqual(self.state(), ["cancelled"] * 2); self.assertEqual(sum(x["amount"] for x in self.ok(self.m, "back")["owed"]), 9000)

    def test_something_added_counts_only_when_it_is_paid(self):
        r = self.booked(self.ask(0)); i = r["bookings"][0]["id"]; a = [{"kind": "drink", "n": 2}]
        x = self.ok("cu1", "add", booking=i, adds=a); self.assertEqual((x["was"], x["now"], x["ask"]), (6000, 6800, 800)); self.assertEqual(self.do("cu1", "add", booking=i, adds=a, now=6700)["why"], "changed")
        p = self.ok("cu1", "add", booking=i, adds=a, now=6800); self.assertEqual(self.ok("cu1", "mine")["bookings"][0]["quote"]["total"], 6000)
        self.pay(p["pay"]); b = self.ok("cu1", "mine")["bookings"][0]; self.assertEqual((b["quote"]["total"], b["quote"]["adds"], b["owed_back"]), (6800, 800, 0))
        self.assertEqual(self.do("cu1", "add", booking=i, adds=[{"kind": "drink", "n": 1}])["why"], "too_late", "what was bought before stays"); self.assertEqual(self.do("cu1", "add", booking=i, adds=[{"kind": "drink", "n": 3}])["why"], "adds")

    def test_a_dearer_change_waits_for_the_money_and_a_lost_place_pays_it_back(self):
        r = self.booked(self.ask(0)); i = r["bookings"][0]["id"]; l = [{"guests": 3}]
        self.assertEqual(self.ok("cu1", "seen_change", booking=i, asks=l)["ask"], 3000); p = self.ok("cu1", "seen_change", booking=i, asks=l, now=9000)
        self.ok("cu2", "hold", service=self.tour, ask={"session": self.days[0], "guests": 2})     # the last places go meanwhile
        self.pay(p["pay"]); b = self.ok("cu1", "mine")["bookings"][0]; self.assertEqual((b["guests"], b["quote"]["total"], b["owed_back"]), (2, 6000, 3000))
        self.assertTrue(self.ok("cu1", "seen_change", booking=i, asks=[{"guests": 1}], now=3000)["done"]); self.assertEqual(self.ok("cu1", "mine")["bookings"][0]["owed_back"], 6000)

    def test_a_tip_only_afterwards_and_once(self):
        i = self.booked(self.ask(0))["bookings"][0]["id"]; self.assertEqual(self.do("cu1", "tip", booking=i, amount=500)["why"], "state"); self.t = T0 + 10 * D - 60
        code = self.ok("cu1", "ticket", booking=i)["code"]; self.assertEqual(self.ok("dee", "door", code=code, place=self.place)["booking"], i); self.t += 3 * H
        self.assertEqual(self.do("cu2", "tip", booking=i, amount=500)["why"], "not_allowed"); self.pay(self.ok("cu1", "tip", booking=i, amount=500)["pay"]); b = self.ok("cu1", "mine")["bookings"][0]
        self.assertEqual((b["quote"]["total"], b["owed_back"], b["quote"]["lines"][-1]["tag"]), (6500, 0, "thanks")); self.assertEqual(self.do("cu1", "tip", booking=i, amount=500)["why"], "state")

    def test_a_fresh_code_ends_the_old_one(self):
        i = self.booked(self.ask(0))["bookings"][0]["id"]; one, two = (self.ok("cu1", "ticket", booking=i)["code"] for _ in "ab"); self.t = T0 + 10 * D - 60
        self.assertNotEqual(self.do("dee", "door", code=one, place=self.place)["answer"], "ok"); self.assertEqual(self.do("cu2", "ticket", booking=i)["why"], "none"); self.assertTrue(self.do("dee", "door", code=two, place=self.place)["ok"])

    def test_paying_there_books_all_of_it_at_once(self):
        r = self.ok("cu1", "order", list=[self.ask(0)], key="a"); self.assertEqual(self.do("cu1", "order_book", order=r["order"])["why"], "pay_first")
        r = self.ok("cu1", "order", list=[{"service": self.cut, "ask": self.at(h)} for h in (30, 32)], key="b"); x = self.ok("cu1", "order_book", order=r["order"])["bookings"]; self.assertEqual([(y["state"], len(y["code"])) for y in x], [("confirmed", 10)] * 2)

    def test_the_businesss_own_words_and_nothing_else(self):
        pg = {"cat": "walk", "about": "Two hours.", "facts": ["guide"], "langs": ["en"], "bring": ["Water"]}
        self.assertEqual(self.do("dee", "page", service=self.tour, page=pg, svc="tour")["why"], "not_allowed")
        for bad in ({"price": 1}, {"cat": "grill"}, {"facts": ["best"]}, {"about": "x" * 2001}, {"bring": [" "]}): self.assertEqual(self.do(self.m, "page", service=self.tour, page={**pg, **bad}, svc="tour")["why"], "page", bad)
        self.ok(self.m, "offer", service=self.tour, svc="tour"); self.ok(self.m, "page", service=self.tour, page=pg); self.p.account.identity_confirmed = lambda m: True
        x, = self.b.shelf("tour", self.t); self.assertEqual(x["page"], {**pg, "svc": "tour"})

    def test_a_question_before_booking_never_says_who_asked(self):
        i = self.ok("cu1", "ask_first", service=self.tour, words="Is it flat? 4111 1111 1111 1111", key="q1")["id"]; self.assertEqual(self.ok("cu1", "ask_first", service=self.tour, words="x", key="q1")["id"], i)
        self.assertEqual(self.ok("cu2", "answers_first", service=self.tour)["asks"], []); self.assertEqual(self.do("cu2", "asked_first")["why"], "not_allowed"); q, = self.ok("dee", "asked_first")["asks"]; self.assertNotIn("4111 1111 1111 1111", q["q"])
        self.ok("dee", "answer_first", id=i, words="Yes."); a, = self.ok("cu2", "answers_first", service=self.tour)["asks"]; self.assertEqual(a["a"], "Yes."); self.assertNotIn("cu1", json.dumps(a)); self.assertNotIn("mine", a); self.assertIn(("booking_message", "cu1"), self.sent)
        for n in range(9): self.ok("cu1", "ask_first", service=self.tour, words="More?", key=f"m{n}")
        self.assertEqual(self.do("cu1", "ask_first", service=self.tour, words="More?", key="m9")["why"], "too_many"); self.t += 200 * D; self.b.tick(self.t); self.assertEqual(self.ok("dee", "asked_first")["asks"], [])

    def test_a_desk_writes_the_page_sells_more_and_answers_also_after_it_was_offline(self):
        i = self.ok("cu1", "ask_first", service=self.tour, words="Is it flat?", key="q1")["id"]; d = self.ok("max", "desk")["plus"]; self.assertEqual([(q["id"], q["service"], q["q"]) for q in d["asks"]], [(i, self.tour, "Is it flat?")]); self.assertNotIn("cu1", json.dumps(d["asks"]))
        act = lambda k, op, by="max", **a: {"key": k, "t": self.t, "by": by, "op": op, "a": a}; new = [{"kind": "xhat", "name": "Hat", "price": 900, "per": "guest", "most": 1}]
        r = self.ok("max", "acts", list=[act("a1", "offer", service=self.tour, svc="tour"), act("a2", "page", service=self.tour, page={"svc": "tour", "cat": "walk", "about": "Two hours."}), act("a3", "adds", service=self.tour, adds=new), act("a4", "answer_first", id=i, words="Yes."), act("a5", "adds", by="dee", service=self.tour, adds=[]), act("a6", "adds", service=self.tour, adds=[{**new[0], "price": -1}])])["done"]
        self.assertEqual([x["why"] for x in r], [None, None, None, None, "not_allowed", "adds"]); d = self.ok("max", "desk")["plus"]; self.assertEqual((d["pages"][self.tour]["about"], d["asks"]), ("Two hours.", [])); self.assertEqual(self.ok("cu2", "answers_first", service=self.tour)["asks"][0]["a"], "Yes.")
        self.assertEqual(self.ok("cu1", "order", list=[self.ask(0, adds=[{"kind": "xhat", "n": 2}])], key="z")["total"], 7800)

    def test_what_is_saved_is_the_persons_own(self):
        self.ok("cu1", "save", kind="tour", id="x/sv1"); self.ok("cu1", "save", kind="tour", id="x/sv2"); self.ok("cu1", "save", kind="tour", id="x/sv1", on=False)
        self.assertEqual(self.ok("cu1", "saved")["saved"], [{"kind": "tour", "id": "x/sv2"}]); self.assertEqual(self.ok("cu2", "saved")["saved"], []); self.b.orders.forget("cu1"); self.assertEqual(self.ok("cu1", "saved")["saved"], [])


del Base
if __name__ == "__main__": unittest.main()
