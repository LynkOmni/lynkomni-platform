"""Better than any single platform (ADS piece 12; improvements 218 to 220 and 224 to 229; tasks ADS-49 and ADS-50). Worked by hand."""
import random

from core import ad_better as Z, ad_choices as CH, ad_formats as F
from tests.test_ad_tiktok import CLIP, TikTok as Base

D0 = 100
RW = {"countries": ["RW"]}


class Better(Base):
    def setUp(self):
        super().setUp(); self.p.ad_sales.team("lea", "staff"); self.x.business("una", "max")
        for k in ("x", "snapchat", "google", "meta"):
            if k not in self.x._row(self.x._org("una"))["accounts"]: self.x.connect("una", k, f"a-{k}")
        self.w = self.x.world
    def brief(self): return {**CLIP, "words": {**CLIP["words"], "headline": ["Fresh bread"], "name": ["Bread"]}, "files": [{"id": "s", "w": 1080, "h": 1920, "ms": 6_000}], "products": ["p1"]}
    def one(self, formats, who=None, last=D0 + 29, groups=None, **m):
        c = {"name": "Bread", "goal": m.pop("goal", "seen"), "total": m.pop("total", 60_000), "start": D0, "end": last, "groups": groups or [{"formats": formats, "weight": 1, "hours": [], "who": {**RW, **(who or {})}}]}
        i, bad, _ = self.x.campaign("una", c, self.brief(), "https://bakery.example/bread", today=D0, now=D0 * 86_400, **m); return i, bad

    # ---- 218
    def test_the_best_areas_come_from_totals_of_five_or_more(self):
        self.x.better.orders_from(self.x._org("una"), {"Huye": 12, "Musanze": 5, "Rubavu": 4, "Nyagatare": 1, "Kigali": 40, "Karongi": 5, "a": 6, "b": 7, "c": 8}); got, few = self.x.better.areas("una", ["Kigali"])
        self.assertEqual(got, [["Huye", 12], ["c", 8], ["b", 7], ["a", 6], ["Karongi", 5]]); self.assertEqual(few, 2)                                          # the two under five are only counted

    # ---- 219
    def test_own_ads_after_the_same_people_on_any_platform(self):
        a, _ = self.one(["meta_reels"], {"interests": ["food"], "age": [25, 40]}); b, _ = self.one(["snap_video"], {"interests": ["food"], "age": [35, None]}); c, _ = self.one(["snap_video"], {"age": [18, 24]})
        self.assertEqual([p for p in self.x.better.pairs("una")], [[a, b, ["meta", "snapchat"], ["interests"]]]); self.x.better.leave("una", a, b); self.assertEqual(self.x.better.pairs("una"), [])
        m = Z._meet; self.assertEqual([m(x, y) for x, y in (({"countries": ["RW"]}, {"countries": ["KE"]}), ({**RW, "gender": ["women"]}, {**RW, "gender": ["men"]}), ({**RW, "cities": [{"name": "Huye"}]}, {**RW, "cities": [{"name": "Musanze"}]}), ({**RW, "cities": [{"name": "Huye"}]}, RW))], [False, False, False, True])

    def test_joining_moves_only_what_nobody_can_spend_any_more(self):
        a, _ = self.one(["meta_reels"]); b, _ = self.one(["snap_video"], total=20_000); self.w["snapchat"].spend(4_000); self.x.look(b)
        self.w["snapchat"].down = True; self.assertEqual(self.x.better.join("una", a, b), "waits"); self.assertEqual(self.x.camps[a]["whole"], 60_000); self.w["snapchat"].down = False
        self.assertEqual(self.x.better.join("una", a, b), ""); self.assertEqual(self.x.camps[a]["whole"], 76_000); self.assertEqual(self.x.better.join("una", a, b), ""); self.assertEqual(self.x.camps[a]["whole"], 76_000)       # 60,000 and 20,000 less 4,000, once

    def test_kept_apart_they_never_run_in_the_same_hour(self):
        from core.ad_campaign import WEEK, on_now
        a, _ = self.one(["meta_reels"]); b, _ = self.one(["meta_reels"]); self.assertEqual(self.x.better.apart("una", a, b), ""); h, g = (next(iter(self.x.camps[i]["of"].values()))["hours"] for i in (a, b))
        n = [(on_now(h, m), on_now(g, m)) for m in range(WEEK)]; self.assertEqual((sum(x for x, _ in n), sum(y for _, y in n), n.count((True, True))), (5_040, 5_040, 0)); self.assertEqual(self.x.better.apart("una", a, b), "hours"); self.assertEqual(self.x.better.pairs("una"), [])

    # ---- 220
    def test_how_often_over_all_platforms_is_a_range(self):
        self.assertEqual(Z.times({"meta": [9_000, 3_000], "x": [4_000, 1_000], "lynkomni": [500, None]}), ([325, 434], ["lynkomni"]))         # 13,000 over 4,000 people, or over the 3,000 of the largest
        self.assertEqual(Z.times({"x": [10, None]}), (None, ["x"])); self.assertEqual(Z.times({"x": [0, None]}), (None, []))

    # ---- 224
    def test_a_look_for_each_platform_only_advises(self):
        f = {"shapes": ["w"], "ms": 30_000, "sound": False, "captions": None, "first": None}; self.assertEqual(Z.look("tiktok", f), [["shape", 0], ["long", 15], ["sound", 0], ["first", 3]]); self.assertEqual(Z.look("x", {**f, "shapes": ["v"], "ms": 6_000}), [])
        self.assertEqual(Z.look("reddit", f), []); self.assertEqual(Z.look("tiktok", {**f, "ms": None}), [])

    # ---- 225, 226
    def test_which_group_has_seen_it_enough(self):
        self.assertEqual(Z.tired({"a": [1_000, 10], "b": [1_000, 10], "c": [1_000, 4]}, {"a": [1_500, 10], "b": [1_499, 10], "c": [9_000, 9]}), {"a": "tired", "b": "fresh", "c": "few"})
        i, _ = self.one(["meta_reels"]); say = {"n": 0}; self.w["meta"].more = lambda ref: {"age": {"18-24": [say["n"] * 100, say["n"] * 1], "25-34": [say["n"] * 100 if say["n"] <= 10 else 3_000, say["n"] if say["n"] <= 10 else 15]}}
        for day, n in ((D0, 0), (D0 + 7, 10), (D0 + 14, 20)): say["n"] = n; self.x.better.note(i, day)
        self.assertEqual(self.x.better.tired("una", i, D0 + 14), {"age:18-24": "fresh", "age:25-34": "tired"}); self.assertEqual(self.x.better.tired("una", i, D0 + 7), {})                           # 100 a result, then 400

    def test_what_worked_is_offered_again_the_cheapest_first(self):
        r = [{"goal": "visits", "who": {**RW, "age": [18, 30]}, "spent": 900, "results": 9}, {"goal": "visits", "who": {"age": [18, 30], **RW}, "spent": 100, "results": 1}, {"goal": "visits", "who": RW, "spent": 500, "results": 10}, {"goal": "visits", "who": {**RW, "gender": ["men"]}, "spent": 4, "results": 4}, {"goal": "sales", "who": RW, "spent": 1, "results": 99}]
        self.assertEqual(Z.worked(r, "visits"), [[RW, 500, 10], [{**RW, "age": [18, 30]}, 1_000, 10]])

    # ---- 228
    def test_a_weekly_look_makes_drafts_that_a_person_decides(self):
        mine = sorted(c for c, e in CH.R["platforms"]["x"].items() if e["how"] != "no"); fs = [f for f, v in F.FORMAT.items() if v["platform"] == "x"]
        self.w["x"].lists_now = {"choices": [c for c in mine if c != "fans"] + ["left_out"], "formats": [f for f in fs if f != "x_poll"]}; got = self.x.changed.look(D0)
        self.assertEqual([(d["kind"], d["id"], d["what"]) for d in got], [("choice", "left_out", "new"), ("choice", "fans", "gone"), ("format", "x_poll", "gone")]); self.assertEqual(self.x.changed.look(D0 + 6), []); self.assertEqual(self.x.changed.look(D0 + 7), [])       # once a week, and nothing twice
        with self.assertRaises(PermissionError): self.x.changed.decide("una", 2, True, D0 + 20, D0)
        self.assertEqual(self.x.changed.going, {}); self.assertEqual(self.x.changed.decide("lea", 1, True, today=D0), ""); self.assertEqual(self.x.changed.decide("lea", 2, True, D0 + 20, D0), ""); self.assertEqual(self.x.changed.decide("lea", 3, True, D0 + 20, D0), "")
        self.assertEqual((self.x.changed.going, self.x.leaving), ({("x", "fans"): D0 + 20}, {"x_poll": D0 + 20})); self.w["x"].down = True; self.assertEqual(self.x.changed.look(D0 + 99), [])
        _, bad = self.one(["x_video"], {"fans": ["@kofare"]}, last=D0 + 19); self.assertEqual(bad, [])
        _, bad = self.one(["x_video"], {"fans": ["@kofare"]}, last=D0 + 20); self.assertEqual(bad, [[0, "who", "choice", "x", "fans", "gone"]])

    def test_ads_50_three_platforms_remove_five_choices_in_one_week(self):
        """ADS-50: every ad touched is listed with a fix, and nothing widens in silence."""
        r = random.Random(50); gone = {("x", "fans"): D0 + 20, ("x", "said"): D0 + 21, ("snapchat", "venues"): D0 + 22, ("tiktok", "hashtags"): D0 + 23, ("tiktok", "interests"): D0 + 20}; ads, hand = {}, set()
        kinds = {"x": ("x_video", {"fans": ["@kofare"], "said": ["bread"], "age": [25, 40]}), "snapchat": ("snap_video", {"venues": ["beach"], "interests": ["food"]}), "tiktok": ("tiktok_feed", {"hashtags": ["bread"], "interests": ["food"], "gender": ["women"]})}
        for n in range(200):
            groups = []
            for p in r.sample(list(kinds), r.randrange(1, 4)):
                f, all_ = kinds[p]; who = {k: v for k, v in all_.items() if r.random() < 0.5}; groups.append({"formats": [f], "weight": 1, "hours": [], "who": {**RW, **who}})
            i, bad = self.one([], groups=groups, total=6_000); self.assertEqual(bad, []); ads[i] = groups
            for m, g in enumerate(groups): p = F.FORMAT[g["formats"][0]]["platform"]; k = p if not m else f"{p}.{m + 1}"; hand |= {(i, k, c) for c in g["who"] if (p, c) in gone}
        self.x.changed.going.update(gone); org = self.x._org("una"); rows = self.x.changed.touched(org); self.assertEqual({(x["campaign"], x["platform"], x["choice"]) for x in rows}, hand); self.assertEqual(len(rows), len(hand)); self.assertGreater(len(hand), 150)
        self.assertEqual({tuple(x["fix"]) for x in rows}, {("without", "stop")}); self.assertEqual([x["day"] for x in rows], sorted(x["day"] for x in rows))
        yes = [x for n, x in enumerate(rows) if n % 5 == 0]; fixed = {}
        for x in yes: self.assertEqual(self.x.changed.fix("una", x["campaign"], x["platform"], x["choice"], "without"), ""); fixed.setdefault((x["campaign"], x["platform"]), set()).add(x["choice"])
        whole = {i: self.x.camps[i]["whole"] for i in ads}
        for day in range(D0 + 19, D0 + 25):
            for i in ads: self.x.changed.ended(i, day)
        for i, groups in ads.items():
            for m, g in enumerate(groups):
                p = F.FORMAT[g["formats"][0]]["platform"]; k = p if not m else f"{p}.{m + 1}"; hit = {c for c in g["who"] if (p, c) in gone}; c = self.x.camps[i]; ok = fixed.get((i, k), set()); live = c["reach"]._live(k)
                self.assertEqual(live, hit <= ok, (i, k)); w = c["of"][k]["who"]; self.assertEqual(w, {f: v for f, v in g["who"].items() if f not in ok})                    # what still runs is as chosen, or as a person said
        self.assertEqual(self.x.changed.touched(org), []); self.assertEqual({i: self.x.camps[i]["whole"] for i in ads}, whole)

    # ---- 229
    def test_the_last_day_to_cancel_is_told_at_each_step_once(self):
        row = {"id": "a", "cancel_by": 120, "told": []}; said = []
        for d in range(100, 125):
            for _, left in Z.to_tell([row], d): row["told"].append(d); said.append(left)
        self.assertEqual(said, [7, 3, 1, 0]); late = {"id": "b", "cancel_by": 120, "told": []}; self.assertEqual(Z.to_tell([late], 118), [["b", 2]]); late["told"] = [118]; self.assertEqual([Z.to_tell([late], d) for d in (118, 119, 120, 121)], [[], [["b", 1]], [["b", 0]], []])

    def test_ads_49_an_event_moves_by_a_week(self):
        """ADS-49: an event on X, a booked TikTok day and a Snapchat Lens in one launch. Every last day to cancel is told in time."""
        ev = {"id": "cup", "name": "City Cup", "start": D0 + 20, "end": D0 + 21}; self.w["x"].lists_events = (ev,); org = self.x._org("una")
        self.w["tiktok"].offer = {"id": "t1", "cents": 900, "least": 100, "until": 10 ** 12, "first": D0 + 20, "last": D0 + 20, "book_by": D0 + 6, "cancel_by": D0 + 10}; self.w["snapchat"].offer = {"id": "s1", "cents": 700, "least": 100, "until": 10 ** 12, "first": D0 + 18, "last": D0 + 22, "book_by": D0 + 5, "cancel_by": D0 + 8}
        self.assertEqual([(r["platform"], r["state"], r["book_by"]) for r in self.x.booked.calendar("una", D0, 30)], [("snapchat", "offered", D0 + 5), ("tiktok", "offered", D0 + 6)])
        g = [{"formats": ["x_video"], "weight": 1, "hours": [], "who": {**RW, "events": [ev]}}, {"formats": ["tiktok_top_view", "snap_lens"], "weight": 2, "hours": [], "who": RW}]
        i, bad = self.one([], groups=g, prices={"tiktok": "t1", "snapchat": "s1"}); self.assertEqual(bad, []); self.assertEqual([(r["platform"], r["cancel_by"], r["state"]) for r in self.x.booked.calendar("una", D0, 30)], [("snapchat.2", D0 + 8, "booked"), ("tiktok.2", D0 + 10, "booked")])
        said = {}; tell = lambda d: [said.setdefault(r["platform"], []).append((d - D0, r["left"], r["off"])) for r in self.x.booked.follow(org, d) + self.x.booked.tell(org, d)]  # noqa: E731
        for d in range(D0, D0 + 5): tell(d)
        self.assertEqual(said, {"snapchat.2": [(1, 7, None)], "tiktok.2": [(3, 7, None)]}); self.w["x"].lists_events = ({**ev, "start": D0 + 27, "end": D0 + 28},)
        for d in range(D0 + 5, D0 + 12): tell(d)
        self.assertEqual(said["snapchat.2"][1:], [(5, 3, [D0 + 25, D0 + 29]), (7, 1, [D0 + 25, D0 + 29]), (8, 0, [D0 + 25, D0 + 29])]); self.assertEqual(said["tiktok.2"][1:], [(5, 5, [D0 + 27, D0 + 27]), (7, 3, [D0 + 27, D0 + 27]), (9, 1, [D0 + 27, D0 + 27]), (10, 0, [D0 + 27, D0 + 27])])
        x = self.there(i, "x")["sent"][0]; self.assertEqual((x["days"], x["who"]["events"][0]["start"]), ([D0 + 13, D0 + 29], D0 + 27))                                          # X follows by itself: two weeks before the new day
        self.w["snapchat"].can_unbook = False; self.assertEqual(self.x.booked.answer("una", i, "snapchat.2", "cancel"), "late"); self.assertEqual(self.x.booked.answer("una", i, "tiktok.2", "cancel"), ""); self.assertFalse(self.x.camps[i]["reach"]._live("tiktok.2")); self.assertTrue(self.x.camps[i]["reach"]._live("snapchat.2"))
        self.assertEqual([(r["platform"], r["state"]) for r in self.x.booked.calendar("una", D0, 30) if r["campaign"]], [("snapchat.2", "booked"), ("tiktok.2", "cancelled")])

    def test_kept_as_it_is_nothing_more_is_said_until_something_changes(self):
        self.w["tiktok"].offer = {"id": "t1", "cents": 900, "least": 100, "until": 10 ** 12, "first": D0 + 20, "last": D0 + 20, "book_by": D0 + 6, "cancel_by": D0 + 10}
        i, bad = self.one(["tiktok_top_view"], prices={"tiktok": "t1"}); self.assertEqual(bad, []); org = self.x._org("una"); self.assertEqual(len(self.x.booked.tell(org, D0 + 4)), 1); self.assertEqual(self.x.booked.answer("una", i, "tiktok", "keep"), "")
        self.assertEqual([self.x.booked.tell(org, D0 + d) for d in range(5, 12)], [[]] * 7)

    def test_the_register_is_whole(self): self.assertEqual(Z.problems(), [])


for n in [n for n in dir(Base) if n.startswith("test_") and n not in vars(Better)]: setattr(Better, n, None)
del Base
