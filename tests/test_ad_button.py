"""The one button: On LynkOmni, Outside LynkOmni, Everywhere (LynkAds; build section 12). Every figure is worked by hand first."""
import datetime, os, unittest
from unittest import mock

from core import ad_areas as B, ad_lent as E, ad_reach as Q
from services.ad_outside import AdOutside
from services.ad_platforms import SandboxAdPlatform
from services.platform import Platform
from tests.test_ad_campaign import BRIEF

D = (datetime.date.today() - datetime.date(1970, 1, 1)).days
PHOTO = {**BRIEF, "files": [{"w": 1080, "h": 1080}]}


class Rules(unittest.TestCase):
    def test_the_list_comes_only_from_the_registers(self):
        a = B.listed(); ids = [x["id"] for x in a]; self.assertEqual(len(ids), len(set(ids))); self.assertFalse(set(ids) & set(B.PLACES["never"])); self.assertNotIn("services_promoted", ids)      # LynkOmni's own suggestions sell nothing
        self.assertEqual({x["id"] for x in a if x["side"] == "in"}, {p["id"] for p in B.PLACES["places"]} - {"services_promoted"})
        self.assertEqual([x["name"] for x in a if x["platform"] == "meta"], ["Facebook", "Instagram", "Messenger", "Threads"]); self.assertNotIn("whatsapp", " ".join(ids).lower())
        more = B.listed([*B.PLACES["places"], {"id": "payment", "kind": "card"}]); self.assertEqual(more, a)                                                       # a place on the never list cannot be slipped in

    def test_ticks(self):
        a = B.listed(); g = B.turn(a, [], "group:receipts", False); self.assertEqual(g, ["group:receipts"]); self.assertEqual(B.turn(a, g, "group:receipts", True), [])
        self.assertEqual(B.turn(a, g, "receipt_footer", True), ["parking_receipt_footer"])                                                                       # one of a closed group: the other stays closed
        self.assertEqual(B.turn(a, ["receipt_footer", "tiktok"], "group:receipts", False), ["group:receipts", "tiktok"])
        ids = ["meta:facebook", "google:google", "google:youtube", "receipt_footer"]; s = B.sent(a, ids, ["meta_feed", "meta_threads", "google_search", "google_performance_max", "youtube_skip", "tiktok_feed"])
        self.assertEqual(s["meta"], {"formats": ["meta_feed"], "places": [], "without": ["meta:instagram", "meta:messenger", "meta:threads"]}); self.assertEqual(s["google"]["formats"], ["google_search", "youtube_skip"])     # Maps is unticked, so not the kind where Google chooses alone
        self.assertEqual((s["lynkomni"]["places"], set(s)), (["receipt_footer"], {"meta", "google", "lynkomni"}))

    def test_one_limit_two_payers(self):
        # $90 to three: 3,000 each; $10 is paid ahead, so 2,000 of LynkOmni's 3,000 go to the two others, 1,000 each
        out, over = B.payers(9_000, {"google": 1, "lynkomni": 1, "meta": 1}, 1_000); self.assertEqual((out, over), ({"google": 4_000, "lynkomni": 1_000, "meta": 4_000}, 0))
        self.assertEqual(B.payers(9_000, {"lynkomni": 1}, 1_000), ({"lynkomni": 1_000}, 8_000))                                                                  # nothing outside: $80 stay with the business
        self.assertEqual(B.begin(1_400, ["a", "b", "c", "d"]), (["a", "b"], ["c", "d"])); self.assertEqual(B.begin(100, ["a", "b"]), (["a"], ["b"]))
        self.assertEqual([B.newcomer(n, 100) for n in (2_000, 1_999, 10_000)], [100, 0, 500])

    def test_no_favour(self):
        known = {"lynkomni": [500, 10], "google": [400, 10]}; self.assertEqual(B.best_first(["lynkomni", "google", "meta"], known, {}), ["google", "lynkomni", "meta"])        # 40 cents against 50; meta has no result yet
        self.assertEqual(B.best_first(["lynkomni", "google"], {}, {"lynkomni": 2, "google": 1}), ["google", "lynkomni"]); self.assertEqual(B.best_first(["meta", "lynkomni"], {}, {}), ["lynkomni", "meta"])                     # only the letters decide
        self.assertEqual([B.advice(k, m) for k, m in (({}, []), ({}, ["google"]), ({"lynkomni": [500, 10], "google": [1_000, 10]}, ["google"]), ({"lynkomni": [1_000, 10], "google": [500, 10]}, ["google"]), (known, ["google"]))],
                         [("in", "begin"), ("all", "learn"), ("in", "cheaper"), ("out", "cheaper"), ("all", "both")])

    def test_the_most_for_each_platform(self):
        # $90, 3,000 each: at most 1,000 at Google leaves 2,000, half to each other; with everyone at a top the rest stays unspent
        three = {"google": 3_000, "lynkomni": 3_000, "meta": 3_000}; self.assertEqual(B.capped(three, {"google": 1_000}), {"google": 1_000, "lynkomni": 4_000, "meta": 4_000})
        self.assertEqual(B.capped(three, {"google": 1_000, "lynkomni": 500}), {"google": 1_000, "lynkomni": 500, "meta": 7_500}); self.assertEqual(B.capped(three, {k: 1_000 for k in three}), {k: 1_000 for k in three})
        self.assertEqual(B.people([[100, 300], [250, 400], None]), [250, 700]); self.assertIsNone(B.people([[100, 300], None]))                                   # all of the first may be among the second, or nobody

    def test_money_follows_the_next_result_not_the_average(self):
        # Meta: 20 results for $20, then 10 more for $30: $1.67 on average, but $3.00 each lately. Google: 10 for $20, $2.00 each.
        days = {1: {"meta": [2_000, 20], "google": [1_000, 5]}, 2: {"meta": [5_000, 30], "google": [2_000, 10]}}; self.assertEqual((Q.lately(days, "meta"), Q.lately(days, "google"), Q.lately(days, "x")), ([3_000, 10], [2_000, 10], [0, 0]))
        self.assertEqual(Q.lately({1: {"meta": [700, 4]}, 2: {"meta": [900, 9]}}, "meta"), [900, 9])                                                                # fewer than ten in all: everything counts
        def new():
            r = Q.Reach(20_000, {"meta": 10_000, "google": 10_000}); [r.answer(k, True) for k, _ in r.ask()]; r.spent("meta", 5_000); r.spent("google", 2_000); return r
        self.assertIsNone(new().move({"meta": 30, "google": 10})); late = {k: Q.lately(days, k) for k in ("meta", "google")}
        self.assertEqual(new().move({"meta": 30, "google": 10}, late), ["meta", "google", 1_000])                                                                    # 300 against 200: a fifth of Meta's $50 left

    def test_what_money_brings_on_lynkomni(self):
        # $30 over receipts (80 cents for 1,000), screens (150) and listings (10 cents a click), $10 each: 12,500 + 6,666 times seen, 100 clicks; the low one at twice the price
        self.assertEqual(B.own_estimate(3_000, ["screens", "receipts", "listings"], [100]), {"seen": [6_250 + 3_333, 12_500 + 6_666], "clicks": [50, 100]})
        self.assertEqual(B.own_estimate(1_000, ["receipts"], [100], {"receipts": 9_000})["seen"], [6_250, 9_000]); self.assertEqual(B.own_estimate(1_000, ["offers"], [100]), {"seen": None, "clicks": None})
        self.assertEqual(B.together([{"seen": [1, 2], "clicks": None}, None, {"seen": [10, 20], "clicks": None}]), {"seen": [11, 22], "clicks": None})

    def test_unticked_money_moves_only_when_it_is_free(self):
        r = Q.Reach(9_000, {"meta": 3_000, "google": 3_000, "tiktok": 3_000}); [r.answer(k, True) for k, _ in r.ask()]; r.spent("meta", 500); self.assertEqual(r.drop("meta"), "")
        self.assertEqual(r.ask(), [["meta", 0]]); r.answer("meta", True); self.assertEqual(r.ask(), [["google", 4_250], ["tiktok", 4_250]])                          # 2,500 let go, half each, only after Meta said yes
        self.assertEqual(sum(map(r.held, r.p)), 9_000); [r.answer(k, True) for k in ("google", "tiktok")]; r.add("meta", 2_500); self.assertEqual({k: x["want"] for k, x in r.p.items()}, {"meta": 3_000, "google": 3_000, "tiktok": 3_000})
        r.most("google", 1_000); self.assertEqual({k: x["want"] for k, x in r.p.items()}, {"meta": 4_000, "google": 1_000, "tiktok": 4_000})


