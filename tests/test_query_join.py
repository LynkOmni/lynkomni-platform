"""LynkQuery on the real platform, joined by one line (services/query_join.py): the page of a signed-in person, LynkMap, LynkMarket, LynkFlow,
LynkAPI and leaving. The registers do not carry LynkQuery yet, so the test puts its lines in place for itself."""
import json
import os
import sys
import unittest
import uuid
from collections import Counter
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import api_fields as F, developers as D  # noqa: E402
from services import billing, flow, query as Q, query_api as QA, query_join as J, switches as SV  # noqa: E402
from tests.test_query_screen import web  # noqa: E402

T, S, AT = 1798156800, "bakery.example", (-1_950_000, 30_060_000)


def lines():
    """LynkQuery's lines of the registers, until Lynk Build M puts them there: [(register, what joins it)]."""
    a = billing.APPROVED_PLANS["lynkquery"]
    return [(billing.FAMILIES, {"lynkquery": ("LynkOmni Search Research", a["name"], billing.MT, a["prices"], "growth", False)}), (billing.SERVICES, {"lynkquery": billing.MT}), (flow.REGISTER, {x["id"]: x for x in Q.REG["automations"]}),
            (D.APIS, {"query": QA.MINE["row"]}), (SV.HOME, {"lynkquery": "query"}), *((F.F[k], v) for k, v in QA.MINE["fields"].items())]


def person(p, who, name, user):
    p.account.db.execute("insert into acct_people values(?,?,?,?,?,?,0)", (who, "x" + user, user, "en", "active", None)); p.account.db.execute("insert into acct_display_names values(?,?,null,?,1)", (who, name, T))


class Joined(unittest.TestCase):
    registered = True

    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        if self.registered:
            for where, more in lines():
                x = mock.patch.dict(where, more); x.start(); self.addCleanup(x.stop)
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.j = J.join(self.p, web); self.n = 0
        self.p.business.create(self.m, "Bakery", "shop", "XX", "USD", now=T)
        for who, role in (("ama", "owner"), ("joel", "manager"), ("keza", "staff"), ("abe", "auditor")): self.p.shared.set_role(self.m, who, role, "platform")

    def person(self, *a): person(self.p, *a)

    def page(self, who, kind=None, data=None, ask=None, m=None, now=T, **k):
        self.n += 1; b = {"visit": ("a1b2c3d4e5f60718293a4b5c6d7e8f90"), "site": S, "changes": [{"seq": self.n, "at": now, "kind": kind, "data": {"site": S, **data}}] if kind else [], "asks": [{"id": self.n, "kind": ask, "data": {"site": S}}] if ask else [], **k}
        return self.j.call(who, m or self.m, "phone", b, now)

    def begin(self, tier="pro"):
        self.p.billing.set_plan(self.m, "lynkquery", tier); self.j.q.add_site(self.m, f"https://{S}/")


class Off(Joined):
    registered = False

    def test_before_the_registers_carry_it_the_line_does_nothing(self):
        self.assertIsNone(self.j); self.assertFalse(hasattr(self.p, "query")); self.assertFalse([a for a in self.p.flow.handlers if a.startswith("query-")])


