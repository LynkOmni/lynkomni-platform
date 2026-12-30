"""LynkBooking in the cloud (services/bookings.py): one place decides, the log is right, and nothing leaks. Every expected figure is worked by hand beside it."""
import json, os, subprocess, sys, time, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from contract.tools.validate_contract import uuid4  # noqa: E402
from services.bookings import LiveBookings  # noqa: E402
from services.platform import Platform  # noqa: E402

T0 = 1796720400                                                              # 8 December 2026, 09:00 UTC, a Tuesday; New York is 5 hours behind
H, D = 3600, 86400


from core import map_rules as _MR  # noqa: E402
KIND = _MR.MAP["places"]["kinds"][0]

class Base(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        self.p = Platform(); self.m = uuid4(); self.p.business.create(self.m, "Salon", "shop", "US", "USD", now=T0); self.b = self.p.bookings; self.t = T0; self.sent = []
        real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, person, *a, **k: (self.sent.append((kid, person)), real(kid, person, *a, **k))[1]
        self.p.shared.set_role(self.m, "max", "manager", self.m); self.p.shared.set_role(self.m, "dee", "staff", self.m)
        self.place = self.ok(self.m, "place", name="Main", zone="America/New_York")["id"]
        self.ann = self.ok(self.m, "unit", place=self.place, name="Ann", kind="person")["id"]
        self.cut = self.ok(self.m, "service", place=self.place, name="Cut", way="time", kind="appointment", price=5000, currency="USD", more={"minutes": 60, "needs": [[self.ann]], "late_bp": 5000})["id"]

    def do(self, who, op, m=None, **a): return self.b.call(who, m or self.m, op, a, self.t)
    def ok(self, who, op, m=None, **a): r = self.do(who, op, m, **a); self.assertTrue(r["ok"], (op, r)); return r
    def log(self): return [(e["type"], e["payload"]) for e in self.p.c.store.since(self.m, 0) if e["type"].startswith("Booking")]
    def types(self): return [t for t, _ in self.log()]
    def at(self, h): return {"start": T0 + h * H, "guests": 1}


class OnePlace(Base):
    def test_two_phones_want_the_same_hour_and_one_gets_it(self):
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(30), key="k1")
        self.assertEqual(self.do("cu2", "hold", service=self.cut, ask=self.at(30))["why"], "full")
        self.assertEqual(self.ok("cu1", "hold", service=self.cut, ask=self.at(30), key="k1")["id"], a["id"], "the same press twice is one place")
        self.assertEqual(self.do("cu2", "book", booking=a["id"])["why"], "none", "another person's booking")
        r = self.ok("cu1", "book", booking=a["id"]); self.assertEqual(len(r["code"]), 10)
        self.assertEqual(self.types(), ["BookingConfirmed"]); e = self.log()[0][1]
        self.assertEqual((e["starts_at"], e["minutes"], e["total"], e["source"]), ("2026-12-09T15:00:00Z", 60, 5000, "lynkbooking"))
        self.assertNotIn("cu1", json.dumps(self.log())); self.assertNotIn(r["code"], json.dumps(self.log()))
        self.assertEqual(self.sent, [("booking_confirmed", "cu1")])
        self.assertEqual([x["id"] for x in self.ok("cu1", "mine")["bookings"]], [a["id"]]); self.assertEqual(self.ok("cu2", "mine")["bookings"], [])

    def test_it_is_all_still_there_after_a_restart(self):
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(30)); code = self.ok("cu1", "book", booking=a["id"])["code"]; w = self.ok("cu2", "wait", service=self.cut, ask=self.at(30))["id"]
        self.b.live.clear(); self.assertEqual(self.do("cu3", "hold", service=self.cut, ask=self.at(30))["why"], "full"); self.assertEqual(self.ok("cu2", "waits")["waits"][0]["id"], w)
        self.t = T0 + 29 * H + 60; self.assertEqual(self.do("cu1", "door", code=code, place=self.place)["answer"], "not_valid", "a customer never opens the door")
        self.b.live.clear(); self.assertEqual(self.ok("dee", "door", code=code, place=self.place)["booking"], a["id"]); self.assertEqual(self.do("dee", "door", code=code, place=self.place)["answer"], "used"); self.assertEqual(self.types(), ["BookingConfirmed", "BookingCheckedIn"])


