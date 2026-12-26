"""LynkCheck's 26 automations and the engine behind them (CHECK UPDATE, blueprint 117.11; services/check_automations.py, services/check_watch.py)."""
import json
import unittest

from core import checks as CK
from services.flow import REGISTER
from tests.test_check_cases import Desk
from tests.test_check_codes import D, T0

MINE = [a for a in REGISTER.values() if a["family"] == "lynkcheck" and str(a["build_section"]) == "7"]


class Auto(Desk):
    def setUp(self): super().setUp(); self.f1, self.f = self.f, self.f; self.x = self.p.flow; self.P, self.W = self.p.check_papers, self.p.check_watch
    def tick(self, kind, t, m=None): return {r["automation"]: r for r in self.x.tick(kind, [m or self.m], now=t) if r["automation"].startswith("check-")}
    def alerts(self, kind, m=None): return [e for e in self.of("AlertSent", m) if e["kind"] == kind]
    def got(self, person, kind): return [l for l in self.p.notifier.lines.values() if l["person"] == person and l["kind"] == kind]
    def ran(self, aid, m=None): return [h for h in self.x.history(m or self.m, 500) if h["automation"] == aid]


class Answers(Auto):
    def test_all_26_have_code(self): self.assertEqual(len(MINE), 26); self.assertEqual([a["id"] for a in MINE if a["id"] not in self.x.handlers or not a.get("implemented_by")], [])

    def test_the_person_is_asked_and_told_what_to_do(self):
        c = self.go("ana", lang="fr"); [l] = self.got("ana", "check_request"); self.assertEqual((l["facts"]["asks"], l["lang"]), ("Mama's Kitchen", "fr")); self.answer(c, "failed")
        [l] = self.got("ana", "check_not_passed"); self.assertEqual(l["facts"]["fixes"], [{"step": "identity", "fix": "clear_paper"}]); self.k.dispute("ana", c, "It is my paper", T0 + 90); self.assertEqual(self.got("ana", "check_dispute_open")[0]["facts"]["answer_by"], T0 + 90 + 72 * 3600)
        self.assertEqual(self.alerts("check_dispute")[0]["ref"], c); self.x.set_off(self.m, "check-failed-how-to-fix"); self.k.decide(self.m, "rita", "reviewer", c, True, "explained", T0 + 99); self.assertEqual(self.got("ana", "check_dispute_answer")[0]["facts"], {"result": "passed", "reason": "explained"})
        self.assertEqual(set(CK.REGISTER["cases"]["fix"]["steps"]), {s["id"] for s in CK.REGISTER["cases"]["steps"]})

    def test_a_pass_starts_only_what_was_set(self):
        self.P.need(self.m, "owner", "riders", ["insurance"]); self.W.doors["orders"] = lambda m, who, w: opened.append((m, w)); opened = []
        with self.assertRaises(ValueError): self.W.next_steps(self.m, "owner", self.f, [{"do": "pay"}])
        with self.assertRaises(PermissionError): self.W.next_steps(self.m, "staff", self.f, [])
        self.W.next_steps(self.m, "owner", self.f, [{"do": "badge", "kind": "rider"}, {"do": "group", "group": "riders"}, {"do": "access", "what": "yard", "manager": "mia"}, {"do": "door", "door": "orders", "with": "zone-1"}])
        a, b = self.go("ana"), self.go("ben"); self.answer(b, "failed"); self.assertEqual(self.P.badges, {}); self.answer(a); self.assertEqual([x["holder"] for x in self.P.badges.values()], ["ana"]); self.assertEqual(opened, [(self.m, "zone-1")]); self.assertEqual(self.P.lacks(self.m, "ana", 100), ["insurance"])
        self.assertEqual(self.ran("check-passed-next-step")[0]["did"], {"checks": 1, "done": 4, "left": 0}); self.assertIsNone(self.W.follow(self.m, a))

    def test_waiting_goes_up_and_is_never_decided(self):
        c = self.go(); self.answer(c, "unclear"); H = 3600; self.assertNotIn("check-please-check-escalate", self.tick("hourly", T0 + 23 * H)); self.assertEqual(self.tick("hourly", T0 + 25 * H)["check-please-check-escalate"]["moved_up"], 1)
        self.assertEqual(self.k.desk(self.m, "reviewer")[0]["with"], "manager"); [self.tick("hourly", T0 + (25 + 25 * i) * H) for i in range(1, 6)]; self.assertEqual((self.k.desk(self.m, "owner")[0]["with"], self.state(c)), ("owner", "review")); self.assertEqual({a["detail"]["to"] for a in self.alerts("check_waits_too_long")}, {"manager", "owner"})

    def test_withdrawn_and_not_me(self):
        c = self.go(); self.answer(c); self.k.withdraw("ana", c, T0 + 90); self.assertEqual(len(self.got("hr", "check_withdrawn")), 1)
        d = self.go("ben"); self.k.not_me("ben", d, T0 + 91); self.assertEqual(self.got("hr", "check_stopped")[0]["record"], d); r = self.ran("check-not-me")[0]["did"]; self.assertRegex(r["report"], "^LORPT-"); self.assertEqual(r["check"], d)

    def test_a_shared_device_is_shown_to_a_person(self):
        mk = {"device": self.k.mark(self.m, "phone-1")}
        for who in ("a1", "a2", "a3", "a4"): self.answer(self.go(who, marks=mk))
        self.assertEqual([self.state(c) for c in self.k.cases].count("review"), 4 - [self.state(c) for c in self.k.cases].count("passed")); self.assertTrue(self.alerts("check_shared")); self.assertNotIn("phone-1", json.dumps(self.alerts("check_shared")))


