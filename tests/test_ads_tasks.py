"""ADS-01 to ADS-40, the difficult enterprise tasks of LynkAds (project doc claude/lynkomni-ads-manager.md, BEAT THE MARKET; build section 12), on
practice platforms. The expected figures are worked by hand first and stand beside each check. What is not here has not been run."""
import os, random, time, unittest
from fractions import Fraction as Fr
from unittest import mock

from core import ad_learn as L, ad_lift as H, ad_reach as Q, ad_share as S
from services.ad_platforms import SandboxAdPlatform
from services.control import COMPANY
from services.platform import Platform

FORMAT = {"meta": "meta_feed", "google": "google_search", "tiktok": "tiktok_feed", "microsoft": "microsoft_search", "linkedin": "linkedin_photo", "snapchat": "snap_photo", "pinterest": "pin_photo", "reddit": "reddit_photo", "x": "x_photo",
          "openai": "chatgpt_card", "quora": "quora_photo", "nextdoor": "nextdoor_photo"}
BRIEF = {"files": [{"w": 2160, "h": 2160}, {"w": 1080, "h": 1920}, {"w": 1080, "h": 1920, "ms": 15_000}], "words": {"name": ["Bakery"], "text": ["Bread"], "headline": ["Bread"], "description": ["At six"], "long_headline": ["Bread"]}, "products": []}


