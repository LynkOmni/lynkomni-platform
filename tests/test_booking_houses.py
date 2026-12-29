"""A place to sleep on LynkBooking's full page in the cloud (services/booking_houses.py). Figures by hand."""
import copy, os, subprocess, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.test_bookings_cloud import ROOT, Base  # noqa: E402


class House(Base):
    def setUp(self):
        super().setUp(); u = [self.ok(self.m, "unit", place=self.place, name=f"R{i}", kind="room", fits=4)["id"] for i in range(3)]
        sell = lambda price, units, **x: self.ok(self.m, "service", place=self.place, name="Inn", way="nights", kind="stay", price=price, currency="USD", more={"needs": [units], **x})["id"]
        self.free, self.fixed, self.big = sell(10000, u[:2]), sell(8000, u[:2], rule="fixed", cash=False), sell(20000, u[2:])
        room = lambda i, **x: {"id": i, "name": i, "beds": [{"kind": "double", "n": 1}], "m2": 20, "fits": 2, "young": 1, "view": "lake", "has": ["tv"], **x}
        self.house = {"kind": "hotel", "stars": 4, "city": "Harbour", "area": "Old Town", "about": "By the water.", "has": ["wifi"], "rules": {"children": True, "pets": False, "smoking": False, "parties": False, "quiet": [1320, 420], "cards": True}, "near": [{"name": "Station", "m": 400}], "rooms": [room("double"), room("family", fits=4)],
                      "rates": [{"room": "double", "service": self.free, "board": "breakfast", "meal": 1500}, {"room": "double", "service": self.fixed, "board": "none", "meal": 0}, {"room": "family", "service": self.big, "board": "none", "meal": 0}]}

    def test_a_meal_is_in_the_first_price_and_children_eat_for_half(self):
        self.ok(self.m, "house", place=self.place, house=self.house); ask = {"date": "2026-12-20", "nights": 2, "guests": 4, "young": [13, 9, 2]}
        q = self.ok("cu1", "price", service=self.free, ask=ask)["quote"]; self.assertEqual(q["lines"][-1], {"what": "tax", "tag": "meal:breakfast", "n": 2, "each": 3750, "amount": 7500})           # one grown-up and one of 13: 3,000; one of 9: 750; the smallest nothing
        self.assertEqual(q["total"], 27500); self.assertEqual(self.ok("cu1", "price", service=self.big, ask=ask)["quote"]["total"], 40000)
        self.assertEqual(self.ok("cu2", "look")["more"]["houses"][self.place], self.house)

    def test_only_what_is_true_can_be_written(self):
        self.assertEqual(self.do("dee", "house", place=self.place, house=self.house)["why"], "not_allowed")
        def bad(why, f): h = copy.deepcopy(self.house); f(h); self.assertEqual(self.do(self.m, "house", place=self.place, house=h).get("why"), why)
        bad("page", lambda h: h.update(stars=6)); bad("page", lambda h: h.update(has=["best"])); bad("page", lambda h: h.update(price=1)); bad("page", lambda h: h["rules"].update(quiet=[1, 2000])); bad("rooms", lambda h: h["rooms"][0].update(beds=[])); bad("rooms", lambda h: h["rooms"][1].update(id="double"))
        bad("rates", lambda h: h["rates"].pop()); bad("rates", lambda h: h["rates"][1].update(service=self.cut)); bad("rates", lambda h: h["rates"][1].update(meal=5)); bad("units", lambda h: h["rates"][2].update(room="double") or h["rooms"].pop())
        self.assertNotIn(self.place, self.ok("cu2", "look")["more"]["houses"])

    def test_two_ways_to_buy_one_room_never_sell_it_twice(self):
        self.ok(self.m, "house", place=self.place, house=self.house); ask = {"date": "2026-12-20", "nights": 1, "guests": 2}
        r = self.ok("cu1", "order", list=[{"service": self.free, "ask": ask}, {"service": self.fixed, "ask": ask}], key="k"); self.assertEqual(r["total"], 10000 + 3000 + 8000); self.assertEqual(self.do("cu2", "order", list=[{"service": self.fixed, "ask": ask}], key="k")["why"], "full")

    def pay(self, code):
        self.n = getattr(self, "n", 0) + 1; C = self.p.checkout; C.provider_answer(C.ask(code, now=self.t + 5), True, reference=f"H-{self.n}", now=self.t + 6)
    def booked(self, service, nights=3, n=1):
        ask = {"date": "2026-12-20", "nights": nights, "guests": 2}; o = self.ok("cu1", "order", list=[{"service": service, "ask": ask}] * n, key="k")["order"]; self.pay(self.ok("cu1", "order_pay", order=o)["pay"]); return o
    def rooms(self): return {b["id"]: b for b in self.ok("cu1", "mine")["bookings"]}

    def test_another_room_stays_the_same_booking_and_the_difference_is_paid_first(self):
        self.ok(self.m, "house", place=self.place, house=self.house); o = self.booked(self.free, 1); i = next(iter(self.rooms())); see = {"order": o, "asks": [{"service": self.big}]}      # 13,000 with two breakfasts
        r = self.ok("cu1", "seen_change", **see); self.assertEqual((r["was"], r["now"], r["ask"]), (13000, 20000, 7000)); w = self.ok("cu1", "seen_change", **see, now=20000); self.assertEqual(self.rooms()[i]["service"], self.free)
        self.pay(w["pay"]); b = self.rooms()[i]; self.assertEqual((b["service"], b["quote"]["total"], b["owed_back"], b["state"]), (self.big, 20000, 0, "confirmed"))
        r = self.ok("cu1", "seen_change", order=o, asks=[{"service": self.fixed}], now=8000); self.assertTrue(r["done"]); self.assertEqual(self.rooms()[i]["owed_back"], 12000)
        self.assertEqual(self.do("cu1", "seen_change", order=o, asks=[{"service": self.cut}])["why"], "service", "only another room of the same house")

    def test_one_more_room_and_one_less(self):
        self.ok(self.m, "house", place=self.place, house=self.house); o = self.booked(self.free, 1); one = {"service": self.big, "ask": {"date": "2026-12-20", "nights": 1, "guests": 3}}
        self.assertEqual(self.ok("cu1", "order_more", order=o, one=one)["now"], 33000); self.ok("cu1", "order_more", order=o, one=one, now=33000, key="m1")
        p = self.ok("cu1", "order_pay", order=o); self.assertEqual(p["amount"], 20000); self.pay(p["pay"]); self.assertEqual([b["state"] for b in self.rooms().values()], ["confirmed"] * 2)
        second = [i for i, b in self.rooms().items() if b["service"] == self.big][0]; c = self.ok("cu1", "cost", booking=second); self.assertEqual((c["fee"], c["back"]), (0, 20000)); self.ok("cu1", "order_cancel", booking=second, back=20000)
        x = self.ok("cu1", "mine")["orders"][0]; self.assertEqual(len(x["refs"]), 1); self.assertEqual(self.ok("cu1", "cost", order=o)["back"], 13000)

    def test_going_home_early(self):
        """Three nights at 100.00 with two breakfasts of 15.00: 390.00. Leaving after one night: that night and its breakfasts 130.00, one more night kept 100.00, 160.00 back."""
        self.ok(self.m, "house", place=self.place, house=self.house); o = self.booked(self.free); i = next(iter(self.rooms())); self.assertEqual(self.do("cu1", "leave_early", order=o, date="2026-12-21")["why"], "state")
        self.t = self.rooms()[i]["from"] + 60; self.ok("cu1", "self_in", booking=i); r = self.ok("cu1", "leave_early", order=o, date="2026-12-21"); self.assertEqual((r["slept"], r["keeps"], r["back"]), (13000, 10000, 16000))
        self.assertEqual(self.do("cu1", "leave_early", order=o, date="2026-12-23")["why"], "nights"); self.assertEqual(self.do("cu1", "leave_early", order=o, date="2026-12-21", back=1)["why"], "changed"); self.assertEqual(self.do("cu2", "leave_early", order=o, date="2026-12-21")["why"], "none")
        self.ok("cu1", "leave_early", order=o, date="2026-12-21", back=16000); b = self.rooms()[i]; self.assertEqual((b["owed_back"], b["quote"]["total"]), (16000, 23000))

    def test_a_desk_writes_it_and_finds_it_again(self):
        act = {"key": "a1", "t": self.t, "by": self.m, "op": "house", "a": {"place": self.place, "house": self.house}}; self.assertIsNone(self.ok(self.m, "acts", list=[act])["done"][0].get("why")); self.assertEqual(self.ok(self.m, "desk")["plus"]["houses"], {self.place: self.house})
    def test_the_desk_and_the_cloud_still_agree(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "booking_house_vectors.py"), "--check"], capture_output=True, text=True).stderr, "")


del Base
if __name__ == "__main__": unittest.main()