class Papers(Auto):
    def test_papers_accesses_and_inspections(self):
        d0 = 20_833; t = lambda d: d * D + 43_200; self.P.need(self.m, "owner", "riders", ["insurance"]); self.P.join(self.m, "ana", "riders", "sw"); x = self.P.add(self.m, "ana", "insurance", "f" * 8, d0 + 7, "ana"); self.P.decide(self.m, "mia", "manager", x, True, day=d0)
        self.assertEqual(self.tick("daily", t(d0))["check-paper-expiry"]["ending"], 1); self.assertEqual((self.got("ana", "check_paper_ending")[0]["facts"]["days"], self.got("ana", "check_paper_ending")[0]["lang"]), (7, "sw")); r = self.tick("daily", t(d0 + 7))["check-paper-expiry"]; self.assertEqual((r["ending"], r["stopped"]), (0, 1)); self.assertEqual(len(self.got("ana", "check_mark_removed")), 1)
        i = self.P.item(self.m, "owner", "Pump 3", "pump", [{"id": "sealed"}], 90, ["mia"], d0 + 12); r = self.tick("daily", t(d0 + 9))["check-inspection-due"]; self.assertEqual(r["visits"], [{"item": i, "day": d0 + 12}]); self.assertNotIn("check-inspection-due", self.tick("daily", t(d0 + 10)))
        self.assertEqual(self.tick("daily", t(d0 + 12))["check-inspection-due"]["overdue"], [i]); self.assertIn("check-inspection-due", [x["automation"] for x in self.x.drafts(self.m)])

    def test_an_access_round_opens_each_quarter_and_pauses_the_quiet_ones(self):
        a, b = self.P.grant(self.m, "owner", "ana", "stock room", "mia"), self.P.grant(self.m, "owner", "ben", "safe", "mia"); r = self.tick("quarterly", T0)["check-access-review"]["round"]; self.assertEqual(self.tick("quarterly", T0 + 80 * D), {}); self.P.answer(r, "mia", a, True)
        self.tick("daily", T0 + 13 * D); self.assertEqual(self.P.access[b]["state"], "on"); self.tick("daily", T0 + 14 * D + 1); self.assertEqual((self.P.access[a]["state"], self.P.access[b]["state"]), ("on", "paused")); self.assertEqual((len(self.got("ben", "check_access_paused")), self.got("ana", "check_access_paused")), (1, []))

    def test_a_leaver_stops_after_the_last_day(self):
        import datetime; self.p.billing.set_plan(self.m, "lynkhr", "pro"); sid = self.p.hr.add(self.m, "owner", next(iter(__import__("core.hr", fromlist=["HR"]).HR["workers"])), "2026-01-05", "Ana"); u = self.p.hr.staff[sid]["uuid"]
        b = self.P.badge(self.m, "owner", sid, "staff"); today = datetime.date.today(); say = lambda d: self.p.c.store.append(self.m, "server", "StaffLeft", {"staff_id": u, "last_day": d.isoformat()}); say(today + datetime.timedelta(3)); self.assertTrue(self.P.badges[b]["on"])
        day = (today - datetime.date(1970, 1, 1)).days; ok = lambda d: self.P.works_here(b, self.P.face(b, T0), d, T0)["yes"]; self.assertEqual((ok(day + 3), ok(day + 4)), (True, False)); self.P.day(self.m, day + 4); self.assertFalse(self.P.badges[b]["on"])
        c = self.P.badge(self.m, "owner", "mia", "staff"); self.p.shared.set_role(self.m, "mia", "manager", "boss"); self.assertTrue(self.P.badges[c]["on"]); self.p.shared.set_role(self.m, "mia", "staff" if "staff" in __import__("core.shared", fromlist=["SHARED"]).SHARED["roles"]["base"] else "viewer", "boss"); self.assertFalse(self.P.badges[c]["on"])


