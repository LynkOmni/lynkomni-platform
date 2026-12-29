"""BTN-T1 to BTN-T4 and BTN-T6 on practice platforms (LynkAds, the one button; build section 12). The expected figures are worked by hand before the
run and stand beside each check. BTN-T5 needs a person with a phone and is not here."""
import random, unittest
from unittest import mock

from core import ad_areas as B, ad_learn as L, ad_lent as E
from services.ad_platforms import SandboxAdPlatform
from services.ads import HOSTED_BY_CHOICE
from tests import test_ad_button as T
from tests.test_ad_campaign import BRIEF

D, PHOTO = T.D, T.PHOTO


class World(T.World):
    pass
for _n in [n for n in dir(World) if n.startswith("test_")]: setattr(World, _n, None)


class Tasks(World):
    def registers(self, meta=0, google=0):
        """More areas than there are today, made the way the registers make them."""
        grow = {"meta": meta, "google": google}
        return [{**x, "parts": [*x["parts"], *({"id": f"m{n}", "name": f"Place {n}"} for n in range(grow[x["id"]]))]} if x["id"] in grow else x for x in B.R["platforms"]]

    def test_t1_200_areas_60_unticked_30_days(self):
<<<<<<< HEAD
        # by hand: 80 places of LynkOmni and outside together today; 77 + 43 more make 200. 10 + 50 are unticked. $900 in 30 days, $300 paid ahead: nothing may
        # be asked for, spent or shown in the 60, and the platforms may spend 90,000 cents at most together
        self.b.refresh(platforms=self.registers(77, 43)); self.assertEqual(len(self.b.list), 200); self.pay(30_000); self.p.ad_sales.team("lea", "staff"); r = random.Random(1)
=======
        # by hand: 26 places of LynkOmni and the rest outside today; 120 more make 200. 10 + 50 are unticked. $900 in 30 days, $300 paid ahead: nothing may
        # be asked for, spent or shown in the 60, and the platforms may spend 90,000 cents at most together
        self.b.refresh(platforms=self.registers(80, 40)); self.assertEqual(len(self.b.list), 200); self.pay(30_000); self.p.ad_sales.team("lea", "staff"); r = random.Random(1)
