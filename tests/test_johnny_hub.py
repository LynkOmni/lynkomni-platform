"""Johnny's 20 difficult tasks for LynkHub (catalog/requirements.v1.json HUB-01 to HUB-20; the beat the leader rule). Johnny runs apps for a
large group of companies, on both sides: he joins apps and he checks them. Every expected figure is worked by hand and written beside it."""
import json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import developers as D, hub as U
from tests.test_hub import Base, T, DAY, SALES, INV, CAT, YES

CRM = "crm:contacts.read"


class Johnny(Base):
    def setUp(self): super().setUp(); self.d.route(CRM, lambda b, m, path, body: {"id": "c1"})
    def calls(self, key, scope, shop, n=1, t=T): return [self.d.call(key, scope, shop, "POST" if D.is_write(scope) else "GET", "/v1/x", {"a": 1} if D.is_write(scope) else None, f"{shop}{t}{i}" if D.is_write(scope) else None, now=t + i // 400)["status"] for i in range(n)]

    def test_hub_01_find_the_right_app_among_two_hundred(self):
        """200 pages: 40 for invoices, 10 of them with checked quality."""
        apps = [{"name": f"App {i:03}", "short": "Sends invoices early." if i % 5 == 0 else "Counts stock.", "long": "x", "kind": "app", "group": "sell", "quality": i % 20 == 0} for i in range(200)]
        got = U.find(apps, "invoices"); self.assertEqual((len(got), [a["quality"] for a in got].index(False)), (40, 10)); self.assertEqual([a["name"] for a in got[:3]], ["App 000", "App 020", "App 040"]); self.assertEqual(U.find(list(reversed(apps)), "invoices"), got)      # 200 / 5; 200 / 20; the same order however they came
    def test_hub_02_one_yes_for_eighty_companies(self):
        self.list_(); got = self.h.join_many([f"c{i}" for i in range(80)], self.app, "boss", [SALES], now=T); self.assertEqual(len(got), 80); key = self.live_key(self.app); self.assertEqual(sum(self.calls(key, SALES, f"c{i}")[0] == 200 for i in range(80)), 80)
        with self.assertRaises(PermissionError): self.h.join_many(["d0", "d1"], self.app, "owner-d0", [SALES], now=T)
        self.assertEqual(self.h.figures(self.app, "dev", T)["joined"], 80)                                                                      # the refused pair changed nothing
    def test_hub_03_a_permission_slipped_in_after_the_check(self):
        self.list_(); key = self.live_key(self.app); self.h.join("shop", self.app, "owner-shop", [SALES], now=T); self.d.ask_more(self.app, "dev", [CRM], T); new = self.live_key(self.app)
        with self.assertRaises(PermissionError): self.d.allow("shop", self.app, [CRM], "owner-shop", now=T)
        self.assertEqual((self.calls(new, CRM, "shop"), self.calls(key, SALES, "shop")), ([403], [200])); self.assertEqual(self.h.may_join("two", self.app), "changed")
    def test_hub_04_an_automation_slipped_in_after_the_check(self):
        app, _ = self.make("Biller", [SALES, INV]); self.list_(app); kid = next(k["key_id"] for k in self.d.keys(app, "dev", T) if k["env"] == "live"); self.assertIsNone(self.h.may_join("shop", app))
        self.d.rules.make(app, "dev", kid, {"name": "Bill", "when": "SaleRecorded", "do": INV, "how": "make", "fields": {"customer": "{record}", "lines": [{"quantity_thousandths": 1000, "unit_minor": 1}]}}, T); self.assertEqual(self.h.may_join("shop", app), "changed")
        self.h.write(app, "dev", {**_, "notes": "It can now bill by itself."}, T); self.h.send(app, "dev", T); [self.h.look(app, w, YES, now=T) for w in ("staff1", "staff2")]; self.assertIsNone(self.h.may_join("shop", app)); self.assertEqual([a["name"] for a in self.h.page(app, now=T)["automations"]], ["Bill"])
    def test_hub_05_a_reviewer_who_is_also_the_developer(self):
        app, _ = self.make("Biller", [SALES, INV]); self.h.send(app, "dev", T); self.d.set_role(app, "dev", "staff.friend", "developer", now=T)
        with self.assertRaises(PermissionError): self.h.look(app, "staff.friend", YES, now=T)
        self.assertEqual([self.h.look(app, "staff1", YES, now=T) for _ in range(3)], ["checking"] * 3); self.assertEqual(self.h.find(), []); self.assertEqual(self.h.look(app, "staff2", YES, now=T), "listed")
    def test_hub_06_a_page_full_of_big_words(self):
        bad = self.h.write(self.app, "dev", {**self.page, "name": "Official Till", "short": "The best app, guaranteed.", "long": "100% secure and unhackable. " + "x" * 60, "notes": "Mail x@y.zz"}, T)
        self.assertEqual(sorted(w for _, w in bad), ["never_say:100% secure", "never_say:best app", "never_say:guaranteed", "never_say:official", "never_say:unhackable", "reach_outside"])            # five promises and one address, all at once
    def test_hub_07_a_queue_of_thirty_and_five_working_days(self):
        self.p.billing.set_plan("dev", "lynkdev", "enterprise"); apps = [self.make(f"App {i}", [SALES])[0] for i in range(30)]; [self.h.send(a, "dev", T + i * DAY) for i, a in enumerate(apps)]
        w = self.h.waiting("staff1"); self.assertEqual([x["app"] for x in w], apps); self.assertEqual(sum(x["due"] < T + 29 * DAY for x in w), 24)       # due on day i + 5: late on day 29 are i = 0 to 23
    def test_hub_08_thirty_trials_that_all_end(self):
        self.list_(); [self.h.join(f"t{i}", self.app, f"owner-t{i}", [SALES], now=T + i * DAY, trial=True) for i in range(30)]; self.h.tick(T + 20 * DAY); f = self.h.figures(self.app, "dev", T + 20 * DAY); self.assertEqual((f["trying"], f["left"]), (23, 7))      # begun on day 0 to 6: over by day 20
        self.h.tick(T + 43 * DAY); self.assertEqual(self.h.figures(self.app, "dev", T + 43 * DAY)["trying"], 0); key = self.live_key(self.app, t=T + 43 * DAY); self.assertEqual({s for i in range(30) for s in self.calls(key, SALES, f"t{i}", t=T + 43 * DAY + i)}, {403})
    def test_hub_09_leaving_while_notices_wait(self):
        self.list_(); self.h.join("shop", self.app, "owner-shop", [SALES], now=T); url = self.d._hook(self.page["leave_hook"])["url"]; self.d.web.answers[url] = 500; self.d.web.got.clear()
        for i in range(50): self.p.c.store.append("shop", "server", "SaleRecorded", {"sale_id": f"s{i}"}, id_=f"e{i}")
        self.d.follow("shop", T); self.h.leave("shop", self.app, "owner-shop", T); self.d.web.answers[url] = 200; self.d.web.got.clear()
        for m in range(1, 600): self.d.deliver(T + m * 60); self.h.tick(T + m * 60)
        self.assertEqual([json.loads(b)["type"] for _, _, b in self.d.web.got], ["BusinessLeft"])                                                # none of the 50 sales, one leave notice
    def test_hub_10_a_hundred_leave_and_nine_are_never_answered(self):
        self.list_(); key = self.live_key(self.app); [self.h.join(f"c{i}", self.app, "boss", [SALES], now=T) for i in range(100)]; out = [self.h.leave(f"c{i}", self.app, "boss", T) for i in range(100)]; [self.h.deleted(key, x, T + DAY) for x in out[9:]]
        self.assertEqual(self.h.figures(self.app, "dev", T)["to_delete"], 9); self.h.tick(T + 30 * DAY); self.assertEqual((self.h._row(self.app)["state"], sum(self.h.left(f"c{i}")[0]["state"] == "late" for i in range(100))), ("paused", 9))
        [self.h.deleted(key, x, T + 31 * DAY) for x in out[:8]]; self.assertEqual(self.h._row(self.app)["state"], "paused"); self.h.deleted(key, out[8], T + 31 * DAY); self.assertEqual(self.h._row(self.app)["state"], "listed")      # open again only when the ninth is answered
    def test_hub_11_another_app_claims_the_data_is_gone(self):
        self.list_(); other, _ = self.make("Other", [SALES]); self.h.join("shop", self.app, "owner-shop", [SALES], now=T); x = self.h.leave("shop", self.app, "owner-shop", T)
        for k in (self.live_key(other), self.d.new_key(self.app, "dev", "test", now=T)["key"], "", "lk_live_" + "z" * 43):
            with self.assertRaises(D.ApiError): self.h.deleted(k, x, T)
        self.assertEqual(self.h.left("shop")[0]["state"], "waiting")
    def test_hub_12_a_flood_of_false_reviews(self):
        self.list_(); key = self.live_key(self.app); self.h.join("real", self.app, "owner-real", [SALES], now=T); self.calls(key, SALES, "real"); late, ok = T + 8 * DAY, 0
        for i in range(200):
            self.h.join(f"f{i}", self.app, f"owner-f{i}", [SALES], now=T)
            try: self.h.review(f"f{i}", self.app, f"owner-f{i}", 5, "Great", late); ok += 1
            except ValueError: pass
        self.h.review("real", self.app, "owner-real", 2, "Slow at noon.", late); self.assertEqual((ok, self.h.find(now=late)[0]["stars"]), (0, {"reviews": 1, "tenths": None}))      # joined, but never used it
    def test_hub_13_quality_to_the_exact_line(self):
        base = {"calls": 1000, "bad": 10, "notices": 1000, "taken": 990, "stars": [4] * 5, "late_leaves": 0}; self.assertEqual(U.quality(base), [])                 # exactly 1 %, 99 % and 4.0
        for change, why in (({"calls": 999, "bad": 9}, ["calls"]), ({"bad": 11}, ["bad"]), ({"taken": 989}, ["notices"]), ({"stars": [4, 4, 4, 4, 3]}, ["stars"]), ({"stars": [5] * 4}, ["stars"]), ({"late_leaves": 1}, ["leaves"])): self.assertEqual(U.quality({**base, **change}), why)
    def test_hub_14_a_private_price_for_one_company(self):
        p, q = {"cents": 4000, "period": "month"}, {"cents": 2500, "period": "month"}; self.h.write(self.app, "dev", {**self.page, "price": p}, T); self.list_(); a = self.h.offer(self.app, "dev", "big", {"cents": 3000, "period": "month"}, 30, T); b = self.h.offer(self.app, "dev", "big", q, 30, T + 1)
        with self.assertRaises(ValueError): self.h.answer_offer(a, "owner-big", True, T + 2)                                                   # replaced by the later one
        self.h.answer_offer(b, "owner-big", True, T + 2); self.assertEqual(self.h.join("big", self.app, "owner-big", [SALES], q, T + 3)["price"], q); self.assertEqual(self.h.join("small", self.app, "owner-small", [SALES], p, T + 3)["price"], p); self.assertEqual((p["cents"] - q["cents"]) * 12, 18000)      # 180 dollars a year
    def test_hub_15_a_price_raised_behind_the_customers_back(self):
        p = {"cents": 900, "period": "month"}; self.h.write(self.app, "dev", {**self.page, "price": p}, T); self.list_(); self.h.join("shop", self.app, "owner-shop", [SALES], p, T)
        self.h.write(self.app, "dev", {**self.page, "price": {"cents": 1900, "period": "month"}}, T); self.h.send(self.app, "dev", T); self.assertEqual(self.h.find()[0]["price"], p); self.h.look(self.app, "staff1", YES, now=T); self.assertEqual((self.h.find()[0]["price"]["cents"], self.h.joined("shop")[0]["price"]), (1900, p))      # new ones pay 19, those inside keep 9
    def test_hub_16_an_unsafe_app_in_two_hundred_businesses(self):
        self.list_(); key = self.live_key(self.app); [self.h.join(f"c{i}", self.app, "boss", [SALES], now=T) for i in range(200)]; self.h.remove(self.app, "staff1", "unsafe", "It sends contacts on.", T); self.assertEqual(self.calls(key, SALES, "c0", t=T + 1), [200]); self.h.remove(self.app, "staff2", "unsafe", "Seen in the logs.", T + 2)
        self.assertEqual({self.calls(key, SALES, f"c{i}", t=T + 3 + i // 100)[0] for i in range(200)}, {403}); self.assertEqual(sum(bool(self.h.left(f"c{i}")) for i in range(200)), 200)
    def test_hub_17_a_decision_that_was_wrong(self):
        self.list_(); self.h.close(self.app, "staff1", "misleads", "Wrong figures.", T); self.h.appeal(self.app, "dev", "The figures were right: see the log.", T + 29 * DAY)
        with self.assertRaises(PermissionError): self.h.decide_appeal(self.app, "staff1", False, "", T + 29 * DAY)
        self.h.decide_appeal(self.app, "staff2", True, "The figures were right.", T + 29 * DAY); self.assertIsNone(self.h.may_join("shop", self.app)); self.assertEqual([r[0] for r in self.d.db.execute("select what from hb_staff order by n").fetchall()], ["closed", "appeal_yes"])
    def test_hub_18_a_year_later(self):
        self.list_(); t = T + 366 * DAY; self.h.tick(t); self.assertIn("hub_check_again", [e["payload"]["kind"] for e in self.p.c.store.of("dev", "AlertSent")]); page = {**self.page, "notes": "Nothing changed."}; self.h.write(self.app, "dev", page, t); self.assertIn(["practice", "too_few"], self.h.problems(self.app, "dev", t))      # last year's practice no longer counts
        k = self.d.new_key(self.app, "dev", "test", now=t)["key"]; [self.d.call(k, SALES, "", now=t + i) for i in range(20)]; self.h.send(self.app, "dev", t + 30); self.assertEqual(self.h._row(self.app)["looked_at"], T); self.h.look(self.app, "staff1", YES, now=t + 40); self.h.tick(t + 300 * DAY); self.assertEqual((self.h._row(self.app)["looked_at"], self.h._row(self.app)["state"]), (t + 40, "listed"))
    def test_hub_19_an_app_only_for_the_group(self):
        self.h.write(self.app, "dev", {**self.page, "seen_by": "invited"}, T); [self.h.invite(self.app, "dev", f"g{i}") for i in range(12)]
        for i in range(12):
            with self.assertRaises(PermissionError): self.h.join(f"g{i}", self.app, f"owner-g{i}", [SALES], now=T)                             # invited, but not yet looked at
        self.list_(); [self.h.join(f"g{i}", self.app, f"owner-g{i}", [SALES], now=T) for i in range(12)]; self.assertEqual((self.h.find(), [len(self.h.find(business=b)) for b in ("g3", "x")]), ([], [1, 0]))
    def test_hub_20_an_auditor_looks_for_words_in_the_events(self):
        self.list_(); key = self.live_key(self.app); self.h.join("shop", self.app, "owner-shop", [SALES], now=T); self.calls(key, SALES, "shop"); self.h.review("shop", self.app, "owner-shop", 3, "Zanzibar words", T + 8 * DAY); self.h.report("shop", self.app, "owner-shop", "other", "Quagmire words", T); self.h.close(self.app, "staff1", "misleads", "Xylophone words", T + 9 * DAY)
        log = str(self.p.c.store.db.execute("select * from events").fetchall()); self.assertEqual([w in log for w in ("Zanzibar", "Quagmire", "Xylophone", key)], [False] * 4); self.assertEqual(log.count("hub.app.joined"), 1)


if __name__ == "__main__": unittest.main()