class Money(Base):
    def test_only_the_provider_makes_it_paid_and_a_cancelled_one_is_owed_back(self):
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(80)); self.assertNotIn("paid", self.b.ops)
        self.assertTrue(self.b.paid(a["id"], 5000, "pr1", self.t)["code"]); self.b.paid(a["id"], 5000, "pr1", self.t)
        self.assertEqual(self.types(), ["BookingConfirmed", "BookingPaid"]); self.assertEqual(self.log()[1][1]["part"], "full")
        self.t += 60 * H                                                    # 20 hours before: free until 24 hours before, so half is kept: 2,500
        r = self.ok("cu1", "cancel", booking=a["id"]); self.assertEqual((r["fee"], r["owed_back"]), (2500, 2500)); self.assertEqual(self.ok(self.m, "back")["owed"], [{"booking": a["id"], "amount": 2500, "currency": "USD"}])
        self.assertEqual(self.do("dee", "back")["why"], "not_allowed")
        self.b.refunded(a["id"], 2500, "rf1", self.t); self.b.refunded(a["id"], 2500, "rf1", self.t); self.assertEqual(self.types(), ["BookingConfirmed", "BookingPaid", "BookingCancelled", "BookingRefunded"]); self.assertEqual(self.ok(self.m, "back")["owed"], [])

    def test_a_tour_called_off_gives_everybody_everything_back_and_takes_nobody_else(self):
        v = self.ok(self.m, "service", place=self.place, name="Tour", way="tickets", kind="tour", price=3000, currency="USD", more={"per": "guest"})["id"]; x = self.ok(self.m, "session", service=v, **{"from": T0 + 30 * H}, minutes=120, room=4)["id"]
        ask = lambda n: {"session": x, "guests": n}; a, c = (self.ok(w, "hold", service=v, ask=ask(n))["id"] for w, n in (("cu1", 3), ("cu2", 1))); self.b.paid(a, 9000, "pr1", self.t); self.ok("cu2", "book", booking=c); self.ok("cu3", "wait", service=v, ask=ask(2)); self.sent.clear()
        act = lambda k, by: self.ok("dee", "acts", list=[{"key": k, "t": self.t, "by": by, "op": "call_off", "a": {"session": x}}])["done"][0]; self.assertEqual(act("k1", "dee")["why"], "not_allowed", "a manager decides"); self.assertTrue(act("k2", "max")["ok"]); self.assertTrue(act("k2", "max")["ok"], "sent again: once")
        e = [y for y in self.log() if y[0] == "BookingCancelled"]; self.assertEqual([(y[1]["by"], y[1]["fee"]) for y in e], [("business", 0)] * 2); self.assertEqual(self.ok(self.m, "back")["owed"], [{"booking": a, "amount": 9000, "currency": "USD"}])
        self.b.tick(self.t + 60); self.assertNotIn("booking_place_free", [k for k, _ in self.sent], "nobody who waits is offered a tour that does not go"); self.assertFalse(self.do("cu3", "hold", service=v, ask=ask(1))["ok"]); self.assertEqual(sorted({w for _, w in self.sent}), ["cu1", "cu2"], str(self.sent))

    def test_a_payment_that_came_too_late_books_nothing_and_is_owed_back(self):
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(30)); self.t += 700; b = self.ok("cu2", "hold", service=self.cut, ask=self.at(30)); self.ok("cu2", "book", booking=b["id"])
        r = self.b.paid(a["id"], 5000, "pr1", self.t); self.assertEqual((r["why"], r["owed_back"]), ("place_gone", 5000)); self.assertEqual(self.types(), ["BookingConfirmed"]); self.assertEqual(self.ok("cu1", "mine")["bookings"][0]["owed_back"], 5000)

    def test_three_people_pay_one_booking_and_the_books_see_each_part_once(self):
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(30)); C = self.p.checkout; first = self.ok("cu1", "pay", booking=a["id"])["pay"]; x = self.ok("cu1", "share", booking=a["id"], n=3)              # another way chosen: the first link stops
        with self.assertRaises(ValueError): C.ask(first, now=self.t + 1)
        self.assertEqual([y["amount"] for y in x["parts"]], [1667, 1667, 1666], "5,000 in three; together 5,000"); self.assertEqual(self.do("cu2", "share", booking=a["id"], n=2)["why"], "not_allowed")
        for n in "123": self.assertEqual(self.types(), []); C.provider_answer(C.ask(x["pay"], member=n, now=self.t + 5), True, reference=f"S-{n}", now=self.t + 6)
        self.assertEqual(self.types(), ["BookingConfirmed"] + ["BookingPaid"] * 3); self.assertEqual([p["amount"] for t, p in self.log() if t == "BookingPaid"], [1667, 1667, 1666]); m = self.ok("cu1", "mine")["bookings"][0]; self.assertEqual((m["state"], sum(y["amount"] for y in m["paid"]), m["cash"]), ("confirmed", 5000, False))

    def test_one_person_pays_on_lynkcarts_page(self):
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(30)); C = self.p.checkout; pay = self.ok("cu1", "pay", booking=a["id"])["pay"]; C.provider_answer(C.ask(pay, now=self.t + 5), True, reference="S-1", now=self.t + 6)
        self.assertEqual(self.types(), ["BookingConfirmed", "BookingPaid"]); self.assertEqual(self.log()[1][1]["part"], "full"); self.assertEqual(self.do("cu1", "pay", booking=a["id"])["why"], "nothing_due"); self.assertNotIn(pay, json.dumps(self.p.c.store.since(self.m, 0)))


