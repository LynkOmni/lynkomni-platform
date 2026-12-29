"""LynkDev's alarms, answer times, own events, earlier settings and an app handed over (services/dev_more.py). Every figure is worked out by hand."""
import json, unittest

from core import developers as D
from services.dev_more import swift, within
from tests.test_dev_desk import DAY, INV, SALES, T, Desk


class More(unittest.TestCase):
    setUp, live, call, kid = Desk.setUp, Desk.live, Desk.call, Desk.kid
    @property
    def m(self): return self.d.more

    def test_the_time_half_and_almost_all_stay_within_is_one_that_was_measured(self):
        # 20 values 1..20: half is the 10th, 95 of 100 is the 19th
        self.assertEqual((within(range(1, 21), 50), within(range(1, 21), 95)), (10, 19)); self.assertEqual(swift([7]), {"half": 7, "most": 7, "n": 1}); self.assertIsNone(swift([]))

    def test_an_own_alarm_shows_at_its_number_and_goes_by_itself(self):
        a = self.m.set_alarm(self.app, "ben", "no_consent", 3, 1); key = self.live()
        own = lambda t: [(x["about"], x["code"], x["n"]) for x in self.k.health(self.app, self.dev, t) if x["kind"] == "own" and x["ended"] is None]
        for i in range(2): self.assertEqual(self.d.call(key, SALES, "elsewhere", now=T + i)["body"]["error"]["code"], "no_consent")
        self.assertEqual(own(T + 5), []); self.d.call(key, SALES, "elsewhere", now=T + 6); self.assertEqual(own(T + 7), [(a, "no_consent", 3)]); self.assertEqual(own(T + 3602), [], "an hour after the first two only one is left")
        for bad in (("any", 0, 1), ("any", 5, 2), ("nothing", 5, 1), ("any", True, 1)):
            with self.assertRaises(ValueError): self.m.set_alarm(self.app, self.dev, *bad)
        self.d.set_role(self.app, self.dev, "lin", "viewer")
        with self.assertRaises(PermissionError): self.m.set_alarm(self.app, "lin", "any", 5, 1)
        self.m.drop_alarm(self.app, "ben", a); self.assertEqual(self.m.alarms(self.app, "ben"), [])

    def test_the_app_writes_its_own_events_with_its_key_and_never_a_person(self):
        key = self.live(); go = lambda b, k=key, t=T: self.d.http("POST", "https://api.lynkomni.com/v1/app/events", {"Authorization": f"Bearer {k}"}, json.dumps(b).encode(), now=t)
        st, _, out = go({"name": "report.sent", "about": "s-1"}); self.assertEqual(st, 200); self.assertTrue(json.loads(out)["id"]); go({"name": "report.opened"})
        self.assertEqual([(x["name"], x["about"]) for x in self.m.own(self.app, self.dev, now=T + 1)], [("report.opened", ""), ("report.sent", "s-1")]); self.assertEqual(len(self.m.own(self.app, self.dev, "s-1", T + 1)), 1)
        for bad in ({"name": "Anna Smith"}, {"name": "x.y", "about": "anna@example.com"}, {"name": "x.y", "about": "+250 788 123 456"}, {"name": "x.y", "who": "anna"}, {}, [], {"name": 5}): self.assertEqual(go(bad)[0], D.ApiError("wrong_fields").status, bad)
        self.assertEqual(go({"name": "x.y"}, "lk_live_" + "a" * 40)[0], 401); self.d.stop_key(self.kid(), self.dev, T); self.assertEqual(json.loads(go({"name": "x.y"})[2])["error"]["code"], "key_stopped")
        self.d.tidy(T + 31 * DAY); self.assertEqual(self.d.db.execute("select count(*) from dv_own").fetchone()[0], 0)

    def test_an_earlier_version_comes_back_without_giving_anything_back(self):
        n = self.m.past(self.app, self.dev)[0]["n"]; was = self.d._app(self.app); key = self.live(scopes=[SALES, INV]); hook = self.d.add_endpoint(self.app, self.dev, "live", "https://a.example.com/x", ["SaleRecorded"], T)["hook"]
        self.k.rename(self.app, self.dev, "New name"); self.d.ask_less(self.app, self.dev, [INV], T); self.k.note_endpoint(hook, self.dev, "Server 9"); two = len(self.m.past(self.app, self.dev))
        self.m.put_back(self.app, self.dev, n, T); a = self.d._app(self.app); self.assertEqual((a["name"], a["scopes"]), (was["name"], was["scopes"])); self.assertEqual(len(self.m.past(self.app, self.dev)), two + 1, "one new version, however many settings changed")
        self.assertNotIn(INV, self.d.allowed(self.shop, self.app), "the business says yes itself"); self.assertEqual(self.d.call(key, INV, self.shop, now=T + 1)["body"]["error"]["code"], "scope_missing", "and the key did not get it back")
        with self.assertRaises(PermissionError): self.m.put_back(self.app, "ben", n)
        with self.assertRaises(KeyError): self.m.put_back(self.app, self.dev, 99)
        self.assertNotIn("lk_", json.dumps(self.m.past(self.app, self.dev))); self.assertNotIn("lkwh_", json.dumps(self.m.past(self.app, self.dev)))

    def test_an_app_is_handed_over_only_with_both_yeses(self):
        m, key = self.m, self.live(days=90); self.p.account.ways.step_up_valid = lambda token, action, now=None, person=None: token == "fresh"
        with self.assertRaises(PermissionError): m.offer(self.app, self.dev, "ben", now=T)
        with self.assertRaises(PermissionError): m.offer(self.app, "ben", "ben", "fresh", T)
        for bad in ("Ben", "a", self.dev):
            with self.assertRaises(ValueError): m.offer(self.app, self.dev, bad, "fresh", T)
        m.offer(self.app, self.dev, "ben", "fresh", T)
        with self.assertRaises(PermissionError): m.accept(self.app, "eve", "fresh", T)
        with self.assertRaises(PermissionError): m.accept(self.app, "ben", None, T)
        with self.assertRaises(KeyError): m.accept(self.app, "ben", "fresh", T + 7 * DAY)
        m.end_offer(self.app, "ben", T); self.assertIsNone(m.passing(self.app, T)); m.offer(self.app, self.dev, "ben", "fresh", T); m.accept(self.app, "ben", "fresh", T + DAY)
        self.assertEqual((self.d.role(self.app, "ben"), self.d.role(self.app, self.dev), self.d._app(self.app)["owner"]), ("owner", "developer", "ben"))
        self.assertEqual(self.d.db.execute("select ends from dv_keys where key_id=?", (self.kid(),)).fetchone()[0], T + 8 * DAY, "a live key ends seven days after the yes")
        self.assertIn("dev_app_handed", [e["payload"]["kind"] for e in self.p.c.store.of(self.shop, "AlertSent")], "the business is told"); self.assertEqual(self.d.allowed(self.shop, self.app), {SALES, INV})

    def test_what_needs_the_developer_over_all_apps(self):
        other = self.d.create_app(self.dev, "Second", [SALES], now=T); self.live(days=10); got = self.m.needs(self.dev, T)
        self.assertEqual([(x["app"], x["kind"]) for x in got if x["kind"] == "ending"], [(self.app, "ending")]); self.assertNotIn(other, [x["app"] for x in got]); self.assertEqual(self.m.needs("stranger", T), [])

    def test_the_speed_of_our_answers_and_of_the_developers_server(self):
        key = self.live(); [self.call(key) for _ in range(3)]; self.d.db.execute("update dv_log set ms=rowid*10"); r = self.m.speed(self.app, self.dev, T - DAY, now=T + 1)
        ms = [x[0] for x in self.d.db.execute("select ms from dv_log where app=? order by ms", (self.app,))]; self.assertEqual((r["ours"]["n"], r["ours"]["half"], r["ours"]["most"]), (3, ms[1], ms[2])); self.assertIsNone(r["server"])


if __name__ == "__main__": unittest.main()
