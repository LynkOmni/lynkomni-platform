"""Johnny's 30 tasks for LynkLayout's money and rules (LL piece 12; blueprint 64.12.12). LynkBooking alone, with the practice partner. Every business, person and price is invented,
and every expected figure is worked out by hand beside it, never by the code under test. Amounts are US cents unless something else is said."""
import json
import os
import random
import sys
import unittest
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_money as LM  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402
from tools.layouts_vectors import BOOKS  # noqa: E402

DAY = 86400
T = int(datetime(2026, 12, 10, tzinfo=timezone.utc).timestamp())
D = T // DAY
JAN, FEB = (int(datetime(2027, m, 1, 6, tzinfo=timezone.utc).timestamp()) for m in (1, 2))
NEED = {"people": 200, "w": 2400, "h": 1800}
HALL = {"most": 260, "w": 3000, "h": 2600, "price": 100000, "free_days": 30, "keep_bp": 3000}
NO = {"most_parts": None, "most_days": None, "notice": None, "withdraw_days": None, "partner": None}
BOOK = {"kind": "wedding", "name": "Garden Rings", "answers": {}, "parts": [{"id": "p1", "kind": "table", "x": 0, "y": 0, "name": "1", "chairs": 9, "shape": "round"}], "sections": [], "guests": [], "at_table": {}}
REAL = {**BOOKS[0], "guests": [], "at_table": {}}                                        # a whole layout, as the page saves it


def way(f="C", p="D", keep=None, **k): return {"fails": {"way": f, "keep_days": keep}, "parts": {**NO, "way": p, **k}, "source": "sample", "on": "2026-12-26"}


