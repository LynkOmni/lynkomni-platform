"""LynkQuery while its switch stands on look only or off (services/query_rest.py), by LynkOmni's own switches (core/switches.py)."""
import json
import unittest
from unittest import mock

from core.switches import RULES, Switches
from services import query as Q, query_public as P
from tests.test_query import platform
from tests.test_query_join import Joined
from tests.test_query_screen import F, S, web

T = 1798156800                                              # 24 December 2026, 24:00: a day begins
FROM = {"Origin": f"https://{S}", "User-Agent": "Mozilla/5.0"}
V = {"page": "/rye", "kind_of_source": "search", "kind_of_device": "phone", "first": True}


def switches(): return Switches({"lena": "status_lead", "omar": "owner", "eng": "engineer_on_call"}, ("lynkquery", "lynkpos"))


def turn(sw, to, t, minutes=120, what="lynkquery", countries=None):
    """One person asks, a second agrees."""
    cloud = hasattr(sw, "public"); a, k = ((), {"now": t}) if cloud else ((t // 60,), {}); r = sw.switch({"by": "lena", "what": what, "to": to, "why": "New storage", "minutes": minutes, "countries": countries}, *a, **k); assert r["ok"], r
    r = sw.answer(what, "omar", True, *a, **k); assert r["ok"], r


def back(sw, t, what="lynkquery"):
    for step in ("staff", "country", "everyone"):
        r = sw.open(what, "eng", step, True, country="RW", now=t) if hasattr(sw, "public") else sw.open(what, "eng", step, t // 60, True, "RW"); assert r["ok"], r


class Rest(unittest.TestCase):
    def setUp(self):
        self.q = Q.QueryCloud(platform("pro"), web); self.q.add_site("m", F); self.q.db.execute("update qy_site set proven=1"); self.key = self.q.switch_on("m", S, "owner", T)
        self.sw = switches(); self.land = {"m": "RW"}; self.q.rest.page = lambda c, m: self.sw.page("lynkquery", c, m); self.q.rest.country = lambda o: self.land.get(o, ""); self.auto = Q.QueryAutomations(self.q.p, self.q)

    def ask(self, method, path, body=None, headers=FROM, now=T):
        st, h, b = P.answer(self.q, method, path, headers, json.dumps(body).encode() if body is not None else b"", now); return st, h, json.loads(b) if b and "json" in h.get("content-type", "") else b

    def visits(self): return self.q.db.execute("select day, sum(visits) from qy_visit group by day order by day").fetchall()

    def test_visits_come_in_while_it_is_off_and_count_on_their_own_day(self):
        self.auto.crawl("m", None, T); late = T + Q.DAY - 600; turn(self.sw, "off", late)
        for i in range(7): self.assertEqual(self.ask("POST", f"/{self.key}/count", V, now=late + i)[0], 204)
        self.ask("POST", f"/{self.key}/found", {"word": "rye", "found": False}, now=late); self.assertEqual(self.visits(), [])
        for i in range(60): self.auto.crawl("m", None, late + 60 * i)
        self.assertEqual(self.visits(), []); back(self.sw, late + 3600); self.auto.crawl("m", None, late + 3600)
        self.assertEqual(self.visits(), [("2026-12-25", 7)], "the day they came, not the day they were counted"); self.assertEqual(self.q.db.execute("select word, n from qy_find").fetchall(), [("rye", 1)])
        self.assertEqual(self.q.rest.unsure("2026-01-01", "2027-12-31"), [], "nothing was lost, so no day is marked"); self.assertFalse(self.q.rest.held)

    def test_customers_websites_go_on_with_what_was_given_last(self):
        self.q.check.start("m", "owner", S, T)
        for i in range(60): self.q.check.step(T + 30 * i)
        t = T + 4000; pages = self.ask("GET", f"/{self.key}/pages.json", now=t)[2]; self.assertTrue(pages); turn(self.sw, "off", t)
        self.assertEqual(self.ask("GET", f"/{self.key}/pages.json", now=t)[2], pages); self.assertEqual(self.ask("GET", "/lynk.js", now=t)[0], 200)
        st, h, b = self.ask("GET", f"/{self.key}/fixes.json", now=t); self.assertEqual((st, b, h["retry-after"]), (503, {}, "7200"), "never asked before: an empty list, and when to ask again")
        self.assertEqual(self.ask("POST", f"/{self.key}/check", {"address": "good-oven.example", "lang": "en"}, now=t)[2], {"state": "later"})
        self.q.logs.make_key("m", "owner", "Ama", S, t); st, h, _ = self.ask("POST", "/log", "x", {"Authorization": "Bearer 0123456789abcdef"}, t); self.assertEqual((st, h["retry-after"]), (503, "7200"))
        self.assertTrue(all("set-cookie" not in {k.lower() for k in x} for x in (h,)))

    def test_the_robot_visits_nobody_and_goes_on_afterwards(self):
        seen = []; self.q.visit = lambda a: seen.append(a) or web(a); self.q.check.start("m", "owner", S, T); turn(self.sw, "look", T); self.assertEqual(self.q.step(T), []); self.auto.crawl("m", None, T); self.assertEqual(seen, [])
        waits = self.q.waiting("m"); self.assertGreater(waits, 0); back(self.sw, T + 60)
        for i in range(5): self.auto.crawl("m", None, T + 60 + 60 * i)
        self.assertTrue(seen)

    def test_only_in_the_countries_named(self):
        self.q.add_site("k", "https://other.example/"); self.land["k"] = "KE"; seen = []; self.q.visit = lambda a: seen.append(a) or web(a); self.q.db.execute("update qy_site set proven=1"); turn(self.sw, "off", T, countries=["RW"])
        self.q.ask("m", [F + "rye"], now=T); self.q.ask("k", ["https://other.example/"], now=T); self.q.step(T); self.assertTrue(seen); self.assertFalse([a for a in seen if S in a])
        self.ask("POST", f"/{self.key}/count", V, now=T); self.assertEqual(self.visits(), []); self.auto.crawl("k", None, T + 60); self.assertEqual(self.visits(), [], "held on: its own country still rests"); self.assertEqual(len(self.q.rest.held), 1)

    def test_nobody_can_fill_the_memory_and_an_overflow_is_said(self):
        turn(self.sw, "off", T); big = {**V, "page": "/" + "x" * 9000}; self.ask("POST", f"/{self.key}/count", big, now=T); self.assertFalse(self.q.rest.held)
        with mock.patch.dict("services.query_rest.R", {"held_most": 3}):
            for _ in range(9): self.ask("POST", f"/{self.key}/count", V, now=T)
        self.assertEqual(len(self.q.rest.held), 3); back(self.sw, T + 60); self.auto.crawl("m", None, T + 60); self.assertEqual(self.visits(), [("2026-12-25", 3)]); self.assertEqual(self.q.rest.unsure("2026-01-01", "2027-12-31"), ["2026-12-25"])

    def test_a_day_the_service_stood_still_is_not_told_as_a_fall(self):
        """200 visits from search on each of 56 days. On two of the last 28 days LynkQuery stood still and counted none: 5,600 before, 5,200 after."""
        from services.query_screen import drops
        import datetime as dt
        db, day = self.q.db.execute, lambda n: (dt.date(2026, 12, 24) - dt.timedelta(days=n)).isoformat()
        for n in range(57):
            db("insert into qy_shown(owner, site, day, word, page, shows, clicks) values('m',?,?,'rye',?,1000,200)", (S, day(n), F + "rye"))
            if n not in (5, 6): db("insert into qy_visit values('m',?,?,'/rye','search','phone',200,200)", (S, day(n)))
        with mock.patch.object(self.q.google, "until", lambda *a: day(0)):
            r, fell = drops(self.q, "m", S, T, 50); self.assertEqual((r[0]["before"]["counted"], r[0]["after"]["counted"], fell), (5600, 5200, 1), "without a mark it looks like a fall")
            for n in (5, 6): db("insert into qy_unsure values(?)", (day(n),))
            r, fell = drops(self.q, "m", S, T, 50); self.assertEqual((r[0]["before"]["counted"], r[0]["after"]["counted"], fell), (5200, 5200, 0), "the same two weekdays are left out on both sides")

    def test_a_restart_or_a_breakdown_marks_its_days(self):
        self.auto.crawl("m", None, T); self.auto.crawl("m", None, T + 300); self.assertEqual(self.q.rest.unsure("2026-01-01", "2027-12-31"), []); self.auto.crawl("m", None, T + Q.DAY + 7200)
        self.assertEqual(self.q.rest.unsure("2026-01-01", "2027-12-31"), ["2026-12-25", "2026-12-26"]); self.q.rest.tidy(T + 90 * Q.DAY); self.assertEqual(self.q.rest.unsure("2026-01-01", "2027-12-31"), [])


class OnThePlatform(Joined):
    def setUp(self):
        super().setUp(); self.begin(); self.sw = self.p.switches; self.p.account.ways.step_up_valid = lambda *a, **k: True      # the fresh proof is tested where it lives
        for who, role in (("omar", "owner"), ("lena", "status_lead"), ("eng", "engineer_on_call")): self.sw.set_staff(who, role, "omar")

    def test_an_automation_waits_and_runs_once_afterwards(self):
        ran = []; f = self.j.q
        with mock.patch.object(type(self.j.automations), "goals", lambda s, m, p, now=None: ran.append(now)):
            h = self.p.flow.handlers["query-goals"]; fn = h[0] if isinstance(h, tuple) else h
            hold = lambda t: f.rest.wait("query-goals", self.m, None, lambda m, p, t: ran.append(t), t)
            turn(self.sw, "off", T, what="query"); self.assertIsNone(fn(self.p.flow, self.m, None, T + 60)); self.assertEqual(len(f.rest.jobs), 1); self.assertTrue(hold(T)); self.assertTrue(hold(T + 3600)); self.assertEqual(len(f.rest.jobs), 1, "asked for three times, waits once"); self.assertEqual(ran, []); back(self.sw, T + 7200, "query")
            self.j.automations.crawl(self.m, None, T + 7200); self.assertEqual(ran, [T + 7200]); self.j.automations.crawl(self.m, None, T + 7260); self.assertEqual(len(ran), 1)

    def test_an_app_gets_the_time_to_try_again(self):
        """Through the front door of every API: reading goes on while LynkQuery can only be looked at, and nothing answers while it is off."""
        d, scopes, n = self.p.developers, ["query:websites.read", "query:words.write"], [0]; d.gate = lambda *a: None; self.p.account.ways.step_up_valid = lambda *a, **k: True
        self.p.billing.set_plan("dev", "lynkdev", "enterprise"); self.p.billing.set_plan(self.m, "lynkquery", "pro"); app = d.create_app("dev", "Books", scopes, now=T); d.allow(self.m, app, scopes, "ama", now=T); key = d.new_key(app, "dev", "live", token="x", now=T)["key"]
        def ask(scope, method="GET", body=None):
            n[0] += 1; a, r = scope.split(":"); r = d.call(key, scope, self.m, method, f"/v1/{a}/{r.rsplit('.', 1)[0]}", body, f"k{n[0]}" if method != "GET" else None, now=T + 600); return r["status"], r["headers"].get("Retry-After")
        word = {"website": S if S in self.j.q.sites(self.m) else self.j.q.sites(self.m)[0], "word": "rye bread"}; self.assertEqual((ask(scopes[0])[0], ask(scopes[1], "POST", word)[0]), (200, 200))
        turn(self.sw, "look", T, what="query"); self.assertEqual((ask(scopes[0])[0], ask(scopes[1], "POST", word)), (200, (503, "6600")), "10 of 120 minutes have passed"); turn(self.sw, "off", T, what="query"); self.assertEqual(ask(scopes[0]), (503, "6600"))

    def test_everything_off_counts_too_and_only_where_it_is_said(self):
        at = lambda: (self.j.q.rest.at(self.m, T) or {}).get("position"); self.assertIsNone(at()); turn(self.sw, "look", T, what="query"); self.assertEqual((at(), self.page("ama")["state"]), ("look", self.page("ama")["state"])); turn(self.sw, "off", T, what="everything"); self.assertEqual((at(), self.page("ama")["state"]), ("off", "rest"))
        back(self.sw, T, "everything"); self.assertEqual(at(), "look"); back(self.sw, T, "query"); self.assertIsNone(at()); turn(self.sw, "off", T, what="query", countries=["RW"]); self.assertIsNone(at(), "this business is in another country"); self.assertEqual((self.page("ama")["state"], RULES["page"]["status"]), ("ok", 503))