class Together(Base):
    def test_yes_to_the_reminder_keeps_the_place_and_no_answer_frees_it(self):
        for who, h in (("cu1", 30), ("cu2", 32)): self.ok(who, "book", booking=self.ok(who, "hold", service=self.cut, ask=self.at(h))["id"])
        self.t = T0 + 9 * H; self.p.flow.tick("hourly", [self.m], now=self.t)                                   # within a day of both: asked, and reminded once
        self.assertEqual(self.p.message_desk.reply_text("cu1", self.m, "yes", self.t)["result"], "coming"); self.t += 12 * H; self.p.flow.tick("hourly", [self.m], now=self.t)
        self.assertEqual([x["state"] for w in ("cu1", "cu2") for x in self.ok(w, "mine")["bookings"]], ["confirmed"]); self.assertEqual(self.types()[-1], "BookingCancelled"); self.assertEqual(self.log()[-1][1]["by"], "business")

    def test_the_first_person_waiting_is_offered_what_came_free(self):
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(60)); self.ok("cu1", "book", booking=a["id"]); self.ok("cu2", "wait", service=self.cut, ask=self.at(60)); self.ok("cu3", "wait", service=self.cut, ask=self.at(60)); self.ok("cu1", "cancel", booking=a["id"])
        self.assertIn(("booking_place_free", "cu2"), self.sent); self.assertNotIn(("booking_place_free", "cu3"), self.sent); o = self.ok("cu2", "waits")["waits"][0]["offer"]; self.assertEqual(o["until"], T0 + 1800)
        self.t += 1801; self.p.flow.tick("hourly", [self.m], now=self.t); self.assertIn(("booking_place_free", "cu3"), self.sent); self.assertEqual(self.do("cu2", "book", booking=o["booking"])["why"], "hold_over")

    def test_a_late_flight_moves_the_booked_time_only_when_the_person_says_so(self):
        m2 = uuid4(); self.p.register(m2, "US"); pl = self.ok(m2, "place", m2, name="Port", zone="America/New_York")["id"]; sv = self.ok(m2, "service", m2, place=pl, name="Ferry", way="tickets", kind="tour", price=3000, currency="USD")["id"]
        ss = self.ok(m2, "session", m2, service=sv, **{"from": T0 + 50 * H}, minutes=120, room=20)["id"]; f = self.ok("cu1", "hold", m2, service=sv, ask={"session": ss, "guests": 1}); self.ok("cu1", "book", m2, booking=f["id"])
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(53)); self.ok("cu1", "book", booking=a["id"]); A = self.p.booking_auto; A.late("cu1", m2, f["id"], 120, now=self.t)                          # in at 54 h, an hour after the cut began
        (_, trip), = A.trips.items(); part = trip["parts"][0]; self.assertEqual(part["booking"], a["id"]); o = part["options"][0]; self.assertGreaterEqual(o["starts_at"], T0 + 54 * H); self.assertEqual(o["more"], 0)
        self.assertEqual(self.ok("cu1", "mine")["bookings"][0]["from"], T0 + 53 * H, "nothing moves by itself"); self.assertEqual(A.choose("cu1", trip["id"], a["id"], o["id"]), "moved"); self.assertEqual(self.ok("cu1", "mine")["bookings"][0]["from"], o["starts_at"])

    def test_a_price_somebody_follows_comes_from_the_live_engine(self):
        self.p.billing.set_plan("ann", "lynkbooking", "plus"); r = self.ok(self.m, "unit", place=self.place, name="Room", kind="room")["id"]; sv = self.ok(self.m, "service", place=self.place, name="Room", way="nights", kind="stay", price=9000, currency="USD", more={"needs": [[r]]})["id"]; ask = {"date": "2026-12-20", "nights": 2, "guests": 1}
        self.p.booking_auto.follow("ann", f"{self.m}/{sv}", ask, 17000, "USD"); self.b.engine(self.m).s["services"][sv]["price"] = 8500; self.p.flow.tick("hourly", ["ann"], now=self.t); self.assertIn(("booking_price_fell", "ann"), self.sent)      # 2 nights at 85.00 are 170.00


