"""What LynkQuery keeps in the cloud: a device's offline changes once each, clashes, plans, roles, goals, seasons, clients. Worked by hand."""
import json
import os
import sys
import time
import unicodedata
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_keep as K  # noqa: E402
from services.query_partners import SandboxTextWriter  # noqa: E402
from tests.test_query import platform  # noqa: E402

T = 1798156800                                                   # 25 December 2026, 00:00 UTC
SITE = "bakery.example"


class Keep(unittest.TestCase):
    def setUp(self):
        self.p = platform("plus"); self.q = Q.QueryCloud(self.p); self.k = self.q.keep; self.n = {}
        self.go("site", {"address": SITE})

    def go(self, kind, data, who="Ama", role="owner", device="phone", at=T, owner="m", now=T):
        self.n[device] = self.n.get(device, 0) + 1
        r = self.k.apply(owner, who, role, device, [{"seq": self.n[device], "at": at, "kind": kind, "data": data}], now)[0]
        return r["why"] or r["state"]

    def test_the_later_change_stays_whatever_arrives_last(self):
        """Ama changes something at 200; what Keza did offline at 100 arrives after it. For every kind that sets or takes away one thing."""
        from services.query_keep import ONE
        F, n = f"https://{SITE}/", [0]
        def go(kind, at, who="Ama", **d): n[0] += 1; r = self.k.apply("m", who, "owner", who, [{"seq": n[0], "at": at, "kind": kind, "data": {"site": SITE, **d}}], T)[0]; return r["why"] or r["state"]
        go("follow", T - 900, words=["rye"]); self.q.db.execute("update qy_site set proven=1"); self.q.db.execute("insert into qy_found values('m',?,?,'title_missing','{}','high',0,0,'open',0,0,null)", (SITE, F)); pairs = {
            "meaning": dict(word="rye", lines=[["bread", ["flour"]]]), "sheet": dict(name="Hill", note="", parts=["visits"], monthly=False), "tone": dict(word="fresh", good=True), "announce": dict(on=True), "limit": dict(places=4), "tag": dict(word="rye", tag="new", on=True), "club": dict(on=True), "name": dict(name="Ama's", mine=True),
            "question": dict(question="Who bakes rye?", fact=None), "law": dict(page=F + "a", on=True), "aside": dict(id="title_missing", page="", why="Online only", on=True), "scope": dict(leave=["/tag"], most=None, every="week"), "rule": dict(part="/shop", how="say", words="Free"), "bunch": dict(name="Shop", begins=["/shop"]), "mark": dict(day="2026-12-01", text="New oven"), "listing": dict(address="https://map.example/a"), "site_out": dict(on=True), "counter": dict(on=True)}
        for kind, d in pairs.items():
            self.assertEqual(go(kind, T - 100, **d), "accepted", kind); self.assertEqual(go(kind if kind + "_out" not in ONE else kind + "_out", T - 200, "Keza", **{**d, **({"on": False} if "on" in d else {})}), "newer_kept", kind)
        self.assertEqual(self.q.db.execute("select places from qy_limit").fetchone(), (4,)); self.assertEqual(go("limit", T - 50, "Keza", places=9), "accepted"); self.assertEqual(self.q.db.execute("select places from qy_limit").fetchone(), (9,))
        self.assertEqual(go("unfollow", T - 100, word="rye"), "accepted"); go("follow", T - 200, "Keza", words=["rye", "oats"]); self.assertEqual({w["word"] for w in self.k.words("m")} & {"rye", "oats"}, {"oats"}, "a word let go since does not come back"); go("follow", T - 50, "Keza", words=["rye"]); self.assertIn("rye", {w["word"] for w in self.k.words("m")})

    def test_a_persons_own_home(self):
        """Kept for the person alone, by every role, in no list of who changed what; the later choice stays."""
        n = [0]
        def go(who, role, cards, at=T): n[0] += 1; r = self.k.apply("m", who, role, who, [{"seq": n[0], "at": at, "kind": "home", "data": {"cards": cards}}], T)[0]; return r["why"] or r["state"]
        before = len(self.k.history("m")); self.assertEqual(self.k.home("m", "Ama"), []); self.assertEqual(go("Ama", "owner", ["news", "web", "three"]), "accepted"); self.assertEqual(go("Lina", "viewer", ["health"]), "accepted"); self.assertEqual(go("Cora", "client", ["health", "news"]), "accepted")
        self.assertEqual((self.k.home("m", "Ama"), self.k.home("m", "Lina"), self.k.home("m", "Keza")), (["news", "web", "three"], ["health"], [])); self.assertEqual(go("Ama", "owner", ["report"], T - 50), "newer_kept")
        for bad in (["news", "news"], ["secret"], "news", [1]): self.assertEqual(go("Ama", "owner", bad), "not_complete", bad)
        self.assertEqual(go("Ama", "owner", []), "accepted"); self.assertEqual(self.k.home("m", "Ama"), []); self.assertEqual(len(self.k.history("m")), before); self.q.forget("m"); self.assertEqual(self.k.home("m", "Lina"), [])

    def test_parts_a_person_keeps_at_hand(self):
        n = [0]
        def go(who, parts, at=T): n[0] += 1; r = self.k.apply("m", who, "viewer", who, [{"seq": n[0], "at": at, "kind": "pins", "data": {"parts": parts}}], T)[0]; return r["why"] or r["state"]
        before = len(self.k.history("m")); self.assertEqual(go("Lina", ["site:qy_twin", "ranks:qy_vy"]), "accepted"); self.assertEqual((self.k.pins("m", "Lina"), self.k.pins("m", "Ama")), (["site:qy_twin", "ranks:qy_vy"], [])); self.assertEqual(go("Lina", [], T - 5), "newer_kept")
        for bad in (["site:qy_a"] * 2, ["qy_a"], ["site:<b>"], "x", [f"site:qy_{i}" for i in range(7)]): self.assertEqual(go("Lina", bad), "not_complete", bad)
        self.assertEqual(len(self.k.history("m")), before); self.q.forget("m"); self.assertEqual(self.k.pins("m", "Lina"), [])

    def test_both_prices_of_a_click_and_how_many_advertise(self):
        row = lambda *x: self.go("figures", {"source": "planner_file", "rows": [["rye", 90, *x]]})
        self.assertEqual([row("2026-12-01", 80, 20, 1), row("2026-11-01", 70, 10, 3)], ["accepted"] * 2); self.assertEqual({k: v for k, v in self.k.figures("m", "rye")[0].items() if k in ("price", "low", "comp")}, {"price": 80, "low": 20, "comp": 1}, "an older file never replaces a newer one")
        self.assertEqual(row("2026-12-02", None, None, 3), "accepted"); self.assertEqual({k: v for k, v in self.k.figures("m", "rye")[0].items() if k in ("price", "low", "comp")}, {"comp": 3})
        for bad in ((80, 90, 1), (None, 20, 1), (80, 20, 4), (80, 1.5, 1), (0,), (80, 20, 1, 1)): self.assertEqual(row("2026-12-03", *bad), "not_complete", bad)

    def test_a_hidden_group_and_a_city(self):
        for on, want in ((True, ["cake"]), (True, ["cake"]), (False, [])): self.assertEqual(self.go("apart", {"site": SITE, "term": "Cake", "on": on}), "accepted"); self.assertEqual([x for x, in self.q.db.execute("select term from qy_apart")], want)
        self.assertEqual(self.go("apart", {"site": SITE, "term": "cake", "on": True}, role="viewer"), "not_allowed"); self.assertEqual(self.go("apart", {"site": SITE, "term": "", "on": True}), "not_complete")
        row = lambda land: self.go("figures", {"source": "planner_file", "country": land, "rows": [["rye", 90, "2026-12-01"]]})
        self.assertEqual([row(x) for x in ("RW:Kigali", "FR:Saint-Étienne", "RW", "", "RW:", "Kigali", "RW:a@b", "RW:" + "x" * 41)], ["accepted"] * 4 + ["not_complete"] * 4); self.assertIn("RW:Kigali", [x.get("country") for x in self.k.figures("m", "rye")])

    def test_one_form_of_a_word(self):
        for raw, form, why in json.load(open(os.path.join(ROOT, "contract", "vectors", "query-words.v1.json"), encoding="utf-8"))["words"]:
            self.assertEqual(K.fault(raw), why, raw)
            if form is not None: self.assertEqual(K.norm(raw), unicodedata.normalize("NFKC", form), raw)

    def test_a_change_sent_twice_counts_once_and_a_failed_one_leaves_nothing(self):
        l = [{"seq": 11, "at": T, "kind": "follow", "data": {"site": SITE, "words": ["Rye Bread", "rye bread", "ama@x.example"]}}, {"seq": 10, "at": T, "kind": "client", "data": {"id": "c1", "name": "Hill Bread"}},
             {"seq": 12, "at": T, "kind": "follow", "data": {"site": "other.example", "words": ["x"]}}, {"seq": 13, "at": T, "kind": "erase", "data": {}}, {"seq": 14, "at": T, "kind": "goal", "data": {}}]
        first = self.k.apply("m", "Ama", "owner", "tablet", l, T)
        self.assertEqual([(x["seq"], x["why"] or x["state"]) for x in first], [(10, "accepted"), (11, "accepted"), (12, "not_found"), (13, "not_known"), (14, "not_complete")])
        self.assertEqual(self.k.apply("m", "Ama", "owner", "tablet", l, T + 99), first)
        self.assertEqual([w["word"] for w in self.k.words("m")], ["rye bread"]); self.assertEqual(len(self.k.history("m")), 3)   # the website, the client and the word
        with self.assertRaises(ValueError): self.k.apply("m", "Ama", "owner", "tablet", [{"seq": i} for i in range(501)], T)

    def test_what_a_device_sends_is_what_the_cloud_takes(self):
        self.p.billing.tier = lambda o, f: "pro"; l = json.load(open(os.path.join(ROOT, "contract", "vectors", "query-changes.v1.json"), encoding="utf-8"))["changes"]
        self.k.q.write.writer = SandboxTextWriter(); self.k.q.site.faces("shop", "ama-cafe.example", [{"address": "https://ama-cafe.example/rye", "title": "Rye", "desc": "", "h1": "Rye bread in Kigali every day", "status": 200, "hops": 0, "hidden": False}])
        self.assertEqual({x["state"] for x in self.k.apply("shop", "Ama", "owner", "phone", l, T)}, {"accepted"}); self.assertEqual({c["kind"] for c in l}, set(K.KINDS) - {"tags", "rename", "wording", "pins", "cites", "cites_out", "cap", "refollow", "askwho", "tagrule", "carry", "watching", "stall", "stall_out", "view", "view_out", "view_tell", "view_seen", "aim", "site_rest", "soon", "half", "matter", "daily", "wish", "wish_out", "lookat", "board", "board_out", "show_out", "pass_out", "advertiser", "apart", "writing", "writing_out", "home", "scope", "rule", "rule_out", "bunch", "bunch_out", "aside", "unfollow", "counter", "harm", "near", "client_send", "client_out", "guest_out", "decided", "cut", "looked"})
        self.assertEqual([c["websites"] for c in self.k.clients("shop")], [["hill.example"]]); self.assertEqual([g["kind"] for g in self.k.goals("shop", T)], ["visits"]); self.assertEqual(self.k.figures("shop", "mandazi")[0]["value"], 1300)

    def test_who_may_and_who_is_never_let(self):
        self.assertEqual([self.go("follow", {"site": SITE, "words": ["a b"]}, "Lina", r) for r in ("viewer", "client")], ["not_allowed"] * 2)
        self.assertEqual(self.go("client", {"id": "c", "name": "X"}, "Keza", "staff"), "not_allowed"); self.assertEqual(self.go("follow", {"site": SITE, "words": ["a b"]}, "LynkAssist"), "not_allowed")
        self.assertEqual(self.go("figures", {"source": "google_console", "rows": [["a", 1, "2026-12-01"]]}), "not_allowed", "a device never writes a connected account's figures")

    def test_the_plan_holds(self):
        self.p.billing.tier = lambda o, f: "free"                 # 100 words, one website
        self.assertEqual(self.go("site", {"address": "second.example"}), "plan_limit"); self.assertEqual(self.go("site", {"address": f"https://www.{SITE}/x"}), "already_done"); self.assertEqual(self.go("site", {"address": "not a site"}), "bad_address")
        self.assertEqual(self.go("follow", {"site": SITE, "words": [f"word {i}" for i in range(130)]}), "accepted"); self.assertEqual(len(self.k.words("m")), 100)
        self.assertEqual(self.go("follow", {"site": SITE, "words": ["one more"]}), "plan_limit"); self.assertEqual(self.go("follow", {"site": SITE, "words": ["word 5"]}), "accepted", "already followed asks for no room")
        self.assertEqual(self.go("unfollow", {"site": SITE, "word": "Word 5"}), "accepted"); self.assertEqual(self.go("follow", {"site": SITE, "words": ["one more"]}), "accepted")

    def test_a_goal_for_what_visitors_do(self):
        g = {"site": SITE, "kind": "done", "word": "call", "target": 3, "by_day": "2027-03-31"}; day = time.strftime("%Y-%m-%d", time.gmtime(T)); run = self.k.db.execute
        self.assertEqual(self.go("goal", {**g, "word": "bought"}), "not_found"); self.assertEqual(self.go("goal", g), "accepted"); see = lambda: [(x["word"], x["now_x10"], x["state"]) for x in self.k.goals("m", T)]; self.assertEqual(see(), [("call", None, "no_data")])
        run("insert into qy_done values('m',?,?,'/','form',1)", (SITE, day)); self.assertEqual(see(), [("call", 0, "going")]); run("insert into qy_done values('m',?,?,'/','call',3)", (SITE, day)); run("insert into qy_done values('m',?,'2026-01-01','/','call',90)", (SITE,)); self.assertEqual(see(), [("call", 30, "reached")])
        self.assertEqual(self.go("goal_out", {"site": SITE, "kind": "done", "word": "call"}), "accepted"); self.assertEqual(self.k.goals("m", T), [])

    def test_two_devices_one_goal_the_later_change_stays(self):
        g = lambda n: {"site": SITE, "kind": "visits", "target": n, "by_day": "2027-03-31"}
        self.assertEqual(self.go("goal", g(1500), device="phone", at=T - 100), "accepted")
        self.assertEqual(self.go("goal", g(900), device="tablet", at=T - 500), "newer_kept")      # made earlier, arrived later
        self.assertEqual(self.go("goal", g(2000), device="tablet", at=T + 10 ** 6), "accepted")     # a clock ahead counts as now
        self.assertEqual(self.go("goal", g(1200), device="phone", at=T + 60, now=T + 60), "accepted"); self.assertEqual([x["target"] for x in self.k.goals("m", T)], [1200])
        self.assertEqual(self.go("goal_out", {"site": SITE, "kind": "visits"}, at=T + 61, now=T + 61), "accepted"); self.assertEqual(self.k.goals("m", T), []); self.assertEqual(self.go("goal", g(5), device="tablet", at=T + 30, now=T + 90), "newer_kept", "an older change never brings a removed goal back")
        for bad in ({"target": 0}, {"target": 1.5}, {"target": True}, {"by_day": "2026-12-25"}, {"by_day": "2027-02-30"}, {"kind": "money"}): self.assertEqual(self.go("goal", {**g(5), **bad}, at=T + 200, now=T + 200), "not_complete", bad)

    def test_goals_on_real_figures_told_once(self):
        self.q._site("m", SITE); self.q.db.execute("update qy_site set google_ref='secret://x' where owner='m'"); self.go("follow", {"site": SITE, "words": ["rye bread"]})
        self.go("goal", {"site": SITE, "kind": "visits", "target": 100, "by_day": "2026-12-31"}); self.go("goal", {"site": SITE, "kind": "place", "word": "rye bread", "target": 3, "by_day": "2027-01-31"})
        self.assertEqual([(g["kind"], g["now_x10"], g["state"]) for g in self.k.goals("m", T)], [("place", None, "no_data"), ("visits", None, "no_data")])
        self.q.db.executemany("insert into qy_visit values('m',?,?,'/','search',?,1,?)", [(SITE, "2026-11-30", "phone", 500), (SITE, "2026-12-01", "phone", 40), (SITE, "2026-12-24", "phone", 59)])
        self.k.places("m", SITE, [("Rye bread", "phone", "2026-12-24", 20, 300, 9), ("rye bread", "computer", "2026-12-24", 60, 100, 1), ("rye bread", "phone", "2026-12-01", 5, 100, 1)])
        self.assertEqual([(g["kind"], g["now_x10"], g["state"]) for g in self.k.goals("m", T)], [("place", 30, "reached"), ("visits", 990, "going")])   # (20*300 + 60*100) / 400 = 30; 40 + 59 = 99, November not in it
        a = Q.QueryAutomations(self.p, self.q); self.assertEqual(a.goals("m", {}, T), {"goals": [f"{SITE} place rye bread"]}); self.assertIsNone(a.goals("m", {}, T)); late = T + 8 * 86400
        self.assertEqual(a.goals("m", {}, late), {"goals": [f"{SITE} visits"]}); self.assertIsNone(a.goals("m", {}, late)); self.assertEqual([x[3]["kind"] for x in self.p.said], ["query_goal_reached", "query_goal_missed"])
        self.assertEqual(self.go("goal", {"site": SITE, "kind": "visits", "target": 1, "by_day": "2027-06-30"}, at=late, now=late), "accepted"); self.q.end_google("m", SITE, "owner"); self.assertIsNone(self.k.words("m")[0]["place_x10"], "ending the connection takes its figures along")
        with self.assertRaises(PermissionError): self.k.places("m", SITE, [])

    def test_where_the_followed_words_stand(self):
        """By hand, today 25 December: a 2.4 (was 12), b 3.5 is place 4 (was 3.4, place 3), c 10.4 is 10 (was 10.5, 11), d 11 (was 9), e 19 (was 55), f seen only before, g never, h not followed."""
        self.q._site("m", SITE); self.q.db.execute("update qy_site set google_ref='secret://x' where owner='m'"); self.go("follow", {"site": SITE, "words": list("abcdefg")}); now = K._today(T)
        self.assertIsNone(self.k.steps("m", SITE, list("abcdefg"), now)); day, old = "2026-12-22", "2026-11-24"
        self.k.places("m", SITE, [(w, "phone", d, x, n, 0) for d, l in ((day, (("a", 24, 5), ("b", 35, 9), ("c", 104, 7), ("d", 110, 3), ("e", 190, 1), ("h", 10, 99))), (old, (("a", 120, 1), ("b", 34, 1), ("c", 105, 1), ("d", 90, 1), ("e", 550, 1), ("f", 60, 1)))) for w, x, n in l])
        want = {"now": [1, 2, 2, 0, 0, 2], "before": [1, 2, 2, 0, 1, 1], "came": {"all": 2, "rows": [["c", 104, 105], ["a", 24, 120]]}, "left": {"all": 2, "rows": [["d", 110, 90], ["f", None, 60]]}, "near": {"all": 1, "rows": [["e", 190, 550]]}}
        self.assertEqual(self.k.steps("m", SITE, list("abcdefg"), now), want); self.assertIsNone(self.k._place("m", SITE, "f"), "not shown for 28 days: no place, never the old one"); self.assertEqual(self.k._place("m", SITE, "f", old), 60)
        self.assertEqual(self.k.steps("m", SITE, ["a"], now)["now"], [1, 0, 0, 0, 0, 0], "the words followed now"); self.assertEqual(self.k.steps("m", SITE, ["a", "h"], now)["now"], [2, 0, 0, 0, 0, 0], "a word followed since this morning")

    def test_how_much_the_places_move_from_day_to_day(self):
        """By hand, in tenths of a place: 28 days of 5, then 5 and six days of 20: 125 / 7 = 17.9 against 5 is more than usual. Nine words, or missing days, say nothing."""
        self.q._site("m", SITE); self.q.db.execute("update qy_site set google_ref='secret://x' where owner='m'"); words = [f"w{i}" for i in range(10)]; self.go("follow", {"site": SITE, "words": words}); now = K._today(T); at = lambda n: K._back("2026-12-22", n)
        place = lambda n: 100 + (20 if n < 7 else 5) * (n % 2) if n != 7 else 105                                  # n days back; day 7 is the last calm one
        self.k.places("m", SITE, [(w, "phone", at(n), place(n), 5, 0) for w in words for n in range(36)]); self.k.anew("m", SITE); r = self.k._unrest("m", SITE, words, now)
        self.assertEqual(r, {"now": 18, "usual": 5, "state": "more"})
        self.assertEqual(self.k.steps("m", SITE, words, now)["move"], r); self.assertIsNone(self.k._unrest("m", SITE, words[:9], now), "nine words are too few")
        self.q.db.execute("delete from qy_place where day in (?,?,?)", (at(1), at(3), at(5))); self.assertIsNone(self.k._unrest("m", SITE, words, now), "days that do not follow each other are not compared")

    def test_files_seasons_and_forgetting(self):
        rows = [["Cake", 900 if m == 12 else 100, f"{y}-{m:02d}-01"] for y in (2024, 2025) for m in range(1, 13)]
        self.assertEqual(self.go("figures", {"source": "planner_file", "rows": rows}), "accepted"); self.assertEqual(self.go("figures", {"source": "planner_file", "rows": [["cake", 950, "2025-12-01"]]}), "accepted"); self.assertEqual(self.go("figures", {"source": "by_hand", "rows": [["cake", 700, "2025-11-05"]]}), "accepted")
        self.assertEqual(self.k.figures("m", "CAKE"), [{"source": "by_hand", "day": "2025-11-05", "value": 700}, {"source": "planner_file", "day": "2025-12-01", "value": 950}])
        for bad in ([["cake", 1.5, "2025-12-01"]], [["cake", -1, "2025-12-01"]], [["cake", 1, "1 December"]], [["a@b.example", 1, "2025-12-01"]]): self.assertEqual(self.go("figures", {"source": "by_hand", "rows": bad}), "not_complete")
        self.go("follow", {"site": SITE, "words": ["cake"]}); self.assertEqual(self.k.seasons("m", T), []); october = T - 70 * 86400; self.assertEqual(self.k.seasons("m", october), [{"word": "cake", "peak": 12}])
        self.go("site", {"address": SITE}, owner="other", device="else"); self.assertEqual(self.k.figures("other", "cake"), [], "one business never sees another's figures")
        self.q.forget("m"); self.assertFalse([t for t in K.QueryKeep.TABLES if self.q.db.execute(f"select 1 from {t} where owner='m'").fetchone()]); self.assertEqual(self.q.sites("other"), [SITE])

    def test_each_client_its_own_report_once(self):
        for i, n in (("c1", "Hill Bread"), ("c2", "Sun Bakery"), ("c3", "No website")): self.assertEqual(self.go("client", {"id": i, "name": n}), "accepted")
        self.assertEqual(self.go("client", {"id": "c9", "name": "hill  bread"}), "already_done"); self.assertEqual(self.go("site", {"address": "hill.example", "client": "c1"}), "accepted"); self.assertEqual(self.go("site", {"address": "sun.example", "client": "c2"}), "accepted"); self.assertEqual(self.go("site", {"address": "x.example", "client": "c8"}), "not_found")
        self.q.db.executemany("insert into qy_visit values('m',?,?,'/','search','phone',1,?)", [("hill.example", "2026-12-03", 7), ("hill.example", "2026-12-31", 5), ("hill.example", "2027-01-01", 90), ("sun.example", "2026-12-09", 3), (SITE, "2026-12-09", 1000)])
        a = Q.QueryAutomations(self.p, self.q); first = T + 7 * 86400; self.assertEqual(len(a.client_reports("m", {}, first)["drafts"]), 2); self.assertIsNone(a.client_reports("m", {}, first + 60))
        self.assertEqual([(d["client"], d["month"], d["websites"]) for d in self.q.drafts("m")], [("c1", "2026-12", {"hill.example": {"visits": 12, "words": 0}}), ("c2", "2026-12", {"sun.example": {"visits": 3, "words": 0}})])


if __name__ == "__main__":
    unittest.main()
