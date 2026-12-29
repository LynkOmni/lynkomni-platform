"""LynkAPI's answers from LynkRewards, LynkEssential, LynkBet, LynkRecover, LynkProperty and LynkBooking (services/api_more.py). Figures worked by hand."""
import datetime, os, unittest, uuid
from unittest import mock

from tests.test_api_routes import Base, T, NAMES
from tests.test_exchange_office import ON
from tests.test_johnny_bet import TERMS, pick
from services.betting_partners import SandboxBettingOperator
from services.essential_partners import SandboxEssential
from services.essential import Essential

PROG = {"points": {"every": 100, "give": 2, "months": 12}, "levels": [{"name": "Silver", "from": 100, "bonus_bp": 1000}], "stamps": [{"id": "tea", "need": 3, "least": 300, "reward": "Free tea"}]}


def fill(t):
    """One record of each kind for the business t.biz; also used by the test that every answer has exactly its fields."""
    p, m, w = t.p, t.biz, {}
    with mock.patch.dict(os.environ, LYNK_MODE="sandbox"):
        for f in ("lynkrewards", "lynkbet", "lynkessential", "lynkbooking", "lynkproperty"): p.billing.set_plan(m, f, "max")
        p.rewards.set_programme(m, "owner", PROG); w["member"] = p.rewards.join(NAMES[1], m, True, now=T)
        p.essential.ready = lambda slot, country: True; p.essential.add("p1", "Sample Power", ("power_token",), ("RW",), SandboxEssential({}, {"power_token": {"digits": True, "lengths": [6], "least": 100, "most": 100000, "fee": 25}}, {"100000": NAMES[0]}, commission_bps=200), "USD")
        q = p.essential.quote("ama", "p1", "power_token", "RW", "100000", amount=5000, now=T); r = p.essential.buy("ama", q["id"], "k1", confirmed=q["must_confirm"], merchant=m, now=T); w["buy"] = r["purchase"]
        k = p.betting; k.ready = lambda country: True; w["op"], w["operator"] = SandboxBettingOperator(), str(uuid.uuid4()); k.add_operator(w["operator"], "Sample Operator", "LIC", w["op"], ("RW",), TERMS); k.open_shop(m, "RW"); k.shop_status(m, w["operator"], "approved", 2500, T); k.open_till(m, "c1", "ann", 100_000, T)
        w["bets"] = [k.bet(m, "c1", "ann", w["operator"], "sports", "multiple", [pick(2000, 1), pick(1500, 2)], 1000, "cash", f"b{n}", True, now=T) for n in range(2)]
        for b, n in zip(w["bets"], (2000, 9000)): w["op"].settle(b["ticket"], "won", n)
        w["paid"] = k.pay(m, "c1", "ann", w["bets"][0]["ticket"], now=T + 60); w["sent_on"] = k.refer(m, "c1", "ann", w["bets"][1]["ticket"], "bank", "e1", now=T + 90)
        k.statement(m, w["operator"], T - 1, T + 86400, 2000, 2000, 100, "s1", now=T + 86400)
        p.recovery.failed(m, NAMES[1], "inv-1", 4900, "RWF", "insufficient_funds", now=T); p.property.report(m, "job-1", "place-1", "plumbing", now=T)
        call = lambda op, **a: p.bookings.call(m, m, op, a, T); at = call("place", name="Shop", zone="Africa/Kigali")["id"]; ann = call("unit", place=at, name="Ann", kind="person", hours=[[[480, 720]]] * 7)
        w["service"] = call("service", place=at, name="Cut", way="time", kind="appointment", price=5000, currency="RWF", more={"minutes": 60, "needs": [[ann.get("id")]]})
        t0 = int(p.exchange_office.now()); p.exchange_cloud.rate("USD", "EUR", (92, 100), t0 - 60); w["ask"] = p.exchange_cloud.ask(m, 25000, "EUR", 7)["id"]
    return w