class PassesGiftsAndReviews(Base):
    """A cut costs 50.00. A pass of two cuts for 80.00, a gift of 80.00, and stars of 5 and 4."""
    def went(self, h=24, who="cu1"): return self.ok(who, "hold", service=self.cut, ask=self.at(h))["id"]

    def test_a_pass_pays_and_gives_its_use_back_and_brings_no_new_money_into_the_log(self):
        self.assertEqual(self.do("cu1", "pass_sell", name="Two", services=[self.cut], uses=2, days=90, price=8000, customer="cu1")["why"], "not_allowed"); p = self.ok("dee", "pass_sell", name="Two", services=[self.cut], uses=2, days=90, price=8000, customer="cu1")["id"]
        a = self.went(); self.assertEqual(self.do("cu1", "use_pass", booking=a, **{"pass": p})["why"], "not_allowed", "a name typed at the desk is nobody's account"); self.p.bookings.engine(self.m).s["plus"]["passes"][p]["customer"] = "cu1"
        self.assertEqual(self.do("cu1", "use_pass", booking=a, **{"pass": p})["why"], "pay_first"); self.assertTrue(self.b.pass_paid(self.m, p, 8000, "PAY-1", self.t)["ok"]); r = self.ok("cu1", "use_pass", booking=a, **{"pass": p}); self.assertTrue(r["code"]); self.assertEqual(self.ok("cu1", "passes")["passes"][0]["left"], 1)
        self.b.live.clear(); self.assertEqual(self.ok("cu1", "passes")["passes"][0]["left"], 1, "kept"); self.assertEqual(self.ok("cu2", "passes")["passes"], []); self.assertNotIn("BookingPaid", self.types()); self.ok("cu1", "cancel", booking=a); self.assertEqual(self.ok("cu1", "passes")["passes"][0]["left"], 2)

    def test_a_gift_pays_its_rest_comes_on_a_new_code_and_goes_back_as_a_gift(self):
        g = self.ok("dee", "gift_sell", amount=8000, days=365); a = self.went(); self.assertEqual(self.do("cu1", "use_gift", booking=a, code=g["gift_code"])["why"], "no_gift", "not paid yet"); self.ok("dee", "gift_cash", gift=g["id"], amount=8000, ref="1")
        r = self.ok("cu1", "use_gift", booking=a, code=g["gift_code"].lower()); self.assertEqual(r["rest"], 3000); b = self.went(26, "cu2"); self.assertEqual(self.do("cu2", "use_gift", booking=b, code=g["gift_code"])["why"], "used"); self.ok("cu2", "use_gift", booking=b, code=r["gift"])
        self.assertEqual([x["state"] for x in self.ok("cu2", "mine")["bookings"]], ["held"], "30.00 of 50.00"); self.ok("cu1", "cancel", booking=a); back = self.ok("cu1", "gift_back", booking=a)["gift"]; self.assertEqual(self.do("cu1", "gift_back", booking=a)["why"], "nothing_owed"); c = self.went(40); self.assertEqual(self.ok("cu1", "use_gift", booking=c, code=back).get("rest"), 0)
        self.assertFalse({"BookingPaid", "BookingRefunded"} & set(self.types())); self.assertNotIn(g["gift_code"], json.dumps([dict(v) for _, v in self.b.more.items()]))

    def test_only_who_came_reviews_once_and_words_stay_in_the_vault(self):
        for who, h, n, words in (("cu1", 24, 5, "Very kind, call me on 555"), ("cu2", 26, 4, "")):
            i = self.went(h, who); code = self.ok(who, "book", booking=i)["code"]; self.assertEqual(self.do(who, "review", booking=i, stars=n)["why"], "not_there"); self.t = T0 + h * H; self.ok("dee", "door", code=code, place=self.place); self.ok(who, "review", booking=i, stars=n, words=words); self.assertEqual(self.do(who, "review", booking=i, stars=1)["why"], "already")
        self.assertEqual(self.ok("cu9", "look")["more"]["stars"][self.cut], {"n": 2, "tenths": 45}); self.assertEqual(self.do("cu1", "reviews")["why"], "not_allowed"); l = self.ok("dee", "reviews")["reviews"]; self.assertEqual((l[0]["words"], l[0]["reply"], l[1]["words"]), ("Very kind, call me on 555", None, None)); self.assertNotIn("555", json.dumps(self.do("cu9", "look")))
        self.ok("dee", "reply", booking=l[0]["booking"], words="Thank you"); self.assertEqual(self.ok("dee", "reviews")["reviews"][0]["reply"], "Thank you"); self.assertNotIn("Very kind", json.dumps([dict(v) for _, v in self.b.more.items()]))

    def test_words_for_everybody_only_with_a_yes_never_by_whom_and_only_lynkomni_takes_them_away(self):
        def came(who, h, words, **x): i = self.went(h, who); code = self.ok(who, "book", booking=i)["code"]; self.t = T0 + h * H; self.ok("dee", "door", code=code, place=self.place); return self.do(who, "review", booking=i, stars=5, words=words, **x), i
        self.assertTrue(came("cu1", 24, "Only for you")[0]["ok"]); r, i = came("cu2", 26, "Call me on 0788 123 456", open=True); self.assertEqual(r["why"], "contact_details"); self.ok("cu2", "review", booking=i, stars=4, words="Quick and friendly", open=True)
        l = self.ok("cu9", "said", service=self.cut)["said"]; self.assertEqual([(x["words"], x["stars"], x["reply"]) for x in l], [("Quick and friendly", 4, None)]); self.assertFalse("cu2" in json.dumps(l) or i in json.dumps(l)); k = l[0]["key"]
        self.ok("cu9", "said_bad", key=k); self.ok("cu9", "said_bad", key=k); n = [e for e in self.p.c.store.of("_safety", "safety.report")]; self.assertEqual(len(n), 1); self.assertNotIn("cu9", json.dumps(n)); self.assertEqual(len(self.ok("cu8", "said", service=self.cut)["said"]), 1, "a report takes nothing away by itself"); self.assertEqual(self.do("cu9", "said_bad", key="x")["why"], "none")
        with self.assertRaises(PermissionError): self.b.said_decided(self.m, k, True, "dee")
        self.p.support.can = lambda who, what: who == "sam"; self.b.said_decided(self.m, k, True, "sam", self.t); self.assertEqual(self.ok("cu8", "said", service=self.cut)["said"], [])
    def test_where_a_business_is_comes_from_the_map_and_a_home_only_roughly(self):
        self.p.account.identity_confirmed = lambda who: True; put = self.p.map_cloud.put; put(self.m, KIND, "Storeroom", [-1_950_123, 30_060_456]); v = self.b.engine(self.m).s["services"][self.cut]; v["listed"] = {"svc": "class", "needs": []}
        at = lambda: {k: x for k, x in self.b.shelf(None, self.t)[0].items() if k in ("at", "rough")}; self.assertEqual(at(), {}, "a place the business did not show"); put(self.m, KIND, "Main", [-1_950_123, 30_061_456], public=True); self.assertEqual(at(), {"at": [-1_950_123, 30_061_456]}); v["listed"]["svc"] = "accommodation"; self.assertEqual(at(), {"at": [-1_950_000, 30_060_000], "rough": True})

    def bal(self, account): return sum(l[1] - l[2] for e in self.p.c.store.since(self.m, 0) if e["type"] == "journal.posted" for l in e["payload"]["lines"] if l[0] == account)

    def test_the_books_know_a_pass_a_gift_and_cash_once(self):
        """A pass of three visits for 100.00 is 33.33 of income after one visit, 66.66 after two and 100.00 when it ends. A gift of 80.00 for cash is owed until used; 50.00 of it becomes income at the visit."""
        came = lambda i, h: (setattr(self, "t", T0 + h * H), self.ok("dee", "acts", list=[{"key": f"in{h}", "t": self.t, "by": "dee", "op": "in", "a": {"id": i}}]))
        p = self.ok("dee", "pass_sell", name="Three", services=[self.cut], uses=3, days=30, price=10000, customer="cu1")["id"]; self.b.engine(self.m).s["plus"]["passes"][p]["customer"] = "cu1"; self.b.pass_paid(self.m, p, 10000, "PAY-1", self.t); self.assertEqual((self.bal("1010"), self.bal("2500"), self.bal("4000")), (10000, -10000, 0))
        g = self.ok("dee", "gift_sell", amount=8000, days=365); self.ok("dee", "gift_cash", gift=g["id"], amount=8000, ref="1"); self.assertEqual((self.bal("1000"), self.bal("2200")), (8000, -8000))
        a, b, c = self.went(24), self.went(26), self.went(28, "cu2"); self.ok("cu1", "use_pass", booking=a, **{"pass": p}); self.ok("cu1", "use_pass", booking=b, **{"pass": p}); self.ok("cu2", "use_gift", booking=c, code=g["gift_code"]); self.assertEqual((self.bal("2200"), self.bal("2500"), self.bal("4000")), (-3000, -15000, 0))
        came(a, 24); self.assertEqual(self.bal("4000"), -3333); came(b, 26); self.assertEqual(self.bal("4000"), -6666); came(c, 28); self.assertEqual((self.bal("4000"), self.bal("2500")), (-11666, -3334)); self.t = T0 + 31 * D; self.b.tick(self.t); self.b.tick(self.t + 60); self.assertEqual((self.bal("4000"), self.bal("2500"), self.bal("2200")), (-15000, 0, -3000))

    def test_a_pass_and_a_gift_bought_online_count_once_the_provider_confirmed(self):
        """Ten cuts for 400.00 and a gift of 60.00: 460.00 comes in, all of it owed until it is used. What nobody paid within a day is gone."""
        C = self.p.checkout; self.assertEqual(self.do("dee", "pass_kind", name="Ten", services=[self.cut], uses=10, days=90, price=40000)["why"], "not_allowed"); self.ok("max", "pass_kind", name="Ten", services=[self.cut], uses=10, days=90, price=40000)
        k, = self.ok("cu1", "look")["more"]["passes"]; x = self.ok("cu1", "pass_buy", kind=k["id"]); self.assertEqual(self.ok("cu1", "mine")["passes"], []); C.provider_answer(C.ask(x["pay"], now=self.t + 5), True, reference="P-1", now=self.t + 6); self.assertEqual([(y["name"], y["left"]) for y in self.ok("cu1", "mine")["passes"]], [("Ten", 10)])
        g = self.ok("cu1", "gift_buy", amount=6000); a = self.went(24, "cu2"); self.assertEqual(self.do("cu2", "use_gift", booking=a, code=g["gift_code"])["why"], "no_gift"); C.provider_answer(C.ask(g["pay"], now=self.t + 7), True, reference="G-1", now=self.t + 8); self.assertEqual(self.ok("cu2", "use_gift", booking=a, code=g["gift_code"])["rest"], 1000)
        self.assertEqual((self.bal("1010"), self.bal("2500"), self.bal("2200"), self.bal("4000")), (46000, -45000, -1000, 0)); self.ok("cu3", "pass_buy", kind=k["id"]); self.t += D; self.b.tick(self.t); self.assertEqual(len(self.b.engine(self.m).s["plus"]["passes"]), 1); self.assertNotIn("BookingPaid", self.types())
        self.ok("max", "pass_kind", off=k["id"], name=""); self.assertEqual(self.do("cu1", "pass_buy", kind=k["id"])["why"], "no_pass"); self.assertEqual(self.ok("cu1", "mine")["passes"][0]["left"], 10)

    def test_another_sites_calendar_takes_the_time_here_and_gives_it_back(self):
        """Ann is taken on the other site from 10:00 to 12:00 UTC on 10 December, 49 hours from now."""
        f = lambda *l: "BEGIN:VCALENDAR\r\n" + "".join(f"BEGIN:VEVENT\r\nUID:{u}\r\nDTSTART:{a}\r\nDTEND:{z}\r\nSUMMARY:Jane\r\nEND:VEVENT\r\n" for u, a, z in l) + "END:VCALENDAR"
        i = self.went(49); self.ok("cu1", "book", booking=i); r = self.ok("dee", "calendar", unit=self.ann, site="other", text=f(("a", "20261210T100000Z", "20261210T120000Z"))); self.assertEqual((r["added"], r["clash"]), (1, [i])); self.assertEqual(self.do("cu2", "hold", service=self.cut, ask=self.at(50))["why"], "full"); self.assertNotIn("Jane", json.dumps([dict(v) for _, v in self.b.setup.items()]))
        self.assertEqual(self.ok("dee", "calendar", unit=self.ann, site="other", text=f())["gone"], 1); self.ok("cu2", "hold", service=self.cut, ask=self.at(50)); self.assertEqual(self.do("cu2", "calendar", unit=self.ann, site="x", text=f())["why"], "not_allowed")

    def test_rules_questions_and_the_same_time_again(self):
        self.ok("max", "rules", service=self.cut, rules={"notice_s": 2 * H}); self.assertEqual(self.do("cu1", "hold", service=self.cut, ask=self.at(1))["why"], "too_soon"); self.assertEqual(self.do("dee", "rules", service=self.cut, rules={})["why"], "not_allowed"); self.ok("max", "form", service=self.cut, form=[{"q": "Allergies?", "must": True}])
        r = self.ok("cu1", "repeat", service=self.cut, ask=self.at(24), every=7, times=3); self.assertEqual((len(r["made"]), len(r["made"][0]), r["missed"]), (3, 36, [])); self.assertEqual(self.ok("cu1", "answers", booking=r["made"][0], list=[[0, "Nuts"]])["missing"], []); self.assertEqual({x["id"]: x["answered"] for x in self.ok("cu1", "mine")["bookings"]}[r["made"][0]], [0]); self.assertNotIn("Nuts", json.dumps([dict(v) for _, v in self.b.more.items()]))