class On(Joined):
    def test_a_person_sees_what_their_role_in_the_business_allows(self):
        self.begin(); r = self.page("ama"); self.assertEqual((r["state"], r["site"], r["screen"]["kept"]["role"]), ("ok", S, "owner"))
        self.assertEqual(self.page("abe")["screen"]["kept"]["role"], "viewer", "an auditor reads only")
        self.assertEqual(self.page("abe", "word", {"word": "rye", "on": True})["changes"][0]["state"], "failed")
        for who, m in (("stranger", self.m), ("ama", str(uuid.uuid4()))): r = self.page(who, m=m); self.assertEqual((r["state"], r["screen"]), ("closed", None))
        self.p.shared.set_role(self.m, "keza", "auditor", "ama"); self.assertEqual(self.page("keza")["screen"]["kept"]["role"], "viewer", "a changed role counts at once")

    def test_who_wrote_a_fix_never_approves_it_even_under_a_new_name(self):
        self.person("ama", "Ama", "ama.k"); self.person("joel", "Ama", "ama.b"); self.person("keza", "Keza", "keza"); self.begin()
        self.assertEqual(self.j.team(self.m), [("Ama", "owner"), ("Ama @ama.b", "manager"), ("Keza", "staff"), ("abe", "viewer")], "two people of one name are told apart")
        w = self.j.q.site; a = w.whose(self.m, "Ama"); self.p.account.db.execute("update acct_display_names set name='Ama K.' where person='ama'"); self.assertIn(("Ama K.", "owner"), self.j.team(self.m)); self.assertEqual(w.whose(self.m, "Ama K."), a)
        self.p.account.db.execute("update acct_display_names set name='Ama' where person='keza'"); self.assertIn(("Ama @keza", "staff"), self.j.team(self.m), "a name somebody left is not free")
        self.assertTrue(w.others(self.m, "Ama")); self.p.shared.set_role(self.m, "joel", "staff", "ama"); self.assertFalse(w.others(self.m, "Ama"), "alone, she may")

    def test_its_places_in_lynkmap_and_its_shop_in_lynkmarket(self):
        self.begin(); self.p.billing.set_plan(self.m, "lynkmap", "plus"); self.p.map_cloud.put(self.m, "branch", "Bakery Bread", AT, public=True, now=T)
        self.assertEqual(self.page("ama", "near", {"word": "bread", "on": True})["changes"][0]["state"], "accepted"); b = self.page("ama")["screen"]["world"]["near"]["words"][0]["branches"][0]; self.assertEqual(b["spots"], [1] * 49, "the only one there is")
        k = self.p.market; k.set_shop(self.m, own={"rule": "fixed", "fee": 0, "by": "own_rider"}, show_offers=True); rye = k.put(self.m, "Rye bread", "pantry", 30000, on_hand_milli=0, now=T)
        for i in range(5): k.looked_for("rye bread", [rye], f"v{i}", now=T)
        for i in range(4): k.looked_for("secret cake", [rye], f"v{i}", now=T)
        self.p.flow.tick("weekly", [self.m], now=T); l = self.j.q.db.execute("select word, value from qy_fig where owner=? and source='lynkomni_searches'", (self.m,)).fetchall(); self.assertEqual(l, [("rye bread", 5)], "four people are too few")
        self.assertEqual(self.page("ama")["screen"]["world"]["shop"]["out"], ["Rye bread"])

    def test_a_whole_check_runs_by_lynkflow_alone_and_a_day_of_minutes_never_reaches_the_limit(self):
        self.begin(); self.assertEqual(self.page("ama", ask="check")["asks"][0]["state"], "accepted")
        for i in range(1, 1441): self.p.flow.tick("minutely", [self.m], now=T + 60 * i)
        self.assertFalse(self.j.q.check.running(self.m, S)); w = self.page("ama", now=T + 90_000)["screen"]["world"]; self.assertGreater(len(w["findings"]), 0)
        kinds = [e["payload"]["kind"] for e in self.p.c.store.of(self.m, "AlertSent")]; self.assertNotIn("automation_limited", kinds); self.assertLess(self.p.flow.runs_on_day(self.m, "query-crawl", T + 60), 2)

    def test_every_kind_of_clock_starts_all_of_them_and_a_month_is_told_once(self):
        self.begin("max"); ran = []; real = dict(self.p.flow.handlers)
        for a, fn in real.items():
            if a.startswith("query-"): self.p.flow.handlers[a] = lambda f, m, p, t, a=a, fn=fn: (ran.append(a), fn(f, m, p, t))[1]
        self.j.q.keep.apply(self.m, "Ama", "owner", "p", [{"seq": 1, "at": T, "kind": "word", "data": {"site": S, "word": "rye", "on": True}}], T)
        for a in ("query-client-reports", "query-own-reports"): self.p.flow.set_on(self.m, a)          # off until somebody wants them
        for kind in ("minutely", "hourly", "daily", "weekly", "monthly"): self.p.flow.tick(kind, [self.m], now=T)
        clocks = {a["id"] for a in Q.REG["automations"] if a["trigger"].startswith("schedule:")}; self.assertEqual(clocks - set(ran), {"query-three-things"}, "that one is the device's own")
        self.assertEqual({a["trigger"] for a in Q.REG["automations"] if a["id"] in clocks}, {f"schedule:{k}" for k in ("minutely", "hourly", "daily", "weekly", "monthly")})
        n = len(self.j.q.drafts(self.m)); self.p.flow.tick("monthly", [self.m], now=T + 2 * Q.DAY); self.assertEqual(len(self.j.q.drafts(self.m)), n)

    def test_the_published_lists_of_robots_are_read_once_for_everybody(self):
        self.begin(); asked, was = Counter(), self.j.q.visit; self.j.q.visit = lambda a: (asked.update([a]), was(a))[1]
        from services.query_see import LISTS
        self.p.flow.tick("weekly", [self.m, "other", "third"], now=T); self.assertEqual({u: asked[u] for u in LISTS.values()}, dict(Counter(LISTS.values())), "one website publishes one list for two robots")

    def test_googles_own_figures_come_by_themselves_and_show_on_the_page(self):
        from services.query_partners import SandboxSearchFigures
        self.begin(); q = self.j.q; src = q.google.source = SandboxSearchFigures(S); q.db.execute("update qy_site set proven=1"); self.p.flow.tick("hourly", [self.m], now=T); self.assertEqual(src.asked, [], "nothing before the owner agreed")
        with self.assertRaises(PermissionError): self.j.google("joel", self.m, S, True, "secret://google")
        with self.assertRaises(PermissionError): self.j.google("nobody", self.m, S, True, "secret://google")
        self.j.google("ama", self.m, S, True, "secret://google"); self.p.flow.tick("hourly", [self.m, "other"], now=T + 3600); self.assertEqual(q.db.execute("select owner, count(*) from qy_gday group by owner").fetchall(), [(self.m, 10)])
        x = self.page("ama")["screen"]; self.assertEqual((x["kept"]["sites"][0]["gstate"], x["kept"]["sites"][0]["google"]), ("on", True)); self.assertEqual([(w["word"], w["now"], w["click_bp"]) for w in x["world"]["words"]], [("birthday cake", 50, 1000), ("fresh bread", 30, 1000), ("rye bread", 40, 1000)], "what people already find the website for shows before anything is followed"); self.assertNotIn("secret://", str(x))
        src.why = "key"
        for h in (2, 3): self.p.flow.tick("hourly", [self.m], now=T + h * 3600)
        self.assertEqual(self.page("ama")["screen"]["kept"]["sites"][0]["gstate"], "key"); told = [e for e in self.p.c.store.of(self.m, "AlertSent") if e["payload"].get("kind") == "query_source_stopped"]; self.assertEqual(len(told), 1); self.assertNotIn("bread", str(told))

    def test_lynkrian_writes_the_drafts_once_its_server_runs(self):
        self.assertIsNone(self.j.q.write.writer, "no server, no writer"); seen = []
        class Model:
            def ask(s, prompt, more=None): seen.append(prompt["system"]); yield "Umugati mwiza."
        self.p.rian_model = Model(); j = J.join(self.p, web); self.p.billing.set_plan(self.m, "lynkquery", "pro"); j.q.add_site(self.m, f"https://{S}/")
        self.assertEqual(j.q.write.draft(self.m, "staff", S, {"word": "umugati", "lang": "rw", "parts": ["Igiciro"], "words_low": 50, "words_high": 80}, T)["text"], "Umugati mwiza."); self.assertIn("Write in Kinyarwanda.", seen[0])

    def test_the_owner_ends_every_connection_also_offline_and_the_key_is_forgotten(self):
        self.begin(); q = self.j.q; gone = []; q.let_go = gone.append; q.db.execute("update qy_site set proven=1"); q.connect_google(self.m, S, "owner", True, "secret://google"); q.db.execute("insert into qy_ai values(?,'a','A','secret://ai','ama',?,10,'on')", (self.m, T)); key = q.logs.make_key(self.m, "owner", "ama", S, T)
        self.assertEqual((self.page("ama")["screen"]["kept"]["sites"][0]["logs"], self.page("ama")["screen"]["kept"]["sites"][0]["google"]), (True, True))
        cut = lambda who="ama", **d: (lambda c: c["why"] or c["state"])(self.page(who, "cut", d)["changes"][0]); self.assertEqual(cut("joel", what="google"), "not_allowed")
        self.assertEqual([cut(what="google"), cut(what="ai", assistant="a"), cut(what="log"), cut(what="log"), cut(what="ai", assistant="a"), cut(what="google"), cut(what="x")], ["accepted"] * 3 + ["already_done"] * 3 + ["not_complete"])
        self.assertEqual(gone, ["secret://google", "secret://ai"]); self.assertIsNone(q.logs.receive(key, b"x", now=T)); x = self.page("ama")["screen"]; self.assertEqual((x["kept"]["sites"][0]["logs"], x["kept"]["sites"][0]["google"], x["world"]["ai"]["accounts"]), (False, False, []))

    def test_the_api_answers_and_a_business_that_leaves_leaves_nothing(self):
        self.assertEqual(self.j.permissions, sorted(QA.MINE["row"]["scopes"])); self.begin(); self.page("ama", ask="check"); gone = []; self.j.q.let_go = gone.append; self.j.q.db.execute("update qy_site set google_ref='secret://google'"); self.j.gone(self.m); self.assertEqual(gone, ["secret://google"]); db = self.j.q.db
        for t, in db.execute("select name from sqlite_master where type='table' and name like 'qy_%'").fetchall():
            if "owner" in {r[1] for r in db.execute(f"pragma table_info({t})")}: self.assertEqual(db.execute(f"select count(*) from {t} where owner=?", (self.m,)).fetchone()[0], 0, t)


if __name__ == "__main__":
    unittest.main()
