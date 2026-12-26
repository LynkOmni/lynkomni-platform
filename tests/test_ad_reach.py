"""LynkAds on every platform (owner 25 December 2026; build section 12): formats, one budget that is never passed, bad days and one honest
count. Every figure is worked by hand first; the practice platforms keep their own books, which the tests read, never LynkAds' own."""
import os, random, subprocess, sys, unittest

from core import ad_formats as F, ad_reach as Q
from services.ad_outside import AdOutside
from services.ad_platforms import SandboxAdPlatform
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRIEF = {"files": [{"id": "p1", "w": 1920, "h": 1920}], "words": {"text": ["Fresh bread every morning"], "headline": ["Fresh bread"], "description": ["Baked at six"]}, "products": []}
FEED = {"meta": "meta_feed", "google": "google_demand", "x": "x_photo", "reddit": "reddit_photo", "linkedin": "linkedin_photo", "tiktok": "tiktok_cards"}


class Register(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "ad_formats_vectors.py"), "--check"]).returncode, 0)

    def test_every_family_and_platform_has_a_format_and_none_is_ruled_out(self):
        self.assertEqual(F.problems(), []); self.assertEqual(len(F.R["families"]), 15)
        self.assertFalse({"whatsapp", "betting"} & {w for x in F.R["formats"] for w in (x["id"], x["platform"], x["family"])})
        self.assertTrue(all(not p["confirmed"] for p in F.R["platforms"] if p["id"] != "lynkomni"))      # nothing is said to be confirmed before it is

    def test_the_plans(self):
        self.assertEqual([F.limit(t, "platforms") for t in F.R["tiers"]], [3, 5, 15, -1])
        self.assertTrue(F.may_join("free", "ab")); self.assertFalse(F.may_join("free", "abc")); self.assertTrue(F.may_join("max", "a" * 40))
        s = lambda f, plan: F.status(f, plan, ["meta", "google", "spotify", "tiktok"], ["meta", "google", "spotify", "tiktok"])  # noqa: E731
        self.assertEqual([s("meta_feed", "free"), s("meta_playable", "free"), s("meta_playable", "plus"), s("google_app", "plus"), s("google_app", "pro"), s("spotify_sound", "pro"), s("spotify_sound", "max"), s("tiktok_top_view", "max")],
                         ["open", "plan", "open", "plan", "open", "plan", "open", "booking"])
        self.assertEqual(F.status("snap_photo", "max", ["meta"], ["meta"]), "coming"); self.assertEqual(F.status("meta_feed", "max", ["meta"], []), "join"); self.assertEqual(F.status("meta_feed", "max", ["meta"], ["meta"], ["photo"]), "law")

    def test_one_photo_is_cut_for_each_place(self):
        # 1920 x 1080 in the shapes of the feed: 4:5 keeps the full height, 1080 * 4 / 5 = 864 wide, from (1920 - 864) / 2 = 528
        self.assertEqual(F.cuts("meta_feed", 1920, 1080), {"p45": [528, 0, 864, 1080, True], "sq": [420, 0, 1080, 1080, True]})
        # 1.91 to 1 of 1080 x 1080: 1080 * 100 / 191 = 565 high (rounded down), from (1080 - 565) / 2 = 257
        self.assertEqual(F.cuts("google_display", 1080, 1080)["l191"], [0, 257, 1080, 565, True])
        self.assertFalse(F.cuts("meta_reels", 1920, 1080)["v"][4])                    # 1080 * 9 / 16 = 607 wide, under 720

    def test_every_problem_at_once(self):
        b = {"files": [{"w": 500, "h": 500}], "words": {"headline": ["x" * 31] * 6}, "products": []}
        self.assertEqual(F.misses("google_demand", b), [["file0", "small", 600], ["headline", "many", 5], ["headline", "long", 30]])
        self.assertEqual(F.misses("youtube_bumper", {**BRIEF, "files": [{"w": 1920, "h": 1080, "ms": 6001}]}), [["files", "long", 6]])
        self.assertEqual(F.misses("youtube_bumper", {**BRIEF, "files": [{"w": 1920, "h": 1080, "ms": 6000}]}), [])