class Codes(Auto):
    def test_news_reaches_devices_at_once(self):
        x = self.c.issue(self.m, "receipt", {"total": 100}, now=T0); self.c.listen("till-1", self.m); self.c.listen("kiosk", None); o = self.shop("other", "Other"); self.c.listen("till-9", o); self.c.cancel(self.m, "owner", x["code"], "wrong", T0 + 5)
        self.assertEqual([len(self.c.ears[k]["inbox"]) for k in ("till-1", "kiosk", "till-9")], [1, 1, 0]); self.assertEqual(self.ran("check-document-changed")[0]["did"]["devices"], 2)

    def test_a_ticket_twice_and_a_copied_label(self):
        e = self.c.series(self.m, "ticket", {"title": "Final"}, 5, day="2027-01-15", now=T0); k = self.c.item(e, 1)["code"]; [self.c.use(self.m, k, g, g, now=T0 + i, today="2027-01-15") for i, g in enumerate(("gate-1", "gate-2"))]; self.assertEqual([a["detail"] for a in self.alerts("check_ticket_again")], [{"where": "gate-2"}])
        b = self.c.batch(self.m, "Tea", "B1", 10, now=T0); y = self.c.item(b, 3)["code"]; [self.c.check(y, device=f"d{i}", now=T0 + i) for i in range(60)]; self.assertEqual(len(self.alerts("check_label")), 1)

    def test_a_copied_badge(self):
        P = self.p.check_papers; n = P.badges[P.badge(self.m, "owner", "kofi", "agent")]["number"]
        for w in ("a", "b", "c", "d"): P.ask(n, w, 1, "1", T0)
        self.assertEqual([a["detail"] for a in self.alerts("check_badge_copied")], [{"kind": "agent"}])