class World(unittest.TestCase):
    def world(self, names, money=None):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(os.environ.pop, "LYNK_MODE", None); self.p = Platform(); self.p.register("m1", "RW")
        self.w = {k: SandboxAdPlatform(k, *(money or {}).get(k, ())) for k in names}; self.x = self.p.ad_outside; self.x.world = dict(self.w); self.p.ad_sales.team("una", "m1"); self.x.business("m1", "max")
        for k in names: self.assertEqual(self.x.connect("una", k, f"a-{k}"), "")
    def start(self, names, total, **kw):
        i, left = self.x.start("una", kw.pop("name", "Bread"), kw.pop("brief", BRIEF), [FORMAT[k] for k in names], total, **kw); self.assertEqual(left, {}); return i
    def there(self, i):
        """What the platforms themselves hold as limits for this campaign, in US cents and never rounded down."""
        c = self.x.camps[i]; return sum(Fr(self.w[k].camps[ref]["limit"] * self.w[k].per_cent[1], self.w[k].per_cent[0]) for k, ref in c["refs"].items())
    def log(self, what): return [e["payload"] for e in self.p.c.store.of(COMPANY, what)]

    def test_ads_01_every_family_at_twelve_platforms_and_lynkomni(self):
        # one brief, 8 countries, all 15 families, twelve platforms and LynkOmni's own places in one go. By hand: every campaign is there once, every ad inside its format's own limits, and each kind that cannot take the brief is named with its reason: two need a video of at most 6 seconds, two need a post that exists already
        from core import ad_formats as F
        from core.regions import COUNTRIES
        twelve = ["meta", "google", "tiktok", "microsoft", "linkedin", "snapchat", "openai", "spotify", "open_market", "streets", "apple", "x"]; self.world(twelve); long = {k: ["Fresh"] for f in F.FORMAT.values() for k in f["words"]}
        b = {"files": [{"w": 2160, "h": 2160}] * 3 + [{"w": 2160, "h": 3840, "ms": 15_000}], "words": long, "products": ["L1", "L2", "L3"]}; ready = self.x.plan("una", b)["ready"]; good = [f for f, m in ready.items() if not m]; lands = sorted(COUNTRIES)[:8]
        self.assertEqual({F.FORMAT[f]["family"] for f in good}, {f["id"] for f in F.R["families"]}); self.assertEqual({f: m for f, m in ready.items() if m}, {**{f: [["files", "long", 6]] for f in ("youtube_bumper", "snap_commercial")}, **{f: [["post", "none", 1]] for f in ("tiktok_spark", "x_post")}}); self.w["snapchat"].refuse = "age_label"
        s = self.p.ad_sales; s.add_money("una", "k", 20_000); s.money_answer("m1", "k", True); allow = lambda codes: {k: {"index": 100, "blocked": [], "allowed": [], "on": True} for k in codes}                                    # noqa: E731
        c = {"name": "All", "goal": "visits", "total": 130_000, "start": 40_000, "end": 40_009, "groups": [{"formats": good + ["youtube_bumper", "lynk_words", "lynk_receipt", "lynk_screen"], "weight": 1, "hours": [], "who": {"countries": lands}}]}
        with mock.patch.object(s, "countries", allow): i, bad, left = self.x.campaign("una", c, b, "https://b.example/", inside={"category": "food", "words": {"en": "Fresh"}}, today=39_000)
        self.assertEqual((bad, left), ([], {"youtube_bumper": [["files", "long", 6]]})); [self.x.turn(i) for _ in range(3)]; self.assertEqual({k: len(w.camps) for k, w in self.w.items() if k != "lynkomni"}, {**{k: 1 for k in twelve}, "snapchat": 0})
        r = self.x.report("una", i)["platforms"]; self.assertEqual((r["snapchat"]["state"], r["snapchat"]["why"]), ("failed", "age_label")); self.assertEqual(len(r), 13); sent = [a for k in twelve for q in self.w[k].camps.values() for a in q["sent"]]; self.assertEqual(len(sent), len({a["format"] for a in sent}))
        for a in sent:
            x = F.FORMAT[a["format"]]; self.assertFalse(F.misses(a["format"], b)); self.assertTrue(all(len(a["words"][p]) <= n and all(len(t) <= z for t in a["words"][p]) for p, (n, z) in x["words"].items())); self.assertEqual(a["who"]["countries"], lands)
        self.assertGreater(len(sent), 80); self.assertLessEqual(self.there_(i), 130_000)
    def there_(self, i): c = self.x.camps[i]; return sum(self.w[k].camps[ref]["limit"] for k, ref in c["refs"].items() if k != "lynkomni")

    def test_ads_02_one_budget_over_twelve_platforms(self):
        # $100,000 for 30 days: 10,000,000 cents, 833,333 or 833,334 for each of the twelve. Two answer late and one counts in francs, 13 for a cent.
        names = list(FORMAT); self.world(names, {"linkedin": ("RWF", (13, 1))}); i = self.start(names, 10_000_000); r = random.Random(2); moves = 0
        self.assertEqual({x["want"] for x in self.x.camps[i]["reach"].p.values()}, {833_333, 833_334}); self.assertEqual(self.w["linkedin"].camps["linkedin-1"]["limit"] % 13, 0)
        good = {k: r.randrange(1, 9) for k in names}
        for d in range(30):
            for h in range(4):
                for k in ("meta", "x"): self.w[k].down = r.random() < 0.6
                self.x.turn(i); self.assertLessEqual(self.there(i), 10_000_000)
            for k in names:
                n = r.randrange(20_000, 60_000); self.w[k].spend(n * self.w[k].per_cent[0], n * good[k] // 40_000)
            for k in ("meta", "x"): self.w[k].down = False
            m = self.x.day(i, 20_000 + d); moves += m is not None; self.assertLessEqual(self.there(i), 10_000_000)
        spent = sum(Fr(c["spent"] * w.per_cent[1], w.per_cent[0]) for w in self.w.values() for c in w.camps.values()); self.assertLessEqual(spent, 10_000_000); self.assertTrue(all(len(w.camps) == 1 for w in self.w.values()))
        told = self.log("adreach.moved"); self.assertGreater(moves, 5); self.assertEqual(len(told), moves); self.assertTrue(all(t["source"] != t["to"] and t["cents"] > 0 for t in told))         # every move is written down with from, to and how much

    def test_ads_03_a_million_products_and_fifty_thousand_changes(self):
        # 1,000,000 products in 200 requests of 5,000. Then in one hour 50,000 changes, 20,000 of them sold out, 833 or 834 a minute, and the platform is away for ten minutes of it. The time agreed beforehand: gone within a minute of the
        # platform answering; every sold-out one is said before any price, and at the end shop and platform are the same, line by line
        self.world(["google"]); g, w, r = self.x.stock("m1", "google"), self.w["google"], random.Random(3); shop = {f"p{n}": (r.randrange(100, 90_000), 5) for n in range(1_000_000)}
        for i, (p, n) in shop.items(): g.set(i, p, n)
        self.assertEqual(self.x.send_goods("m1", "google", 1_000), 0); self.assertEqual((w.asked - 1 + 1, len(w.shelf)), (200, 1_000_000)); picks = r.sample(sorted(shop), 50_000); order = {}; put = w.products
        w.products = lambda a, k, rows: (order.__setitem__(k, [v is None or not v[1] for v in rows.values()]), put(a, k, rows))[1]
        for m in range(60):
            for n in range(m * 50_000 // 60, (m + 1) * 50_000 // 60):
                i = picks[n]; p = shop[i][0]; shop[i] = (p, 0) if n % 5 < 2 else (p + 7, 5); g.set(i, *shop[i])
            w.down = 20 <= m < 30; left = self.x.send_goods("m1", "google")
            if not w.down: self.assertEqual(left, 0); self.assertFalse([i for i in picks[:(m + 1) * 50_000 // 60] if w.shelf[i] != (shop[i][0], shop[i][1] > 0)])
        self.assertTrue(all(o == sorted(o, reverse=True) for o in order.values())); self.assertEqual(sum(map(len, order.values())), 50_000); self.assertEqual(w.shelf, {i: (p, n > 0) for i, (p, n) in shop.items()}); self.assertEqual(sum(not v[1] for v in w.shelf.values()), 20_000)

    def test_ads_05_a_hundred_countries_by_their_own_clocks(self):
        # one ad in 100 countries from 27 to 30 March 2027, 06:00 to 10:00 every day; the clocks change in Europe on the 28th. It shows by the clock on the wall where the screen stands: at 06:00 and 09:59, not at 05:59 or 10:00, not on the 26th or 31st
        import datetime as dt
        from zoneinfo import ZoneInfo
        from core.regions import COUNTRIES, country
        from tests.test_ad_sales import plan
        self.world(["google"]); lands = sorted(COUNTRIES)[:100]; self.assertGreater(len({country(k)["tz"] for k in lands}), 60); sale = self.p.ad_sales; self.p.ad_sales.team("nia", "staff"); a, z = ((dt.date(2027, 3, d) - dt.date(1970, 1, 1)).days for d in (27, 30))
        langs = ["en", *(f"l{n}" for n in range(49))]; words = {k: f"Bread {k}" for k in langs}; i = "wide"; row = {**plan(start=a, end=z), "countries": lands, "words": words, "day": 10_000, "total": 40_000}
        with mock.patch.object(sale, "countries", lambda codes: {k: {"index": 100, "blocked": [], "allowed": [], "on": True} for k in codes}): i = sale.draft("una", row); self.assertEqual(sale.send("una", i, (a - 5) * 86_400), "")
        self.assertEqual(sale.look("nia", i, "approved", now=(a - 4) * 86_400), ""); sale.hours[i] = [[list(range(7)), 360, 600]]; sale.purse("m1").added = 40_000; sale.purse("m1").held[i] = 40_000; cid = sale.camp[i]; wrong = []
        for k in lands:
            tz = ZoneInfo(country(k)["tz"])
            for d in range(26, 32):
                for h, m, yes in ((5, 59, 0), (6, 0, 1), (9, 59, 1), (10, 0, 0)):
                    at = dt.datetime(2027, 3, d, h, m, tzinfo=tz).timestamp()
                    if sale.serves(cid, at, k) != bool(yes and 27 <= d <= 30): wrong.append((k, d, h, m))
        self.assertEqual(wrong, []); self.assertEqual({sale.desk.ads[i]["words"][k] for k in langs}, set(words.values()))
        # 40 accounts in 40 currencies: what each spent, in cents, is never made smaller than it was and never a cent more; the limits never pass $900
        r = random.Random(5); sum_, exact = 0, Fr(0)
        for n in range(40):
            rate = (r.choice([1, 7, 13, 149, 1_301, 25_000]), r.choice([1, 3, 10, 100])); self.p.ad_sales.team(f"o{n}", f"b{n}"); self.x.business(f"b{n}", "max"); w = self.x.world["google"] = SandboxAdPlatform(f"g{n}", f"C{n:02}", rate); self.x.connect(f"o{n}", "google", "a")
            j, _ = self.x.start(f"o{n}", "B", BRIEF, ["google_search"], 90_000); c = next(iter(w.camps.values())); self.assertLessEqual(Fr(c["limit"] * rate[1], rate[0]), 90_000); w.spend(r.randrange(1, c["limit"])); self.x.look(j); got = self.x.report(f"o{n}", j)["spent"]; true = Fr(c["spent"] * rate[1], rate[0]); self.assertTrue(0 <= got - true < 1); sum_ += got; exact += true
        self.assertLess(sum_ - exact, 40)

    def test_ads_06_ten_thousand_changes_and_all_undone(self):
        # 5,000 campaigns, each with a new budget ($20.00 to $26.00) and a pause: 10,000 changes, then 10,000 times undo, the last first
        self.world(["google", "meta"]); ids = [self.start(["google", "meta"], 2_000, name=f"C{n}") for n in range(5_000)]; look = lambda: {k: {r: (c["limit"], c["state"]) for r, c in w.camps.items()} for k, w in self.w.items()}     # noqa: E731
        was, c = look(), self.x.control; self.assertEqual({v for w in was.values() for v in w.values()}, {(1_000, "running")})
        for i in ids: self.assertEqual((c.budget("una", i, 2_600), c.pause("una", i)), ("", "")); self.x.turn(i)
        self.assertEqual({v[1] for w in look().values() for v in w.values()}, {"stopped"}); n = [h["n"] for h in c.past if h["what"] in ("budget", "pause")]; self.assertEqual(len(n), 10_000)
        for k in reversed(n): self.assertEqual(c.undo("una", k), "")
        for i in ids: self.x.turn(i); self.x.turn(i)
        self.assertEqual(look(), was); self.assertTrue(all(self.x.camps[i]["whole"] == 2_000 for i in ids))

    def test_ads_07_two_hundred_thousand_search_words(self):
        # 40,000 searches, each written in five ways (capitals, order, signs, spaces): 160,000 doubles. Of the 40,000: every 10th holds "free" (4,000), every 10th from the 5th cost $12 without a sale (4,000), 1,000 hold the shop's own name
        # "Kivu Bread" (and of those, some with "free": the own name wins). 40,000 - 1,000 own = 39,000; the free and the costly among the own ones are kept: 100 + 100
        from core.ad_words import clean
        rows = []
        for n in range(40_000):
            own = "kivu bread " if n < 1_000 else ""; t = f"{own}{'free ' if n % 10 == 0 else ''}oven{n} shop"; w = t.split(); sp = 240 if n % 10 == 5 else 10
            rows += [{"text": x, "searches": 50 - k, "spent": sp, "sales": int(n % 10 == 3 and k == 0)} for k, x in enumerate((t, t.upper(), " ".join(reversed(w)), t.replace(" ", "  ") + "!", "\u201c" + t + "\u201d"))]
        self.assertEqual(len(rows), 200_000); random.Random(7).shuffle(rows); out = clean(rows, ["Kivu Bread"], ["free"], 1_200); why = [w for _, w, _ in out["out"]]
        self.assertEqual((len(out["brand"]), why.count("double"), why.count("never"), why.count("only_cost")), (1_000, 160_000, 3_900, 3_900)); self.assertEqual(len(out["keep"]), 40_000 - 1_000 - 7_800); self.assertEqual(len(out["keep"]) + 1_000 + len(why), 200_000)
        self.assertEqual(sum(r["searches"] for r in out["keep"] + out["brand"]), 240 * (len(out["keep"]) + 1_000)); self.assertFalse([r for r in out["keep"] if "free" in r["text"] or "kivu" in r["text"].lower()])
        self.assertEqual(clean([{"text": "Freeze dryer", "searches": 1}], never=["free"])["keep"][0]["text"], "Freeze dryer")                                                                                        # "free" inside another word is not "free"

    def test_ads_08_ads_in_ai_answers_beside_search(self):
        # two groups: search (Google, Microsoft) and answers (ChatGPT, Microsoft's Copilot). Microsoft is in both, with results of its own for each: 40 from search, 9 from answers. 60 orders: 30, 12, 7 and 6 by their codes, 5 without; three of them are told by two of them at once
        self.world(["google", "microsoft", "openai"]); g = lambda fs: {"formats": fs, "weight": 1, "hours": [], "who": {"countries": ["RW"]}}                                                                                         # noqa: E731
        i, bad, left = self.x.campaign("una", {"name": "S", "goal": "visits", "total": 40_000, "start": 40_000, "end": 40_009, "groups": [g(["google_search", "microsoft_search"]), g(["chatgpt_card", "microsoft_copilot"])]}, BRIEF, "https://b.example/", today=39_000); self.assertEqual((bad, left), ([], {}))
        refs = self.x.camps[i]["refs"]; self.assertEqual(sorted(refs), ["google", "microsoft", "microsoft.2", "openai.2"]); w = self.w["microsoft"]; self.assertEqual([[a["format"] for a in w.camps[refs[k]]["sent"]] for k in ("microsoft", "microsoft.2")], [["microsoft_search"], ["microsoft_copilot"]])
        w.camps[refs["microsoft"]].update(spent=4_000, results=40, claimed=40); w.camps[refs["microsoft.2"]].update(spent=900, results=9, claimed=9); self.x.look(i); p = self.x.report("una", i)["platforms"]; self.assertEqual((p["microsoft"]["results"], p["microsoft.2"]["results"]), (40, 9))
        n = 0
        for k, m in (("google", 30), ("microsoft", 12), ("openai.2", 7), ("microsoft.2", 6)):
            for _ in range(m): self.x.order("m1", f"o{n}", f"{i}.{k}"); n += 1
        for q in range(5): self.x.order("m1", f"free{q}", "")
        for q in (0, 1, 2): self.x.order("m1", f"o{q}", f"{i}.openai.2")                                                                                 # the last word before the order counts, and it stays one order
        t = self.x.truth("una", i); self.assertEqual((t["orders"], t["not_from_adverts"]), (60, 5)); self.assertEqual({k: v["counted"] for k, v in t["platforms"].items()}, {"google": 27, "microsoft": 12, "openai.2": 10, "microsoft.2": 6})

    def test_ads_09_seven_platforms_claim_1900_of_1000(self):
        # 1,000 orders: 90 from each of seven (630) and 370 that came without an ad. The seven say 1,900: 630 of it is true, 1,270 is not
        seven = list(FORMAT)[:7]; self.world(seven); i = self.start(seven, 700_000); says = [400, 350, 300, 300, 250, 200, 100]; self.assertEqual(sum(says), 1_900)
        for k, n in zip(seven, says): self.w[k].spend(100, n, n)
        self.x.look(i)
        for n in range(1_000): self.x.order("m1", f"o{n}", f"{i}.{seven[n // 90]}" if n < 630 else "")
        for n in range(1_000): self.x.order("m1", f"o{n}", f"{i}.{seven[n // 90]}" if n < 630 else "")                                     # every order told twice still counts once
        t = self.x.truth("una", i); self.assertEqual((t["orders"], t["claimed"], t["not_from_adverts"]), (1_000, 1_900, 370)); self.assertEqual([t["platforms"][k]["over"] for k in seven], [310, 260, 210, 210, 160, 110, 10]); self.assertEqual(1_900 - 1_000, 1_270 - 370)

    def test_ads_10_returns_over_sixty_days(self):
        # 600 orders of $30.00 that cost $10.00 and $2.00 delivery; every 10th comes back, every 15th is cancelled (every 30th is both: one order less, not two).
        # 60 + 40 - 20 = 80 are gone, 520 stay: sales 1,560,000; costs 520 x 1,200 + 80 x 200 (their delivery was still paid) = 640,000
        self.world(["google"]); i = self.start(["google"], 100_000); o = lambda n, state="confirmed", **m: self.x.order("m1", f"o{n}", f"{i}.google", state, money=m or None)                        # noqa: E731
        for n in range(600): o(n, value=3_000, goods=1_000, delivery=200, fees=0, tax=0)
        self.assertEqual(self.x.left("una"), [[i, 600, 1_800_000, 720_000, 1_080_000, 0]])
        for d in range(60):
            for n in range(d * 10, d * 10 + 10):
                if n % 10 == 0: o(n, "returned")
                if n % 15 == 0: o(n, "cancelled")
        self.assertEqual(self.x.left("una"), [[i, 520, 1_560_000, 640_000, 920_000, 0]]); t = self.x.truth("una", i); self.assertEqual((t["orders"], t["taken_off"]), (520, 80))

    def test_ads_11_forty_places_with_and_forty_without(self):
        # 28 days before and 28 after, 100 orders before everywhere. With ads 110 to 114 (112 on average), without 100: 480 more over 40 pairs
        rows = [[100, 110 + n % 5, 100, 100] for n in range(40)]; r = H.result(rows, 28, 28, 960_000); self.assertEqual((r["verdict"], r["extra"][1], r["each"]), ("helped", 480, 2_000))
        # the doubt range, by the slow way: all 820 averages of two in order, and the normal rule for 40 signed ranks (410 - 1.96 x 74.4 = 264.2)
        d = [10 + n % 5 for n in range(40)]; w = sorted(Fr(d[a] + d[b], 2) for a in range(40) for b in range(a, 40)); self.assertEqual(len(w), 820); low, high = w[264], w[-265]; self.assertEqual([r["extra"][0], r["extra"][2]], [low * 40, high * 40])
        r = H.result([[100, 100 + (6 if n % 2 else -6), 100, 100] for n in range(40)], 28, 28, 960_000); self.assertEqual((r["verdict"], r["extra"][1], r["each"]), ("unsure", 0, None))              # up here, down there: not sure

    def test_ads_12_no_winner_too_early(self):
        # three platforms where A gets 80, 50 and 20 of every 100 cents. 1,000 tests of two equal ads: about 50 may look different by luck; a rule that ignored the uneven money would call most of them
        r = random.Random(12); wrong = early = 0
        def one(good_b, over=True):
            rows = {}
            for k, a, rate in (("meta", 80, 6), ("google", 50, 9), ("tiktok", 20, 2)):
                sa, sb = 1_000 * a, 1_000 * (100 - a); got = lambda s, m: sum(r.random() < m * rate / 1_000 for _ in range(s // 200))                                                                        # noqa: E731,B023
                rows[k] = (sa, got(sa, 10), sb, got(sb, 10 * good_b))
            return L.verdict(rows, over)
        for _ in range(1_000): v = one(1); wrong += v in ("a", "b"); early += one(3, False) != "running"
        self.assertEqual(early, 0); self.assertLess(wrong, 70); self.assertGreater(sum(one(2) == "b" for _ in range(200)), 150)                                                     # and a really better one is found

    def test_ads_13_all_channels_and_a_hidden_answer(self):
        # two years of weeks made from an answer that is known here: $20,000 a week without ads, a season of $4,000, and for each $100: search $300, video $150 (half of it still works a week later), photos $80, letters $500, radio nothing at all;
        # and chance of about $600 a week. The margin written beforehand: every true figure inside its range, the likely one within 25 of 100, and radio not called a success
        import math
        from core.ad_mix import mix
        r = random.Random(13); true = {"search": (3.0, 0), "video": (0.75, 0.5), "photo": (0.8, 0), "letters": (5.0, 0), "radio": (0.0, 0)}; spent = {k: [r.randrange(0, 300_000 if k != "letters" else 60_000) for _ in range(104)] for k in true}; sold, last = [], 0.0
        for t in range(104):
            last = spent["video"][t] + 0.5 * last; sold.append(int(2_000_000 + 400_000 * math.sin(2 * math.pi * t / 52) + sum(b * spent[k][t] for k, (b, _) in true.items() if k != "video") + 0.75 * last + r.gauss(0, 60_000)))
        m = mix(spent, sold); back = {"search": 300, "video": 150, "photo": 80, "letters": 500, "radio": 0}; self.assertEqual((m["state"], m["alike"]), ("ok", []))
        for k, b in back.items(): lo, mid, hi = m["channels"][k]["back"]; self.assertTrue(lo <= b <= hi, (k, m["channels"][k])); self.assertLessEqual(abs(mid - b), max(25 * b // 100, 25), k)
        self.assertEqual(m["channels"]["video"]["keep"], 50); self.assertEqual(m["channels"]["radio"]["state"], "unsure"); self.assertEqual({m["channels"][k]["state"] for k in ("search", "video", "letters")}, {"ok"})
        twins = mix({"a": spent["search"], "b": [v * 2 + r.randrange(900) for v in spent["search"]]}, sold); self.assertEqual((twins["alike"], {c["state"] for c in twins["channels"].values()}), ([["a", "b"]], {"unsure"})); self.assertEqual(mix(spent, sold[:50])["state"], "few")      # two that always move together: not sure, and no winner

    def test_ads_14_till_online_calls_and_bookings(self):
        # 40 online orders, 25 at the till, 12 bookings and 30 calls. 10 online orders are fetched at the till with a receipt of their own; 6 callers also order (their order is one of the 40). Everything told twice. 77 orders in all, 30 calls beside them
        self.world(["google"]); i = self.start(["google"], 20_000); code = f"{i}.google"
        for _ in range(2):
            for n in range(40): self.x.order("m1", f"online{n}", code)
            for n in range(25): self.x.order("m1", f"till{n}", code)
            for n in range(10): self.x.order("m1", f"fetch{n}", code, of=f"online{n}")
            for n in range(12): self.x.order("m1", f"book{n}", code, kind="booking")
            for n in range(30): self.x.order("m1", f"call{n}", code, kind="call")
        self.assertEqual(self.x.kinds("una", i), {"sale": 65, "booking": 12, "call": 30, "visit": 0, "returned": 0}); self.assertEqual(self.x.truth("una", i)["orders"], 77); self.x.order("m1", "book3", code, "cancelled", kind="booking"); self.assertEqual(self.x.kinds("una", i)["booking"], 11)
        self.assertEqual({k for o in self.x.orders["m1"].values() for k in o}, {"id", "code", "state", "kind"})                                                                    # no name, number or face of anybody

    def test_ads_15_a_contract_seven_months_and_five_ads_later(self):
        # $120,000.01 signed on day 210 after ads on days 0, 40, 100, 160 and 205. last: all to the fifth. even: 5 x 2,400,000 and the odd cent. ends: 40, 20/3 three times, 40 of 100.
        # near: 210, 170, 110, 50 and 5 days away are 7, 5, 3, 1 and 0 times 30 days: parts 1, 4, 16, 64 and 128 of 213
        self.world(["google"]); d = 30_000; days = [0, 40, 100, 160, 205]; codes = [f"ad{n}.google" for n in range(5)]; got = {}
        for rule in ("last", "even", "ends", "near", "first"):
            self.x.rule_of_credit("una", rule); self.x.lead("m1", rule, "ad0.google", agreed=True); [self.assertTrue(self.x.touched("m1", rule, c, d + n)) for c, n in zip(codes, days)]
            r = self.x.signed("m1", rule, 12_000_001, d + 210); self.assertEqual(r["rule"], rule); self.assertEqual(sum(r["credit"].values()), 12_000_001); got[rule] = [r["credit"].get(c, 0) for c in codes]; self.assertIsNone(self.x.signed("m1", rule, 5, d + 211))
        self.assertEqual(got["last"], [0, 0, 0, 0, 12_000_001]); self.assertEqual(got["first"], [12_000_001, 0, 0, 0, 0]); self.assertEqual(sorted(got["even"]), [2_400_000] * 4 + [2_400_001]); near = lambda rs, w: self.assertTrue(all(abs(x - Fr(12_000_001 * p, sum(w))) < 1 for x, p in zip(rs, w)), rs)      # noqa: E731
        near(got["ends"], [6, 1, 1, 1, 6]); near(got["near"], [1, 4, 16, 64, 128]); self.assertFalse(self.x.touched("m1", "nobody", "x", d))                                             # somebody who never agreed is not kept

    def test_ads_16_profit_in_six_currencies(self):
        # six campaigns, one currency each (units for 100 cents). A sells most: 100 x $90.00 but keeps $3.00 of each. F sells 60 x $40.00 and keeps $22.00: F is the best. Ads cost $100 each. By hand, in cents: A 100 x 300 - 10,000 = 20,000; F 60 x 2,200 - 10,000 = 122,000
        self.world(["google"]); rates = {"A": (100, 100), "B": (130_000, 100), "C": (92, 100), "D": (15_500, 100), "E": (1_840, 100), "F": (60_000, 100)}; ids = {k: self.start(["google"], 10_000, name=k) for k in rates}; self.w["google"].spend(10_000); [self.x.look(i) for i in ids.values()]
        plan = {"A": (100, 9_000, 7_700, 500, 200, 300), "B": (80, 5_000, 3_000, 300, 100, 600), "C": (70, 6_000, 4_000, 400, 100, 700), "D": (50, 3_000, 1_500, 200, 50, 250), "E": (90, 4_500, 3_300, 300, 100, 400), "F": (60, 4_000, 1_300, 200, 100, 200)}; units = lambda c, k: c * rates[k][0] // 100      # noqa: E731
        for k, (n, *v) in plan.items():
            for q in range(n): self.x.order("m1", f"{k}{q}", f"{ids[k]}.google", money=dict(zip(("value", "goods", "delivery", "fees", "tax"), (units(c, k) for c in v))), rate=rates[k])
        rows = {k: next(r for r in self.x.left("una") if r[0] == i) for k, i in ids.items()}; self.assertEqual(self.x.left("una")[0][0], ids["F"]); self.assertEqual(max(rows, key=lambda k: rows[k][2]), "A")
        for k, (n, value, *cost) in plan.items(): true = n * (value - sum(cost)) - 10_000; self.assertTrue(0 <= true - rows[k][4] <= n * 5, (k, true, rows[k]))                                      # never better than it was, and at most a cent for each figure below it
        self.assertEqual((rows["A"][4], rows["F"][4]), (20_000, 122_000))

    def test_ads_17_a_platform_down_on_the_busiest_day(self):
        # $3,000 over three. Meta is away for six hours while the owner doubles the budget; it did one thing and lost the answer. Nothing may be there twice, never more than $6,000
        three = ["meta", "google", "tiktok"]; self.world(three); i = self.start(three, 300_000); m = self.w["meta"]
        m.lose_answers = 1; self.assertEqual(self.x.control.budget("una", i, 600_000), "")
        for h in range(6):
            m.down = True; self.x.turn(i); self.w["google"].spend(9_000, 3); self.x.look(i); self.assertLessEqual(self.there(i), 600_000)
        self.assertTrue(self.x.report("una", i)["platforms"]["meta"]["late"]); self.assertEqual(self.w["google"].camps["google-1"]["limit"], 200_000)                                    # the others went on with their new part
        m.down = False; [self.x.turn(i) for _ in range(3)]; self.x.look(i); self.assertEqual([len(self.w[k].camps) for k in three], [1, 1, 1]); self.assertEqual(self.there(i), 600_000); self.assertFalse(self.x.report("una", i)["platforms"]["meta"]["late"])

    def test_ads_18_an_account_blocked_in_the_middle(self):
        # $900 over three, Meta had spent $50 when it closed the account: the rest runs on. Its other $250 stay set aside,
        # because a block that is lifted lets it spend them again at once, and the budget must hold then too: 30,000 each, never 42,500
        three = ["meta", "google", "tiktok"]; self.world(three); i = self.start(three, 90_000); m = self.w["meta"].camps["meta-1"]; self.w["meta"].spend(5_000); self.x.look(i); m.update(state="blocked", why="policy", limit=5_000)
        self.x.look(i); self.x.turn(i); r = self.x.report("una", i)["platforms"]; self.assertEqual((r["meta"]["state"], r["meta"]["why"]), ("failed", "policy")); self.assertEqual([self.w[k].camps[f"{k}-1"]["limit"] for k in ("google", "tiktok")], [30_000, 30_000])
        asked = self.w["meta"].asked; [self.x.turn(i) for _ in range(9)]; self.assertEqual((self.w["meta"].asked, len(self.w["meta"].camps)), (asked, 1)); self.assertLessEqual(self.there(i), 90_000)                  # nothing is tried again behind its back

    def test_ads_22_totals_that_change_three_days_later(self):
        # 100 results on Monday; on Thursday the platform says it were 88. The report sent on Monday stays as it was, and the correction is written down
        self.world(["google"]); i = self.start(["google"], 100_000); g = self.w["google"]; g.spend(20_000, 100); self.x.day(i, 100); _, secret, _ = self.x.report_link("una", 100, 100); f = self.p.files; was = f.open_link(secret)["data"]; self.assertIn(b'"100"', was)
        g.camps["google-1"].update(results=88, claimed=88); self.x.day(i, 103); self.assertEqual(f.open_link(secret)["data"], was); self.assertEqual(self.x.camps[i]["notes"], [{"what": "corrected", "platform": "google", "from": [100, 100], "to": [88, 88]}])

    def test_ads_23_a_platform_takes_a_kind_of_ad_away(self):
        # told on day 30,000 that three kinds end on day 30,014. 300 ads of $90: 100 have another kind beside it, 100 have only it but a near kind is ready, 100 have only it at a platform with nothing else.
        # The owner changes 10 of the second kind by hand; on the day the other 90 change by themselves, and the last hundred give their $45 to Google
        self.world(["google", "meta", "reddit", "nextdoor"]); d = 30_000; go = lambda fs, n: self.x.start("una", f"C{n}", BRIEF, fs, 9_000, days=[d, d + 60], today=d)[0]                                        # noqa: E731
        a, b, c = ([go(fs, n) for n in range(100)] for fs in (["google_search", "meta_threads", "meta_feed"], ["google_search", "reddit_video"], ["google_search", "nextdoor_photo"])); x = self.x
        self.assertEqual(x.ending("m1"), []); [x.format_ends(f, d + 14) for f in ("meta_threads", "reddit_video", "nextdoor_photo")]; told = x.ending("m1"); self.assertEqual({e["campaign"] for e in told}, {*a, *b, *c}); self.assertEqual({len(e["instead"]) > 0 for e in told if e["format"] == "nextdoor_photo"}, {False})
        self.assertEqual({e["instead"][0] for e in told if e["format"] == "reddit_video"}, {"reddit_cards"}); r = lambda now: next((q for q in self.p.flow.tick("daily", ["m1"], now=now * 86_400 + 1) if q["automation"] == "ads-connection-ends"), None)      # noqa: E731
        self.assertIsNone(r(d - 1)); self.assertEqual(len(r(d)["formats"]), 300); self.assertIsNone(r(d + 1))                                                                                                 # told once, 14 days before
        for i in b[:10]: self.assertEqual(x.swap("una", i, "reddit_video", "reddit_photo"), "")
        self.assertEqual(x.swap("una", b[11], "reddit_video", "meta_feed"), "format"); [x.day(i, d + 13) for i in (*a, *b, *c)]; self.assertEqual(sum("reddit_video" in x.camps[i]["by"]["reddit"] for i in b), 90)      # the day before, nothing is taken away early
        [x.day(i, d + 14) for i in (*a, *b, *c)]; self.assertEqual(x.ending("m1"), []); sent = lambda k: [[y["format"] for y in q["sent"]] for q in self.w[k].camps.values() if q["state"] == "running"]                  # noqa: E731
        self.assertEqual((sent("meta"), sent("reddit"), sent("nextdoor")), ([["meta_feed"]] * 100, [["reddit_photo"]] * 10 + [["reddit_cards"]] * 90, [])); self.assertEqual({self.there(i) for i in (*a, *b, *c)}, {9_000}); self.assertEqual({self.w["google"].camps[x.camps[i]["refs"]["google"]]["limit"] for i in c}, {9_000})
        self.assertEqual(x.start("una", "Late", BRIEF, ["reddit_video"], 9_000, today=d + 14)[0], None)

    def test_ads_24_one_product_out_of_sixty_countries(self):
        # 60 campaigns on two platforms, 40 of them show product L7; Meta does not answer. 40 stop at Google at once, and for each of them Meta is named as not stopped yet
        self.world(["google", "meta"]); ids = [self.start(["google", "meta"], 2_000, name=f"C{n}", brief={**BRIEF, "products": ["L7"] if n % 3 else ["L8"]}) for n in range(60)]; hit = {i for n, i in enumerate(ids) if n % 3}; self.w["meta"].down = True
        out = self.x.crisis("una", product="L7"); self.assertEqual(out, {i: ["meta"] for i in hit}); self.assertEqual(sum(c["state"] == "stopped" for c in self.w["google"].camps.values()), 40); self.assertEqual(sum(c["state"] == "running" for c in self.w["google"].camps.values()), 20)
        self.w["meta"].down = False; [self.x.turn(i) for i in hit]; self.assertEqual({tuple(self.x.not_stopped(i)) for i in hit}, {()}); self.assertEqual(sum(c["state"] == "running" for c in self.w["meta"].camps.values()), 20)

    def test_ads_19_refused_by_four_for_four_reasons_and_fixed_in_one_go(self):
        # $900 over six: 15,000 each. Four say no, each for its own reason, so the two that took it share all of it. One corrected ad: 15,000 each again, and never more than $900 on the way.
        # A seventh campaign's account was closed: it is named, and nothing is tried there
        six = ["meta", "google", "tiktok", "x", "reddit", "quora"]; self.world(six); why = {"meta": "text_in_photo", "x": "claim", "reddit": "landing_page", "quora": "price_words"}
        for k, w in why.items(): self.w[k].refuse = w
        i = self.start(six, 90_000); [self.x.turn(i) for _ in range(2)]; r = self.x.report("una", i)["platforms"]; self.assertEqual({k: r[k]["why"] for k in why}, why); self.assertEqual(self.there(i), 90_000)
        for k in ("meta", "x", "reddit"): self.w[k].refuse = ""
        bad = {**BRIEF, "files": []}; self.assertEqual(set(self.x.fix("una", i, bad)["still"]), {FORMAT[k] for k in why}); self.assertEqual(self.there(i), 90_000)                                     # a fix that still misses something is sent nowhere
        new = {**BRIEF, "words": {**BRIEF["words"], "text": ["Fresh bread"]}}; self.w["quora"].refuse = "price_words"; out = self.x.fix("una", i, new); self.assertEqual((sorted(out["again"]), out["still"], out["closed"]), (sorted(why), {}, [])); [self.x.turn(i) for _ in range(3)]
        r = self.x.report("una", i)["platforms"]; self.assertEqual([k for k in six if r[k]["state"] != "confirmed"], ["quora"]); self.assertEqual(self.w["meta"].camps["meta-1"]["sent"][0]["words"]["text"], ["Fresh bread"]); self.assertEqual(self.there(i), 90_000)
        self.w["quora"].refuse = ""; self.x.fix("una", i, new); [self.x.turn(i) for _ in range(3)]; self.assertEqual({x["state"] for x in self.x.report("una", i)["platforms"].values()}, {"confirmed"}); self.assertEqual(self.there(i), 90_000)
        self.assertEqual({self.w[k].camps[f"{k}-1"]["limit"] for k in six}, {15_000}); self.w["x"].camps["x-1"].update(state="blocked", why="policy"); self.x.look(i); asked = self.w["x"].asked
        self.assertEqual(self.x.fix("una", i, new), {"again": [], "still": {}, "closed": ["x"], "own": []}); self.assertEqual(self.w["x"].asked, asked)

    def test_ads_20_false_clicks_among_true_ones(self):
        # 370,000 true clicks: 2,000 shops, 40 devices each, spread over 30 days, and 5% of what is seen is pressed. 30,000 false: 100 devices in 100 shops press 300 times each, a press every minute or two. Written error, beforehand: at least 95 of
        # 100 false ones pointed out, at most 1 in 1,000 true ones; and nothing is taken off before a person says so
        from core.ad_sales import odd
        r = random.Random(20); clicks, seen, n = [], {}, 0
        for _ in range(370_000): s = r.randrange(2_000); clicks.append([f"t{n}", f"s{s}", f"d{r.randrange(40)}", r.randrange(43_200)]); n += 1
        for c in clicks: seen[c[1]] = seen.get(c[1], 0) + 20
        for d in range(100):
            at = r.randrange(40_000)
            for _ in range(300): clicks.append([f"f{n}", f"s{d}", f"bot{d}", at]); at += r.randrange(1, 3); n += 1; seen[f"s{d}"] += 1
        self.assertEqual(len(clicks), 400_000); r.shuffle(clicks); hit = {c for f in odd(clicks, seen) for c in f["clicks"]}; false = sum(c[0] == "f" for c in hit); true = len(hit) - false
        self.assertGreaterEqual(false, 28_500); self.assertLessEqual(true, 370)

    def test_ads_21_a_takeover_at_night(self):
        # at 02:00 somebody signs in on a new device, adds a card and asks for $50,000 instead of $900. Everything rests at once: what the platforms may still spend is what they have spent
        self.world(["google", "meta"]); i = self.start(["google", "meta"], 90_000); [w.spend(4_000) for w in self.w.values()]; self.x.look(i)
        self.p.flow.metric("ads_sign_in_risk", "m1", {"new_device": True, "new_payment_way": True, "big_budget": True}, "night", now=1_800_000_000); [self.x.turn(i) for _ in range(2)]
        self.assertEqual(self.there(i), 8_000); [w.spend(1_000_000) for w in self.w.values()]; self.x.look(i); self.assertEqual(self.x.report("una", i)["spent"], 8_000)
        with self.assertRaises(PermissionError): self.start(["google"], 5_000_000)
        self.assertEqual((self.x.run_anyway("una", i, "security"), self.x.thaw("una", "a guess"), self.x.camps[i]["why"]), ("security", "step_up", ["security"]))

    def test_ads_25_lynkomni_itself_away_for_two_hours(self):
        # nothing is asked and nothing is answered; the platforms go on and stop at the limit they were given: $450 each, never more, and afterwards everything is counted
        self.world(["google", "meta"]); i = self.start(["google", "meta"], 90_000)
        for _ in range(24): [w.spend(3_000, 2) for w in self.w.values()]
        self.assertEqual([w.camps[r]["spent"] for w, r in ((self.w["google"], "google-1"), (self.w["meta"], "meta-1"))], [45_000, 45_000]); self.x.look(i); r = self.x.report("una", i); self.assertEqual((r["spent"], sum(p["results"] for p in r["platforms"].values())), (90_000, 96))

    def test_ads_26_an_agency_with_500_clients_and_60_people(self):
        # each of 60 people has their own clients, 8 or 9 of the 500; 499 have said yes. Another agency has none of them
        self.world(["google"]); c, t = self.x.control, self.p.ad_sales.team; t("boss", "ag"); self.x.business("ag", "max"); t("spy", "other"); self.x.business("other", "max"); who = [f"p{n}" for n in range(60)]
        for p in who: t(p, "ag"); c.roles[p] = "maker"
        for n in range(500):
            t(f"o{n}", f"c{n}"); self.x.business(f"c{n}", "max"); self.assertEqual(c.client("boss", f"c{n}"), ""); c.assign("boss", f"c{n}", [who[n % 60]])
            if n: c.client_says(f"o{n}", "ag", "maker"); self.x.connect(f"o{n}", "google", f"a{n}"); self.assertNotEqual(self.x.start(f"o{n}", f"Secret {n}", BRIEF, ["google_search"], 2_000)[0], None)
        for k, p in enumerate(who):
            own = {f"c{n}" for n in range(k, 500, 60)}; self.assertEqual({r["client"] for r in c.overview(p)}, own)
            for n in range(500):
                if n % 60 == k and n: c.work_for(p, f"c{n}"); self.assertEqual({r[0] for r in self.x.results(p, 0, 99_999)["campaign"]} | {h["campaign"] for h in c.history(p)}, set()); self.assertEqual(self.x._org(p), f"c{n}")
                else:
                    with self.assertRaises(PermissionError): c.work_for(p, f"c{n}")
            c.work_for(p, "")
        camp = {v["org"]: i for i, v in self.x.camps.items()}; c.work_for("p1", "c1"); self.x._mine("p1", camp["c1"])
        with self.assertRaises(PermissionError): self.x._mine("p1", camp["c2"])                                                                  # a client of the person at the next desk
        c.assign("boss", "c1", ["p2"]); self.assertEqual(self.x._org("p1"), "ag")                                                                  # taken away: closed at once
        with self.assertRaises(PermissionError): self.x._mine("p1", camp["c1"])
        self.assertEqual((len(c.overview("boss")), c.overview("spy")), (500, []))
        with self.assertRaises(PermissionError): c.assign("spy", "c1", [])

    def test_ads_27_five_million_four_steps_and_one_away(self):
        # from $10,000 the team lead, from $100,000 marketing, from $1,000,000 finance (its deputy when away), from $3,000,000 the board. Ana prepares $5,000,000: four different people, in this order
        self.world(["google"]); c, t = self.x.control, self.p.ad_sales.team; now = 1_800_000_000; who = {"ana": "marketing", "lea": "lead", "mia": "marketing", "fin": "finance", "dep": "deputy", "bo": "board"}
        for p, title in who.items(): t(p, "m1"); c.give("una", p, "manager"); c.title("una", p, title)
        steps = [{"role": "lead", "from_minor": 1_000_000}, {"role": "marketing", "from_minor": 10_000_000}, {"role": "finance", "from_minor": 100_000_000, "stand_in": "deputy"}, {"role": "board", "from_minor": 300_000_000}]; self.assertEqual(c.flow("una", steps), "")
        go = lambda p, n: c.start(p, n, lambda: self.x.start(p, "Plan", BRIEF, ["google_search"], n)); self.assertEqual(go("ana", 999_999)[0], ""); say = lambda p, n, yes=True, at=now: c.decide(p, n, yes, at)              # noqa: E731
        with mock.patch("time.time", return_value=now): self.assertEqual(go("ana", 500_000_000)[0], "asked"); n = c.open("lea", now)[0]["n"]
        self.assertEqual(say("mia", n), "role"); self.assertEqual(say("lea", n), "next"); self.assertEqual(say("ana", n), "own"); self.assertEqual(say("lea", n), "twice"); self.assertEqual(say("mia", n), "next")                # Ana is marketing too, but never for her own
        self.assertEqual(say("dep", n), "role"); c.away("fin", now + 86_400); self.assertEqual(say("bo", n), "role"); self.assertEqual(say("dep", n), "next"); self.assertEqual(sum(w["whole"] for w in self.x.camps.values()), 999_999)      # the deputy only while finance is away; nothing runs before the last yes
        self.assertEqual(say("bo", n), ""); i = next(k for k, v in self.x.camps.items() if v["whole"] == 500_000_000); self.assertEqual([p["step"] for p in self.log("adcontrol.step")], [1, 2, 3]); self.assertEqual(c.history("una", i)[0]["who"], "ana")
        c.away("fin", 0)
        with mock.patch("time.time", return_value=now): self.assertEqual(c.budget("ana", i, 600_000_000), "asked"); n = c.open("lea", now)[0]["n"]
        say("lea", n); say("mia", n); self.assertEqual(say("dep", n), "role"); self.assertEqual(say("fin", n, False), ""); self.assertEqual(self.x.camps[i]["whole"], 500_000_000)      # back again: only finance, and one no ends it
        self.assertEqual(c.budget("ana", i, 400_000_000), ""); self.assertEqual(c.flow("una", []), "asked"); self.assertEqual(len(c.flows["m1"]), 4)                                                                       # less money needs nobody; taking the steps away does

    def test_ads_28_twelve_hundred_shops_share_60_to_40(self):
        # three months of $100,000.01, $77,777.77 and $1.99 = $177,779.77. The head office has 800 of 2,000 parts. Every month's drafts and what was sent before must add up, to the cent
        parts = {"head": 800, **{f"s{n:04}": 1 for n in range(1_200)}}; billed, cuts, spent = {}, [], 0
        for n in (10_000_001, 7_777_777, 199):
            cuts.append([n, parts]); spent += n; due = S.owed(cuts, "head", {}); self.assertEqual((len(due), sum(due.values())), (1_201, spent))
            for k, x in S.bills(due, billed, "head", False).items(): self.assertGreater(x, 0); billed[k] = billed.get(k, 0) + x
        for k, x in S.bills(due, billed, "head", True).items(): billed[k] = billed.get(k, 0) + x                                             # the last month also gives back
        self.assertEqual(spent, 17_777_977); self.assertEqual(sum(billed.values()) + due["head"], spent); self.assertEqual(len(billed), 1_200); self.assertLessEqual(max(billed.values()) - min(billed.values()), 1); self.assertLess(abs(due["head"] - Fr(spent * 2, 5)), 1)


    def test_ads_29_a_world_brand_and_thirty_country_teams(self):
        # the head office locks "Baked at six", forbids "cheap" and one website, and at most $500 in each country. 30 teams, one country each: their own words and money are free, the locked parts are not
        from core.regions import COUNTRIES
        self.world(["google"]); lands = sorted(COUNTRIES)[:30]; self.x.waves.lock("una", must=["Baked at six"], never=["cheap"], sites=["bread.example"], most={k: 50_000 for k in lands})
        def go(who, land, text, total=20_000, link="https://rw.bread.example/"):
            c = {"name": f"{land} bread", "goal": "visits", "total": total, "start": 30_000, "end": 30_009, "groups": [{"formats": ["google_search"], "weight": 1, "hours": [], "who": {"countries": [land]}}]}; return self.x.campaign(who, c, {**BRIEF, "words": {**BRIEF["words"], "text": [text]}}, link, today=29_990)[:2]
        for n, k in enumerate(lands):
            p = f"t{n}"; self.p.ad_sales.team(p, "m1"); self.x.control.give("una", p, "manager"); self.x.waves.place("una", p, [k])
            self.assertEqual(go(p, k, "Bread")[1], [[-1, "brand", "must", "Baked at six"]]); self.assertEqual(go(p, k, "Cheap. Baked at six")[1], [[-1, "brand", "never", "cheap"]]); self.assertEqual(go(p, k, "Baked at six", link="https://other.example/")[1][0][:3], [-1, "brand", "site"])
            self.assertIn([-1, "who", "country"], go(p, lands[n - 1], "Baked at six")[1]); i, bad = go(p, k, f"Our own words {n}. Baked at six"); self.assertEqual(bad, []); self.assertEqual(go(p, k, "Baked at six", 30_001)[1], [[-1, "brand", "most", k]]); self.assertEqual(go(p, k, "Baked at six", 30_000)[1], [])
            with self.assertRaises(PermissionError): self.x.waves.lock(p, must=[])
        self.assertEqual(len(self.x.camps), 60); self.assertEqual(sum(c["whole"] for c in self.x.camps.values()), 1_500_000)

    def test_ads_30_three_thousand_running_campaigns_move_in(self):
        # made with another tool, in francs (13 for a cent), some half spent. Taken over as they are: no new campaign there, every limit the same to the franc, all totals the same, and a new budget works like for any other
        self.world(["google"], {"google": ("RWF", (13, 1))}); g, r = self.w["google"], random.Random(30)
        for n in range(3_000): lim = r.randrange(2_000, 900_000); g.camps[f"old-{n}"] = {"limit": lim, "spent": r.randrange(lim), "results": r.randrange(90), "claimed": 0, "state": "running", "why": "", "talk": {}, "without": [], "limited": False, "areas": {}, "sent": [], "name": f"Old {n}"}
        was = {k: dict(c) for k, c in g.camps.items()}; asked = g.asked; out = self.x.adopt("una", "google"); self.assertEqual(len(out["ids"]), 3_000); self.assertEqual((out["limit"], out["spent"], out["results"]), tuple(sum(c[k] for c in was.values()) for k in ("limit", "spent", "results")))
        for i in out["ids"]: self.x.turn(i); self.x.look(i)
        self.assertEqual((g.camps, g.asked), (was, asked)); self.assertFalse([i for i in out["ids"] if self.x.camps[i]["diff"]]); self.assertEqual(sum(p["results"] for i in out["ids"] for p in self.x.report("una", i)["platforms"].values()), out["results"]); self.assertEqual(self.x.adopt("una", "google")["ids"], [])
        i = out["ids"][0]; self.assertEqual(self.x.control.budget("una", i, 100_000), ""); self.x.turn(i); self.assertEqual(g.camps["old-0"]["limit"], 1_300_000); self.assertEqual(self.x.control.pause("una", i), ""); self.x.turn(i); self.assertLessEqual(g.camps["old-0"]["limit"] - g.camps["old-0"]["spent"], 13)

    def test_ads_31_a_years_audit(self):
        # 365 days, one change of the budget each, by two people in turn. Every one can be read with who, what, when, from and to; the sum of the steps is the budget; the log shows any change made to it afterwards
        self.world(["google"]); self.p.ad_sales.team("max", "m1"); c = self.x.control; c.give("una", "max", "manager"); i = self.start(["google"], 100_000); now = 100_000
        for d in range(365): now += 700 if d % 2 else 1_100; self.assertEqual(c.budget(("una", "max")[d % 2], i, now), "")
        h = [x for x in c.history("una", i) if x["what"] == "budget"]; self.assertEqual(len(h), 365); self.assertEqual({x["who"] for x in h}, {"una", "max"}); self.assertTrue(all(x["at"] and x["now"] == y["was"] for x, y in zip(h[1:], h))); self.assertEqual(sum(x["now"] - x["was"] for x in h), 183 * 1_100 + 182 * 700)
        h[0]["now"] = 1; self.assertEqual(c.history("una", i)[0]["now"], now); st = self.p.c.store; self.assertTrue(st.verify()["ok"]); told = self.log("adcontrol.changed"); self.assertEqual(sum(t["what"] == "budget" for t in told), 365)
        seq = st.db.execute("select max(seq) from events where type='adcontrol.changed'").fetchone()[0]; st.db.execute("update events set payload=replace(payload, 'una', 'max') where seq=?", (seq,)); self.assertEqual(st.verify(), {"ok": False, "broken_at": seq})

    def test_ads_33_25000_people_take_back_their_yes(self):
        # 25,000 of 30,000 said yes to two platforms and stand on one list at each; one platform is away for an hour. Gone from both the same day: 5,000 stay, and every removal has its time
        self.world(["google", "meta"]); crm, li, t0 = self.p.crm, self.x.lists, 1_800_000_000; ids = [f"r{n:05}" for n in range(30_000)]
        for n, r in enumerate(ids): crm.recs.put(r, {"merchant": "m1", "email_ref": self.p.vault.put(r, "email", f"p{n}@mail.example")}); li.yes[("m1", r)] = {k: {"at": t0, "words": "v1"} for k in ("google", "meta")}
        for k in ("google", "meta"): self.assertEqual(li.make("una", "Buyers", k, "show", ids, now=t0)[1], {"on": 30_000, "no_yes": 0})
        self.w["meta"].down = True; asked = self.w["google"].asked
        for r in ids[:25_000]: self.p.c.store.append("m1", "server", "crm.consent", {"record": r, "channel": "email", "given": False})
        self.assertEqual(li.follow("m1", t0 + 60), 25_000); self.assertEqual([len(w.lists["people-1"]) for w in self.w.values()], [5_000, 30_000]); self.assertEqual(self.w["google"].asked - asked, 1); self.assertEqual(sum(o["done"] is None for o in li.off), 25_000)
        self.w["meta"].down = False; li.follow("m1", t0 + 3_660); self.assertEqual(len(self.w["meta"].lists["people-1"]), 5_000); self.assertEqual(len(li.off), 50_000); self.assertLess(max(o["done"] - o["asked"] for o in li.off), 86_400); self.assertFalse(any("rid" in o for o in li.off))
        self.assertEqual(sorted((p["platform"], p["people"], p["minutes"]) for p in self.log("adlist.off")), [("google", 25_000, 0), ("meta", 25_000, 60)]); self.assertEqual(li.make("una", "Again", "meta", "show", ids[:9], now=t0)[1], {"on": 0, "no_yes": 9})


    def test_ads_34_twelve_countries_twelve_rules(self):
        # one wine ad to 12 countries for $1,200: 3 want "18+" (from 18), 2 want "21+ only" (from 21), 2 forbid it, 1 forbids the word "best", 1 wants a line too long for its kinds of ads, 3 have no rule that a lawyer confirmed.
        # So 5 run and 7 are held, each with its reason; $1,200 over 5 countries is $240 each: $720 and $480
        from core.regions import COUNTRIES
        self.world(["google", "meta"]); k = sorted(COUNTRIES)[:12]; long = "Drink slowly. " * 12; ok = lambda **x: {"confirmed": True, **x}                                                                           # noqa: E731
        rules = {**{c: ok(must={"alcohol": "18+"}, age={"alcohol": 18}) for c in k[:3]}, **{c: ok(must={"alcohol": "21+ only"}, age={"alcohol": 21}) for c in k[3:5]}, **{c: ok(off=["alcohol"]) for c in k[5:7]}, k[7]: ok(never={"alcohol": ["best"]}), k[8]: ok(must={"alcohol": long}), k[9]: {"confirmed": False}, k[10]: {}}
        c = {"name": "Wine", "goal": "visits", "total": 120_000, "start": 30_000, "end": 30_009, "groups": [{"formats": ["meta_feed", "google_search"], "weight": 1, "hours": [], "who": {"countries": k}}]}; b = {**BRIEF, "words": {**BRIEF["words"], "text": ["Our best wine"]}}
        out, held, bad = self.x.by_law("una", c, b, "alcohol", today=29_990, rules=rules); self.assertEqual(bad, []); self.assertEqual(sorted(out.values()), [k[:3], k[3:5]]); self.assertEqual({h[0]: h[1] for h in held}, {k[5]: "off", k[6]: "off", k[7]: "words", k[8]: "no_room", k[9]: "unknown", k[10]: "unknown", k[11]: "unknown"})
        for i, lands in out.items():
            line, x = ("18+", 72_000) if lands == k[:3] else ("21+ only", 48_000), self.x.camps[i]; self.assertEqual(x["whole"], line[1]); sent = [a for w in self.w.values() for q in w.camps.values() for a in q["sent"] if a["who"]["countries"] == lands]
            self.assertTrue(sent and all(line[0] in t for a in sent for t in a["words"]["text"])); self.assertTrue(all(a["who"]["adults"] for a in sent)); self.assertNotIn("google_search", [a["format"] for a in sent])          # a search ad has no text part, so the line would be lost there: not used
        self.assertEqual(len(self.x.by_law("una", c, b, "food", today=29_990, rules={})[0]), 1)                                                                                                             # bread needs no such rule

    def test_ads_35_creators_in_ten_countries(self):
        # ten countries from Kiribati (UTC+14) to American Samoa or the next in the west; the right ends with 30 March 2027 everywhere, so at ten different moments. A look every hour: at the last minute of the right no ad may still be running, and none stops more than an hour early
        import datetime as dt
        from core.regions import COUNTRIES, country
        from zoneinfo import ZoneInfo
        self.world(["tiktok"]); m = self.x.creators; off = lambda k: dt.datetime(2027, 3, 30, 12, tzinfo=ZoneInfo(country(k)["tz"])).utcoffset(); by = {}                                                               # noqa: E731
        for k in sorted(COUNTRIES): by.setdefault(off(k), k)
        z = sorted(by); lands = [by[z[n * (len(z) - 1) // 9]] for n in range(10)]; self.assertEqual(len(set(lands)), 10); last = (dt.date(2027, 3, 30) - dt.date(1970, 1, 1)).days; t0 = (last - 5) * 86_400
        b = {**BRIEF, "files": [{**f, "id": f"f{n}"} for n, f in enumerate(BRIEF["files"])], "words": {**BRIEF["words"], "text": ["Paid ad. Fresh bread"]}}; c = {"name": "Ana", "goal": "seen", "total": 100_003, "start": last - 4, "end": last, "groups": [{"formats": ["tiktok_feed"], "weight": 1, "hours": [], "who": {"countries": lands}}]}
        d = m.ask("una", "ana", lands, last, 40_000, "Paid ad", "v1", b); go = lambda c=c, b=b: m.start("una", d, c, b, now=t0); self.assertEqual(go(), ({}, ["consent"]))                                                                        # noqa: E731
        with self.assertRaises(PermissionError): m.say("somebody", d, True)
        m.say("ana", d, True); self.assertEqual(go(b={**b, "words": {**b["words"], "text": ["Fresh bread"]}})[1], ["label"]); self.assertEqual(go(b={**b, "files": b["files"][:1]})[1], ["files"]); self.assertEqual(go({**c, "end": last + 1})[1], ["days"])
        out, bad = go(); self.assertEqual((len(out), bad), (10, [])); self.assertEqual(sum(self.x.camps[i]["whole"] for i in out.values()), 100_003); self.assertEqual(m.due("una"), [{"deal": d, "creator": "ana", "cents": 40_000}]); stopped = {}
        for h in range(4 * 24, 8 * 24):
            self.p.flow.tick("hourly", ["m1"], now=t0 + h * 3_600)
            for k, i in out.items():
                if self.w["tiktok"].camps[self.x.camps[i]["refs"]["tiktok"]]["state"] == "stopped": stopped.setdefault(k, t0 + h * 3_600)
        for k in lands: end = dt.datetime(2027, 3, 31, tzinfo=ZoneInfo(country(k)["tz"])).timestamp(); self.assertTrue(0 <= end - stopped[k] <= 3_600, (k, end - stopped[k]))
        self.assertEqual(m.deals[d]["state"], "ended"); self.x.run_anyway("una", out[lands[0]], "rights"); self.p.flow.tick("hourly", ["m1"], now=t0 + 200 * 3_600); self.assertEqual(self.x.camps[out[lands[0]]]["why"], ["rights"]); m.paid("una", d); self.assertEqual(m.due("una"), [])

    def test_ads_39_a_month_of_money_over_ten_thousand_accounts(self):
        # every account pays 1 to 4 times in 30 days: 1 in 8 payments fails, 1 in 10 is answered days later, 1 in 15 is taken back by the bank, 1 in 4 of those is won again, partners tell many answers twice, and unused money is asked back.
        # A second book, kept beside it line by line, must agree for each account; what was used is always paid or named as owed, and no ad uses anything on money that is not there
        from core.ad_prepaid import Purse
        r = random.Random(39); paid = used_ = owed = back = left = late = disputes = 0
        for _ in range(10_000):
            p, book, used, wait, given, bank = Purse(), 0, {}, [], 0, []
            for d in range(30):
                if d == 0 or r.random() < 0.07: k = f"p{d}"; c = r.randrange(500, 20_001); self.assertEqual(p.ask(k, c), ""); slow = r.random() < 0.1; late += slow; wait.append((d + (r.randrange(1, 9) if slow else 0), k, c, r.random() >= 0.125))
                for w in [w for w in wait if w[0] <= d]:
                    wait.remove(w); self.assertEqual(p.answer(w[1], w[3]), ""); self.assertEqual(p.answer(w[1], not w[3]), "nothing")                             # told twice, and the second time the other way round
                    if w[3]: book += w[2]; bank += [(d + r.randrange(1, 20), w[1], w[2])] if r.random() < 1 / 15 else []
                for ad in "ab":
                    h = p.step(ad, 9_000, used.get(ad, 0)); n = min(r.randrange(400), h - used.get(ad, 0)); self.assertGreaterEqual(n, 0); used[ad] = used.get(ad, 0) + n
                for b in [b for b in bank if b[0] == d]:
                    self.assertEqual(p.disputed(b[1], used), ""); self.assertEqual(p.disputed(b[1], used), "nothing"); book -= b[2]; disputes += 1; self.assertEqual(p.held, used)
                    if r.random() < 0.25: self.assertEqual(p.won(b[1]), ""); book += b[2]
                if r.random() < 0.02 and (f := p.free()) > 0: self.assertEqual(p.back(f"b{d}", f), ""); ok = r.random() < 0.8; p.back_answer(f"b{d}", ok); given += f if ok else 0
                self.assertEqual(p.left(used), book - given - sum(used.values()))
            u = sum(used.values()); self.assertEqual(book - given + p.owed(used), u + max(0, p.left(used))); paid += book; used_ += u; owed += p.owed(used); back += given; left += max(0, p.left(used))
        self.assertEqual(paid + owed, used_ + back + left); self.assertGreater(disputes, 1_000); self.assertGreater(late, 1_000); self.assertGreater(owed, 0)
        # and in the service: $50 paid, an ad that used $3, the bank takes the $50 back. The ad stops, $3 are owed, the next $20 leave $17
        self.world(["google"]); s = self.p.ad_sales; s.add_money("una", "k1", 5_000); s.money_answer("m1", "k1", True); s.purse("m1").held["x"] = 500
        with mock.patch.object(s, "used", lambda org: {"x": 300}):
            self.assertEqual(s.money_disputed("m1", "k1"), ""); self.assertEqual((s.balance("m1")["owed"], s.balance("m1")["free"]), (300, -300)); s.add_money("una", "k2", 2_000); s.money_answer("m1", "k2", True); self.assertEqual((s.balance("m1")["owed"], s.balance("m1")["left"]), (0, 1_700))

    def test_ads_04_one_photo_and_one_video_for_every_size(self):
        # a 3840 x 2160 photo with a face, a loaf and words in the middle third, and one with a face at the left edge and words at the right edge. Every shape of every format of all 15 families: nothing marked is cut anywhere.
        # By hand, square: 2160 wide, the marks run from 1400 to 2440, their middle is 1920, so it starts at 840. The wide-apart one cannot be cut to a tall shape: whole on 1080 x 1920, 607 high, between 269 and 1248: from 455
        from core import ad_cut as C, ad_formats as F
        near = [[1400, 700, 300, 400], [1800, 900, 400, 400], [1700, 1350, 740, 90]]; far = [[60, 300, 400, 500], [3300, 900, 480, 200]]; shapes = {(f, s) for f, x in F.FORMAT.items() for s in x["shapes"]}; self.assertEqual(len({s for _, s in shapes}), len(F.R["ratios"])); n = 0
        for f, s in shapes:
            for keep in (near, far):
                p = C.place(s, 3840, 2160, keep); n += 1; self.assertTrue(p["fine"], (f, s)); self.assertTrue(all(C.seen(p, k) for k in keep), (f, s, p)); a, b = F.R["ratios"][s]; w, h = p["box"][2:] if p["how"] == "cut" else p["on"]; self.assertLess(abs(w * b - h * a), max(a, b) + max(w, h) // 100)
        self.assertEqual(C.place("sq", 3840, 2160, near), {"how": "cut", "box": [840, 0, 2160, 2160], "fine": True}); self.assertEqual(C.place("v", 3840, 2160, far), {"how": "whole", "on": [1080, 1920], "box": [0, 455, 1080, 607], "fine": True}); self.assertGreater(n, 100)
        r = random.Random(4)                                                             # and 5,000 photos with marks anywhere: never one cut mark, and in a tall place none under the platform's own buttons
        for _ in range(5_000):
            w, h = r.randrange(700, 5_000), r.randrange(700, 5_000); keep = [[x := r.randrange(w - 60), y := r.randrange(h - 60), r.randrange(20, w - x + 1), r.randrange(20, h - y + 1)] for _ in range(r.randrange(1, 4))]
            for s in F.R["ratios"]:
                p = C.place(s, w, h, keep); self.assertTrue(all(C.seen(p, k) for k in keep)); x, y, bw, bh = p["box"]; W, H = (w, h) if p["how"] == "cut" else p["on"]; self.assertTrue(x >= 0 and y >= 0 and x + bw <= W and y + bh <= H)
                if s == "v" and p["how"] == "cut": self.assertTrue(all((k[1] - y) * 100 >= 14 * bh and (k[1] + k[3] - y) * 100 <= 65 * bh for k in keep))
        lines = [[0, 4_000, "Up at four"], [4_500, 9_000, "Hands in the dough"], [9_000, 13_000, "Out at six"], [14_000, 19_000, "Today two for one"], [20_000, 27_000, "Come by"], [27_500, 30_000, "Bakery"]]; must = [14_000, 19_000]       # one video of 30 seconds
        for f, x in F.FORMAT.items():
            if "seconds" not in x: continue
            lo, hi = x["seconds"][0] * 1000, x["seconds"][1] * 1000; q = C.shorter(30_000, lo, hi, lines, must)
            if lo > 30_000: self.assertIsNone(q); continue
            self.assertIsNotNone(q, f); a, z = q["piece"]; self.assertTrue(lo <= z - a <= hi and a <= 14_000 and z >= 19_000, f); self.assertEqual([t for _, _, t in q["lines"]], [t for u, v, t in lines if u >= a and v <= z]); self.assertFalse([1 for u, v, _ in lines if u < a < v or u < z < v])      # no caption cut in two or out of time
            self.assertTrue(all(0 <= u < v <= z - a for u, v, _ in q["lines"]))

    def test_ads_32_tv_sound_and_street_screens_beside_social(self):
        # TV $24.00, radio $6.50 and street $9.00 for 1,000 times. Nothing starts without a yes to each price; a price that changed or is too old needs a new yes. Seen by: TV people 0 to 59,999, sound 40,000 to 79,999, social 70,000 to 129,999: 160,000 added up, 130,000 different.
        # The street partner does not allow it: 500,000 times shown stands beside
        import hashlib
        names = ["meta", "open_market", "radio", "streets"]; self.world(names); t0 = 1_800_000_000; self.w["open_market"].offer = {"id": "p1", "cents": 2_400, "least": 50_000, "until": t0 + 86_400}; self.w["radio"].offer = {"id": "r1", "cents": 650, "least": 10_000, "until": t0 + 86_400}; self.w["streets"].offer = {"id": "s1", "cents": 900, "least": 5_000, "until": t0 + 60}
        fs = ["meta_feed", "market_tv", "radio_spot", "street_screen"]; b = {**BRIEF, "files": [{"w": 3840, "h": 2160, "ms": 15_000}]}; c = {"name": "Big", "goal": "seen", "total": 4_000_000, "start": 40_000, "end": 40_029, "groups": [{"formats": fs, "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}
        go = lambda yes, now=t0: self.x.campaign("una", c, b, today=39_990, prices=yes, now=now); seen = self.x.offers("una", fs, ["RW"], 4_000_000); self.assertEqual({k: v["cents"] for k, v in seen.items()}, {"open_market": 2_400, "radio": 650, "streets": 900})                      # noqa: E731
        yes = {k: v["id"] for k, v in seen.items()}; self.assertEqual(go({})[1], [[-1, "price", k, "none"] for k in ("open_market", "radio", "streets")]); self.assertEqual(go(yes, t0 + 61)[1], [[-1, "price", "streets", "late"]]); self.w["open_market"].offer = {**self.w["open_market"].offer, "id": "p2", "cents": 2_600}
        self.assertEqual(go(yes)[1], [[-1, "price", "open_market", "changed"]]); self.assertFalse(any(w.camps for w in self.w.values())); i, bad, left = go({**yes, "open_market": "p2"}); self.assertEqual((bad, left), ([], {})); self.assertTrue(all(len(w.camps) == 1 for w in self.w.values())); self.assertLessEqual(self.there(i), 4_000_000)
        from core.ad_meet import sample
        words = []; crowd = lambda a, z: lambda word: (words.append(word), {"seen": (z - a) * 3, "marks": sample(int.from_bytes(hashlib.blake2b(f"{word}{n}".encode(), digest_size=8).digest(), "big") >> 4 for n in range(a, z))})[1]                                                    # noqa: E731
        self.w["open_market"].crowd, self.w["radio"].crowd, self.w["meta"].crowd, self.w["streets"].crowd = crowd(0, 60_000), crowd(40_000, 80_000), crowd(70_000, 130_000), lambda word: {"seen": 500_000, "marks": None}
        m = self.x.people_met("una", i); self.assertEqual(m["beside"], {"streets": 500_000}); self.assertFalse(m["exact"]); self.assertLess(abs(m["people"] - 130_000), 6_500); self.assertLess(abs(m["added"] - 160_000), 8_000); self.assertEqual(len(set(words)), 1)      # within 5 of 100, agreed beforehand
        self.w["open_market"].crowd, self.w["radio"].crowd, self.w["meta"].crowd = crowd(0, 600), crowd(400, 800), crowd(700, 1_300); m = self.x.people_met("una", i); self.assertEqual((m["people"], m["added"], m["exact"]), (1_300, 1_600, True)); j = go({**yes, "open_market": "p2"})[0]; self.x.people_met("una", j); self.assertEqual(len(set(words)), 2)      # another campaign, another word: marks cannot be joined
        from core import ad_areas as B                                                    # the one button keeps the same promise: no place whose price was not agreed is in its list
        q = lambda: {r["id"]: r["why"] for r in self.x.button.areas("una", b)}; self.assertEqual(q()["streets"], "booking"); self.assertEqual(self.x.agree("una", "streets", "s0"), "changed"); self.w["streets"].offer = {"id": "s2", "cents": 900, "least": 5_000, "until": 1 << 40}      # noqa: E731
        self.assertEqual(self.x.agree("una", "streets", "s2"), ""); self.assertEqual(q()["streets"], ""); self.w["streets"].offer = {"id": "s3", "cents": 990, "least": 5_000, "until": 1 << 40}; self.assertEqual(q()["streets"], "booking"); self.assertEqual(len(B.SIDES), 3)

    def test_ads_36_emails_and_texts_to_two_million_people(self):
        # 2,000,000 people in four countries: 1 of 5 has no yes at all, 2 of 5 an email yes, 1 of 5 a text yes, 1 of 5 both. Texts cost $2.00 for 100; $6,000 is agreed, enough for 300,000 texts of the 400,000 people who only get texts.
        # One look an hour for ten days, the partner away at times and answers lost, 1,000 people say no on day 2 and 50,000 buy. By hand: at most 2 for one offer, 3 in a week, none at night, none after a no
        from core.locale import in_quiet_hours
        from core.regions import COUNTRIES
        from services.ad_letters import CrmPeople, SandboxLetterPartner
        self.world([]); N = 2_000_000; lands = [k for k in ("RW", "BR", "JP", "US") if k in COUNTRIES] + sorted(COUNTRIES)[:4]; lands = lands[:4]; YES = ({}, {"email"}, {"email"}, {"text"}, {"email", "text"}); gone = set(); test = self
        class Book:
            now = 0
            at = ""
            def rows(self): return ((n, lands[n % 4]) for n in range(N))
            def yes(self, n): return {} if n in gone else {w: n for w in YES[n % 5]}
        class Partner(SandboxLetterPartner):
            got, texts, first, late = bytearray(N), 0, {}, 0
            def send(self, key, way, words, refs):
                new = key not in self.seen
                try: return super().send(key, way, words, refs)
                finally:
                    if new and key in self.seen:
                        self.out.clear(); self.texts += len(refs) if way == "text" else 0; test.assertFalse([k for k in lands if in_quiet_hours(book.at, k) and any(n % 4 == lands.index(k) for n in refs)])
                        for n in refs: self.got[n] += 1; self.late += n in gone; test.assertIn(way, YES[n % 5])
        book, w = Book(), Partner(); clock = lambda t: setattr(book, "at", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))) or t; li = self.x.letters; li.partner = w; t0 = 1_800_000_000 // 86_400 * 86_400; i = li.start("una", "easter", book, {"email": "Two for one", "text": "Two for one"}, 600_000); tot = {}
        for h in range(0, 240, 3):
            book.now = t0 + h * 3_600; book.at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(book.now)); w.down = {5: "before", 7: True, 26: True}.get(h // 3, False)
            if h == 48: gone.update(range(1, 10_000, 10))
            if h == 30: li.runs[i]["bought"].update(range(0, N, 40))
            for k, v in li.tick(i, book.now).items(): tot[k] = tot.get(k, 0) + v
        only, both = N // 5, 3 * N // 5; self.assertEqual((w.late, max(w.got)), (0, 2)); self.assertEqual(sum(map(bool, (w.got[n] for n in range(0, N, 5)))), 0); self.assertEqual(w.texts, 300_000); self.assertEqual(li.runs[i]["used"], 60_000_000); self.assertEqual(li.runs[i]["sent"]["text"], 300_000)
        mail = sum(w.got[n] for n in range(N) if n % 5 in (1, 2, 4)); self.assertLessEqual(mail, 2 * both); self.assertGreater(mail, 2 * both - 60_000); self.assertEqual(li.runs[i]["sent"]["email"], mail); self.assertGreater(tot["asleep"], 0)
        j = li.start("una", "summer", book, {"email": "New"}, 0); li.runs[i]["over"] = True; r = li.tick(j, clock(t0 + 13 * 3_600 + 8 * 86_400)); self.assertEqual(sum(w.got) - mail - 300_000, r["sent"])
        for d in (9, 12): li.tick(j, clock(t0 + 13 * 3_600 + d * 86_400))
        self.assertLessEqual(max(w.got), 4)                                              # two offers, each at most twice
        crm = self.p.crm; crm.recs.put("r1", {"merchant": "m1", "email_ref": "v1", "consents": [{"channel": "email", "basis": "asked", "withdrawn": False}]}); crm.recs.put("r2", {"merchant": "m1", "email_ref": "v2", "consents": []}); people = CrmPeople(crm, "m1"); self.assertEqual([people.yes(r) for r in ("r1", "r2")], [{"email": "v1"}, {}])
        self.assertEqual({k: li.quote("una", people)[k] for k in ("email", "text", "none", "cents")}, {"email": 1, "text": 0, "none": 1, "cents": 0})

    def test_ads_38_start_follow_and_stop_from_a_phone_with_buttons(self):
        # Mama Ana: 1, her second product, $2.00 a day, 7 days: the most is $14.00 and it stands on the page before the PIN. Two wrong PINs start nothing. Later $3.10 spent; 2, the ad, 1: stopped
        from core import ad_phone as A
        self.world(["google"]); pins = iter(["wrong", "wrong", "ok"]); runs = {}; usd = lambda c: f"${c // 100}.{c % 100:02d}"                                                                                     # noqa: E731
        def one(i): r = self.x.report("una", i); return {"spent": r["spent"], "most": r["total"], "state": "off" if r["over"] or not self.x.not_stopped(i) else "on"}
        ctx = {"items": [(f"L{n}", f"Bread {n}") for n in range(6)], "money": usd, "pin": lambda t: next(pins), "one": one, "ads": [], "names": {"new": "New ad", "mine": "Your ads", "stop": "Stop"}, "left": 2}; s, said = A.start(), []
        def key(t):
            nonlocal s
            s, end, act = A.step(s, t, ctx); lines = A.page(s, ctx); said.append(lines); self.assertLessEqual(len(lines), 7)
            if act and "start" in act:
                self.assertIn(("adp_ph_most", {"n": "$14.00", "d": 7}), said[-2]); item, cents, days = act["start"]; i = self.start(["google"], cents * days, name=item); runs[i] = item; ctx["ads"].append((i, item))
            if act and "stop" in act: self.x.stop("una", act["stop"])
            if end: s = A.start()
            return end
        for t in ("1", "9", "0", "1", "2", "2", "2"): self.assertFalse(key(t))
        self.assertEqual(s["item"], "L1"); self.assertEqual([key(t) for t in ("1111", "2222")], [False, False]); self.assertEqual(runs, {}); self.assertTrue(key("4321")); self.assertEqual(list(runs.values()), ["L1"]); i = list(runs)[0]; self.assertEqual(self.there(i), 1_400)
        self.w["google"].spend(310); self.x.look(i); [key(t) for t in ("2", "1")]; self.assertIn(("adp_ph_spent", {"n": "$3.10", "m": "$14.00"}), said[-1]); self.assertTrue(key("1")); self.assertEqual(self.x.not_stopped(i), []); [key(t) for t in ("2", "1")]; self.assertEqual(said[-1][0], ("adp_o_stopped", {}))
        self.assertFalse([k for k, _ in said[-1] if k == "ch_s_choice"]); r = random.Random(38)
        for _ in range(20_000): q = A.step(s, r.choice("0123456789*#x") + r.choice(["", "", "0", "9"]), {**ctx, "pin": lambda t: "wrong"}); self.assertIsNone(q[2]); s = A.start() if q[1] else q[0]; A.page(s, ctx)      # any keys at all: no ad without the right PIN, no dead end

    def test_ads_40_the_grand_test(self):
        # $20,000,000 over 40 countries and 12 platforms for a week, 1,000,000 products. Day 2: one platform away for 20 hours. Day 3: one account blocked. Day 4: five countries want a line, two forbid it. By hand: 37 countries without a rule stay together, so 40 x $500,000;
        # after the change 33 without a line, 5 with it, 2 held; never a cent over $20,000,000, whatever is spent before
        from core.regions import COUNTRIES
        names = list(FORMAT); self.world(names, {"linkedin": ("RWF", (13, 1))}); lands = sorted(COUNTRIES)[:40]; total = 2_000_000_000; d = 40_000; ok = {k: {"confirmed": True} for k in lands}; r = random.Random(40)
        self.assertEqual(len(lands), 40)
        for k in ("google", "meta"):
            g = self.x.stock("m1", k)
            for n in range(1_000_000): g.set(f"p{n}", 100 + n % 900, 5)
            self.assertEqual(self.x.send_goods("m1", k, 1_000), 0)
        c = {"name": "World", "goal": "visits", "total": total, "start": d, "end": d + 6, "groups": [{"formats": [FORMAT[k] for k in names], "weight": 1, "hours": [], "who": {"countries": lands}}]}
        out, held, bad = self.x.by_law("una", c, BRIEF, "alcohol", today=d - 1, rules=ok); self.assertEqual((len(out), held, bad), (1, [], [])); i = next(iter(out)); ours = [i]; whole = lambda: sum(max(Fr(q["limit"]), Fr(q["spent"])) * w.per_cent[1] / w.per_cent[0] for w in self.w.values() for q in w.camps.values())            # noqa: E731
        spent = lambda: sum(Fr(q["spent"] * w.per_cent[1], w.per_cent[0]) for w in self.w.values() for q in w.camps.values()); new = None                                                                                    # noqa: E731
        rules = {**ok, **{k: {"confirmed": True, "must": {"alcohol": "18+"}, "age": {"alcohol": 18}} for k in lands[:5]}, **{k: {"confirmed": True, "off": ["alcohol"]} for k in lands[5:7]}}; b = {**BRIEF, "words": {**BRIEF["words"]}}
        for h in range(7 * 24):
            self.w["tiktok"].down = 24 <= h < 44 or 72 <= h < 75
            if h == 48: q = next(iter(self.w["snapchat"].camps.values())); self.x.look(i); q.update(state="blocked", why="policy", limit=q["spent"])
            if h >= 72 and i in self.x.laws:
                a = self.x.law_look("una", i, rules, today=d + h // 24)
                if a["stopped"]: new = a; ours += list(a["new"]); at = h
                else: self.assertFalse(any(q["state"] == "running" and k not in ("tiktok",) for k, w in self.w.items() for q in w.camps.values()))
            for k in names: n = r.randrange(200_000, 700_000); self.w[k].spend(n * self.w[k].per_cent[0], n // 30)
            for z in ours: self.x.turn(z); self.x.look(z)
            if h % 24 == 23: [self.x.day(z, d + h // 24) for z in ours]
            for k in ("google", "meta"): g = self.x.stock("m1", k); [g.set(f"p{r.randrange(1_000_000)}", 50, r.randrange(2)) for _ in range(300)]; self.x.send_goods("m1", k)
            self.assertLessEqual(spent(), total); self.assertLessEqual(whole(), total)
        self.assertIsNotNone(new); self.assertEqual(at, 75); self.assertEqual(sorted(map(len, new["new"].values())), [5, 33]); self.assertEqual([x[:2] for x in new["held"]], [[k, "off"] for k in lands[5:7]]); self.assertNotIn("wrong", new)
        for z in new["new"]:
            for k, ref in self.x.camps[z]["refs"].items(): self.assertFalse({x for a in self.w[k].camps[ref]["sent"] for x in a["who"]["countries"]} & set(lands[5:7]))
        self.assertTrue(all(len(w.camps) <= 3 for w in self.w.values())); shop = self.x.stock("m1", "google"); self.assertEqual(len(self.w["google"].shelf), 1_000_000); self.assertEqual(shop.left(), 0); self.assertGreater(spent(), total // 2)


if __name__ == "__main__": unittest.main()