class ForWork(Base):
    """A company lets its people book up to 40.00 by themselves and never above 120.00. A cut is 50.00."""
    def setUp(self):
        super().setUp(); self.co = uuid4(); self.W = self.p.booking_work; self.p.business.create(self.co, "Firm", "shop", "US", "USD", now=T0); self.p.shared.set_role(self.co, "eve", "staff", self.co); self.p.shared.set_role(self.co, "mia", "manager", self.co)

    def test_a_trip_above_the_rules_waits_for_somebody_else_and_a_no_frees_the_place(self):
        i = self.ok("eve", "hold", service=self.cut, ask=self.at(24))["id"]; self.assertEqual(self.W.ask(self.co, "eve", i)["why"], "not_allowed", "no rules yet"); self.assertEqual(self.W.rules(self.co, "eve", 4000, 12000, "USD")["why"], "not_allowed"); self.assertEqual(self.W.rules(self.co, "mia", 13000, 12000, "USD")["why"], "rules"); self.assertTrue(self.W.rules(self.co, "mia", 4000, 12000, "USD")["ok"])
        self.assertEqual(self.W.ask(self.co, "cu1", i, "x")["why"], "not_allowed"); self.assertEqual(self.W.ask(self.co, "eve", i)["why"], "reason"); self.assertEqual(self.W.ask(self.co, "eve", i, "Meeting Bo")["state"], "asked"); self.assertEqual({x for x in self.sent if x[0] == "booking_work_waits"}, {("booking_work_waits", self.co), ("booking_work_waits", "mia")}, "never the one who asked"); self.assertEqual(self.W.call("eve", self.co, "decide", {"booking": i}), {"ok": False, "why": "none"}); self.assertEqual(self.W.ask(self.co, "eve", i, "x")["why"], "already"); self.assertNotIn("Meeting", json.dumps([dict(v) for _, v in self.W.t.items()]))
        self.assertEqual([(x["who"], x["why"], x["total"]) for x in self.W.waits(self.co, "mia")["trips"]], [("eve", "Meeting Bo", 5000)]); self.assertEqual(self.W.decide(self.co, "eve", i, True)["why"], "not_allowed"); self.assertTrue(self.W.decide(self.co, "mia", i, False, self.t)["ok"]); self.assertIn(("booking_work_no", "eve"), self.sent); self.assertEqual(self.b._at(self.m, i)[1]["state"], "released"); self.ok("cu1", "hold", service=self.cut, ask=self.at(24))

    def test_nobody_approves_their_own_trip_and_the_month_adds_up(self):
        self.W.rules(self.co, "mia", 4000, 12000, "USD"); a = self.ok("mia", "hold", service=self.cut, ask=self.at(24))["id"]; self.ok("mia", "book", booking=a); self.W.ask(self.co, "mia", a, "Visit"); self.assertEqual(self.W.decide(self.co, "mia", a, True)["why"], "someone_else"); self.assertTrue(self.W.decide(self.co, self.co, a, True)["ok"])
        self.W.rules(self.co, "mia", 6000, 12000, "USD"); b = self.ok("eve", "hold", service=self.cut, ask=self.at(26))["id"]; self.ok("eve", "book", booking=b); self.assertEqual(self.W.ask(self.co, "eve", b)["state"], "approved"); self.assertEqual(self.W.month(self.co, "eve", "2026-12")["why"], "not_allowed"); self.assertEqual(self.W.month(self.co, "mia", "2026-12")["totals"], {"USD": 10000}); self.assertEqual([(x["what"], x["total"]) for x in self.W.month(self.co, "mia", "2026-12")["trips"]], [("Cut", 5000)] * 2); self.assertEqual(self.W.mine("eve"), {"ok": True, "companies": [{"id": self.co, "name": "Firm"}], "trips": {b: "approved"}}); self.assertEqual(self.W.mine("cu1")["companies"], []); self.assertEqual(self.W.month(self.co, "mia", "2027-01")["totals"], {})
        self.W.rules(self.co, "mia", 6000, 12000, "EUR"); c = self.ok("eve", "hold", service=self.cut, ask=self.at(28))["id"]; self.assertEqual(self.W.ask(self.co, "eve", c)["why"], "reason", "another currency is never compared by guess"); self.assertEqual(self.W.ask(self.co, "eve", c, "Trip")["state"], "asked")