class Johnny(unittest.TestCase):
    maxDiff = 4000

    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); p = self.p = Platform(); self.O, self.M, self.B, self.S, self.W, self.K, self.A, self.L = p.layout_orders, p.layout_money, p.seller_bill, p.layout_sellers, p.layout_ways, p.layout_books, p.layout_ads, p.saved_layouts
        self.told = []; note = p.notifier.notify; p.notifier.notify = lambda kind, to, *a, **k: self.told.append((kind, to)) or note(kind, to, *a, **k); self.land = {}; was = p.c.profile; p.c.profile = lambda m: {**was(m), **self.land.get(m, {})}; self.price = {}
        for e in ("E1g", "E3s", "E3r", "E14"): self.O.door(e, lambda what, part, o: {"amount": self.price[part["seller"]], "free_days": 2, "keep_bp": 0} if what == "price" else True)
        self.p.deliverers.may_deliver = lambda who, now=None: who.startswith("van"); self.S.adult = lambda m, now=None: True

    def biz(self, *l):
        for m in l: self.p.shared.set_role(m, "own", "owner", "x")
        return l[0]

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def open(self, code, x): self.W.propose(code, x, "s1", T); self.W.approve(code, "s2", T)
    def hall(self, m="hall", i="a", **k): self.biz(m); return self.O.hall(m, "own", i, {**HALL, **k})
    def chairs(self, m, have, price, **k): self.biz(m); return self.p.supply.put(m, "own", {"id": "chair", "item": "chair", "name": "Chair", "have": have, "price": price, **k}, T)["id"]
    def order(self, ref): return self.O._get(ref)["order"]
    def part(self, ref, i): return next(p for p in self.order(ref)["parts"] if p["id"] == i)

    def agreed(self, ref, parts, day=D + 60, now=T, who="ama", **k):
        """Made, sent, and every seller says yes to exactly the share that it was shown."""
        self.O.make(ref, who, day, NEED, "Lakeside", parts, now=now, **k); return self.yes(ref, who, now)

    def yes(self, ref, who="ama", now=T):
        self.O.send(ref, who, now); shown = {}
        for p in self.order(ref)["parts"]:
            a = next((x for x in self.O.asked(p["seller"], "own") if x["ref"] == f"{ref}|{p['id']}"), None)
            if a: shown[p["id"]] = a["terms"]["share"]
            if p["state"] == "asked": self.O.reply(p["seller"], "own", a["ref"], a["terms"]["share"], now=now)
        return shown

    def bought(self, ref, parts, day=D + 60, now=T, who="ama", **k):
        shown = self.agreed(ref, parts, day, now, who, **k); n = sum(p["amount"] for p in self.order(ref)["parts"] if p["state"] == "agreed"); due = self.O.pay(ref, who, n, now); self.O.paid(ref, f"pay-{ref}", due, now) if due else None; return shown

    def sale(self, ref, m, e, n, how="online", at=T, cur="USD", done=True, **k):
        o = self.M.offer(ref, m, e, n, cur, how, now=at, **k); self.M.yes(ref, m, "own", o["share"], at); self.M.cash(ref, m, "own", at) if how == "cash" else self.M.paid(ref, f"p-{ref}", n, at); self.M.done(ref, at) if done else None; return o["share"]

    def usd(self): return self.M.count()["USD"]

    def company(self):
        self.land["company"] = {"country": "US", "currency": "USD"}; self.p.billing.set_plan("company", "lynkinv", "max"); self.p.billing.set_plan("company", "lynkacc", "max"); self.K.company = "company"; self.j = []; post = self.p.books._post_journal
        self.p.books._post_journal = lambda m, k, l, by, *a, **kw: (self.j.append([list(x) for x in l]), post(m, k, l, by, *a, **kw))[1]

    def on(self, account): return sum(d - c for l in self.j for a, d, c in l if str(a) == account)

    # ---------------------------------------------------------------- the sale
    def test_LAY_01_a_wedding_of_thirteen_sellers_with_cash_and_online_to_the_cent(self):
        ch, lin = self.chairs("chairs", 900, 333), self.chairs("linen", 100, 1249); h = self.hall(price=1234567, most=900)
        self.biz("cake", "food", "music", "rooms", "rides", "van", "plan", "crew", "design"); self.price.update({"cake": 15049, "food": 3199950, "music": 87505, "rooms": 501237, "rides": 10017, "van": 8005})
        pl, cr, te = self.S.planner("plan", "own", "p", 150025), self.S.crew("crew", "own", "c", {"waiter": 1510, "security": 2205}, {"waiter": 30, "security": 9}), self.S.template("design", "own", "t", BOOK, 1995)
        s = self.bought("w", {"hall": {"earning": "E2", "seller": "hall", "hall": h}, "chairs": {"earning": "E1h", "seller": "chairs", "things": {ch: 900}, "pay": "cash"}, "linen": {"earning": "E1h", "seller": "linen", "things": {lin: 90}}, "cake": {"earning": "E1g", "seller": "cake"},
                              "food": {"earning": "E1g", "seller": "food"}, "music": {"earning": "E1g", "seller": "music"}, "rooms": {"earning": "E3s", "seller": "rooms"}, "rides": {"earning": "E3r", "seller": "rides"}, "van": {"earning": "E14", "seller": "van", "of": "linen"},
                              "plan": {"earning": "E7", "seller": "plan", "list": pl}, "crew": {"earning": "E15", "seller": "crew", "list": cr, "people": {"waiter": 23, "security": 5}, "quarters": 27}, "look": {"earning": "E6", "seller": "design", "list": te, "start_now": True}})
        # hall 1,234,567 x 6% = 74,074.02; chairs 900 x 333 = 299,700 x 6% = 17,982; linen 90 x 1,249 = 112,410 x 6% = 6,744.6; cake 15,049 x 8% = 1,203.92; food 3,199,950 x 8% = 255,996
        # music 87,505 x 8% = 7,000.4; rooms 501,237 x 8% = 40,098.96; rides 10,017 x 3% = 300.51; van 8,005 x 10% = 800.5; planner 150,025 x 8% = 12,002
        # workers (23 x 1,510 + 5 x 2,205) = 45,755 an hour x 6.75 hours = 308,846.25 -> 308,846 x 8% = 24,707.68; template 1,995 x 8% = 159.6
        want = {"hall": 74074, "chairs": 17982, "linen": 6745, "cake": 1204, "food": 255996, "music": 7000, "rooms": 40099, "rides": 301, "van": 801, "plan": 12002, "crew": 24708, "look": 160}
        self.assertEqual(s, want); self.assertEqual(self.part("w", "crew")["amount"], 308846); self.assertEqual(self.O._get("w")["order"]["answers"], {"pay-w": 1234567 + 112410 + 15049 + 3199950 + 87505 + 501237 + 10017 + 8005 + 150025 + 308846 + 1995})
        self.assertEqual(self.usd()["expected"], sum(want.values()) - 17982); self.O.done("w", "chairs", T + 60 * DAY); self.assertEqual(self.usd()["channels"]["2"], 0); self.M.cash("w|chairs", "chairs", "own", T + 60 * DAY)                   # in cash both are needed
        for i in want: self.O.done("w", i, T + 60 * DAY) if self.part("w", i)["state"] == "booked" else None
        c = self.usd(); self.assertEqual((c["income"], c["expected"], c["channels"]["1"], c["channels"]["2"]), (441072, 0, 423090, 17982)); self.assertEqual({k: v for k, v in c["lines"].items() if v}, {"booking": 74074 + 17982 + 6745 + 40099 + 301, "storefront": 1204 + 255996 + 7000 + 12002 + 24708 + 160, "delivery": 801})

    def test_LAY_02_half_a_cent_is_rounded_once_and_always_the_same_way(self):
        self.biz("hall", "cake"); n = 0
        for i, (a, want) in enumerate(((25, 2), (8, 0), (9, 1), (75, 5), (108, 6), (109, 7), (1, 0))): n += want; self.assertEqual(self.sale(f"h{i}", "hall", "E2", a), want, a)      # 6%: 1.5, 0.48, 0.54, 4.5, 6.48, 6.54, 0.06
        for i, (a, want) in enumerate(((6, 0), (7, 1), (31, 2), (131, 10), (6250, 500), (6257, 501))): n += want; self.assertEqual(self.sale(f"c{i}", "cake", "E1g", a), want, a)              # 8%: 0.48, 0.56, 2.48, 10.48, 500, 500.56
        self.assertEqual(self.usd()["income"], n); self.assertEqual(n, 2 + 0 + 1 + 5 + 6 + 7 + 0 + 0 + 1 + 2 + 10 + 500 + 501)

    def test_LAY_03_the_four_storefront_plans_the_fifty_dollar_top_and_a_plan_that_changes_after_the_yes(self):
        self.biz("cake"); tier = {"now": "free"}; self.p.billing.storefront_tier = lambda m: tier["now"]
        for t, a, want in (("free", 99999, 8000), ("plus", 99999, 5000), ("pro", 99999, 3000), ("max", 99999, 1500), ("max", 333333, 5000), ("max", 333299, 4999), ("max", 333401, 5000), ("max", 100000000, 5000), ("pro", 100000000, 3000000)): tier["now"] = t; self.assertEqual(self.M.offer(f"{t}{a}", "cake", "E1g", a, "USD", now=T)["share"], want, (t, a))
        tier["now"] = "max"; o = self.M.offer("k", "cake", "E1g", 10000, "USD", now=T); self.assertEqual(o["share"], 150); tier["now"] = "free"; self.M.yes("k", "cake", "own", 150, T); self.M.paid("k", "p", 10000, T); self.assertEqual(self.usd()["expected"], 150)     # what it agreed to stays
        self.refused("changed", self.M.yes, "max99999", "cake", "own", 1499, T)

    def test_LAY_04_forty_hosts_ask_for_the_last_hundred_chairs(self):
        c = self.chairs("chairs", 260, 300, gap=1); self.p.supply.hold("old", c, 160, D + 60, D + 61, T); self.p.supply.confirm("old", T); got = 0
        for i in range(40):                                                             # each wants 30 on the second day: 260 - 160 = 100 are left, so three of them get theirs
            try: self.bought(f"o{i}", {"c": {"earning": "E1h", "seller": "chairs", "things": {c: 30}}}, D + 61, who=f"h{i}"); got += 1
            except Refused as e: self.assertEqual(e.why, "cannot")
        self.assertEqual((got, self.p.supply.free(c, D + 61, D + 61, T)), (3, 10)); self.assertEqual(self.p.supply.free(c, D + 62, D + 62, T), 10); self.assertEqual(self.p.supply.free(c, D + 63, D + 63, T), 260); self.assertEqual(self.usd()["expected"], 3 * 540)          # a day between for cleaning; 30 x 300 x 6% = 540

    def test_LAY_05_a_seller_fails_two_days_before_and_the_dearer_one_waits_for_the_hosts_yes(self):
        a, b = self.chairs("one", 200, 300), self.chairs("two", 200, 377); h = self.hall(); self.biz("van"); self.price["van"] = 8000
        self.bought("w", {"hall": {"earning": "E2", "seller": "hall", "hall": h}, "c": {"earning": "E1h", "seller": "one", "things": {a: 200}}, "v": {"earning": "E14", "seller": "van", "of": "c"}}); t = T + 58 * DAY; self.O.fail("w", "one", "own", "c", t)
        self.assertEqual(self.O.owed("w"), [["c", 60000], ["v", 8000]]); self.O.replace("w", "ama", "c", "c2", {"earning": "E1h", "seller": "two", "things": {b: 200}}, t); self.assertEqual(self.p.supply.free(b, D + 60, D + 60, t), 200); self.assertEqual(self.O.asked("two", "own"), [])
        self.yes("w", now=t); self.refused("changed", self.O.pay, "w", "ama", 60000, t); self.assertEqual(self.O.pay("w", "ama", 75400, t), 75400); self.O.paid("w", "p2", 75400, t); self.O.given_back("w", "c", "r1", 60000, t); self.O.given_back("w", "v", "r2", 8000, t)
        self.assertEqual((self.usd()["expected"], self.usd()["back"], self.part("w", "hall")["state"]), (6000 + 4524, 3600 + 800, "booked"))                                            # 75,400 x 6% = 4,524; the hall never felt it
        o = self.order("w"); self.assertEqual(sum(o["answers"].values()), 168000 - 68000 + 75400)

    def test_LAY_06_the_partners_answer_comes_twice_wrong_late_or_not_at_all(self):
        h = self.hall(); p = {"hall": {"earning": "E2", "seller": "hall", "hall": h}}; self.agreed("w", p); self.assertEqual(self.usd() if self.M.count() else {}, {}); self.O.pay("w", "ama", 100000, T); self.refused("amount", self.O.paid, "w", "a", 99999, T); self.assertEqual(self.part("w", "hall")["state"], "waiting")
        self.O.not_paid("w"); self.assertEqual(self.part("w", "hall")["state"], "agreed"); self.O.pay("w", "ama", 100000, T); self.O.paid("w", "b", 100000, T); self.O.paid("w", "b", 100000, T + 5); self.assertEqual((self.usd()["expected"], self.O.owed("w")), (6000, [])); self.refused("amount", self.O.paid, "w", "c", 100000, T)
        self.refused("cannot", self.O.make, "w2", "leo", D + 60, NEED, "", p, now=T); self.O.fail("w", "hall", "own", "hall", T); self.O.given_back("w", "hall", "r", 100000, T); self.O.given_back("w", "hall", "r", 100000, T); self.refused("amount", self.O.given_back, "w", "hall", "r2", 1, T); self.assertEqual(self.usd()["back"], 6000)

    # ---------------------------------------------------------------- each country's way
    def test_LAY_07_six_parts_the_fourth_is_missed(self):
        self.land["hall"] = {"country": "RW"}; self.open("RW", way("A", "A")); self.O.splits = lambda m: True; h = self.hall(price=1000003, free_days=50, keep_bp=5000); self.agreed("w", {"h": {"earning": "E2", "seller": "hall", "hall": h}}, D + 100)
        n = self.O.pay("w", "ama", 1000003, T, "RW", {"h": 6}); self.assertEqual(n, 250001); self.O.paid("w", "p0", n, T); a = self.W.a.get("w|h")["takes"]                # a quarter is 250,000.75; the rest, 750,002, in five
        self.assertEqual([x["amount"] for x in a], [250001, 150000, 150001, 150000, 150001, 150000]); self.assertEqual([x["day"] - D for x in a], [0, 18, 37, 55, 74, 93]); self.assertEqual(sum(x["share"] for x in a), 60000)      # 1,000,003 x 6% = 60,000.18
        for i in (1, 2): self.O.take("w", "h", i, f"p{i}", a[i]["amount"], a[i]["day"] * DAY)
        miss = a[3]["day"]; self.W.tick(miss * DAY); self.W.tick((miss + 1) * DAY); self.assertEqual([k for k, _ in self.told].count("layout_part_missed"), 1); self.assertEqual(self.part("w", "h")["state"], "booked"); self.W.tick((miss + 3) * DAY)
        # taken 550,002; the hall keeps half of the price, 500,001.5 -> 500,002, because day 58 is after the free 50 days; 50,000 goes back
        p = self.part("w", "h"); self.assertEqual((p["state"], p["taken"], p["owed"]), ("cancelled", 550002, 50000)); self.O.given_back("w", "h", "r", 50000, (miss + 4) * DAY); c = self.usd()
        self.assertEqual((c["income"], c["expected"]), (15000 + 9000 + 9000 - 3000, 0)); self.assertEqual(self.O.halls(NEED, D + 100), [h])                                          # 30,000 is 6% of the 500,002 that the hall kept

    def test_LAY_08_two_countries_the_stricter_way_and_a_rule_that_changes_in_between(self):
        self.open("RW", way("A", "A")); self.open("KE", way("B", "B", 20, most_parts=3, most_days=45, notice="You may step back within 14 days.", withdraw_days=14)); s = self.W.of("RW", "KE"); self.assertEqual((s["fails"], s["parts"]["way"], s["parts"]["most_parts"]), ({"way": "B", "keep_days": 20}, "B", 3))
        self.land["hall"] = {"country": "KE"}; self.O.splits = lambda m: True; h = self.hall(); x = {"h": {"earning": "E2", "seller": "hall", "hall": h}}; self.agreed("w", x, D + 60); self.refused("notice", self.O.pay, "w", "ama", 100000, T, "RW", {"h": 6}); n = self.O.pay("w", "ama", 100000, T, "RW", {"h": 6}, True); self.O.paid("w", "p", n, T)
        a = self.W.a.get("w|h"); self.assertEqual([(t["day"] - D, t["amount"], t["keep"] - D if t["keep"] else 0) for t in a["takes"]], [(0, 25000, 0), (22, 37500, 0), (45, 37500, 60)])           # kept only within 20 days before
        self.open("KE", way("C", "D")); self.assertEqual(self.W.of("RW", "KE")["fails"]["way"], "C"); self.assertEqual([k["i"] for k in self.W.due((D + 45) * DAY)], [1, 2]); y = self.agreed("n", x, D + 61); self.assertEqual((y, self.O.pay("n", "ama", 100000, T, "RW", {"h": 6})), ({"h": 6000}, 10000))      # the old one stays, a new one is new
        self.assertEqual(self.W.of("RW", "US")["parts"]["way"], "D"); self.refused("same_person", lambda: (self.W.propose("UG", way("A"), "s1", T), self.W.approve("UG", "s1", T)))

    def test_LAY_09_the_host_steps_back_on_the_fourteenth_day_and_another_one_day_too_late(self):
        self.land.update({"hall": {"country": "KE"}, "hall2": {"country": "KE"}}); self.open("KE", way("A", "B", most_parts=4, most_days=90, notice="You may step back within 14 days.", withdraw_days=14)); self.O.splits = lambda m: True
        for ref, m in (("w", "hall"), ("v", "hall2")): h = self.hall(m, keep_bp=10000, free_days=60); self.agreed(ref, {"h": {"earning": "E2", "seller": m, "hall": h}}); n = self.O.pay(ref, "ama", 100000, T, "KE", {"h": 4}, True); self.O.paid(ref, f"p{ref}", n, T)
        self.assertEqual(self.usd()["expected"], 3000); self.refused("none", self.O.withdraw, "w", "leo", "h", T); self.O.withdraw("w", "ama", "h", T + 14 * DAY); self.assertEqual(self.O.owed("w"), [["h", 25000]]); self.O.given_back("w", "h", "r", 25000, T + 14 * DAY); self.assertEqual(self.usd()["expected"], 1500)
        self.refused("late", self.O.withdraw, "v", "ama", "h", T + 14 * DAY + 1); self.O.cancel("v", "ama", "h", T + 15 * DAY); self.assertEqual((self.O.owed("v"), self.usd()["income"]), ([], 1500))                                                           # from then on the hall's own rule: it keeps what it had

    def test_LAY_10_the_small_deposit_and_the_rest_in_person_gives_two_channels_for_one_share(self):
        self.land["hall"] = {"country": "UG"}; h = self.hall(price=99999); self.agreed("w", {"h": {"earning": "E2", "seller": "hall", "hall": h}}); self.assertEqual(self.O.pay("w", "ama", 99999, T, "UG"), 10000); self.O.paid("w", "p", 10000, T)       # a tenth is 9,999.9
        self.assertEqual(self.usd()["expected"], 600); day = T + 60 * DAY; self.O.done("w", "h", day); self.assertEqual(self.usd()["income"], 600); self.M.cash("w|h#1", "hall", "own", day); c = self.usd(); self.assertEqual((c["channels"]["1"], c["channels"]["2"], c["income"]), (600, 5400, 6000))
        self.B.tick(day + 40 * DAY); self.assertEqual([b["due"] for b in self.B.of("hall", "own")], [5400])

    # ---------------------------------------------------------------- the monthly bill
    def test_LAY_11_five_sellers_a_month_of_cash_and_what_is_too_small_waits(self):
        self.biz(*"abcde")
        for m, l in (("a", [8300]), ("b", [8325]), ("c", [4000, 4000, 400]), ("d", [100000, 33333]), ("e", [5000])):
            for i, n in enumerate(l): self.sale(f"{m}{i}", m, "E1h", n, "cash", T + i * DAY)
        # 6%: a 498; b 499.5 -> 500; c 240 + 240 + 24 = 504; d 6,000 + 1,999.98 -> 2,000; e 300
        self.B.tick(JAN); self.assertEqual({m: [b["due"] for b in self.B.of(m, "own")] for m in "abcde"}, {"a": [], "b": [500], "c": [504], "d": [8000], "e": []}); self.sale("a9", "a", "E1h", 100, "cash", JAN + DAY); self.sale("e9", "e", "E1h", 100000, "cash", JAN + DAY); self.M.given_back("e9", "r", 50000, JAN + 2 * DAY); self.M.given_back("d0", "r", 25000, JAN + 2 * DAY)
        self.B.tick(FEB); self.assertEqual({m: [b["due"] for b in self.B.of(m, "own")] for m in "abcde"}, {"a": [504], "b": [500], "c": [504], "d": [8000], "e": [300 + 6000 - 3000]}); self.assertEqual(self.usd()["income"], 498 + 500 + 504 + 8000 + 300 + 6 + 6000 - 3000 - 1500)     # d's 1,500 comes off its next bill

    def test_LAY_12_a_bill_in_dispute_and_the_thirtieth_day(self):
        c = self.chairs("chairs", 500, 100); [self.sale(f"s{i}", "chairs", "E1h", n, "cash") for i, n in enumerate((50000, 30000, 20000))]; self.B.tick(JAN); i = self.B.of("chairs", "own")[0]["id"]; self.B.dispute(i, "chairs", "own", "s1", "The host never came"); self.assertEqual(self.B.of("chairs", "own")[0]["due"], 4200)
        x = {"c": {"earning": "E1h", "seller": "chairs", "things": {c: 10}}}; self.bought("before", x, JAN // DAY + 40, JAN + 29 * DAY); self.refused("not_verified", self.agreed, "after", x, JAN // DAY + 41, JAN + 31 * DAY); self.assertEqual(self.part("before", "c")["state"], "booked"); self.refused("amount", self.B.paid, i, "b", 6000, JAN)
        self.B.paid(i, "b1", 4200, JAN + 32 * DAY); self.agreed("again", x, JAN // DAY + 41, JAN + 32 * DAY); self.B.settle(i, "s1", False, JAN + 33 * DAY); self.assertEqual(self.B.of("chairs", "own")[0]["due"], 0); self.assertFalse(self.B.stopped("chairs", JAN + 300 * DAY))

    # ---------------------------------------------------------------- the books
    def test_LAY_13_a_year_of_two_thousand_sales_in_three_currencies_counted_a_second_way(self):
        r = random.Random(27); self.biz("m"); rate = {"E2": 6, "E1h": 6, "E3s": 8, "E3r": 3, "E1g": 8, "E14": 10}; lines = {"E1g": "storefront", "E14": "delivery"}; days, want, back = {}, {}, {}
        for i in range(2000):
            e, cur, n = r.choice(sorted(rate)), r.choice(["USD", "RWF", "EUR"]), r.randint(1, 250000); at = T + r.randint(0, 364) * DAY + 3600; share = (n * rate[e] * 2 + 100) // 200; self.land["m"] = {"country": "RW", "currency": cur}
            self.assertEqual(self.sale(f"o{i}", "m", e, n, r.choice(["online", "cash"]), at, cur), share); days[(cur, at // DAY)] = days.get((cur, at // DAY), 0) + share; want[(cur, lines.get(e, "booking"))] = want.get((cur, lines.get(e, "booking")), 0) + share
            if not i % 9: self.M.given_back(f"o{i}", "r", n, at + 5 * DAY); days[(cur, at // DAY + 5)] = days.get((cur, at // DAY + 5), 0) - share; want[(cur, lines.get(e, "booking"))] -= share; back[cur] = back.get(cur, 0) + share
        c = self.M.count(); self.assertEqual({(k, l): v for k, x in c.items() for l, v in x["lines"].items() if v}, {k: v for k, v in want.items() if v}); self.assertEqual({k: x["back"] for k, x in c.items()}, back); rows = self.M.rows()
        got = {(v["cur"], d): v["income"] for d in range(D, D + 372) for v in LM.view(rows, d, d + 1)}; self.assertEqual({k: v for k, v in got.items() if v}, {k: v for k, v in days.items() if v})
        first = [LM.period("month", LM.day_of(datetime(2026 + (m // 12), m % 12 + 1, 1, 12, tzinfo=timezone.utc).timestamp() // 1)) for m in range(11, 25)]; months = {k: sum(v["income"] for a, z in first for v in LM.view(rows, int(a), int(z)) if v["cur"] == k) for k in c}; self.assertEqual(months, {k: x["income"] for k, x in c.items()})

    def test_LAY_14_one_cent_too_little_from_the_partner_and_the_month_stays_open(self):
        self.company(); self.biz("hall", "cake"); self.sale("h", "hall", "E2", 100000); self.sale("c", "cake", "E1g", 15000); self.K.post(); last = LM.day_of(JAN); self.assertEqual(self.K.match(last), []); self.assertEqual(self.M.paid_out("po", [["h", 6000], ["c", 1199], ["ghost", 5]], T + DAY), [["c", "differs", 1], ["ghost", "none"]])
        self.refused("differs", self.K.close, last); self.assertEqual({(x["ref"], x["by"]) for x in self.K.match(last)}, {("c", 1), ("ghost", 0)}); self.assertEqual(self.M.paid_out("po2", [["c", 1]], T + 2 * DAY), []); self.K.settled(LM.day_of(T + DAY), "c"); self.refused("differs", self.K.close, last); self.K.settled(LM.day_of(T + DAY), "ghost")
        self.assertTrue(self.K.close(last)); self.assertEqual((self.on("4000"), self.on("1010"), self.on("1020")), (-7200, 0, 7200)); n = len(self.j); self.K.post(); self.assertEqual(len(self.j), n)

    def test_LAY_15_every_journal_balances_and_the_bill_is_no_second_income(self):
        self.company(); self.biz("hall", "chairs"); [self.sale(f"h{i}", "hall", "E2", 33333 + i) for i in range(20)]; [self.sale(f"c{i}", "chairs", "E1h", 12345 + i, "cash") for i in range(20)]
        a = sum(((33333 + i) * 6 + 50) // 100 for i in range(20)); b = sum(((12345 + i) * 6 + 50) // 100 for i in range(20)); self.K.post(); self.assertEqual((-self.on("4000"), self.on("1010"), self.on("1160")), (a + b, a, b)); self.M.given_back("h0", "r", 33333, T + 5 * DAY); self.B.tick(JAN); i = self.B.of("chairs", "own")[0]; self.B.paid(i["id"], "bank", i["due"], JAN + DAY)
        self.M.paid_out("po", [[f"h{k}", ((33333 + k) * 6 + 50) // 100] for k in range(1, 20)], JAN); self.K.post(); self.assertTrue(all(sum(x[1] - x[2] for x in l) == 0 for l in self.j)); self.assertEqual((i["due"], -self.on("4000"), self.on("1160"), self.on("1100"), self.on("1010") + self.on("1020")), (b, a + b - 2000, 0, 0, a + b - 2000)); self.assertEqual(self.K.match(LM.day_of(JAN + DAY)), [])

    def test_LAY_16_a_price_is_never_read_in_another_currency(self):
        self.land["hall"] = {"country": "RW", "currency": "RWF"}; h = self.hall(price=1450000); x = {"h": {"earning": "E2", "seller": "hall", "hall": h}}; self.refused("currency", self.O.make, "w", "ama", D + 60, NEED, "", x, now=T); s = self.agreed("v", x, cur="RWF"); self.assertEqual(s, {"h": 87000})             # 1,450,000 francs x 6%
        self.O.pay("v", "ama", 1450000, T); self.O.paid("v", "p", 1450000, T); self.assertEqual({k: v["expected"] for k, v in self.M.count().items()}, {"RWF": 87000}); self.refused("fixed", self.M.offer, "e", "hall", "E5e", 5000, "XAF", tickets=1, now=T)                      # a fixed amount nobody set is never guessed

    # ---------------------------------------------------------------- when it goes wrong between people
    def test_LAY_17_the_food_came_late_the_host_wants_forty_percent_back(self):
        self.biz("food"); self.price["food"] = 250005; self.company(); self.bought("w", {"f": {"earning": "E1g", "seller": "food"}}); day = T + 60 * DAY; self.refused("late", self.O.dispute, "w", "ama", "f", 100002, "x", T + 59 * DAY); self.O.dispute("w", "ama", "f", 100002, "Two hours late", day); self.O.done("w", "f", day) ; self.assertEqual(self.usd()["income"], 0)
        self.assertEqual(self.M.paid_out("po", [["w|f", 20000]], day), [["w|f", "held", 20000]]); self.K.settled(LM.day_of(day), "w|f"); self.refused("number", self.O.answer, "w", "food", "own", "f", 100003, day); self.O.answer("w", "food", "own", "f", 25000, day); self.refused("number", self.O.decide, "w", "f", 24999, day); self.O.decide("w", "f", 62501, day)
        self.assertEqual(self.O.owed("w"), [["f", 62501]]); self.O.given_back("w", "f", "r", 62501, day + 1); c = self.usd()                                                     # 8% of 250,005 is 20,000.4 -> 20,000; a quarter of the price goes back: 20,000 x 62,501 / 250,005 = 4,999.98 -> 5,000
        self.assertEqual((c["income"], c["back"], LM.left(self.M._sale("w|f"))), (15000, 5000, 15000)); self.refused("late", self.O.dispute, "w", "ama", "f", 5, "", day); self.assertNotIn("Two hours late", json.dumps(self.O.asked("food", "own")))

    def test_LAY_18_a_seller_asks_to_be_paid_outside_twice(self):
        c = self.chairs("chairs", 500, 100); x = lambda n: {"c": {"earning": "E1h", "seller": "chairs", "things": {c: n}}}; self.bought("a", x(100)); self.agreed("b", x(50), D + 61); self.O.outside("b", "ama", "c", T); self.assertTrue(self.O.verified("chairs", T)); self.assertEqual(self.O.outside_true("chairs", T + 9), "warned")
        self.assertIn(("layout_pay_inside", "chairs"), self.told); self.refused("none", self.O.outside_true, "chairs", T + 10); self.O.outside("a", "ama", "c", T + DAY); self.assertEqual(self.O.outside_true("chairs", T + DAY), "stopped"); self.refused("not_verified", self.O.make, "n", "leo", D + 62, NEED, "", x(1), now=T + DAY)
        self.assertEqual(self.part("a", "c")["state"], "booked"); self.O.outside_over("chairs"); self.agreed("n", x(1), D + 62, T + 2 * DAY, "leo"); self.refused("none", self.O.outside, "a", "leo", "c", T)

    def test_LAY_19_a_businesss_own_customer_costs_it_nothing_whatever_is_sold(self):
        self.biz("m"); self.price.update({"m": 9000, "van": 9000}); self.assertEqual({e: self.M.offer(e, "m", e, 90000, "USD", source=s, guests=4, tickets=4, now=T)["share"] for e, s in zip(("E2", "E1h", "E3s", "E3r", "E4", "E5e", "E5t", "E1g", "E6", "E7", "E15", "E14"), ("own_link", "qr", "front_desk", "returning") * 3)}, dict.fromkeys(("E2", "E1h", "E3s", "E3r", "E4", "E5e", "E5t", "E1g", "E6", "E7", "E15", "E14"), 0))
        c = self.chairs("m", 100, 100); self.biz("van"); s = self.agreed("w", {"c": {"earning": "E1h", "seller": "m", "things": {c: 100}}, "v": {"earning": "E14", "seller": "m", "of": "c"}, "o": {"earning": "E14", "seller": "van", "of": "c", "source": "own_link"}}); self.assertEqual(s, {"c": 600, "v": 0, "o": 900})         # its own people bring them; a page cannot say so for a stranger

    # ---------------------------------------------------------------- more sellers
    def test_LAY_20_a_market_of_four_hundred_stalls_and_everyone_at_once(self):
        self.biz("market"); k = self.S.stalls("market", "own", "m", {f"S{i}": 2500 + i for i in range(400)}, D + 10, free_days=3, keep_bp=5000); r = random.Random(3); mine, lost = {}, 0
        for i in range(300):
            n = [f"S{x}" for x in r.sample(range(400), 3)]
            try: self.bought(f"o{i}", {"a": {"earning": "E4", "seller": "market", "list": k, "places": n}}, D + 10, who=f"h{i}"); mine.update({x: i for x in n}) if not set(n) & set(mine) else self.fail("let twice")
            except Refused as e: lost += 1; self.assertEqual(e.why, "cannot"); self.assertTrue(set(n) & set(mine))
        shares = {}
        for x, i in mine.items(): shares[i] = shares.get(i, 0) + 2500 + int(x[1:])
        want = sum((v * 6 + 50) // 100 for v in shares.values()); self.assertEqual(self.usd()["expected"], want); self.assertEqual(len(self.S.free(k, T)), 400 - len(mine)); self.assertGreater(lost, 100)
        i = min(shares); self.O.cancel(f"o{i}", f"h{i}", "a", T + 8 * DAY); keep = (shares[i] + 1) // 2; self.assertEqual(self.O.owed(f"o{i}"), [["a", shares[i] - keep]]); self.S.tick(T + 12 * DAY); self.O.given_back(f"o{i}", "a", "r", shares[i] - keep, T + 12 * DAY); s = (shares[i] * 6 + 50) // 100; self.assertEqual(self.usd()["income"], want - (s * (shares[i] - keep) * 2 + shares[i]) // (2 * shares[i]))

    def test_LAY_21_a_cinema_fills_its_empty_seats_until_the_film_begins(self):
        self.biz("cine"); l = [[f"A{i}", 1200, i in (0, 1)] for i in range(20)]; k = self.S.fill("cine", "own", "x", "E5e", l, D, T + 7200, keep=5); self.assertEqual(self.S.free(k, T), {f"A{i}": 1200 for i in range(2, 15)})       # 18 without the wheelchair places, five kept at the door
        x = lambda *n: {"a": {"earning": "E5e", "seller": "cine", "list": k, "places": [f"A{i}" for i in n]}}; self.bought("o", x(2, 3, 4), D); self.assertEqual(self.usd()["expected"], 72 + 75)                              # 3,600 x 2% + 3 x 25
        for n in ((2, 5), (0,), (19,), (5, 5)): self.refused("cannot", self.O.make, "q", "leo", D, NEED, "", x(*n), now=T)
        self.assertEqual(len(self.S.free(k, T)), 10); self.refused("cannot", self.O.make, "q", "leo", D, NEED, "", x(6), now=T + 7200); self.S.tick(T + DAY - LM.ZONE); self.assertEqual(self.usd()["income"], 147)

    def test_LAY_22_a_restaurant_pays_for_who_sat_down_and_not_for_who_stayed_away(self):
        self.biz("table"); k = self.S.fill("table", "own", "t", "E5t", [[f"T{i}", 0, False] for i in range(40)], D, T + 7200); n = 0
        for i, g in enumerate((2, 4, 6, 3, 5)): self.bought(f"r{i}", {"a": {"earning": "E5t", "seller": "table", "list": k, "places": [f"T{n + j}" for j in range(g)]}}, D, who=f"g{i}"); n += g
        [self.S.seated("table", "own", f"r{i}", "a", T + 3600) for i in (0, 2, 3)]; self.assertEqual(self.usd()["income"], (2 + 6 + 3) * 25); self.S.tick(T + 9 * DAY); self.assertEqual(self.usd()["income"], 275); self.B.tick(JAN); self.assertEqual(self.B.of("table", "own"), [])                 # $2.75 waits for the next month

    def test_LAY_23_a_designer_sells_one_template_three_hundred_times(self):
        self.biz("design", "thief"); b = {**BOOK, "guests": [{"id": "g", "name": "Ama Osei"}]}; k = self.S.template("design", "own", "t", b, 1249); self.S.ready = lambda: [BOOK]; self.refused("ready_one", self.S.template, "thief", "own", "t", {**BOOK, "name": "Mine", "parts": [{**BOOK["parts"][0], "x": 77, "name": "9"}]}, 1249); x = {"a": {"earning": "E6", "seller": "design", "list": k, "start_now": True}}
        for i in range(300): self.bought(f"o{i}", x, D, who=f"b{i}")
        self.assertEqual((self.usd()["income"], self.usd()["expected"]), (0, 30000)); got = self.S.open_template("o0", "b0", "a", T); got["parts"][0]["chairs"] = 1; self.assertEqual(self.S.open_template("o1", "b1", "a", T)["parts"][0]["chairs"], 9); self.assertEqual(got["guests"], []); self.refused("none", self.S.open_template, "o2", "b1", "a", T)       # 1,249 x 8% = 99.92 -> 100
        self.S.open_template("o0", "b0", "a", T); self.assertEqual(self.usd()["income"], 200); self.S.off("design", "own", "t"); self.refused("cannot", self.O.make, "z", "b", D, NEED, "", x, now=T); self.assertTrue(self.S.open_template("o2", "b2", "a", T)["parts"])

    def test_LAY_24_a_crew_over_three_days_and_a_check_that_ran_out(self):
        self.biz("crew"); k = self.S.crew("crew", "own", "c", {"waiter": 1333}, {"waiter": 10}); x = lambda n, q=33: {"a": {"earning": "E15", "seller": "crew", "list": k, "people": {"waiter": n}, "quarters": q}}; self.bought("o", x(7), D + 10, last=D + 12)
        self.assertEqual((self.part("o", "a")["amount"], self.usd()["expected"]), (76981 * 3, 18475)); self.refused("cannot", self.O.make, "p", "leo", D + 8, NEED, "", x(4), last=D + 10, now=T); self.bought("p", x(4), D + 8, last=D + 9, who="leo"); self.bought("q", x(3), D + 12, who="mia")            # 7 x 1,333 x 8.25 = 76,980.75 -> 76,981 a day; 230,943 x 8% = 18,475.44
        self.S.adult = lambda m, now=None: False; self.refused("cannot", self.O.make, "r", "leo", D + 20, NEED, "", x(1), now=T); self.refused("adults", self.S.crew, "crew", "own", "c", {"waiter": 1333}, {"waiter": 10}); self.assertEqual(self.part("o", "a")["state"], "booked"); self.S.accept("o", "ama", "a", T + 13 * DAY); self.assertEqual(self.usd()["income"], 18475)

    # ---------------------------------------------------------------- ads, partners and plans
    def test_LAY_25_a_screen_campaign_in_seven_halls_to_the_last_cent(self):
        A = self.A; A.budget("s", "cola", "E10", 9999, "USD", 157); A.paid("s", "p", 9999); seen = [1001, 7777, 12345, 6, 20000, 15555, 40000]; got = [A.used("s", f"c{i}", n, f"h{i}", T) for i, n in enumerate(seen)]; [A.used("s", f"c{i}", n, f"h{i}", T) for i, n in enumerate(seen)]
        # at 157 for a thousand: 157.157, 1,220.989, 1,938.165, 0.942, 3,140, 2,442.135; the rest of the budget is 1,100
        self.assertEqual([x["pays"] for x in got], [157, 1221, 1938, 1, 3140, 2442, 1100]); self.assertEqual([x["hall"] for x in got], [63, 488, 775, 0, 1256, 977, 440]); self.assertTrue(all(x["hall"] + x["ours"] == x["pays"] for x in got)); self.assertEqual(self.usd()["income"], 9999 - 3999); self.assertFalse(A.shows("s")); self.assertEqual(sum(A.b.get("s")["owed"].values()), 3999)

    def test_LAY_26_a_brands_offer_the_children_and_the_law(self):
        A = self.A; self.biz("hall"); A.budget("o", "beer", "E8", 11001, "USD", 333); A.paid("o", "p", 11001); self.assertEqual(A.used("o", "a", 20, "bar", T), {"pays": 7326, "sellers": 6660, "ours": 666}); self.refused("amount", A.used, "o", "b", 11, "bar", T); self.assertEqual(A.used("o", "c", 10, "bar", T)["pays"], 3663); self.assertEqual(A.rest("o"), 12)       # 20 x 333 and a tenth; eleven more would cost 4,029
        A.rest("o", "back", 12); self.assertEqual((A.rest("o"), self.usd()["income"]), (0, 666 + 333)); A.host("hall", "own"); self.assertFalse(A.may("E8", "hall", "wedding", category="alcohol")); self.assertFalse(A.may("E8", "hall", "birthday", {"play": True})); self.assertFalse(A.may("E10", "hall", "ward")); self.assertFalse(A.may("E10", "hall", "concert", step="payment"))

    def test_LAY_27_a_travel_partners_statement_of_five_hundred_lines(self):
        A = self.A; [A.travelled(f"b{i}", "stays", 400 + i, "USD", now=T) for i in range(500)]; l = [[f"b{i}", 400 + i] for i in range(500) if i not in (7, 250)]; l[100][1] -= 1; l += [["b3", 403], ["zz", 9]]; bad = l[100][0]; k = int(bad[1:]); x = A.statement("stays", "s1", "USD", l, T)
        self.assertEqual((len(x["ok"]), x["missing"], x["differs"], x["unknown"], x["twice"]), (497, ["b250", "b7"], [[bad, 400 + k, 399 + k]], ["zz"], ["b3"])); whole = sum(400 + i for i in range(500)); self.assertEqual(self.usd()["income"], whole - 407 - 650 - (400 + k))
        A.statement("stays", "s2", "USD", [["b7", 407], ["b250", 650], [bad, 400 + k], ["b1", 401]], T); self.assertEqual((self.usd()["income"], self.usd()["channels"]["3"]), (whole, whole)); self.assertEqual(whole, 324750)                                                          # 500 x 400 + 499 x 500 / 2

    def test_LAY_28_a_yearly_plan_from_the_suppliers_calendar_is_earned_by_the_day(self):
        self.A.plan("y", "m", "E16", 19000, "USD", D, 365, "p", T); rows = lambda a, z: next((v["income"] for v in LM.view(self.M.rows(), a, z)), 0)
        for d, n in ((1, 52), (22, 1145), (100, 5205), (365, 19000), (400, 19000)): self.A.tick(T + d * DAY); self.assertEqual(self.usd()["income"], n)      # 52.05, 1,145.2 and 5,205.4
        c = self.usd(); self.assertEqual((c["income"], c["expected"], c["channels"]["5"]), (19000, 0, 19000)); one = [rows(D + i, D + i + 1) for i in range(365)]; self.assertEqual((sum(one), set(one)), (19000, {52, 53})); self.assertEqual(one.count(53), 19000 - 52 * 365); self.assertFalse(self.A.plan("y", "m", "E16", 19000, "USD", D, 365, "p", T))

    # ---------------------------------------------------------------- the layout itself, and what nobody may see
    def test_LAY_29_three_thousand_layouts_the_clock_and_the_names(self):
        self.biz("biz"); L = self.L; REAL_G = [{"id": "g1", "name": "Ama Osei"}]; book = {**REAL, "guests": REAL_G, "at_table": {}}
        for i in range(3000): L.save("biz", "own", book if i == 0 else REAL, T)
        h = self.hall(); self.bought("w", {"h": {"earning": "E2", "seller": "hall", "hall": h}}, layout=("biz", "L1")); [L.tick(T + d * DAY) for d in (22, 23, 29, 30, 31, 59, 60)]; left = L.shown("biz", "own", T + 60 * DAY); self.assertEqual([x["id"] for x in left], ["L1"]); self.assertEqual(L.use("biz", "own", "L1", T + 61 * DAY)["guests"], REAL_G); L.tick(T + 91 * DAY); self.assertEqual(L.use("biz", "own", "L1", T + 91 * DAY)["guests"], [])       # names go 30 days after the event, the layout stays
        end = T + 61 * DAY; self.O.done("w", "h", T + 60 * DAY); L.tick(end + 364 * DAY); self.assertEqual(L.shown("biz", "own", end + 364 * DAY)[0]["state"], "needed"); [L.tick(end + d * DAY) for d in (366, 390, 396, 397, 398, 399, 430, 440)]; self.assertEqual(L.shown("biz", "own", end + 441 * DAY), []); self.assertEqual(self.usd()["income"], 6000)            # the money's record stays
        self.assertEqual([L.cents("biz", n) for n in (400, 4000)], [400, 4000]); self.land["biz"] = {"country": "RW"}; from core.regions import country; k = country("RW").get("price_index", 1.0); self.assertEqual(L.cents("biz", 400), round(400 * k))

    def test_LAY_30_nobodys_name_goes_out_each_link_can_be_off_and_lynkassist_never_pays(self):
        from services.assist_layout import LayoutAssist
        host = "ama-osei-0788123456"; self.company(); h = self.hall(); self.biz("biz", "food"); self.price["food"] = 20000; i = self.L.save("biz", "own", {**REAL, "guests": [{"id": "g", "name": "Kofi Secret"}]}, T); parts = {"h": {"earning": "E2", "seller": "hall", "hall": h}, "f": {"earning": "E1g", "seller": "food", "pay": "cash"}}
        self.bought("w", parts, who=host, layout=("biz", i)); self.O.done("w", "f", T); self.M.cash("w|f", "food", "own", T); self.B.tick(JAN); self.K.post(); seen = json.dumps([self.O.asked("hall", "own"), self.O.asked("food", "own"), self.M.mine("hall", "own"), self.M.rows(), self.B.of("food", "own"), self.j, self.told, [dict(e) for _, e in self.K.j.items()]], default=str)
        for word in (host, "Kofi", "0788"): self.assertNotIn(word, seen)
        b = self.B.of("food", "own")[0]; A = LayoutAssist(None, self.p); x = A._bill("own", "food", b["id"], b["lines"][0]["ref"]); self.assertEqual((x["amount"], x["sale"]), (1600, 20000)); o = A._prepare("leo", "z", D + 61, NEED, "", parts, now=T); self.assertEqual((o["sent"], o["paid"], o["total"]), (False, False, 120000)); self.assertEqual({p["state"] for p in self.order("z")["parts"]}, {"chosen"})
        K = self.p.layout_links
        for link in K.shown("biz"): K.set("biz", "own", link, False)
        self.refused("off", self.O.make, "y", "leo", D + 62, NEED, "", parts, layout=("biz", i), now=T); self.L.save("biz", "own", REAL, T); self.assertEqual(len(self.L.shown("biz", "own", T)), 2); self.assertEqual(self.part("w", "h")["state"], "booked")


if __name__ == "__main__": unittest.main()