class Money(unittest.TestCase):
    def test_shares_add_up_to_the_last_cent(self):
        self.assertEqual(Q.split(100, {"a": 1, "b": 1, "c": 1}), {"a": 34, "b": 33, "c": 33}); self.assertEqual(Q.split(0, {"a": 1}), {"a": 0})
        r = random.Random(1)
        for _ in range(300): w = {str(i): r.randrange(1, 99) for i in range(r.randrange(1, 13))}; t = r.randrange(10**7); self.assertEqual(sum(Q.split(t, w).values()), t)

    def test_a_limit_abroad_is_never_above_the_budget(self):
        self.assertEqual(Q.abroad(33_333, [92, 100]), 30_666)                         # $333.33 x 0.92 = 306.6636 euros

    def test_money_moves_from_dear_to_cheap(self):
        q = Q.Reach(10_000, {"a": 5_000, "b": 5_000}); q.ask(); q.answer("a", True); q.answer("b", True)
        q.spent("a", 1_000); q.spent("b", 1_000)                                      # a: 20 results at 50 cents, b: 10 at 100 cents
        self.assertEqual(q.move({"a": 20, "b": 10}), ["b", "a", 800])                 # 20% of the 4,000 b has left
        self.assertEqual(q.ask(), [["b", 4_200]])                                     # b is asked for less first; a waits until b has said yes
        self.assertEqual(q.ask(), []); q.answer("b", True); self.assertEqual(q.ask(), [["a", 5_800]])
        q = Q.Reach(10_000, {"a": 5_000, "b": 5_000}); q.ask(); q.answer("a", True); q.answer("b", True); q.spent("a", 1_000); q.spent("b", 1_200)
        self.assertIsNone(q.move({"a": 10, "b": 10}))                                 # 1.2 times as dear is not enough to move


