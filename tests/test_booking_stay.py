"""What a guest needs beside one booking of a place to sleep (services/booking_stay.py). Figures by hand: a double is 100.00 a night with breakfast at 15.00 for a grown-up; leaving is at 11:00."""
import copy, json, os, sys, unittest, unittest.mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.test_booking_houses import House as Houses  # noqa: E402

D = 86400


class Stay(Houses):
    def setUp(self):
        super().setUp(); self.ok(self.m, "house", place=self.place, house=self.house)
    def test_guests_give_each_part_stars_and_nothing_is_shown_from_fewer_than_five(self):
        _, i = self.stay(); self.assertEqual(self.do("cu1", "review", booking=i, stars=5, parts={"pool": 5})["why"], "parts"); self.assertEqual(self.do("cu1", "review", booking=i, stars=5, parts={"clean": 6})["why"], "parts"); self.ok("cu1", "review", booking=i, stars=5, words="Quiet and warm", open=True, parts={"clean": 5, "quiet": 4}, **{"as": "couple"})
        said = self.ok("cu9", "said", service=self.free)["said"]; self.assertEqual([(x["words"], x["as"]) for x in said], [("Quiet and warm", "couple")]); self.assertEqual(self.ok("cu9", "look")["more"]["scores"], {}, "one guest is not shown as a figure")
        e = self.b.engine(self.m); p = e.service(self.free)["place"]; got = [5, 5, 4, 4, 4]
        with unittest.mock.patch.object(e, "get", lambda i: {"service": self.free}):
            e.s["plus"]["reviews"] = {f"b{i}": {"parts": {"clean": n, **({"quiet": 3} if i < 4 else {})}} for i, n in enumerate(got)}
            self.assertEqual(self.b._part_scores(e, {p: {}}), {p: {"clean": 88}}, "4.4 of 5; quiet has only four"); e.s["plus"]["reviews"] = {}

    def stay(self, nights=3): o = self.booked(self.free, nights); i = next(iter(self.rooms())); self.t = self.rooms()[i]["from"] + 3600; self.ok("cu1", "self_in", booking=i); return o, i
    def told(self, kid): return [w for k, w in self.sent if k == kid]

    def test_wrong_and_the_house_does_nothing(self):
        o, i = self.stay(); self.assertEqual(self.do("cu2", "wrong", order=o, kind="loud")["why"], "none"); self.assertEqual(self.do("cu1", "wrong", order=o, kind="ugly")["why"], "state"); self.ok("cu1", "wrong", order=o, kind="loud"); self.assertEqual(self.do("cu1", "wrong", order=o, kind="loud")["why"], "same")
        self.assertEqual(sorted(self.told("booking_guest_needs")), sorted([self.m, "max"])); self.assertEqual(self.do("cu1", "wrong_fixed", order=o, yes=False)["why"], "wait"); r = self.ok("cu1", "leave_early", order=o, date="2026-12-21"); self.assertEqual((r["slept"], r["keeps"], r["back"]), (13000, 10000, 16000))
        self.assertEqual(self.do("cu2", "wrongs", desk=True)["why"], "not_allowed"); x, = self.ok("dee", "wrongs", desk=True)["wrongs"]; self.assertEqual((x["order"], x["kind"], x["state"], x["go"], x["rooms"]), (o, "loud", "sent", False, ["R0"]))
        self.t += 7200; r = self.ok("cu1", "leave_early", order=o, date="2026-12-21"); self.assertEqual((r["slept"], r["keeps"], r["back"]), (13000, 0, 26000), "nothing is kept of the nights not slept")
        r = self.ok("cu1", "leave_early", order=o, date="2026-12-20"); self.assertEqual(r["back"], 39000, "gone the same evening"); self.ok("cu1", "leave_early", order=o, date="2026-12-20", back=39000); self.assertEqual(self.rooms()[i]["owed_back"], 39000); self.assertEqual(self.ok("cu3", "price", service=self.free, ask={"date": "2026-12-21", "nights": 1, "guests": 2})["why_not"], None)

    def test_wrong_and_put_right(self):
        o, i = self.stay(); self.ok("cu1", "wrong", order=o, kind="not_clean"); self.assertEqual(self.do("cu1", "wrong_answer", order=o, words="x")["why"], "not_allowed"); self.ok("dee", "wrong_answer", order=o, words="Somebody is on the way. Call +1 212 555 0100"); x, = self.ok("cu1", "mine")["wrongs"]; self.assertEqual(x["state"], "coming"); self.assertTrue(x["word"].startswith("Somebody is on the way")); self.assertEqual(self.told("booking_message"), ["cu1"])
        self.ok("cu1", "wrong_fixed", order=o, yes=True); self.t += 9000; self.assertEqual(self.ok("cu1", "leave_early", order=o, date="2026-12-21")["keeps"], 10000); self.assertEqual(self.ok("dee", "wrongs", desk=True)["wrongs"], []); self.ok("cu1", "wrong", order=o, kind="unsafe"); self.assertEqual(self.ok("cu1", "leave_early", order=o, date="2026-12-21")["keeps"], 0, "never waits")
        self.t += 60 * D; self.b.tick(self.t); self.assertEqual(self.b.stays.w.items(), []); self.assertNotIn("Somebody", json.dumps([x for x in self.log()], default=str))

    def test_paid_later(self):
        """Free until a day before the arrival; so the money is due three days before it."""
        ask = {"date": "2026-12-20", "nights": 1, "guests": 2}; o = self.ok("cu1", "order", list=[{"service": self.free, "ask": ask}], key="k")["order"]; self.assertEqual(self.do("cu1", "order_book", order=o, later=True)["why"], "too_near", "the house does not offer it")
        self.ok(self.m, "house", place=self.place, house={**self.house, "later": True}); self.ok("cu1", "order_book", order=o, later=True); b, = self.rooms().values(); self.assertEqual((b["state"], b["paid"], b["later"]), ("confirmed", [], b["quote"]["free_until"] - 2 * D))
        self.t = b["later"] - 3600; self.b.tick(self.t); self.b.tick(self.t + 60); self.assertIn("cu1", self.told("booking_pay_by")); p = self.ok("cu1", "order_pay", order=o); self.assertEqual(p["amount"], 13000); self.pay(p["pay"]); self.b.tick(b["later"] + 60); self.assertEqual(self.rooms()[b["id"]]["state"], "confirmed")
        o = self.ok("cu2", "order", list=[{"service": self.free, "ask": {**ask, "date": "2026-12-28"}}], key="k")["order"]; self.ok("cu2", "order_book", order=o, later=True); b, = self.ok("cu2", "mine")["bookings"]; self.t = b["later"] + 1; self.b.tick(self.t); b, = self.ok("cu2", "mine")["bookings"]; self.assertEqual((b["state"], b["fee"], b["owed_back"]), ("cancelled", 0, 0))

    def test_a_guest_who_slept_there_before(self):
        self.ok(self.m, "house", place=self.place, house={**self.house, "regular_bp": 1000}); o, i = self.stay(1); ask = {"date": "2026-12-28", "nights": 1, "guests": 2}; self.assertEqual(self.ok("cu1", "price", service=self.free, ask=ask)["quote"]["total"], 13000, "still asleep there"); self.t += 2 * D
        q = self.ok("cu1", "price", service=self.free, ask=ask)["quote"]; self.assertEqual([(l["what"], l["amount"]) for l in q["lines"]], [("night", 10000), ("offer", -1000), ("tax", 3000)]); self.assertEqual(self.ok("cu1", "look")["more"]["again"], [self.place]); self.assertEqual(self.ok("cu2", "look")["more"]["again"], [])
        self.assertEqual(self.ok("cu2", "price", service=self.free, ask={**ask, "again": True})["quote"]["total"], 13000, "nobody says it of himself"); r = self.ok("cu1", "order", list=[{"service": self.free, "ask": ask}], key="k9"); self.assertEqual(r["total"], 12000); self.pay(self.ok("cu1", "order_pay", order=r["order"])["pay"]); self.assertEqual(self.ok("cu1", "seen_change", order=r["order"], asks=[{"date": "2026-12-29", "nights": 2}])["now"], 24000)

    def test_who_sleeps_in_the_room(self):
        o = self.booked(self.free, 1); i = next(iter(self.rooms())); self.assertEqual(self.do("cu2", "room_names", order=o, names=["Amina"])["why"], "none"); self.assertEqual(self.do("cu1", "room_names", order=o, names=["0788 123"])["why"], "name"); self.assertEqual(self.do("cu1", "room_names", order=o, names=["Ann", "Ben", "Chao"])["why"], "people"); self.ok("cu1", "room_names", order=o, names=["Amina Otieno"]); self.assertEqual(self.rooms()[i]["who"], "Amina Otieno")
        self.assertEqual([b.get("who") for b in self.ok("dee", "desk")["bookings"]], ["Amina Otieno"]); self.assertNotIn("Amina", json.dumps(self.log(), default=str)); self.assertNotIn("Amina", json.dumps([dict(r) for _, r in self.b.rows.items()], default=str)); self.t += 60 * D; self.b.tick(self.t); self.assertNotIn("who", self.rooms()[i])

    def test_a_room_for_the_day_is_the_same_room(self):
        units = self.b.engine(self.m).service(self.free)["needs"][0]; day = self.ok(self.m, "service", place=self.place, name="Day", way="thing", kind="space", price=4000, currency="USD", more={"minutes": 420, "step": 60, "needs": [units]})["id"]
        bad = lambda **x: self.assertEqual(self.do(self.m, "house", place=self.place, house={**self.house, **x})["why"], "page"); bad(days=[{"room": "family", "service": day}]); bad(days=[{"room": "double", "service": self.free}]); bad(regular_bp=9000); bad(later="yes"); self.ok(self.m, "house", place=self.place, house={**self.house, "days": [{"room": "double", "service": day}]})
        t = self.b.engine(self.m).s; from core import bookings as B; at = B.at("2026-12-20", 600, "America/New_York"); l = [{"service": day, "ask": {"start": at, "guests": 2}}] * 2; r = self.ok("cu1", "order", list=l, key="d"); self.assertEqual(r["total"], 8000); self.assertEqual(self.do("cu2", "price", service=self.free, ask={"date": "2026-12-19", "nights": 3, "guests": 2})["why_not"], "full"); self.assertTrue(t)