class OnTheShelf(Base):
    def test_what_a_business_put_on_lynkbooking_is_found_and_lynkassist_books_nothing_by_itself(self):
        r = self.ok(self.m, "unit", place=self.place, name="Room", kind="room", fits=2)["id"]; sv = self.ok(self.m, "service", place=self.place, name="Room", way="nights", kind="stay", price=9000, currency="USD", more={"needs": [[r]]})["id"]
        self.assertEqual(self.b.shelf(now=self.t), []); self.assertEqual(self.do("dee", "offer", service=sv, svc="hotel")["why"], "not_allowed"); self.assertEqual(self.do("max", "offer", service=self.cut, svc="hotel")["why"], "kind", "a haircut is not a hotel"); self.ok("max", "offer", service=sv, svc="hotel", needs=["wifi"])
        self.assertEqual(self.b.shelf("hotel", self.t), [], "a paid offer waits for the owner's identity check"); a = self.p.account.request_identity_check(self.m, now=self.t); self.assertEqual(self.b.shelf("hotel", self.t), []); self.p.account.partner_identity_answer(a["lover"], True, "sandbox", self.t)
        r = self.b.call("anyone", "", "shelf", {"svc": "hotel"}, self.t); self.assertEqual((len(r["rows"]), r["more"]), (1, False)); self.assertEqual(self.b.call("", "", "shelf", {}, self.t)["ok"], False); x, = self.b.shelf("hotel", self.t); self.assertEqual((x["name"], x["what"], x["business"]), ("Salon", "Room", self.m)); ask = {"date": "2026-12-20", "nights": 2, "guests": 2, "needs": ["wifi"]}
        self.assertEqual([y["total"] for y in self.b.find("hotel", ask)], [18000]); self.assertEqual(self.b.find("hotel", {**ask, "needs": ["parking"]}), []); self.assertEqual(self.b.find("hotel", {**ask, "guests": 3}), []); self.assertEqual(len(self.b.plan(["hotel", "tour"], ask)), 1)
        a = self.ok("cu1", "hold", service=sv, ask={"date": "2026-12-20", "nights": 2, "guests": 2}); self.ok("cu1", "book", booking=a["id"]); self.assertEqual(self.b.find("hotel", ask), [], "the room is gone"); self.assertEqual(self.b.cancel(self.m, a["id"], "cu1"), {"back_minor": 0}); self.assertEqual(len(self.b.find("hotel", ask)), 1)
        self.ok("max", "offer", service=sv, on=False); self.assertEqual(self.b.shelf(now=self.t), [])

    def test_lynkassist_moves_a_booking_only_after_a_yes(self):
        from services.assist_booking import BookingAssist
        a = self.ok("cu1", "hold", service=self.cut, ask=self.at(40)); self.ok("cu1", "book", booking=a["id"]); x = BookingAssist(self.p.account, self.p.booking_auto, self.b); o = self.p.booking_auto.options(self.m, a["id"], T0 + 41 * H)[0]["id"]
        r = x.do("cu1", "booking_move", merchant=self.m, booking=a["id"], option=o, now=self.t); self.assertFalse(r["run"]); self.assertEqual(self.ok("cu1", "mine")["bookings"][0]["from"], T0 + 40 * H); r = x.do("cu1", "booking_move", confirmed=True, merchant=self.m, booking=a["id"], option=o, now=self.t); self.assertTrue(r["result"]["moved"]); self.assertEqual(self.ok("cu1", "mine")["bookings"][0]["from"], T0 + 41 * H)