class Exchange(Base):
    biz = "0197a000-0000-7000-8000-000000000001"
    def test_rates_prices_and_requests(self):
        """100.00 USD: LynkOmni's 0.50% is 0.50, so 99.50 x 0.92 x 0.995 = 91.0823, and 91.08 arrives; at the middle rate it would be 92.00, so the price is 1.00% above it."""
        w = fill(self); c = self.p.exchange_cloud; o = self.p.exchange_office; t = int(o.now()); o.now = lambda: t; c.rate("GBP", "EUR", (117, 100), t - 3601)
        self.assertEqual([(x["id"], x["rate_top"], x["rate_bottom"]) for x in self.ok("exchange:rates.read")["records"]], [("USD-EUR", 92, 100)], "an old rate is not given")
        self.assertEqual(self.ok("exchange:rates.read", tail="?from=EUR")["records"], []); b = {"from_currency": "USD", "to_currency": "EUR", "amount_minor": 10000}
        self.assertEqual(self.ask("exchange:quotes.write", "POST", body=b)[1]["error"]["message"], "LynkExchange is coming to this country soon")
        with mock.patch("providers.availability", return_value=ON):
            x = self.ok("exchange:quotes.write", "POST", body=b); self.assertEqual((x["part_minor"], x["to_amount_minor"], x["above_mid_bp"], x["until"]), (50, 9108, 100, t + 30))
            self.assertEqual(self.ask("exchange:quotes.write", "POST", body={**b, "to_currency": "JPY"})[0], 422)
        self.assertEqual(list(o.orders.items()), [], "a price never becomes an order by itself"); r = self.ok("exchange:requests.write", "POST", body={"amount_minor": 1200, "currency": "EUR", "days": 1}); self.assertRegex(r["url"], r"^https://lynkomni\.com/exchange#.{30,}$")
        self.assertEqual({(y["id"], y["state"]) for y in self.ok("exchange:requests.read")["records"]}, {(w["ask"], "open"), (r["id"], "open")}); self.assertNotIn("#", str(self.ok("exchange:requests.read")))
        self.assertEqual(c.ask_paid(r["url"].split("#")[1], 1200, "p1"), {"ok": True}); self.assertEqual(self.ok("exchange:requests.read", tail=f"/{r['id']}")["state"], "paid"); self.assertEqual(self.ask("exchange:requests.write", "PATCH", f"/{r['id']}", {"state": "ended"})[0], 422)
        self.assertEqual(self.ok("exchange:requests.write", "PATCH", f"/{w['ask']}", {"state": "ended"})["state"], "ended"); self.assertEqual(self.ask("exchange:requests.write", "PATCH", "/none", {"state": "ended"})[0], 404)
        for bad in ({"days": 91}, {"amount_minor": 0}, {"currency": "euro"}): self.assertEqual(self.ask("exchange:requests.write", "POST", body={"amount_minor": 5, "currency": "EUR", "days": 1, **bad})[0], 422)