class Time(Auto):
    def test_quiet_checks_pictures_and_the_week(self):
        c = self.ask()["check"]; self.k.add_picture(c, "identity", "vault:1", T0); r = self.tick("daily", T0 + 30 * D); self.assertEqual((r["check-inactive-close"]["told"], r["check-id-pictures-deleted"]["pictures"]), (1, 1)); self.assertEqual((len(self.got("ana", "check_quiet_closing")), len(self.got("hr", "check_quiet_closing"))), (1, 1))
        self.assertEqual(self.tick("daily", T0 + 37 * D)["check-inactive-close"]["closed"], 1); self.assertNotIn("check-weekly-summary", self.tick("weekly", T0 + 38 * D)); self.x.set_on(self.m, "check-weekly-summary"); self.assertNotIn("check-weekly-summary", self.tick("weekly", T0 + 60 * D))
        self.answer(self.go("ben", now=T0 + 70 * D), now=T0 + 70 * D); self.assertEqual({k: v for k, v in self.tick("weekly", T0 + 71 * D)["check-weekly-summary"].items() if v and k not in ("automation", "level")}, {"asked": 1, "passed": 1})

    def test_pictures_go_even_when_the_automation_is_off(self):
        c = self.ask()["check"]; self.k.add_picture(c, "identity", "vault:1", T0); self.x.set_off(self.m, "check-id-pictures-deleted"); self.tick("daily", T0 + 30 * D); self.assertIsNone(self.k.cases[c]["steps"]["identity"]["picture"])

    def test_a_business_sets_its_own_quiet_time(self):
        with self.assertRaises(ValueError): self.flow(["identity"], quiet_days=3)
        c = self.ask(f=self.flow(["identity"], quiet_days=10))["check"]; self.assertEqual(self.k.tick(T0 + 10 * D)["told"], [c]); self.assertEqual(self.k.tick(T0 + 17 * D)["closed"], [c])


class Money(Auto):
    def test_plan_lines_are_told_once(self):
        o = self.shop("free.shop", "Free Shop"); f = self.k.set_flow(o, "owner", {"name": "A", "steps": ["identity"], "keep_months": 1, "payer": "business"}); [self.ask(f"p{i}", f, m=o) for i in range(25)]
        self.assertEqual([(a["detail"]["percent"], a["detail"]["used"]) for a in self.alerts("check_plan_use", o)], [(80, 20), (100, 25)]); [self.c.issue(o, "file", file="a" * 64, own=False, now=T0) for _ in range(3)]; self.assertEqual(len(self.alerts("check_plan_use", o)), 2)
        self.c.issue_many(o, "file", [{"file": "a" * 64}] * 97, now=T0); self.assertEqual([a["ref"] for a in self.alerts("check_plan_use", o)], ["cases", "cases", "codes", "codes"])

    def test_fees_wait_for_the_link_and_are_drafted_once(self):
        self.answer(self.go()); self.assertNotIn("check-partner-fee", self.tick("daily", T0 + D)); self.p.shared.set_link(self.m, "check-acc", True, "boss"); r = self.tick("daily", T0 + 2 * D)["check-partner-fee"]; self.assertEqual((r["checks"], r["price_cents"], r["share_cents"]), (1, 120, 12))
        self.assertEqual(self.p.books.bills[r["bills"][0]]["state"], "draft"); self.assertNotIn("check-partner-fee", self.tick("daily", T0 + 3 * D)); self.assertNotIn('"first"', json.dumps([e["payload"] for e in self.p.c.store.since(self.m)]))

    def test_a_person_who_pays_leaves_nothing_in_the_books(self):
        f = self.flow(["identity"], payer="person"); c = self.ask(f=f)["check"]; self.k.agree("ana", c, fee_seen=132, now=T0); self.answer(c); self.assertEqual(self.k.unbooked(self.m), [])

    def test_the_cap_is_told_once_a_month(self): self.k.set_cap(self.m, "owner", 132); self.go("a"); self.go("b"); self.go("c"); self.assertEqual([a["detail"]["cap_cents"] for a in self.alerts("check_cap")], [132])