class Offline(Base):
    def test_two_desks_without_internet_and_nothing_is_dropped(self):
        x = {"service": self.cut, "ask": self.at(30), "customer": "walk-in 1", "t": T0 - 60, "digest": "d1", "key": "a"}; r = self.ok("dee", "join", list=[x, {**x, "key": "b", "t": T0 - 30, "digest": "d2"}, x]); self.assertEqual((len(r["added"]), len(r["clashes"]), r["again"]), (1, 1, 1))
        self.assertEqual(self.types(), ["BookingConfirmed"], "a clash is not booked before a manager settled it"); self.assertEqual(self.do("cu1", "join", list=[x])["why"], "not_allowed"); self.assertEqual(self.do("dee", "clash", booking=r["clashes"][0], ask=self.at(33))["why"], "not_allowed")
        self.ok("max", "clash", booking=r["clashes"][0], ask=self.at(33)); self.assertEqual(self.types(), ["BookingConfirmed", "BookingConfirmed"]); d = self.ok("dee", "day", place=self.place, date="2026-12-09")["day"]; self.assertEqual([y["from"] for y in d], [T0 + 30 * H, T0 + 33 * H]); self.assertNotIn("walk-in", json.dumps(d))


class Shown(Base):
    def test_a_page_sees_what_is_taken_and_never_by_whom(self):
        for who, h in (("cu1", 30), ("cu2", 31)): self.ok(who, "book", booking=self.ok(who, "hold", service=self.cut, ask=self.at(h))["id"])
        self.b.engine(self.m).s["services"][self.cut]["codes"]["SECRET"] = 1000
        x = self.b.public(self.m, self.t); self.assertEqual(x["busy"], [{"unit": self.ann, "from": T0 + 30 * H, "to": T0 + 32 * H}], "two bookings are one stretch"); y = json.dumps(x)
        for no in ("cu1", "cu2", "SECRET", "digest", "bk"): self.assertNotIn(no, y)
        self.assertEqual(self.ok("cu1", "look")["busy"], [{"unit": self.ann, "from": T0 + 31 * H, "to": T0 + 32 * H}], "the person's own time comes with their own bookings"); self.assertNotIn("cu1", json.dumps(self.ok("cu1", "mine")))