class Bookings(Base):
    biz = "0197a000-0000-7000-8000-000000000001"
    def test_a_booking_from_the_business_own_website(self):
        w = fill(self); b = self.p.bookings; real = b.call; b.call = lambda person, m, op, a=None, now=None: real(person, m, op, a, T); sv = w["service"]["id"]
        times = self.ok("bookings:availability.read", tail=f"/{sv}?day=2027-01-18")["times"]; ask = {"service": sv, "start": times[0], "guests": 1, "customer": "Ann B"}; send = lambda **k: self.ask("bookings:bookings.write", "POST", body={**ask, **k})
        s, x = send(); self.assertEqual((s, x["total_minor"], x["currency"], x["start"]), (200, 5000, "RWF", times[0]), x); self.assertEqual((x["state"], x["url"]), ("confirmed", None)); self.assertRegex(x["code"], "^[0-9A-Z]{8,}$")
        self.assertNotIn(times[0], self.ok("bookings:availability.read", tail=f"/{sv}?day=2027-01-18")["times"], "nobody else can take it"); self.assertEqual(send()[0], 422); self.assertEqual(send(service="none")[0], 404); self.assertEqual(send(customer=" ", start=times[-1])[0], 422)
        self.assertNotIn("Ann B", str([e["payload"] for e in self.p.c.store.since(self.biz, 0)])); one = next(iter(b.engine(self.biz).s["bookings"].values())); self.assertEqual((one["source"], one["customer"][:4]), ("own_link", "pii_"))
        self.assertEqual(self.ok("bookings:bookings.write", "PATCH", f"/{x['id']}", {"state": "cancelled"})["state"], "cancelled"); self.assertEqual(self.ask("bookings:bookings.write", "PATCH", f"/{x['id']}", {"state": "cancelled"})[0], 422); self.assertEqual(self.ask("bookings:bookings.write", "PATCH", "/none", {"state": "cancelled"})[0], 404)
        self.assertIn(times[0], self.ok("bookings:availability.read", tail=f"/{sv}?day=2027-01-18")["times"])
    def test_what_is_paid_first_is_kept_until_the_provider_answers(self):
        w = fill(self); b = self.p.bookings; real = b.call; b.call = lambda person, m, op, a=None, now=None: real(person, m, op, a, T); sv = w["service"]["id"]; b.engine(self.biz).s["services"][sv]["cash"] = False; self.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values(?,'RW','RWF')", (self.biz,))
        ask = {"service": sv, "start": 1800252000, "guests": 1, "customer": "Ann B"}; s, x = self.ask("bookings:bookings.write", "POST", body=ask); self.assertEqual(s, 200, x)
        self.assertEqual((x["state"], x["code"]), ("held", None)); self.assertRegex(x["url"], r"^https://pay\.lynkomni\.com/link#.{16,}$"); self.assertGreater(x["until"], T)
        self.assertEqual(self.ok("bookings:bookings.write", "PATCH", f"/{x['id']}", {"state": "cancelled"})["url"], None)
    def test_what_to_order_again_changes_nothing(self):
        """7 kg received of rice, 30 of beans: at or below 10 only rice, and up to 25 means 18 more."""
        a, b = "01a00000-0000-7000-8000-000000000001", "01a00000-0000-7000-8000-000000000002"; self.p.c.store.append(self.biz, "till", "StockReceived", {"stock_receipt_id": "r", "lines": [{"product_id": a, "quantity_milli": 7000}, {"product_id": b, "quantity_milli": 30000}]}); kept = lambda: [e["type"] for e in self.p.c.store.since(self.biz, 0) if "Api" not in e["type"] and "stock" in str(e).lower()]; n = kept()
        r = self.ok("stock:reorders.draft", "POST", body={"at_or_below_thousandths": 10000, "up_to_thousandths": 25000}); self.assertEqual((r["state"], r["lines"]), ("draft", [{"product": a, "on_hand_thousandths": 7000, "order_thousandths": 18000}])); self.assertEqual([t for t in kept() if t[:5] in ("Stock", "Purch", "Order")], [t for t in n if t[:5] in ("Stock", "Purch", "Order")])
        self.assertEqual(self.ask("stock:reorders.draft", "POST", body={"at_or_below_thousandths": 5, "up_to_thousandths": 5})[0], 422)


