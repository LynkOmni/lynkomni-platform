"""LynkHub: an app is joined only after exactly what runs was looked at and the business said yes to each permission; everything stops when
it leaves, and the app has to say the data is gone. Every figure is worked by hand beside it."""
import json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import api_fields as AF, developers as D, hub as U
from services.platform import Platform

T, DAY = 1_800_000_000, 86400
SALES, INV, CAT = "pos:sales.read", "invoicing:invoices.write", "pos:catalog.read"
YES = {q: True for q in U.H["people"]["questions"]}


class Base(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.h = self.d.hub; self.p.account.ways.step_up_valid = lambda token, action, now=None, person=None: token == "fresh"
        self.p.billing.set_plan("dev", "lynkdev", "business"); self.h.staff = lambda x: x.startswith("staff"); self.h.runs = lambda b, x: x == f"owner-{b}" or x == "boss"
        for s in (SALES, CAT, INV): self.d.route(s, lambda b, m, path, body: {"id": "r1"})
        self.app, self.page = self.make("Till Reports", [SALES]); self.known("dev")
    def known(self, who): self.p.account.partner_identity_answer(self.p.account.request_identity_check(who, "app_owner", T)["lover"], True, "sandbox", T)
    def make(self, name, scopes, who="dev", good=20):
        """An app that did well in practice, with its page written."""
        app = self.d.create_app(who, name, scopes, now=T); place = self.d.places.make(app, who, "P", "shop", now=T); key = self.d.new_key(app, who, "test", now=T, place=place)["key"]
        self.d.new_key(app, who, "live", token="fresh", now=T); hook = self.d.add_endpoint(app, who, "live", f"https://{app}.example.com/lynk", ["SaleRecorded"] if SALES in scopes else ["ProductCreated"], T)["hook"]
        for i in range(good):
            s = scopes[i % len(scopes)]; w = D.is_write(s); self.d.call(key, s, "", "POST" if w else "GET", "/v1/" + s.replace(":", "/").rsplit(".", 1)[0], (AF.F["samples"].get(s) or {"total_minor": i + 1}) if w else None, f"k{i}" if w else None, now=T + i)
        page = {"name": name, "short": "Shows each day's sales in one picture.", "long": "It reads the sales of the day and draws them, so the owner sees at once which hours are busy and which are quiet.", "notes": "The first version.", "kind": "app", "group": "sell", "seen_by": "everyone",
                "privacy": "https://example.com/privacy", "help": "https://example.com/help", "permissions": {s: {"why": "It cannot draw the day without this.", "needed": i == 0} for i, s in enumerate(scopes)}, "price": None, "leave_hook": hook}
        self.h.write(app, who, page, T); leave, told = self.h.test_leave(app, who, T); self.assertTrue(told); self.h.deleted(key, leave, T); return app, page
    def list_(self, app=None, who="dev", t=T): app = app or self.app; self.h.send(app, who, t); r = None; [r := self.h.look(app, f"staff{i}", YES, now=t) for i in range(U.people_needed(self.d._app(app)["scopes"]))]; self.assertEqual(r, "listed"); return app
    def live_key(self, app, who="dev", t=T): return self.d.new_key(app, who, "live", token="fresh", now=t)["key"]


class Listing(Base):
    def test_the_page_says_every_problem_at_once(self):
        bad = self.h.write(self.app, "dev", {**self.page, "short": "Best", "long": self.page["long"] + " Guaranteed. Write to me@example.com.", "group": "x", "privacy": "http://a.b", "permissions": {SALES: {"why": "", "needed": False}, INV: {}}, "price": {"cents": 1.5, "period": "month"}, "leave_hook": "none"}, T)
        self.assertEqual(sorted(map(tuple, bad)), sorted([("short", "length"), ("long", "never_say:guaranteed"), ("long", "reach_outside"), ("group", "choose"), ("privacy", "address"), (f"permissions.{INV}", "not_asked"), (f"permissions.{SALES}", "why"), ("permissions", "none_needed"), ("price", "price"), ("leave_hook", "address")]))
        with self.assertRaises(ValueError): self.h.send(self.app, "dev", T)
    def test_practice_comes_first(self):
        app, _ = self.make("Slow", [SALES, CAT], good=1); self.assertEqual(self.h.problems(app, "dev", T + 1), [["practice", "too_few"], [f"permissions.{CAT}", "never_used"]])        # one good request, one permission never used
    def test_only_a_known_owner_sends_and_nobody_looks_at_their_own(self):
        self.p.billing.set_plan("eve", "lynkdev", "starter"); app, _ = self.make("Other", [SALES], who="eve")
        with self.assertRaisesRegex(PermissionError, "identity_first"): self.h.send(app, "eve", T)
        self.h.send(self.app, "dev", T); self.d.set_role(self.app, "dev", "staff.own", "viewer", now=T)
        for who in ("staff.own", "nobody"):
            with self.assertRaises(PermissionError): self.h.look(self.app, who, YES, now=T)
        with self.assertRaises(ValueError): self.h.look(self.app, "staff1", {"words_are_honest": True}, now=T)
    def test_an_app_that_changes_things_needs_two_people(self):
        app, _ = self.make("Biller", [SALES, INV]); self.h.send(app, "dev", T); self.assertEqual([(x["risk"], x["people"], x["due"]) for x in self.h.waiting("staff1")], [("high", 2, T + 5 * DAY)])
        self.assertEqual([self.h.look(app, "staff1", YES, now=T), self.h.look(app, "staff1", YES, now=T), self.h.look(app, "staff2", YES, now=T)], ["checking", "checking", "listed"])       # the same person twice counts once
    def test_a_no_comes_back_with_its_reason(self):
        self.h.send(self.app, "dev", T); no = {**YES, "words_are_honest": False}
        with self.assertRaises(ValueError): self.h.look(self.app, "staff1", no, now=T)
        self.assertEqual(self.h.look(self.app, "staff1", no, "It says all shops use it.", T), "returned"); self.assertEqual(self.h.figures(self.app, "dev", T)["returned"], [{"question": "words_are_honest", "note": "It says all shops use it."}]); self.assertEqual(self.h.find(), [])
        self.list_()
    def test_better_words_go_out_at_once_and_a_new_reach_is_looked_at_again(self):
        self.list_(); self.h.write(self.app, "dev", {**self.page, "short": "Each day's sales, drawn simply.", "notes": "Clearer words."}, T + 5); self.h.send(self.app, "dev", T + 5); x = self.h.find()[0]; self.assertEqual((x["short"], x["version"], x["looked_at"], [n["notes"] for n in x["notes"]]), ("Each day's sales, drawn simply.", 2, T, ["Clearer words.", "The first version."]))
        self.h.write(self.app, "dev", {**self.page, "price": {"cents": 500, "period": "month"}, "notes": "Now it has a price."}, T + 6); self.h.send(self.app, "dev", T + 6); self.assertIsNone(self.h.find()[0]["price"]); self.h.look(self.app, "staff1", YES, now=T + 7); self.assertEqual(self.h.find()[0]["price"], {"cents": 500, "period": "month"})
    def test_the_list_is_found_by_words_and_never_sold(self):
        self.list_(); b, _ = self.make("Alpha Sales", [SALES]); self.list_(b); c, _ = self.make("Stock Count", [CAT]); self.list_(c)
        self.assertEqual([x["name"] for x in self.h.find()], ["Alpha Sales", "Stock Count", "Till Reports"]); self.assertEqual([x["name"] for x in self.h.find("sales")], ["Alpha Sales", "Stock Count", "Till Reports"]); self.assertEqual(self.h.find("payroll"), []); self.assertEqual(self.h.find(group="people"), [])
    def test_an_invited_only_app_is_checked_like_any_other(self):
        self.h.write(self.app, "dev", {**self.page, "seen_by": "invited"}, T); self.h.invite(self.app, "dev", "shop")
        with self.assertRaisesRegex(PermissionError, "not_looked_at"): self.h.join("shop", self.app, "owner-shop", [SALES], now=T)
        self.list_(); self.assertEqual((self.h.find(), len(self.h.find(business="shop"))), ([], 1)); self.h.join("shop", self.app, "owner-shop", [SALES], now=T)
        with self.assertRaises(KeyError): self.h.page(self.app, "other", T)
        with self.assertRaisesRegex(PermissionError, "not_invited"): self.h.join("other", self.app, "owner-other", [SALES], now=T)


class Joining(Base):
    def setUp(self): super().setUp(); self.list_(); self.key = self.live_key(self.app); self.t = T
    def go(self, shop="shop", scope=SALES, t=T): return self.d.call(self.key, scope, shop, now=t)["status"]
    def test_no_door_around_the_check(self):
        with self.assertRaises(PermissionError): self.d.allow("shop", self.app, [SALES], "owner-shop", now=T)
        with self.assertRaises(PermissionError): self.h.join("shop", self.app, "cashier", [SALES], now=T)
        self.assertEqual(self.go(), 403); self.h.join("shop", self.app, "owner-shop", [SALES], now=T); self.assertEqual(self.go(), 200)
    def test_what_it_needs_is_among_the_yeses_and_the_rest_is_a_choice(self):
        app, _ = self.make("Two", [SALES, CAT]); self.list_(app)
        with self.assertRaisesRegex(ValueError, "needed: " + SALES): self.h.join("shop", app, "owner-shop", [CAT], now=T)
        self.h.join("shop", app, "owner-shop", [SALES], now=T); self.assertEqual(self.h.joined("shop")[0]["waiting"], [CAT])
    def test_what_changed_after_the_check_reaches_nobody_new(self):
        self.h.join("shop", self.app, "owner-shop", [SALES], now=T); self.d.ask_more(self.app, "dev", [CAT], T)
        with self.assertRaisesRegex(PermissionError, "changed"): self.h.join("two", self.app, "owner-two", [SALES], now=T)
        with self.assertRaises(PermissionError): self.d.allow("shop", self.app, [CAT], "owner-shop", now=T)
        self.assertEqual(self.go(), 200)                                         # those inside are not cut off
    def test_a_trial_reads_and_ends_by_itself(self):
        app, _ = self.make("Biller", [SALES, INV]); self.list_(app)
        with self.assertRaises(ValueError): self.h.join("shop", app, "owner-shop", [SALES, INV], now=T, trial=True)
        self.h.join("shop", app, "owner-shop", [SALES], now=T, trial=True); key = self.live_key(app); call = lambda t: self.d.call(key, SALES, "shop", now=t)["status"]; kinds = lambda: [e["payload"]["kind"] for e in self.p.c.store.of("shop", "AlertSent")]
        self.h.tick(T + 10 * DAY); self.assertEqual(kinds(), []); self.h.tick(T + 11 * DAY); self.h.tick(T + 12 * DAY); self.assertEqual(kinds(), ["hub_trial_ends"]); self.assertEqual(call(T + 14 * DAY - 1), 200)
        self.h.tick(T + 14 * DAY); self.assertEqual((call(T + 14 * DAY), kinds()[-1]), (403, "hub_trial_ended"))
        with self.assertRaises(ValueError): self.h.join("shop", app, "owner-shop", [SALES], now=T + 15 * DAY, trial=True)
        self.h.join("shop", app, "owner-shop", [SALES, INV], now=T + 15 * DAY); self.assertEqual(call(T + 15 * DAY), 200)
    def test_a_group_joins_with_one_yes_or_not_at_all(self):
        with self.assertRaises(PermissionError): self.h.join_many(["a", "b"], self.app, "owner-a", [SALES], now=T)
        self.assertFalse(self.h.in_(self.app, "a")); self.h.join_many([f"b{i}" for i in range(40)], self.app, "boss", [SALES], now=T); self.assertEqual(self.h.figures(self.app, "dev", T)["joined"], 40)
    def test_a_price_is_agreed_as_shown_and_nothing_is_charged(self):
        p = {"cents": 900, "period": "month"}; self.h.write(self.app, "dev", {**self.page, "price": p}, T); self.h.send(self.app, "dev", T); self.h.look(self.app, "staff1", YES, now=T)
        with self.assertRaises(ValueError): self.h.join("shop", self.app, "owner-shop", [SALES], now=T)
        self.assertEqual(self.h.join("shop", self.app, "owner-shop", [SALES], p, T), {"trial_ends": None, "price": p, "charged": False})
        low = {"cents": 600, "period": "month"}; o = self.h.offer(self.app, "dev", "two", low, 30, T)
        with self.assertRaises(PermissionError): self.h.answer_offer(o, "owner-shop", True, T)
        with self.assertRaises(ValueError): self.h.answer_offer(o, "owner-two", True, T + 30 * DAY)
        self.h.answer_offer(o, "owner-two", True, T); self.assertEqual(self.h.join("two", self.app, "owner-two", [SALES], low, T)["price"], low)

    def test_leaving_stops_everything_and_asks_for_proof(self):
        self.h.join("shop", self.app, "owner-shop", [SALES], now=T); url = self.d._hook(self.page["leave_hook"])["url"]; self.d.web.got.clear(); self.d.web.answers[url] = 500; self.h.leave("shop", self.app, "owner-shop", T); self.assertEqual(self.go(), 403)
        self.d.web.answers[url] = 200; self.h.tick(T + 60); said = [json.loads(b) for _, _, b in self.d.web.got]; self.assertEqual([x["type"] for x in said], ["BusinessLeft"] * 2); self.assertEqual(said[0], said[1]); self.assertEqual(said[0]["delete_by"], "2027-02-14")       # 15 January + 30 days
        self.assertEqual(self.h.left("shop")[0]["state"], "waiting")
        with self.assertRaises(D.ApiError): self.h.deleted("lk_live_" + "x" * 43, said[0]["id"], T + 60)
        self.h.deleted(self.key, said[0]["id"], T + DAY); self.assertEqual((self.h.left("shop")[0]["state"], self.h.left("shop")[0]["deleted"]), ("deleted", T + DAY))
    def test_an_app_that_never_answers_is_closed_to_new_ones_and_opens_when_it_does(self):
        self.h.join("shop", self.app, "owner-shop", [SALES], now=T); leave = self.h.leave("shop", self.app, "owner-shop", T); told = lambda: [e["payload"]["kind"] for e in self.p.c.store.of("dev", "AlertSent")].count("hub_delete_due")
        for d in range(1, 31): self.h.tick(T + d * DAY)
        self.assertEqual((told(), self.h._row(self.app)["state"], self.h.left("shop")[0]["state"], self.h.find()), (3, "paused", "late", []))        # on days 7, 21 and 28
        self.h.deleted(self.key, leave, T + 31 * DAY); self.assertEqual(self.h._row(self.app)["state"], "listed")
    def test_a_check_is_good_for_a_year(self):
        self.h.tick(T + 364 * DAY); self.assertEqual(self.h._row(self.app)["state"], "listed"); self.h.tick(T + 394 * DAY); self.assertEqual(self.h._row(self.app)["state"], "listed"); self.h.tick(T + 395 * DAY); self.assertEqual((self.h._row(self.app)["state"], self.h._row(self.app)["why"]), ("paused", "check_too_old"))    # 365 + 30


class Trust(Base):
    def setUp(self): super().setUp(); self.list_(); self.key = self.live_key(self.app)
    def use(self, shop, n=1, t=T): self.h.join(shop, self.app, f"owner-{shop}", [SALES], now=T); [self.d.call(self.key, SALES, shop, now=t + i // 400) for i in range(n)]
    def test_a_review_comes_from_real_use_only(self):
        self.use("shop"); late = T + 7 * DAY
        for who, shop, t in (("owner-shop", "shop", late - 1), ("owner-two", "two", late), ("cashier", "shop", late), ("dev", "shop", late)):
            with self.assertRaises((ValueError, PermissionError)): self.h.review(shop, self.app, who, 5, "", t)
        with self.assertRaises(ValueError): self.h.review("shop", self.app, "owner-shop", 5, "Call me on +250 780 000 000", late)
        self.h.review("shop", self.app, "owner-shop", 1, "Slow.", late); self.h.review("shop", self.app, "owner-shop", 4, "Better now.", late + 5); self.assertEqual([(x["stars"], x["words"]) for x in self.h.reviews(self.app)], [(4, "Better now.")])
        self.h.answer_review(self.app, "dev", "shop", "Thank you."); self.assertEqual(self.h.reviews(self.app)[0]["answer"], "Thank you."); self.assertNotIn("Better", str(self.p.c.store.db.execute("select * from events").fetchall()))
        self.h.runs = lambda b, x: True
        with self.assertRaises(PermissionError): self.h.review("shop", self.app, "owner-shop", 5, "", late)          # a shop run by the app's own people
    def test_stars_show_from_five_and_quality_is_worked_out(self):
        for i, n in enumerate((5, 4, 4, 5, 3)):
            self.use(f"s{i}", 200, T + 20 * DAY + i); self.h.review(f"s{i}", self.app, f"owner-s{i}", n, "", T + 21 * DAY); self.assertEqual(self.h.find(now=T + 21 * DAY)[0]["stars"]["tenths"], None if i < 4 else 42)      # 21 / 5 = 4.2
        self.assertEqual(self.h.missing(self.app, T + 21 * DAY), []); self.assertTrue(self.h.find(now=T + 21 * DAY)[0]["quality"])       # 1,000 calls, none failed, 4.2 stars from 5
        for _ in range(11): self.d.call(self.key, CAT, "s0", now=T + 21 * DAY)
        self.assertEqual(self.h.missing(self.app, T + 21 * DAY), ["bad"])                                                                 # 11 of 1,011 is above 1 %
        self.h.hide_review(self.app, "s0", "staff1", "hate"); self.assertEqual(U.stars([4, 4, 5, 3]), {"reviews": 4, "tenths": None}); self.assertEqual(self.h.find(now=T + 21 * DAY)[0]["stars"]["reviews"], 4)
    def test_closing_takes_one_removing_two_and_an_appeal_a_third(self):
        self.use("shop"); self.h.report("shop", self.app, "owner-shop", "too_much_data", now=T); self.h.close(self.app, "staff1", "misleads", "Says what it does not do.", T); self.assertEqual(self.d.call(self.key, SALES, "shop", now=T + 9)["status"], 200)
        with self.assertRaisesRegex(PermissionError, "closed"): self.h.join("two", self.app, "owner-two", [SALES], now=T)
        self.assertEqual(self.h.remove(self.app, "staff1", "unsafe", "Sends data on.", T), "waits_for_another")
        with self.assertRaises(PermissionError): self.h.remove(self.app, "staff1", "unsafe", "Sends data on.", T)
        self.assertEqual(self.h.remove(self.app, "staff2", "unsafe", "I saw it too.", T), "removed"); self.assertEqual(self.d.call(self.key, SALES, "shop", now=T + 10)["status"], 403); self.assertEqual(self.h.left("shop")[0]["state"], "waiting")
        with self.assertRaises(ValueError): self.h.appeal(self.app, "dev", "It was a mistake.", T + 31 * DAY)
        self.h.appeal(self.app, "dev", "It was a mistake.", T + DAY)
        for who in ("staff1", "staff2", "dev"):
            with self.assertRaises(PermissionError): self.h.decide_appeal(self.app, who, True, "", T + DAY)
        self.h.decide_appeal(self.app, "staff3", True, "The logs show it did not.", T + DAY); self.assertEqual(self.h._row(self.app)["state"], "listed"); self.assertFalse(self.h.in_(self.app, "shop"))
    def test_looks_below_five_stay_hidden(self):
        for i in range(4): self.h.page(self.app, now=T)
        self.assertIsNone(self.h.figures(self.app, "dev", T)["looks"]); self.h.page(self.app, now=T); self.assertEqual(self.h.figures(self.app, "dev", T)["looks"], 5)



class Money(Base):
    def setUp(self):
        super().setUp(); self.m = self.h.money; self.m.open = lambda c: c == "AA"; self.m.country = lambda b: "ZZ" if b == "far" else "AA"
        self.price = {"cents": 3100, "period": "month"}; self.h.write(self.app, "dev", {**self.page, "price": self.price}, T); self.list_()
    def join(self, b, t=T): self.h.join(b, self.app, f"owner-{b}", [SALES], self.price, t); self.h.tick(t); return self.m.seller.asked[-1][1] if self.m.seller.asked else None
    def test_paid_only_when_the_partner_says_so_and_once(self):
        ref = self.join("shop"); self.assertEqual(self.m.of("shop")[0]["state"], "sent"); self.assertEqual([self.m.answer(ref, True, 0, T + 1) for _ in range(2)], ["paid", "paid"]); [self.h.tick(T + i * DAY) for i in range(20)]
        self.assertEqual((len(self.m.of("shop")), self.m.earned(self.app, "dev", T, T + DAY)), (1, {"bills": 1, "took": 3100, "back": 0, "share": None, "yours": None}))
        self.assertEqual(self.m.answer("ab_x:1", True), None); self.assertEqual(self.m.answer(ref.split(":")[0] + ":9", False), "paid")
    def test_months_keep_their_first_day(self):
        from datetime import datetime, timezone
        d = lambda *a: datetime(*a, tzinfo=timezone.utc).timestamp(); a = d(2027, 1, 31); self.assertEqual([U.period_end(a, "month", n) for n in (1, 2, 3)], [d(2027, 2, 28), d(2027, 3, 31), d(2027, 4, 30)]); self.assertEqual(U.period_end(d(2028, 2, 29), "year"), d(2029, 2, 28))
    def test_nothing_is_charged_without_a_partner_or_in_a_trial(self):
        self.h.join("far", self.app, "owner-far", [SALES], self.price, T); self.h.join("two", self.app, "owner-two", [SALES], now=T, trial=True); self.h.tick(T + DAY); self.assertEqual((self.m.seller.asked, self.m.of("far"), self.m.of("two")), ([], [], []))
        import providers; self.assertFalse(providers.ready("app_charges", "AA")[0])
    def test_days_not_used_come_back(self):
        ref = self.join("shop"); self.m.answer(ref, True, 0, T); b = self.m.of("shop")[0]; days = round((b["ends"] - b["starts"]) / DAY); self.h.leave("shop", self.app, "owner-shop", T + 10 * DAY); self.assertEqual(self.m.of("shop")[0]["back"], 3100 * (days - 10) // days); self.assertEqual(self.m.seller.asked[-1][0], "refund")
        self.assertEqual([U.back(3100, 0, 31 * DAY, t * DAY) for t in (0, 10, 10.5, 31, 40)], [3100, 2100, 2000, 0, 0])      # 31 days at 100 a day; half a day counts as begun
    def test_a_payment_that_fails_is_tried_and_then_ends(self):
        self.join("shop"); seen = []
        for day in (0, 3, 7, 14):
            self.h.tick(T + day * DAY); ref = self.m.seller.asked[-1][1]; seen.append(self.m.answer(ref, False, 0, T + day * DAY))
        self.assertEqual((seen, self.h.in_(self.app, "shop"), len(self.m.seller.asked)), (["again"] * 3 + ["unpaid"], False, 4))
    def test_paid_after_leaving_goes_back_whole(self):
        ref = self.join("shop"); self.h.leave("shop", self.app, "owner-shop", T); self.m.answer(ref, True, 0, T + 60); self.assertEqual(self.m.of("shop")[0]["back"], 3100)


if __name__ == "__main__": unittest.main()