class World(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.w = {k: SandboxAdPlatform(k) for k in FEED}
        self.w["linkedin"] = SandboxAdPlatform("linkedin", "EUR", (92, 100)); self.w["x"] = SandboxAdPlatform("x", "JPY", (3, 2))
        self.x = AdOutside(self.p, self.w); self.p.ad_sales.team("una", "acme"); self.p.ad_sales.team("kai", "zeta"); self.x.business("acme", "max")
        for k in FEED: self.assertEqual(self.x.connect("una", k, f"acct-{k}"), "")
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def go(self, total=100_000, ks=tuple(FEED), brief=None, **kw):
        b = brief or {**BRIEF, "files": BRIEF["files"] * 2}
        i, left = self.x.start("una", "Bread", b, [FEED[k] for k in ks], total, link="https://bakery.example/bread", **kw); self.assertEqual(left, {}); return i
    def most(self):
        """What the platforms' own books allow in all, in US cents, rounded up."""
        return sum(-(-c["limit"] * w.per_cent[1] // w.per_cent[0]) if c["state"] != "stopped" else -(-c["spent"] * w.per_cent[1] // w.per_cent[0]) for w in self.w.values() for c in w.camps.values())

    def test_the_plan_limits_platforms(self):
        self.x.business("zeta", "free"); got = [self.x.connect("kai", k, "a") for k in FEED]
        self.assertEqual(got, ["", "", "", "plan", "plan", "plan"])

    def test_one_brief_six_platforms(self):
        i = self.go(); r = self.x.report("una", i)
        self.assertEqual(sum(x["has"] for x in r["platforms"].values()), 100_000); self.assertLessEqual(self.most(), 100_000)
        self.assertEqual(self.w["linkedin"].camps["linkedin-1"]["limit"], r["platforms"]["linkedin"]["has"] * 92 // 100)
        self.assertEqual(self.w["meta"].camps["meta-1"]["sent"][0]["link"], f"https://bakery.example/bread?ad={i}.meta")
        i, left = self.x.start("una", "Bread", BRIEF, ["meta_feed", "meta_reels", "tiktok_cards", "snap_photo"], 500)
        self.assertEqual(left, {"meta_reels": [["files", "video", 1]], "tiktok_cards": [["files", "few", 2]], "snap_photo": [["format", "closed", 0]]}); self.assertEqual(list(self.x.camps[i]["by"]), ["meta"])

    def test_a_refusal_gives_its_money_to_the_rest(self):
        self.w["meta"].refuse = "words"; i = self.go(ks=("meta", "google", "reddit"), total=90_001); self.x.turn(i); r = self.x.report("una", i)["platforms"]
        self.assertEqual((r["meta"]["state"], r["meta"]["why"], r["google"]["has"] + r["reddit"]["has"]), ("failed", "words", 90_001))

    def test_a_lost_answer_does_nothing_twice(self):
        self.w["google"].lose_answers = 1; i = self.go(ks=("meta", "google"))
        self.assertEqual(self.x.report("una", i)["platforms"]["google"]["state"], "sent"); self.x.turn(i)
        self.assertEqual((len(self.w["google"].camps), self.x.report("una", i)["platforms"]["google"]["state"]), (1, "confirmed"))

    def test_down_for_a_day_and_back(self):
        i = self.go(); self.w["meta"].spend(2_000, 50); self.w["google"].spend(2_000, 2); self.w["google"].down = True
        self.x.day(i); self.assertTrue(self.x.report("una", i)["platforms"]["google"]["late"]); self.assertLessEqual(self.most(), 100_000)
        self.w["google"].down = False; self.assertEqual(self.x.day(i)[:2], ["google", "meta"]); self.x.turn(i); self.assertLessEqual(self.most(), 100_000)
        self.assertEqual(len(self.w["google"].camps), 1)

    def test_a_blocked_account_leaves_and_the_rest_run_on(self):
        i = self.go(ks=("meta", "google"), total=10_000); self.w["meta"].spend(1_000, 5); self.w["meta"].block(); self.x.day(i); r = self.x.report("una", i)["platforms"]
        self.assertEqual((r["meta"]["state"], r["meta"]["why"], r["google"]["state"]), ("failed", "account_blocked", "confirmed"))
        self.assertEqual(r["google"]["has"], 5_000)                                   # what the closed account may still have used never moves on
        self.assertEqual(self.x.stop("una", i), ["meta"])                             # and it is never shown as stopped

    def test_stop_says_who_has_not_answered(self):
        i = self.go(); self.w["reddit"].down = True; self.w["x"].lose_answers = 1
        self.assertEqual(self.x.stop("una", i), ["reddit"]); self.assertFalse(self.x.report("una", i)["over"])
        self.w["reddit"].down = False; self.x.turn(i); self.assertEqual(self.x.not_stopped(i), []); self.assertTrue(self.x.report("una", i)["over"])
        self.assertTrue(all(c["state"] == "stopped" for w in self.w.values() for c in w.camps.values()))

    def test_crisis(self):
        a, b = self.go(1_000), self.go(1_000, brief={**BRIEF, "files": BRIEF["files"] * 2, "words": {**BRIEF["words"], "text": ["Warm milk"]}}); c = self.go(1_000, brief={**BRIEF, "files": BRIEF["files"] * 2, "words": {**BRIEF["words"], "headline": ["MILK today"]}})
        self.assertEqual(self.x.crisis("una", word="milk"), {b: [], c: []}); self.assertFalse(self.x.report("una", a)["over"])

    def test_the_owners_ceiling_and_the_plans_running(self):
        self.x.business("acme", "max", limit=1_500); self.go(1_000)
        with self.assertRaisesRegex(ValueError, "ceiling"): self.go(501)
        self.go(500); self.x.business("acme", "free")
        with self.assertRaisesRegex(ValueError, "plan"): (self.go(1, ks=("meta",)), self.go(1, ks=("meta",)))

    def test_nobody_reads_or_stops_anothers(self):
        i = self.go(1_000)
        for f in (self.x.stop, self.x.report, self.x.truth):
            with self.assertRaises(PermissionError): f("kai", i)

    def test_a_change_made_at_the_platform_is_seen_and_put_right(self):
        i = self.go(ks=("meta", "google"), total=10_000); self.w["meta"].camps["meta-1"]["limit"] = 9_999; self.x.look(i)
        self.assertEqual(self.x.camps[i]["diff"], {"meta": {"agreed": 5_000, "there": 9_999}}); self.assertEqual(self.x.put_right("una", i, "meta"), "")
        self.x.look(i); self.assertEqual((self.x.camps[i]["diff"], self.w["meta"].camps["meta-1"]["limit"]), ({}, 5_000))

    def test_platforms_claim_1900_the_shop_has_1000(self):
        i = self.go(total=600_000); claims = {"meta": 700, "google": 600, "tiktok": 250, "x": 150, "reddit": 120, "linkedin": 80}      # 1,900 in all
        brought = {"meta": 300, "google": 280, "tiktok": 60, "x": 40, "reddit": 30, "linkedin": 10}                                        # 720 began from an advert, 280 did not
        for k, n in claims.items(): self.w[k].spend(10, n)
        self.x.look(i); n = 0
        for k, m in brought.items():
            for _ in range(m): n += 1; self.x.order("acme", f"o{n}", f"{i}.{k}")
        for _ in range(280): n += 1; self.x.order("acme", f"o{n}", "")
        self.x.order("acme", "o1", f"{i}.meta")                                       # told twice, counted once
        t = self.x.truth("una", i)
        self.assertEqual((t["orders"], t["claimed"], t["not_from_adverts"], sum(x["over"] for x in t["platforms"].values())), (1_000, 1_900, 280, 1_180)); self.assertEqual(t["platforms"]["meta"], {"claimed": 700, "counted": 300, "over": 400})
        for k in range(1, 26): self.x.order("acme", f"o{k}", f"{i}.meta", "returned")
        t = self.x.truth("una", i); self.assertEqual((t["orders"], t["taken_off"], t["platforms"]["meta"]["counted"]), (975, 25, 275))

    def test_never_one_cent_over_on_the_worst_days(self):
        for seed in range(60):
            r = random.Random(seed); self.setUp(); total = r.choice([777, 100_000, 5_000_001]); i = self.go(total=total, weights={k: r.randrange(1, 9) for k in FEED})
            for _ in range(50):
                w = r.choice(list(self.w.values())); do = r.random()
                if do < 0.15: w.down = not w.down
                elif do < 0.25: w.lose_answers = r.randrange(3)
                elif do < 0.27: w.block()
                elif do < 0.6: w.spend(r.randrange(1 + total // 8), r.choice([0, 1, 12, 40]))
                else: self.x.day(i)
                self.assertLessEqual(self.most(), total, seed)
            if r.random() < 0.5: self.x.stop("una", i); self.assertLessEqual(self.most(), total, seed)
            self.assertTrue(all(len(w.camps) <= 1 for w in self.w.values()), seed)


if __name__ == "__main__": unittest.main()