class More(Base):
    biz = "0197a000-0000-7000-8000-000000000001"
    def setUp(self): super().setUp(); self.w = fill(self)
    def test_points_from_an_outside_till(self):
        """25.00 gives 2 points for each whole 1.00: 50, and no level yet; 60.00 more gives 120, so 170 and the first level (100); 3.00 more is 6 with 10% on top, 6 whole ones. The same sale again gives nothing."""
        i = self.w["member"]; self.assertEqual(self.ok("rewards:points.read")["records"], [{"id": i, "points": 0, "level": None, "since": datetime.datetime.fromtimestamp(T, datetime.timezone.utc).date().isoformat(), "vouchers": 0}])
        send = lambda sale, n: self.ok("rewards:points.write", "POST", body={"member": i, "sale": sale, "total_minor": n}); self.assertEqual(send("s1", 2500), {"id": i, "points": 50, "added": 50, "voucher": None}); self.assertEqual(send("s1", 2500)["points"], 50); self.assertEqual(send("s2", 6000)["points"], 170); self.assertEqual(send("s3", 300)["points"], 176)            # 6 more
        r = self.ok("rewards:points.read")["records"][0]; self.assertEqual((r["level"], r["vouchers"]), (1, 1))                                      # three stamps fill the tea card
        v = next(iter(self.p.rewards.vouchers)); use = lambda sale: self.ask("rewards:points.write", "PATCH", f"/{i}", {"sale": sale, "voucher": v}); self.assertEqual((use("s4")[0], use("s4")[0], use("s5")[0]), (200, 200, 422))       # once, for one sale
        self.assertEqual(self.ok("rewards:points.write", "PATCH", f"/{i}", {"sale": "s2", "returned_minor": 3000}), {"id": i, "points": 116, "added": -60, "voucher": None})     # half of s2 came back: half of its 120
        self.assertEqual(self.ask("rewards:points.write", "POST", body={"member": "x", "sale": "s9", "total_minor": 100})[0], 404); self.assertEqual(self.ask("rewards:points.write", "PATCH", f"/{i}", {"sale": "s2"})[0], 422)
    def test_a_betting_shop_and_never_a_whole_ticket(self):
        """Two bets of 10.00 at 2.00 × 1.50 can win 30.00 each. One is paid 20.00; the other, 90.00, is above the shop's 25.00 and goes to the head office."""
        b = self.ok("bet:bets.read")["records"]; self.assertEqual([(x["stake_minor"], x["possible_win_minor"], x["paid_minor"], x["selections"]) for x in b], [(1000, 3000, 2000, 2), (1000, 3000, None, 2)])
        self.assertEqual([x["paid_minor"] for x in self.ok("bet:payouts.read")["records"]], [2000]); r = self.ok("bet:referrals.read")["records"][0]; self.assertEqual((r["payable_minor"], r["state"], r["way"]), (9000, "referred", "bank"))
        x = self.ok("bet:settlements.read")["records"][0]; self.assertEqual((x["stakes_minor"], x["payouts_minor"], x["agrees"]), (2000, 2000, True))
        told = str([self.ok(f"bet:{s}.read") for s in ("shops", "bets", "tickets", "payouts", "referrals", "settlements")]); [self.assertNotIn(t["ticket"], told) for t in self.w["bets"]]; self.assertNotIn("ann", told)
    def test_the_others_say_figures_and_states_never_who(self):
        e = self.ok("essentials:purchases.read")["records"][0]; self.assertEqual((e["amount_minor"], e["total_minor"], e["state"]), (5000, 5025, "waiting_payment")); c = self.ok("recovery:retries.read")["records"][0]; self.assertEqual((c["amount_minor"], c["ref"]), (4900, "inv-1"))
        self.assertEqual(self.ok("property:repairs.read")["records"], [{"id": "job-1", "place": "place-1", "state": "received", "asked": None, "why": None}]); told = str([self.ok(s) for s in ("essentials:purchases.read", "recovery:retries.read", "rewards:points.read", "bookings:availability.read")])
        for x in (*NAMES, "100000"): self.assertNotIn(x, told)
    def test_free_times_of_one_day(self):
        """Ann works 8:00 to 12:00 and a cut takes an hour: the first at 8:00, the last at 11:00."""
        s = self.ok("bookings:availability.read")["records"][0]; self.assertEqual((s["name"], s["price_minor"], s["times"]), ("Cut", 5000, None)); day = datetime.datetime.fromtimestamp(T + 3 * 86400, datetime.timezone.utc).date().isoformat()
        t = self.ok("bookings:availability.read", tail=f"/{s['id']}?day={day}")["times"]; self.assertEqual([datetime.datetime.fromtimestamp(x, datetime.timezone.utc).hour + 2 for x in (t[0], t[-1])], [8, 11]); self.assertEqual(self.ask("bookings:availability.read", tail=f"/{s['id']}?day=soon")[0], 422)
    def test_another_business_sees_nothing(self):
        self.d.allow("m2", self.app, self.scopes, "m2", now=T)
        for s in ("rewards:points.read", "essentials:purchases.read", "bet:shops.read", "bet:bets.read", "bet:payouts.read", "bet:referrals.read", "bet:settlements.read", "recovery:retries.read", "property:repairs.read", "bookings:availability.read"): self.assertEqual(self.ok(s, m="m2")["records"], [], s)


if __name__ == "__main__":
    unittest.main()
