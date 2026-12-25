"""LynkDev's engine (blueprint 50 and 92, build section 11). Every expected figure is worked by hand beside it. Sample data only."""
import datetime as dt, json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import developers as D
from services.platform import Platform

T = 1_800_000_000                      # 15 January 2027, 08:00 UTC
SALES, STOCK, INV, INVW = "pos:sales.read", "stock:stock.read", "invoicing:invoices.read", "invoicing:invoices.write"
URL = "https://hooks.example.com/lynk"


class Rules(unittest.TestCase):
    def test_register_is_sound(self): self.assertEqual(D.problems(), [])

    def test_a_private_address_never_receives_a_notice(self):
        for url, why in (("http://a.example.com", "needs_https"), ("https://localhost/x", "private_place"), ("https://10.0.0.5/", "private_place"), ("https://[::1]/", "private_place"),
                         ("https://[::ffff:127.0.0.1]/", "private_place"), ("https://169.254.169.254/latest", "private_place"), ("https://db.internal/", "private_place"),
                         ("https://user:pw@a.example.com/", "no_sign_in_inside"), ("https://a.example.com:8443/", "wrong_port"), ("https://a.example.com/#x", "no_fragment"), ("https://a.example.com:x/", "not_an_address")):
            self.assertEqual(D.endpoint_problem(url), why, url)
        self.assertEqual(D.endpoint_problem(URL, ["192.168.1.9"]), "private_place"); self.assertIsNone(D.endpoint_problem(URL, ["93.184.216.34"]))

    def test_signatures(self):
        h = D.signature_header(["new", "old"], T, "{}")
        self.assertTrue(D.verify_signature("old", h, "{}", T + 300)); self.assertTrue(D.verify_signature("new", h, "{}", T))
        self.assertFalse(D.verify_signature("old", h, "{}", T + 301)); self.assertFalse(D.verify_signature("old", h, "{ }", T)); self.assertFalse(D.verify_signature("x", h, "{}", T))
        for broken in (None, "", "t=abc,v1=1", "v1=1", "t=²,v1=é"): self.assertFalse(D.verify_signature("old", broken, "{}", T))

    def test_retries_end_after_three_days(self):
        at, n = [], 0
        while (x := D.next_try(T, n)) is not None: at.append(x - T); n += 1
        self.assertEqual(at, [0, 60, 660, 4260, 15060, 36660, 79860, 123060, 166260, 209460, 259200])      # each wait added to the one before; 72 hours = 259,200 s

    def test_prices_are_exact(self):
        self.assertEqual(D.cost_cents(12_500, 10_000, 100), 250)              # 2,500 above, $1 a thousand
        self.assertEqual(D.cost_cents(12_500, 10_000, 100, 2000), 200)        # the same with 20% off
        self.assertEqual(D.cost_cents(10_005, 10_000, 100), 1)                # half a cent rounds up
        self.assertEqual(D.cost_cents(10_004, 10_000, 100), 0); self.assertEqual(D.cost_cents(9_000, 10_000, 100), 0)

    def test_alert_lines_and_versions(self):
        self.assertEqual(D.crossed(799, 800, 1000), [80]); self.assertEqual(D.crossed(800, 999, 1000), []); self.assertEqual(D.crossed(0, 1000, 1000), [80, 100])
        self.assertFalse(D.end_date_ok(dt.date(2027, 1, 15), dt.date(2028, 1, 14))); self.assertTrue(D.end_date_ok(dt.date(2027, 1, 15), dt.date(2028, 1, 15)))
        self.assertTrue(D.end_date_ok(dt.date(2028, 2, 29), dt.date(2029, 2, 28)))

    def test_logs_hide_secrets_at_any_depth(self):
        self.assertEqual(D.clean({"a": [{"Api-Key": "x", "n": 1}], "note": "my key is lk_live_abc"}), {"a": [{"Api-Key": "hidden", "n": 1}], "note": "hidden"})
        self.assertTrue(D.is_write("invoices.write") and D.is_write("journal.draft") and D.is_write("cards.freeze_request")); self.assertFalse(D.is_write(SALES))