class Watch(Auto):
    def add(self, who, months=12, **k): return self.W.watch(self.m, "boss", "owner", who, self.f, "RW", "Still right", months, now=T0, **k)

    def test_a_recheck_is_prepared_and_a_person_starts_it(self):
        a, b = self.add("ana", 3), self.add("ben"); self.assertNotIn("check-recheck", self.tick("daily", T0 + 89 * D)); r = self.tick("daily", T0 + 90 * D)["check-recheck"]; self.assertEqual(r["checks"], 1); self.assertEqual(self.k.cases, {}); self.assertNotIn("check-recheck", self.tick("daily", T0 + 91 * D))
        with self.assertRaises(PermissionError): self.W.start(self.m, "joe", "staff", r["draft"], T0 + 91 * D)
        self.assertEqual(self.W.start(self.m, "mia", "manager", r["draft"], T0 + 91 * D), {"asked": 1, "left": []}); [c] = self.k.cases; self.assertEqual((self.state(c), self.k.requests), ("asked", {})); self.assertEqual(self.W.rows[a]["next"], T0 + 181 * D)
        self.tick("daily", T0 + 98 * D); self.assertEqual(len(self.got("ana", "check_recheck_waiting")), 1); self.k.agree("ana", c, now=T0 + 99 * D); self.answer(c, now=T0 + 99 * D); self.tick("daily", T0 + 100 * D); self.tick("daily", T0 + 101 * D); self.assertEqual([x["detail"] for x in self.alerts("check_round_done")], [{"asked": 1, "passed": 1}])

    def test_the_registry_only_prepares(self):
        a = self.add("firm"); self.assertEqual(self.W.changed("firm", "new_director", "RG-1", T0), 1); self.assertEqual(self.W.changed("firm", "new_director", "RG-1", T0 + 9), 0); self.assertEqual(self.alerts("check_registry")[0]["ref"], a); [d] = self.W.drafts.values(); self.assertEqual((d["reason"], d["watch"], self.k.cases), ("registry_change", [a], {}))
        self.assertIsNone(self.W.serious(self.m, "mia", "manager", "firm", T0 + 9))                                                              # it already waits in the first one
        with self.assertRaises(ValueError): self.W.changed("firm", "rich", "RG-2", T0)

    def test_the_yearly_round_and_the_limit(self):
        [self.add(f"p{i}") for i in range(4)]; self.assertEqual(self.tick("yearly", T0 + D)["check-yearly-round"]["checks"], 4); self.p.billing.set_plan(self.m, "lynkcheck", "free")
        with self.assertRaises(PermissionError): self.add("p9")
        self.assertEqual(self.tick("yearly", T0 + 400 * D), {})

    def test_a_change_told_once_reaches_only_who_the_person_chose(self):
        o = self.shop("other", "Other"); f = self.k.set_flow(o, "owner", {"name": "A", "steps": ["identity"], "keep_months": 12, "payer": "business"}); a = self.go("ana"); self.answer(a); b = self.k.ask(o, "hr", "staff", f, "ana", "RW", "Home", now=T0)["check"]; self.k.agree("ana", b, reuse=["identity"], now=T0)
        r = self.W.update("ana", "identity_paper", T0 + D); self.assertEqual([x[1] for x in r["who"]], ["Mama's Kitchen", "Other"]); self.assertEqual(self.got("ana", "check_update_offer")[0]["facts"]["businesses"], 2); self.assertIsNone(self.k._good("ana", "identity", T0 + D)); self.assertEqual(self.of("CheckDetailShared", o), [])
        with self.assertRaises(ValueError): self.W.share("ben", r["update"], [o], T0 + D)
        self.assertEqual(self.W.share("ana", r["update"], [o], T0 + D), 1); self.assertEqual((len(self.of("CheckDetailShared", o)), self.of("CheckDetailShared")), (1, [])); self.assertEqual(self.k.cases[b]["steps"]["identity"]["until"], T0 + D)

    def test_a_helper_stays_inside_its_permission(self):
        i, key = self.W.helper(self.m, "owner", "Payroll bot", ["ask_check"], T0 + 30 * D, 2, T0); ok = lambda k=key, a="ask_check", t=T0: self.W.helper_may(i, k, a, t)["result"]; self.assertEqual([ok(), ok(), ok()], ["passed", "passed", "not_passed"]); self.assertEqual(ok(t=T0 + D), "passed")
        self.assertEqual((ok("wrong"), ok(a="issue_code", t=T0 + 2 * D), ok(t=T0 + 31 * D)), ("not_passed",) * 3); self.assertEqual([a["detail"]["why"] for a in self.alerts("check_helper")], ["over_limit", "not_allowed", "ended"]); self.assertNotIn(key, json.dumps(self.W.helpers[i], default=str))
        with self.assertRaises(ValueError): self.W.helper(self.m, "owner", "Bot", ["decide"], T0 + D, 1, T0)


if __name__ == "__main__": unittest.main()