>>>>>>> origin/t17b
        rows = self.b.areas("una", PHOTO); usable = {s: [x["id"] for x in rows if x["on"] and x["side"] == s] for s in ("in", "out")}; off = r.sample(usable["in"], 10) + r.sample(usable["out"], 50)
        i, bad = self.send("all", 90_000, 30, off); self.assertEqual(bad, []); self.looked(); used = {}; self.p.register("shop", "RW")
        for d in range(30):
            for k in ("meta", "google"):
                for c in self.w[k].camps.values():                                     # this world spends wherever it was not told to stay out
                    at = [a["id"] for a in self.b.list if a["platform"] == k and a["id"] not in c["without"]]; n = min(c["limit"] - c["spent"], 1_000)
                    for a in r.sample(at, min(9, len(at))): used[a] = used.get(a, 0) + n
                    c["spent"] += n; c["results"] += r.randrange(4)
            for p in (a["id"] for a in self.b.list if a["side"] == "in"):              # and every place of LynkOmni asks for an advert each day
                self.p.ads.set_hosting("shop", p, True) if p in B_HOSTED else None
                if (ad := self.p.ads.select("shop", p, lang="en", today=f"2027-01-{d + 1:02d}")): used[p] = used.get(p, 0) + 1
            self.x.day(i, D + d)
        self.assertEqual([a for a in off if used.get(a)], []); self.assertEqual(self.x.camps[i]["diff"], {}); self.assertGreater(sum(a.startswith(("meta", "google")) for a in used), 50); self.assertTrue([p for p in used if p in usable["in"]])
        self.assertLessEqual(sum(x["spent"] for x in self.x.camps[i]["reach"].p.values()), 90_000)

    def test_t2_10_join_and_6_leave_while_1000_run(self):
        # by hand: 8 outside and 2 on LynkOmni join, 4 outside and 2 on LynkOmni leave. 900 adverts are Everywhere or Outside with everything ticked, 100
        # have unticked Social: those get the 6 new ones of Facebook as a question. No budget changes: 1,000 x $20 = $20,000
        self.pay(200_000); self.p.ad_sales.team("lea", "staff"); ids = []
        for n in range(1_000):
            i, bad = self.send("all" if n % 50 == 0 else "out", 2_000, off=["group:social"] if n % 10 == 9 else []); self.assertEqual(bad, []); ids.append(i)
        parts = {"meta": 6, "google": 2}; gone = {"meta": {"threads", "messenger", "instagram"}, "google": {"maps"}}
        plat = [{**x, "parts": [p for p in x["parts"] if p["id"] not in gone[x["id"]]] + [{"id": f"n{n}", "name": f"New {n}"} for n in range(parts[x["id"]])]} if x["id"] in parts else x for x in B.R["platforms"]]
        S = {**B.S, "screens": {**B.S["screens"], "places": [*B.S["screens"]["places"], "tram_board", "lift_screen"]}}; places = [p for p in B.PLACES["places"] if p["id"] not in ("stop_board", "gate_lane_idle")] + [{"id": k, "kind": "signage"} for k in ("tram_board", "lift_screen")]
        with mock.patch.dict(B.S, S):
            told = self.b.refresh(places, plat); self.assertEqual(len(told), 1_000); self.assertEqual({len(n["asks"]) for n in told.values()}, {0, 6})
            for n, i in enumerate(ids):
                came = told[i]["came"]; self.assertEqual(len(came), 2 if n % 10 == 9 else 10 if n % 50 == 0 else 8); self.assertEqual(self.x.camps[i]["whole"], 2_000); c = self.x.camps[i]; self.assertLessEqual(sum(map(c["reach"].held, c["reach"].p)), 2_000)
                for k, s in c["button"]["sent"].items():
                    self.assertFalse({"meta:threads", "google:maps", "stop_board", "gate_lane_idle"} & {*s["places"], *s["without"]})
                    if k != "lynkomni": self.assertEqual(self.w[k].camps[c["refs"][k]]["without"], s["without"])
        self.assertEqual(sum(self.there().values()) + sum(c["limit"] for c in self.x.world["lynkomni"].camps.values()), 2_000_000); self.assertEqual(len(self.b.notes["m1"]), 1_000)

    def test_t3_the_truth_is_inside_the_range_as_often_as_said(self):
        # the page says 8 times in 10. 1,000 businesses with a true price of a result the estimate never sees; days jump about more than luck alone.
        # by hand: 800 expected; the luck of 1,000 draws is about 13 either way, so 760 to 900 passes (a little too careful is allowed, too sure is not)
        r = random.Random(7); inside = tried = 0
        def poisson(m):
            n, x = 0, r.expovariate(1)
            while x < m: n += 1; x += r.expovariate(1)
            return n
        while tried < 1_000:
            cost = r.choice([20, 60, 150, 400]); day = r.choice([500, 1_500, 4_000]); wild = r.choice([1, 1, 2]); days, s, n = {0: {"google": [0, 0]}}, 0, 0
            for d in range(1, 41): m = day / cost * r.gammavariate(8 / wild, wild / 8); s += day; n += poisson(m); days[d] = {"google": [s, n]}
            known = L.base([{"id": "a", "days": days}], 41); g = L.guess(known, {"google": day * 10}, 10)
            if not g: continue
            tried += 1; got = sum(poisson(day / cost * r.gammavariate(8 / wild, wild / 8)) for _ in range(10)); inside += g["low"] <= got <= g["high"]
        self.assertTrue(760 <= inside <= 900, inside); print(f"BTN-T3: inside {inside} of 1,000 (said: 800)")

    def test_t4_no_favour_to_lynkomni(self):
        # by hand: $90 shared in three; LynkOmni takes $1 a day and brings nothing, Google brings a result for 10 cents. A place
        # is judged once a tenth of its money is spent (300 of 3,000, the third day); then a fifth of what it has left moves each day: 2,700 -> 540; below 100 cents left nothing worth moving is there within the month
        class Poor(SandboxAdPlatform):
            def learn(self, ref): return []
            def put(self, a, key, adverts, limit): x = super().put(a, key, adverts, limit); self.camps[x["ref"]].update(ads=[], places={}); return x
        for worst in ("lynkomni", "meta"):
            self.setUp(); self.w["lynkomni"] = self.x.world["lynkomni"] = Poor("lynkomni"); self.pay(100_000); i, _ = self.send(total=9_000, days=30); q = self.x.camps[i]["reach"].p; moved = []
            for d in range(30):
                for k in q: self.w[k].spend(100, 0 if k == worst else 10 if k == "google" else 3)
                moved.append(self.x.day(i, D + d))
            moved = [m for m in moved if m]; self.assertEqual({m[0] for m in moved[:3]}, {worst}); self.assertEqual({m[1] for m in moved}, {"google"}); self.assertLess(q[worst]["want"] - q[worst]["spent"], 100, q)
            if worst == "lynkomni": self.assertEqual(moved[0], ["lynkomni", "google", 540])

    def test_t6_500_screens_offline_3_days(self):
        # by hand: $50 = 5,000,000 thousandths; a showing costs 150, a screen gets 20 cents = 133 showings (19,950). 250 screens take all but 12,500, which
        # is 83 showings (12,450) for the next one: 50 are left over and 249 get nothing. All 251 show everything for 3 days without a line, one kind of
        # place is unticked meanwhile, some reports come twice, 40 screens say more than they were lent, 10 come back after 8 days
        q, r, got = E.Lent(5_000_000, 150), random.Random(3), {}
        for n in range(500): got[n] = q.lend(1_000, f"l{n}", f"s{n}", "stop_board" if n % 2 else "gate_lane_idle")
        self.assertEqual([sum(v == k for v in got.values()) for k in (133, 83, 0)], [250, 1, 249]); self.assertEqual(q.left(), 50)
        q.untick("stop_board"); self.assertEqual(q.lend(1_100, "x", "s999", "stop_board"), 0); self.assertEqual(q.until("stop_board", 1_100), 1_000 + 720); self.assertIsNone(q.until("stop_board", 1_721))
        shown = 0; late = set(range(0, 20, 2)); told = [n for n in got if got[n] and n not in late]; r.shuffle(told)
        for n in told:
            more = 10 if n % 6 == 0 else 0; q.seen(1_000 + 3 * 1_440, f"l{n}", 1, got[n] + more, True); shown += got[n] + more
            if n % 3 == 0: self.assertEqual(q.seen(1_000 + 3 * 1_440, f"l{n}", 1, got[n] + more, True), 0)
            self.assertLessEqual(q.paid + q.held(), 5_000_000)
        for n in late: self.assertEqual(q.seen(1_000 + 720 + 10_080 + 1, f"l{n}", 1, got[n], True), 0); shown += got[n]
        lent = 250 * 133 + 83; self.assertEqual((q.paid, q.paid + q.free * 150), ((lent - 10 * 133) * 150, shown * 150)); self.assertLessEqual(q.paid, 5_000_000); self.assertEqual(q.held(), 0)

    def test_t6_the_bill_of_three_screens(self):
        # by hand: $20 on screens in Rwanda, whose price is 53 cents for 1,000 (35% of 150, rounded). 20 cents are 377 showings. Two screens tell 377
        # each: 754 x 0.053 cents = 39.96, so the bill says 40 at most, and less where the daily caps take showings off
        self.p.ad_sales.team("lea", "staff"); self.pay(5_000); i, _ = self.send("in", 2_000, off=["group:apps", "group:tills", "group:receipts"], brief=BRIEF); self.looked(); s = self.p.ad_sales; ad = self.x.world["lynkomni"].camps["lynkomni-1"]["ads"][0]
        for m in ("shop1", "shop2", "shop3"): self.p.register(m, "RW")
        for m in ("shop1", "shop2", "shop3"): self.assertEqual(s.lend(ad, m, "stop_board")[0], 377)
        self.assertEqual(s.lend(ad, "shop1", "stop_board"), (0, None)); h = int(__import__("time").time()) // 3600; self.b.tick("una", i, "stop_board", False); self.assertIsNotNone(next(x for x in self.b.state("una", i) if x["id"] == "stop_board")["until"])
        for m in ("shop1", "shop2"):
            k = s.lent_to(ad, m); self.assertEqual([s.seen_offline(ad, k, m, "scr", h, 377, True), s.seen_offline(ad, k, m, "scr", h, 377, True)], [377, 0])
        self.assertGreater(s.milli(ad)[1], 0); self.assertLessEqual(s.milli(ad)[1], 754 * 53); self.assertEqual(s.lend(ad, "shop1", "stop_board"), (0, None)); self.x.look(i); self.assertLessEqual(self.x.camps[i]["reach"].p["lynkomni"]["spent"], 40)


B_HOSTED = HOSTED_BY_CHOICE
del World
if __name__ == "__main__": unittest.main()