class World(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.p.register("m1", "RW"); self.w = {k: SandboxAdPlatform(k) for k in ("meta", "google", "tiktok")}; self.x = self.p.ad_outside = AdOutside(self.p, self.w); self.b = self.x.button
        for k, r in (("una", "owner"), ("max", "manager"), ("ray", "reader")): self.p.ad_sales.team(k, "m1"); self.x.control.roles[k] = r
        self.x.business("m1", "max")
        for k in ("meta", "google"): self.assertEqual(self.x.connect("una", k, f"acct-{k}"), "")
    def tearDown(self): os.environ.pop("LYNK_MODE", None)
    def pay(self, cents, key="p1"): self.assertEqual(self.p.ad_sales.add_money("una", key, cents), ""); self.p.ad_sales.money_answer("m1", key, True)
    def send(self, side="all", total=9_000, days=10, off=(), brief=PHOTO, **kw): return self.b.send("una", brief, side, total, days, off, link="https://bakery.example/", today=D, **kw)
    def wants(self, i): return {k: x["want"] for k, x in self.x.camps[i]["reach"].p.items()}
    def there(self): return {k: sum(c["limit"] for c in w.camps.values()) for k, w in self.w.items() if hasattr(w, "camps") and k != "lynkomni"}

    def test_everywhere_uses_what_is_paid_ahead_and_no_more(self):
        self.pay(1_000); i, bad = self.send(); self.assertEqual(bad, []); self.assertEqual(self.wants(i), {"google": 4_000, "lynkomni": 1_000, "meta": 4_000})
        self.assertEqual((self.there()["meta"], self.there()["google"]), (4_000, 4_000)); self.assertEqual(self.b.paid("m1"), 0)
        self.assertEqual(self.send("in", 500), (None, [[-1, "paid", 500]])); self.pay(2_000, "p2"); j, bad = self.send("in", 500); self.assertEqual((bad, self.wants(j)), ([], {"lynkomni": 500})); self.assertEqual(self.b.paid("m1"), 1_500)

    def test_the_owners_most_holds_from_the_first_cent_and_every_day_after(self):
        self.pay(5_000); i, bad = self.send(tops={"lynkomni": 1_000}); self.assertEqual((bad, self.wants(i)), ([], {"google": 4_000, "lynkomni": 1_000, "meta": 4_000}))
        for d in range(1, 4): self.x.day(i, D + d); self.assertEqual(self.x.camps[i]["reach"].top["lynkomni"], 1_000)                              # paid ahead is $50; the owner said $10
        self.x.rebudget(i, 18_000); self.assertEqual(self.wants(i)["lynkomni"], 1_000); self.assertEqual(sum(self.wants(i).values()), 18_000)
        self.assertEqual(self.send(tops={"google": 99}), (None, [[-1, "most", "least"]])); j, _ = self.send("out", tops={"google": 500, "meta": 700}); self.assertEqual(self.there()["meta"] - self.wants(i)["meta"], 700); self.assertEqual(self.wants(j), {"google": 500, "meta": 700})

    def test_a_most_elsewhere_never_takes_more_than_is_paid_ahead(self):
        self.pay(1_000); i, bad = self.send(tops={"google": 500}); self.assertEqual((bad, self.wants(i)), ([], {"google": 500, "lynkomni": 1_000, "meta": 7_500}))

    def test_unticked_is_zero_at_the_platform_too(self):
        i, bad = self.send("out", off=["meta:threads", "meta:messenger"]); self.assertEqual(bad, []); m = self.w["meta"].camps["meta-1"]; self.assertEqual(m["without"], ["meta:messenger", "meta:threads"])
        self.assertEqual(self.b.tick("una", i, "meta:facebook", False), ""); self.assertEqual(m["without"], ["meta:facebook", "meta:messenger", "meta:threads"]); self.assertNotIn("meta_marketplace", [a["format"] for a in m["sent"]])
        m.update(limited=True, without=["meta:messenger"]); self.x.look(i); self.assertEqual(self.x.camps[i]["diff"]["meta"], {"areas": ["meta:facebook", "meta:threads"], "limited": True})      # somebody changed it there
        self.assertEqual(self.x.put_right("una", i, "meta"), ""); self.x.look(i); self.assertEqual((self.x.camps[i]["diff"], m["limited"], len(m["without"])), ({}, False, 3))

    def test_untick_while_it_runs_and_undo(self):
        i, _ = self.send("out", 9_000); self.assertEqual(self.there(), {"meta": 4_500, "google": 4_500, "tiktok": 0}); self.w["meta"].spend(500); self.x.look(i); self.w["meta"].down = True
        self.assertEqual(self.b.tick("una", i, "group:social", False), ""); st = {r["id"]: r["state"] for r in self.b.state("una", i)}; self.assertEqual((st["meta:facebook"], st["google:google"]), ("stopping", "shows")); self.assertEqual(self.there()["google"], 4_500)     # no yes yet: never shown as off, and no money moves
        self.w["meta"].down = False; self.x.turn(i); self.x.turn(i); self.assertEqual({r["id"]: r["state"] for r in self.b.state("una", i)}["meta:facebook"], "off"); self.assertEqual(self.there(), {"meta": 0, "google": 8_500, "tiktok": 0})
        self.w["meta"].spend(900); self.assertEqual(self.w["meta"].camps["meta-1"]["spent"], 500); self.assertEqual(self.b.tick("una", i, "group:search", False), "last")              # the last ones are stopped with Stop
        self.assertEqual(self.b.undo("una", i), ""); self.x.turn(i); self.assertEqual(self.there(), {"meta": 4_500, "google": 4_500, "tiktok": 0}); self.assertEqual(self.b.undo("una", i), "nothing")
        self.assertEqual([h["what"] for h in self.x.control.history("una", i)][:2], ["areas_back", "areas"])
        with self.assertRaises(PermissionError): self.b.tick("ray", i, "group:social", False)

    def test_a_small_budget_begins_in_few_places_and_spreads(self):
        i, _ = self.send("out", 600); (first,), rest = self.wants(i), "meta" if "google" in self.wants(i) else "google"; self.assertEqual(self.x.camps[i]["button"]["later"], [rest])
        self.w[first].spend(50, 12); self.x.day(i, D + 1); self.assertEqual(self.x.camps[i]["button"]["later"], [rest])                              # 5% of $5.50 is 27 cents: too little to begin
        self.x.rebudget(i, 2_100); self.x.day(i, D + 2); self.assertEqual((self.x.camps[i]["button"]["later"], self.wants(i)[rest]), ([], 102))         # $20.50 are left: 5% is $1.02
        j, _ = self.send("out", 4_000); self.assertEqual(self.x.camps[j]["button"]["later"], [])

    def test_a_locked_area_leaves_running_adverts(self):
        i, _ = self.send("out"); self.b.lock("una", "meta:instagram"); self.assertIn("meta:instagram", self.w["meta"].camps["meta-1"]["without"]); self.assertEqual({r["id"]: r["why"] for r in self.b.areas("una", PHOTO)}["meta:instagram"], "locked")
        with self.assertRaises(PermissionError): self.b.lock("max", "tiktok")

    def test_estimates_side_by_side(self):
        self.pay(3_000); self.w["google"].says = {"seen": [100, 300], "clicks": [2, 5]}; e = self.b.estimate("una", BRIEF, 3_000, 10, today=D)
        self.assertEqual({s: e[s]["cents"] for s in B.SIDES}, {"in": {"lynkomni": 3_000}, "out": {"google": 3_000}, "all": {"google": 1_500, "lynkomni": 1_500}})
        self.assertEqual((e["out"]["seen"], e["out"]["clicks"], e["out"]["results"]), ([3_000, 9_000], [60, 150], None))                                         # orders only from the business's own past
        self.assertEqual(e["all"]["clicks"][1] - 75, e["in"]["clicks"][1] // 2); self.w["google"].says = None; e = self.b.estimate("una", BRIEF, 3_000, 10, today=D); self.assertEqual((e["out"]["seen"], e["out"]["silent"]), (None, ["google"]))
        self.assertEqual(e["advice"], ["all", "learn"])

    # ---- LynkOmni's own places
    def looked(self):
        for x in self.p.ad_sales.waiting(): self.p.ad_sales.look("lea", x["id"], "approved")
    def own(self, i): c = self.x.camps[i]; return [(a := self.p.ad_sales.desk.ads[k])["places"] and {"stream": a["stream"], "places": sorted(a["places"]), "total": a["total"], "held": k in self.p.ad_sales.held} for k in self.x.world["lynkomni"].camps[c["refs"]["lynkomni"]]["ads"]]

    def test_only_the_ticked_places_of_lynkomni(self):
        self.p.ad_sales.team("lea", "staff"); self.pay(5_000); i, bad = self.send("in", 2_000, off=["group:apps", "group:tills", "group:screens", "parking_receipt_footer"], brief=BRIEF); self.assertEqual(bad, [])
        self.assertEqual(self.own(i), [{"stream": "receipts", "places": ["receipt_footer"], "total": 2_000, "held": False}]); self.x.look(i); self.assertEqual(self.states(i)["receipt_footer"], "waits"); self.looked(); self.x.look(i)
        self.assertEqual(self.states(i)["receipt_footer"], "shows"); self.assertEqual(self.b.tick("una", i, "receipt_footer", False), "last")
        self.assertEqual(self.b.tick("una", i, "parking_receipt_footer", True), ""); self.assertEqual(self.own(i)[0]["places"], ["parking_receipt_footer", "receipt_footer"])        # the same kind of place: its look covers it
        cid = self.p.ad_sales.camp[self.x.world["lynkomni"].camps["lynkomni-1"]["ads"][0]]; self.assertEqual(sorted(self.p.ads._all()[cid]["surfaces"]), ["parking_receipt_footer", "receipt_footer"])
        self.b.tick("una", i, "receipt_footer", False); self.assertEqual(self.p.ads._all()[cid]["surfaces"], ["parking_receipt_footer"])
        self.assertEqual(self.b.tick("una", i, "group:screens", True), ""); self.assertEqual([(a["stream"], a["total"]) for a in self.own(i)], [("receipts", 1_900), ("screens", 100)]); self.assertEqual(self.states(i)["stop_board"], "waits")

    def states(self, i): return {r["id"]: r["state"] for r in self.b.state("una", i)}

    def test_areas_join_and_leave_by_themselves(self):
        self.p.ad_sales.team("lea", "staff"); self.pay(5_000); i, _ = self.send("all", 9_000, off=["group:video"]); places = [p for p in B.PLACES["places"] if p["id"] != "stop_board"]
        S = {**B.S, "screens": {**B.S["screens"], "places": [*B.S["screens"]["places"], "tram_board"]}}; before = self.x.camps[i]["whole"]
        with mock.patch.dict(B.S, S):
            plat = [{**x, "parts": [*x["parts"], {"id": "horizon", "name": "Horizon"}]} if x["id"] == "meta" else x for x in B.R["platforms"]]
            r = self.b.refresh([*places, {"id": "tram_board", "kind": "signage"}], plat); self.assertEqual(r, {i: {"came": ["tram_board", "meta:horizon"], "asks": [], "left": ["stop_board"]}})
            screens = [a for a in self.own(i) if a["stream"] == "screens"]; self.assertEqual([a["places"] == ["tram_board"] for a in screens], [False, True]); self.assertNotIn("stop_board", screens[0]["places"])
            self.assertEqual(screens[1]["total"], sum(a["total"] for a in self.own(i)) // 20 + 1 if sum(a["total"] for a in self.own(i)) % 20 else sum(a["total"] for a in self.own(i)) // 20)
            self.assertNotIn("meta:horizon", self.w["meta"].camps["meta-1"]["without"]); self.assertEqual(self.x.camps[i]["whole"], before); self.assertEqual(self.b.notes["m1"], [{"campaign": i, "came": ["tram_board", "meta:horizon"], "asks": [], "left": ["stop_board"]}])
        self.assertEqual(self.b.refresh()[i]["left"], ["tram_board", "meta:horizon"]); r = self.b.told("m1"); self.assertEqual([len(x["came"]) for x in r], [2, 1]); self.assertEqual(self.b.told("m1"), [])

    def test_the_last_area_leaves(self):
        i, _ = self.send("out", off=["group:search", "group:video"]); r = self.b.refresh(platforms=[x for x in B.R["platforms"] if x["id"] != "meta"]); self.assertEqual(len(r[i]["left"]), 4); self.assertEqual(self.x.camps[i]["why"], ["no_area"]); self.assertEqual(self.there()["meta"], 0)
        self.b.refresh(); self.assertEqual((self.x.camps[i]["why"], self.there()["meta"]), ([], 9_000))


if __name__ == "__main__": unittest.main()