class FrontDoor(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.d.gate = lambda *a: None; self.dev, self.shop = "dev-1", "shop-1"
        self.p.account.ways.step_up_valid = lambda token, action, now=None, person=None: (token, action, person) == ("fresh", "developer_key_new", "dev-1")
        self.p.billing.set_plan(self.dev, "lynkdev", "starter"); self.made = []
        self.d.route(SALES, lambda b, m, path, body: {"business": b, "sales": 3})
        self.d.route(INVW, lambda b, m, path, body: self.made.append(body["total"]) or {"made": len(self.made)})
        self.app = self.d.create_app(self.dev, "Till Reports", [SALES, INV, INVW], now=T)

    def live(self, **kw): return self.d.new_key(self.app, self.dev, "live", token="fresh", now=T, **kw)["key"]
    def call(self, key, scope=SALES, **kw): return self.d.call(key, scope, kw.pop("shop", self.shop), now=kw.pop("now", T), **kw)
    def code(self, r): return r["body"]["error"]["code"]

    def test_a_live_key_needs_the_person_the_plan_and_the_business(self):
        with self.assertRaises(PermissionError): self.d.new_key(self.app, self.dev, "live", token="old", now=T)
        k = self.live(); self.assertEqual(self.code(self.call(k)), "no_consent")
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); r = self.call(k)
        self.assertEqual((r["status"], r["body"]["sales"]), (200, 3))
        self.assertEqual(self.code(self.call(k, shop="shop-2")), "no_consent"); self.assertEqual(self.code(self.call(k, INV)), "no_consent")
        self.d.take_back(self.shop, self.app); self.assertEqual(self.code(self.call(k)), "no_consent")
        self.p.billing.set_plan("dev-2", "lynkdev", "free")
        a2 = self.d.create_app("dev-2", "Free", [SALES], now=T); self.assertTrue(self.d.new_key(a2, "dev-2", "test", now=T)["key"].startswith("lk_test_"))

    def test_a_test_key_never_reaches_a_business(self):
        k = self.d.new_key(self.app, self.dev, "test", now=T)["key"]; r = self.call(k, INVW, method="POST", body={"total": 5}, repeat_key="a")
        self.assertEqual((r["status"], r["body"]["test"], self.made), (200, True, []))
        self.assertEqual(self.p.c.store.of(self.shop, "api.access"), [])

    def test_a_key_holds_only_what_it_was_given(self):
        self.d.allow(self.shop, self.app, [SALES, INVW], "owner", now=T); k = self.live(scopes=[SALES], networks=["203.0.113.0/24"])
        self.assertEqual(self.code(self.call(k)), "wrong_network"); self.assertEqual(self.call(k, address="203.0.113.9")["status"], 200)
        self.assertEqual(self.code(self.call(k, INVW, address="203.0.113.9")), "scope_missing")
        with self.assertRaises(D.ApiError): self.d.new_key(self.app, self.dev, "test", scopes=[STOCK], now=T)
        with self.assertRaises(ValueError): self.d.new_key(self.app, self.dev, "test", networks=["not a network"], now=T)
        with self.assertRaises(D.ApiError): self.d.create_app(self.dev, "All", ["pos:*"], now=T)

    def test_a_repeated_request_is_done_and_counted_once(self):
        self.d.allow(self.shop, self.app, [INVW], "owner", now=T); k = self.live(); go = lambda total, rk, now=T: self.call(k, INVW, method="POST", body={"total": total}, repeat_key=rk, now=now)
        self.assertEqual(self.code(go(100, None)), "repeat_key_needed")
        a, b = go(100, "one"), go(100, "one"); self.assertEqual((a["body"], b["body"], self.made), ({"made": 1}, {"made": 1}, [100])); self.assertEqual(b["headers"]["Idempotent-Replayed"], "true")
        self.assertEqual(self.code(go(200, "one")), "repeat_key_changed"); self.assertEqual(self.d.usage(self.dev, "2027-01")["days"], {"2027-01-15": 1})
        def broken(b, m, path, body): raise RuntimeError("inside detail zebra-secret")
        self.d.route(INVW, broken); r = go(300, "two"); self.assertEqual(self.code(r), "our_side"); self.assertNotIn("zebra-secret", json.dumps(r))
        self.d.route(INVW, lambda b, m, path, body: self.made.append(body["total"]) or {"made": len(self.made)})
        self.assertEqual(go(300, "two")["body"], {"made": 2}); self.assertEqual(self.made, [100, 300])     # after our fault the same key may try again

    def test_a_key_is_rolled_without_a_stop_and_found_in_public_is_stopped(self):
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); old = self.d.new_key(self.app, self.dev, "live", token="fresh", now=T)
        new = self.d.roll_key(old["key_id"], self.dev, 24, "fresh", now=T)
        self.assertEqual([self.call(k, now=T + 86399)["status"] for k in (old["key"], new["key"])], [200, 200]); self.assertEqual(self.code(self.call(old["key"], now=T + 86400)), "key_ended")
        with self.assertRaises(PermissionError): self.d.roll_key(new["key_id"], self.dev, 0, "old", now=T)
        self.assertEqual(self.call(new["key"], now=T + 5)["status"], 200)                                  # a roll that was refused changed nothing
        self.assertEqual(self.d.found_in_public(f"const k = '{new['key']}'", now=T), [new["key_id"]]); self.assertEqual(self.code(self.call(new["key"], now=T + 6)), "key_stopped")
        log = json.dumps([e["payload"] for e in self.p.c.store.since("_company")] + self.d.log(self.app, self.dev, now=T + 90000)); self.assertNotIn(new["key"], log); self.assertNotIn(old["key"], log)

    def test_the_allowance_the_limit_and_the_speed(self):
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); k = self.live(); self.d.db.execute("insert into dv_day values(?,?,?)", (self.dev, "2027-01-15", 50000))
        r = self.call(k); self.assertEqual((self.code(r), r["headers"]["Retry-After"]), ("day_used_up", "57600"))      # 08:00 to midnight = 16 hours = 57,600 s
        self.d.set_cap(self.dev, 100); self.assertEqual(self.call(k)["status"], 200)
        self.d.db.execute("update dv_day set n=52009 where owner=?", (self.dev,)); self.assertEqual(self.d.usage(self.dev, "2027-01")["extra_cents"], 100)      # 2,009 x $0.0005 = $1.0045, 100 cents
        self.assertEqual(self.code(self.call(k)), "cap_reached")                                                           # 2,010 x 0.05 = 100.5 cents, rounded to 101
        t = self.d.new_key(self.app, self.dev, "test", now=T)["key"]; got = [self.call(t, now=T + 50)["status"] for _ in range(26)]
        self.assertEqual((got.count(200), got[-1]), (25, 429)); self.assertEqual(self.call(t, now=T + 51)["status"], 200)

    def test_a_business_own_app_follows_its_own_plan(self):
        app = self.d.create_app(self.dev, "Ours", [INV, INVW], own_business=self.shop, now=T)
        with self.assertRaises(D.ApiError): self.d.new_key(app, self.dev, "live", token="fresh", now=T)      # Free: no API
        self.p.billing.set_plan(self.shop, "lynkinv", "max"); k = self.d.new_key(app, self.dev, "live", token="fresh", now=T)["key"]
        self.assertEqual(self.call(k, INVW, method="POST", body={"total": 7}, repeat_key="x")["status"], 200); self.assertEqual(self.code(self.call(k, INVW, shop="shop-2", method="POST", body={}, repeat_key="y")), "no_consent")
        self.p.billing.set_plan(self.shop, "lynkinv", "pro"); self.assertEqual(self.code(self.call(k, INVW, method="POST", body={"total": 8}, repeat_key="z")), "plan_needed")

    def test_the_team(self):
        with self.assertRaises(PermissionError): self.d.set_role(self.app, self.dev, self.dev, "viewer")
        self.d.set_role(self.app, self.dev, "v", "viewer"); self.d.set_role(self.app, self.dev, "w", "developer")
        self.assertEqual(self.d.keys(self.app, "v", now=T), [])
        with self.assertRaises(PermissionError): self.d.new_key(self.app, "v", "test", now=T)
        with self.assertRaises(PermissionError): self.d.new_key(self.app, "w", "live", token="fresh", now=T)
        with self.assertRaises(PermissionError): self.d.keys(self.app, "stranger", now=T)
        self.assertTrue(self.d.new_key(self.app, "w", "test", now=T)["key"])

    def test_errors_say_how_to_fix_them(self):
        self.assertEqual([self.code(self.call(k)) for k in (None, "lk_live_x", "é")], ["no_key", "bad_key", "bad_key"])
        k = self.live(); self.call(k); self.call(k); h = self.d.health(self.app, self.dev, now=T + 1)
        self.assertEqual((h["calls"], h["errors"], h["why"][0]["code"], h["why"][0]["times"]), (2, 2, "no_consent", 2)); self.assertIn("approve", h["why"][0]["fix"])
        for code in D.REG["errors"]: self.assertTrue(D.ApiError(code).fix, code)
        self.d.routes.pop(INV); self.d.allow(self.shop, self.app, [INV], "owner", now=T); self.assertEqual(self.code(self.call(k, INV)), "coming_soon"); self.assertEqual(self.d.usage(self.dev, "2027-01")["days"], {})


