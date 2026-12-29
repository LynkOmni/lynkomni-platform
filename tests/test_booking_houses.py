"""A place to sleep on LynkBooking's full page in the cloud (services/booking_houses.py). Figures by hand."""
import copy, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.test_bookings_cloud import Base  # noqa: E402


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


del Base
if __name__ == "__main__": unittest.main()