class AtTheDesk(unittest.TestCase):
    def test_a_morning_without_internet_joins_the_cloud_once_and_no_name_leaves_the_vault(self):
        sys.path.insert(0, os.path.join(ROOT, "tools")); import desk_door_vectors as V
        def look(p, b, l, x):
            ev = [(e["type"], e["payload"]) for e in p.c.store.since(V.M, 0) if e["type"].startswith("Booking")]; n = [k for k, _ in ev]
            self.assertEqual((n.count("BookingConfirmed"), n.count("BookingCheckedIn"), n.count("BookingPaid")), (6, 2, 0), "two phones, four at the desk; cash is the device's own record")
            for no in ("Rosa", "Bo Li", "cu1", "pii_"): self.assertNotIn(no, json.dumps(ev))
            self.assertNotIn("Rosa", json.dumps([dict(r) for _, r in b.rows.items()])); self.assertEqual([y["customer"] for y in b.call("dee", V.M, "desk", {}, V.T + 4 * H)["bookings"]], ["cu1", "cu2", *["Rosa Diaz", "Bo Li"] * 2])
            again = b.call("dee", V.M, "acts", {"list": l}, V.T + 5 * H); self.assertEqual([y["id"] for y in again["done"]][0], x["sold"]); self.assertEqual(len([1 for e in p.c.store.since(V.M, 0) if e["type"] == "BookingConfirmed"]), 6, "sent again after a bad connection: nothing twice")
            self.assertEqual(b.call("cu1", V.M, "desk", {}, V.T + 5 * H)["why"], "not_allowed"); self.assertEqual(b.call("cu1", V.M, "acts", {"list": l}, V.T + 5 * H)["why"], "not_allowed")
            r = b.call("dee", V.M, "acts", {"list": [{"key": "z1", "t": V.T, "by": "dee", "op": "clash", "a": {"id": x["phone"], "how": "cancel"}}, {"key": "z2", "t": V.T, "by": "nobody", "op": "cancel", "a": {"id": x["phone"]}}, {"key": "z3", "t": V.T, "by": "dee", "op": "paid", "a": {}}]}, V.T + 5 * H)
            self.assertEqual([y["why"] for y in r["done"]], ["not_allowed", "not_allowed", "none"], "the role of each person is asked in the cloud again"); d = next(y["digest"] for y in b.call("dee", V.M, "desk", {}, V.T + 5 * H)["bookings"] if y["customer"] == "Bo Li")
            self.assertEqual(b.call("dee", V.M, "door", {"code": "\0" + d, "place": "pl1"}, V.T + 5 * H)["answer"], "not_valid", "what is kept of a ticket opens no door")
        V.build(look)

    def test_the_desk_and_the_cloud_still_agree(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "desk_door_vectors.py"), "--check"], capture_output=True, text=True).returncode, 0); self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "booking_door_vectors.py"), "--check"], capture_output=True, text=True).returncode, 0)


class Clock(Base):
    def test_a_country_with_one_clock_needs_no_question_and_one_with_several_asks(self):
        m2 = uuid4(); self.p.business.create(m2, "Umuganda", "shop", "RW", "RWF", now=T0); self.ok(m2, "place", m2, name="Kigali"); self.assertEqual(self.ok(m2, "setup", m2)["places"][0]["zone"], "Africa/Kigali"); self.assertEqual(self.do(self.m, "place", name="Second")["why"], "zone")


class Closed(Base):
    def test_a_role_that_was_taken_away_stops_at_once_and_nonsense_changes_nothing(self):
        self.ok("dee", "day", place=self.place, date="2026-12-09"); self.p.shared.set_role(self.m, "dee", "auditor", self.m); self.assertEqual(self.do("dee", "block", unit=self.ann, **{"from": T0, "to": T0 + H})["why"], "not_allowed")
        for op, a in (("hold", {}), ("hold", {"service": self.cut, "ask": {"start": "x", "guests": 1}}), ("cancel", {"booking": "zz"}), ("paid", {}), ("service", {"name": 1}), ("day", None)): self.assertFalse(self.b.call("cu1", self.m, op, a, self.t)["ok"], op)
        self.assertEqual(self.do("cu1", "place", name="Mine", zone="UTC")["why"], "not_allowed"); self.assertEqual(self.types(), [])

    def test_the_page_and_the_cloud_still_agree(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "bookings_vectors.py"), "--check"], capture_output=True, text=True).returncode, 0)


if __name__ == "__main__": unittest.main()