class Webhooks(unittest.TestCase):
    def setUp(self):
        FrontDoor.setUp(self); self.h = self.d.add_endpoint(self.app, self.dev, "live", URL, ["SaleRecorded", "InvoiceIssued"], now=T)

    def sale(self, n): self.p.c.store.append(self.shop, "till", "SaleRecorded", {"sale_id": f"s{n}", "customer_name": "Grace Uwase"}, id_=f"e{n}")
    def states(self): return [(x["sequence"], x["state"]) for x in self.d.sends(self.h["hook"], self.dev)]

    def test_a_notice_is_thin_signed_and_only_for_what_was_allowed(self):
        self.sale(0); self.d.allow(self.shop, self.app, [SALES], "owner", now=T); self.sale(1); self.p.c.store.append(self.shop, "server", "InvoiceIssued", {"invoice_id": "i1"}, id_="i1")
        self.assertEqual(self.d.follow(self.shop, T), 1); self.assertEqual(self.d.follow(self.shop, T), 0); self.assertEqual(self.d.deliver(T), {"confirmed": 1, "failed": 0})
        url, headers, body = self.d.web.got[0]; self.assertTrue(D.verify_signature(self.h["secret"], headers["LynkOmni-Signature"], body, T)); self.assertNotIn("Grace", body)
        self.assertEqual(json.loads(body)["record"], {"field": "sale_id", "id": "s1"})                       # nothing from before the permission, nothing the shop did not allow

    def test_a_failure_waits_its_turn_and_nothing_is_lost(self):
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); self.d.web.answers[URL] = [500, 200, 200]; self.sale(1); self.sale(2); self.d.follow(self.shop, T)
        self.d.deliver(T); self.assertEqual(self.states(), [(1, "sent"), (2, "queued")]); self.d.deliver(T + 1); self.assertEqual(self.states(), [(1, "sent"), (2, "confirmed")])
        self.d.deliver(T + 59); self.assertEqual(self.states()[0], (1, "sent")); self.d.deliver(T + 60); self.assertEqual(self.states()[0], (1, "confirmed"))

    def test_an_endpoint_down_for_three_days_stops_and_everything_comes_again(self):
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); self.d.web.answers[URL] = 503; self.sale(1); self.d.follow(self.shop, T)
        for x in range(0, 260_000, 600): self.d.deliver(T + x)
        self.assertEqual(self.d._hook(self.h["hook"])["state"], "stopped"); self.assertEqual([e["payload"]["kind"] for e in self.p.c.store.of(self.dev, "AlertSent")], ["dev_endpoint_stopped"])
        self.sale(2); self.d.follow(self.shop, T + 260_000); self.assertEqual(self.states(), [(1, "failed"), (2, "failed")])
        self.d.web.answers[URL] = 200; self.d.set_endpoint(self.h["hook"], self.dev, True); again = self.d.resend(self.h["hook"], self.dev, now=T + 270_000)
        self.assertEqual([x["failed_before"] for x in again], ["503", "endpoint_stopped"]); self.d.deliver(T + 270_000); self.assertEqual(self.states(), [(1, "confirmed"), (2, "confirmed")])

    def test_permission_taken_back_stops_what_waits(self):
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); self.sale(1); self.d.follow(self.shop, T); self.d.take_back(self.shop, self.app); self.d.deliver(T)
        self.assertEqual((self.states(), self.d.web.got), ([(1, "failed")], [])); self.assertEqual(self.d.resend(self.h["hook"], self.dev, now=T), [])

    def test_a_name_turned_to_a_private_place_gets_nothing(self):
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); self.sale(1); self.d.follow(self.shop, T); self.d.web.points_to["hooks.example.com"] = ["10.0.0.8"]
        self.assertEqual(self.d.deliver(T)["failed"], 1); self.assertEqual(self.d.web.got, []); self.assertEqual(self.d.sends(self.h["hook"], self.dev)[0]["last_code"], "private_place")

    def test_both_secrets_sign_while_one_is_changed_and_neither_is_readable(self):
        new = self.d.roll_secret(self.h["hook"], self.dev, 1, now=T); self.d.send_test(self.h["hook"], self.dev, "SaleRecorded", now=T + 60); _, hd, body = self.d.web.got[-1]
        self.assertTrue(all(D.verify_signature(x, hd["LynkOmni-Signature"], body, T + 60) for x in (new, self.h["secret"]))); self.assertTrue(json.loads(body)["test"])
        self.d.send_test(self.h["hook"], self.dev, "SaleRecorded", now=T + 3601); _, hd, body = self.d.web.got[-1]
        self.assertFalse(D.verify_signature(self.h["secret"], hd["LynkOmni-Signature"], body, T + 3601)); self.assertNotIn(new.encode(), b"".join(r[0] for r in self.d.db.execute("select sealed from dv_vault")))

    def test_the_clock_runs_the_registered_automations(self):
        self.d.allow(self.shop, self.app, [SALES], "owner", now=T); self.sale(1); self.p.flow.tick("minutely", [self.shop], now=T); self.assertEqual(self.states(), [(1, "confirmed")])
        self.assertEqual(len([e for e in self.p.c.store.of("lynkdev", "AutomationRan") if e["payload"]["automation"] == "webhooks"]), 1)
        self.d.new_key(self.app, self.dev, "test", days=30, now=T); ran = lambda now: [x["automation"] for x in self.p.flow.tick("daily", [self.dev], now=now) if x["automation"] == "key-rotation-reminder"]
        self.assertEqual([len(ran(T + d * 86400)) for d in (1, 2, 24, 29)], [1, 0, 1, 1])                 # told at 30, 7 and 1 days, once each
        self.d.db.execute("insert into dv_day values(?,?,?)", (self.dev, "2027-01-15", 40000)); got = lambda now: [x for x in self.p.flow.tick("hourly", [self.dev], now=now) if x["automation"] == "usage-alert"]
        self.assertEqual((got(T)[0]["percent"], got(T + 3600)), (80, []))


if __name__ == "__main__":
    unittest.main()