class Group(Houses):
    """Twelve doubles at 100.00 and the group's price of 80.00 a night: with breakfast for two at 15.00 each, 110.00 a room and night."""
    def setUp(self):
        super().setUp(); u = [self.ok(self.m, "unit", place=self.place, name=f"G{i}", kind="room", fits=3)["id"] for i in range(12)]; self.g = self.ok(self.m, "service", place=self.place, name="Inn", way="nights", kind="stay", price=10000, currency="USD", more={"needs": [u]})["id"]
        h = copy.deepcopy(self.house); h["rooms"].append({**h["rooms"][0], "id": "group"}); h["rates"].append({"room": "group", "service": self.g, "board": "breakfast", "meal": 1500}); self.ok(self.m, "house", place=self.place, house=h); self.date = "2027-02-10"
    def ask(self, **x): return {"place": self.place, "date": self.date, "nights": 2, "rooms": 10, "people": 20, "kind": "wedding", "key": "a", **x}
    def one(self, who="cu1"): return self.ok(who, "groups")["groups"][0]
    def offered(self): g = self.ok("cu1", "group_ask", **self.ask())["group"]; self.ok("dee", "group_offer", group=g, each=8000, rooms=[{"service": self.g, "n": 10}], now=220000); return g

    def test_from_the_question_to_the_last_payment(self):
        self.assertEqual(self.do("cu1", "group_ask", **self.ask(rooms=9))["why"], "rooms"); self.assertEqual(self.do("cu1", "group_ask", **self.ask(people=5))["why"], "people"); self.assertEqual(self.do("cu1", "group_ask", **self.ask(date="2020-01-01"))["why"], "nights"); g = self.ok("cu1", "group_ask", **self.ask())["group"]; self.assertEqual(self.ok("cu1", "group_ask", **self.ask())["group"], g, "pressed twice"); self.assertEqual(self.do("cu1", "group_ask", **self.ask(key="b"))["why"], "same"); self.assertIn("max", [w for k, w in self.sent if k == "booking_guest_needs"])
        x, = self.ok("dee", "groups", desk=True)["groups"]; self.assertEqual({y["service"]: y["n"] for y in x["free"]}[self.g], 12); offer = {"group": g, "each": 8000, "rooms": [{"service": self.g, "n": 10}]}; self.assertEqual(self.do("cu1", "group_offer", **offer)["why"], "not_allowed"); r = self.ok("dee", "group_offer", **offer); self.assertEqual((r["total"], r["first"], r["due"]), (220000, 44000, "2027-01-27")); self.assertEqual(self.one()["state"], "asked", "only told")
        self.ok("dee", "group_offer", **offer, now=220000); x = self.one(); self.assertEqual((x["state"], x["total"], x["ask"], len(x["list"])), ("offered", 220000, 44000, 10)); self.assertEqual(self.ok("cu2", "price", service=self.g, ask={"date": self.date, "nights": 1, "guests": 1})["why_not"], None); self.ok("cu2", "hold", service=self.g, ask={"date": self.date, "nights": 1, "guests": 1}); self.ok("cu2", "hold", service=self.g, ask={"date": self.date, "nights": 1, "guests": 1}); self.assertEqual(self.do("cu2", "hold", service=self.g, ask={"date": self.date, "nights": 1, "guests": 1})["why"], "full", "ten of the twelve are the group's")
        p = self.ok("cu1", "group_pay", group=g); self.assertEqual(p["amount"], 44000); self.pay(p["pay"]); x = self.one(); self.assertEqual((x["state"], x["paid"], x["ask"], {b["state"] for b in x["list"]}), ("first", 44000, 176000, {"confirmed"})); self.assertEqual(self.ok("cu1", "mine")["bookings"], [])
        self.assertEqual(self.do("cu1", "room_names", group=g, names=["Amina", "7"])["line"], 2); self.ok("cu1", "room_names", group=g, names=["Amina", "Ben", "Chao"]); self.assertEqual([b["who"] for b in self.one()["list"]][:3], ["Amina, Ben", "Chao", ""]); self.ok("cu1", "ticket", booking=x["list"][0]["id"])
        self.assertEqual(self.do("cu1", "seen_change", booking=x["list"][0]["id"], asks=[{"nights": 1}])["why"], "state"); p = self.ok("cu1", "group_pay", group=g); self.pay(p["pay"]); x = self.one(); self.assertEqual((x["state"], x["ask"], x["cost"]), ("paid", 0, {"fee": 0, "back": 220000}))

    def test_cancelling_before_and_after_the_rest_is_due(self):
        g = self.offered(); self.pay(self.ok("cu1", "group_pay", group=g)["pay"]); one = self.one()["list"][0]["id"]; self.ok("cu1", "order_cancel", booking=one, back=4400); x = self.one(); self.assertEqual((x["total"], len(x["list"]), x["owed"]), (198000, 9, 4400), "one room less, free"); from core import bookings as B
        self.t = B.at("2027-01-26", 600, "America/New_York"); self.b.tick(self.t); self.assertEqual([k for k, w in self.sent if k == "booking_pay_by"], ["booking_pay_by"]); self.t = B.at("2027-01-28", 600, "America/New_York"); self.assertEqual(self.one()["cost"], {"fee": 39600, "back": 0}); self.assertEqual(self.do("cu1", "group_cancel", group=g, back=5)["why"], "changed"); self.ok("cu1", "group_cancel", group=g, back=0); self.assertEqual(self.one()["state"], "cancelled")

    def test_no_and_an_offer_that_ran_out(self):
        g = self.offered(); p = self.ok("cu1", "group_pay", group=g); self.t += 3 * D + 1; self.b.tick(self.t); self.assertEqual(self.one()["state"], "ended"); self.assertEqual(self.do("cu1", "group_pay", group=g)["why"], "nothing_due"); self.assertTrue(p); self.assertEqual(self.ok("cu2", "price", service=self.g, ask={"date": self.date, "nights": 1, "guests": 1})["why_not"], None)
        g = self.ok("cu2", "group_ask", **self.ask(rooms=12, people=36))["group"]; self.assertEqual(self.do("dee", "group_offer", group=g, each=8000, rooms=[{"service": self.g, "n": 11}])["why"], "rooms"); self.ok("dee", "group_no", group=g); self.assertEqual(self.one("cu2")["state"], "no"); g = self.ok("cu3", "group_ask", **self.ask(rooms=11, people=36))["group"]; self.assertEqual(self.do("dee", "group_offer", group=g, each=8000, rooms=[{"service": self.g, "n": 11}])["why"], "people", "33 beds")


for _c in (Stay, Group):
    for _n in [n for n in dir(Houses) if n.startswith("test_")]: setattr(_c, _n, None)          # those run in their own file
del Houses, _c
if __name__ == "__main__": unittest.main()
