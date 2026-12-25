"""Money let go day by day, busy days, a most in one day and in one month, and the calendar (LynkAds; build section 12). Worked by hand."""
import datetime, os, random, unittest

from core import ad_plan as P
from services.ad_outside import AdOutside
from services.ad_platforms import SandboxAdPlatform
from services.platform import Platform
from tests.test_ad_campaign import BRIEF

D = (datetime.date(2026, 12, 1) - datetime.date(1970, 1, 1)).days                      # 1 December 2026, a Tuesday


class Rules(unittest.TestCase):
    def test_a_busy_day_gets_three_usual_days(self):
        # $100 over 10 days, the 6th and 7th busy (3 times): 8 usual + 2 x 3 = 14 parts of 714.28; 9,996 given, the 4 cents left go first to the
        # busy days (their rest is 12 of 14), then to the first usual ones (4 of 14)
        self.assertEqual(P.shares(10_000, 0, 9, [[5, 6, 3]]), [715, 715, 714, 714, 714, 2143, 2143, 714, 714, 714])
        self.assertEqual([P.times([[1, 5, 2], [4, 6, 4]], d) for d in range(8)], [1, 2, 2, 2, 4, 4, 4, 1])       # where two meet, the bigger one, never both
        self.assertEqual([P.released(10_000, 0, 9, [[5, 6, 3]], d, 200) for d in (-3, 0, 4, 5, 9, 30)], [715, 715, 3572, 5715, 10_000, 10_000])
        self.assertEqual(P.released(900, 0, 9, [], 0, 200), 200)                       # 90 a day would be too little to be taken at two places
        self.assertEqual(P.busy_wrong([[3, 2, 3], [0, 99, 6]], 1, 9), ["order", "outside", "times"]); self.assertEqual(P.busy_wrong([[1, 1, 2]] * 13, 1, 9), ["many"])

    def test_the_month_begins_on_the_first(self):
        self.assertEqual([P.first_of("month", D + n) - D for n in (-1, 0, 24, 31)], [-30, 0, 0, 31])
        self.assertEqual([P.base({D: 0, D + 1: 300, D + 5: 900}, D + n) for n in (0, 1, 2, 6)], [0, 300, 900, 900])

    def test_a_ceiling_holds_and_shares(self):
        x = lambda plan, now, spent, base, most=None: {"plan": plan, "now": now, "most": now if most is None else most, "spent": spent, "base": {"day": base, "month": 0}, "open": True}  # noqa: E731
        rows = {"a": x(5_000, 1_000, 1_000, 1_000), "b": x(2_000, 1_000, 900, 900)}    # they lack 4,000 and 1,000; b still holds 100 of today's
        self.assertEqual(P.grant(rows, {}), {"a": 5_000, "b": 2_000}); self.assertEqual(P.grant(rows, {"day": 600}), {"a": 1_400, "b": 1_100})      # 500 are free, 4 to 1
        self.assertEqual(P.grant(rows, {"day": 9_000, "month": 2_000}), {"a": 1_000, "b": 1_000})                                                  # the month is full
        self.assertEqual(P.grant(rows, {"month": 1_950}), {"a": 1_000, "b": 950})      # 50 too much, taken only from what is not spent
        self.assertEqual(P.grant({"a": x(5_000, 1_000, 500, 500, 1_800)}, {"day": 1_500}), {"a": 1_200})      # a platform that has not confirmed less yet still counts: 1,500 - 1,300

    def test_own_adverts_against_each_other(self):
        g = lambda near="", hours=(), who=("CM",), places=("meta", "google"): {"places": list(places), "countries": list(who), "near": near, "hours": list(hours)}  # noqa: E731
        c = lambda i, a, b, of="", **k: {"id": i, "start": a, "end": b, "of": of, "total": 1_000, "busy": [], "groups": [g(**k)]}  # noqa: E731
        go = lambda x, y: P.clashes([x, y])  # noqa: E731
        self.assertEqual(go(c("a", 0, 5), c("b", 5, 9, places=("google", "x"))), [["a", "b", ["google"]]]); self.assertEqual(go(c("a", 0, 5), c("b", 6, 9)), [])
        self.assertEqual(go(c("a", 0, 5), c("b", 0, 5, who=("RW",))), []); self.assertEqual(go(c("a", 0, 5, "t"), c("b", 0, 5, "t")), [])          # another country; the two sides of a test
        self.assertEqual(go(c("a", 0, 5, near="Buea"), c("b", 0, 5, near="Limbe")), []); self.assertEqual(len(go(c("a", 0, 5, near="Buea"), c("b", 0, 5, near=" buea"))), 1)
        night, morning = [[[6], 1320, 120]], [[[0], 60, 600]]                          # Sunday 22:00 to 02:00 meets Monday 01:00 to 10:00
        self.assertEqual(len(go(c("a", 0, 5, hours=night), c("b", 0, 5, hours=morning))), 1); self.assertEqual(go(c("a", 0, 5, hours=night), c("b", 0, 5, hours=[[[0], 120, 600]])), [])
        self.assertEqual(P.ahead([c("a", 1, 2), c("b", 2, 2)], 0, 4), [[0, [], 0], [1, ["a"], 500], [2, ["a", "b"], 1_500], [3, [], 0]])


class World(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.p.register("m1", "RW")
        self.w = {k: SandboxAdPlatform(k) for k in ("meta", "google")}; self.x = self.p.ad_outside = AdOutside(self.p, self.w);
        for k, r in (("una", "owner"), ("max", "manager")): self.p.ad_sales.team(k, "m1"); self.x.control.roles[k] = r
        self.x.business("m1", "max")
        for k in self.w: self.assertEqual(self.x.connect("una", k, f"acct-{k}"), "")
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def go(self, total=10_000, n=10, today=D, places=("meta_feed", "google_search"), **kw):
        photo = {"files": [{"w": 1080, "h": 1080}], **{k: v for k, v in BRIEF.items() if k != "files"}}
        c = {"name": "Bread", "goal": "visits", "total": total, "start": today, "end": today + n - 1, "groups": [{"formats": list(places), "weight": 1, "hours": [], "who": {"countries": ["RW"]}}], **kw}
        return self.x.campaign("una", c, photo, "https://bakery.example/", today=today)
    def there(self): return sum(c["limit"] for w in self.w.values() for c in w.camps.values())
    def gone(self): return sum(c["spent"] for w in self.w.values() for c in w.camps.values())

    def test_the_platforms_get_only_what_is_due(self):
        i, bad, left = self.go(busy=[[D + 5, D + 6, 3]]); self.assertEqual((bad, left), ([], {})); self.assertEqual(self.there(), 715)
        for n, due in ((1, 1_430), (4, 3_572), (5, 5_715), (9, 10_000), (12, 10_000)): self.x.day(i, D + n); self.assertEqual(self.there(), due)
        r = self.x.report("una", i); self.assertEqual((r["total"], r["now"]), (10_000, 10_000))
        self.assertEqual(self.go(busy=[[D, D + 40, 3]])[1], [[-1, "busy", "outside"]])

    def test_why_it_does_not_show_and_a_new_budget(self):
        i, *_ = self.go(pace=True); self.assertEqual(self.there(), 1_000); self.w["meta"].spend(9_999); self.w["google"].spend(9_999); self.x.look(i)
        self.assertEqual(self.x.state("una", i, D * 1440), "now"); self.x.day(i, D + 1); self.assertEqual(self.x.state("una", i, (D + 1) * 1440), "shows")
        self.assertEqual(self.x.rebudget(i, 20_000, D + 1), ""); self.assertEqual(self.there(), 4_000)             # two days of 2,000
        self.assertEqual(self.x.rebudget(i, 900, D + 1), "spent"); self.assertEqual(self.x.camps[i]["whole"], 20_000)

    def test_a_most_for_the_month_over_all(self):
        self.assertEqual(self.x.control.caps("una", month=3_000, today=D), []); a, *_ = self.go(5_000); self.assertEqual(self.there(), 3_000)
        with self.assertRaises(ValueError) as e: self.go(5_000)                         # nothing is left this month
        self.assertEqual(str(e.exception), "ceiling")
        for w in self.w.values(): w.spend(9_999)
        self.x.day(a, D + 5); self.assertEqual(self.there(), 3_000); self.x.day(a, D + 31); self.assertEqual(self.there(), 5_000)              # January: the 2,000 that were left
        self.assertEqual([(h["what"], h["was"], h["now"]) for h in self.x.control.history("una") if h["what"].startswith("most")], [("most_month", None, 3_000)])
        with self.assertRaises(PermissionError): self.x.control.caps("max", day=9_999)
        with self.assertRaises(ValueError): self.x.control.caps("una", day=99)

    def test_lowering_takes_only_what_is_not_spent(self):
        a, b = self.go(4_000)[0], self.go(4_000)[0]; self.w["meta"].spend(500); self.x.look(a); self.x.look(b); self.assertEqual(self.gone(), 1_000)
        self.x.control.caps("una", day=2_400, today=D); self.assertEqual(self.there(), 2_400); self.x.control.caps("una", today=D); self.assertEqual(self.there(), 8_000)

    def test_no_day_and_no_month_is_ever_passed(self):
        for seed in range(12):
            r = random.Random(seed); self.tearDown(); self.setUp(); self.x.control.caps("una", day=1_500, month=9_000, today=D); ids, was, month, fullest = [], 0, 0, 0
            for n in range(45):
                day = D + n
                if D + n == D + 31: month = self.gone()
                for w in self.w.values(): w.down = r.random() < 0.15
                if n in (0, 3, 9, 33):
                    try: i = self.go(r.choice([4_000, 9_000]), 12, day, busy=[[day + 2, day + 3, r.randrange(2, 6)]])[0]; ids.append(i)
                    except ValueError: pass
                for i in ids: self.x.day(i, day)
                was = self.gone()
                for _ in range(3):
                    for w in self.w.values():
                        if not w.down: w.spend(r.randrange(400))
                    if r.random() < 0.3: self.x.day(r.choice(ids), day)
                self.assertLessEqual(self.gone() - was, 1_500, (seed, n)); self.assertLessEqual(self.gone() - month, 9_000, (seed, n)); fullest = max(fullest, self.gone() - was)
            self.assertGreater(fullest, 700)                                           # it does spend

    def test_the_calendar(self):
        a, b = self.go(1_000)[0], self.go(500, 5)[0]; x = self.x.calendar("una", D, 7); self.assertEqual(x["clashes"], [[a, b, ["google", "meta"]]]); self.assertEqual([d[2] for d in x["days"]], [200] * 5 + [100] * 2)
        self.x.stop("una", b); self.assertEqual(self.x.calendar("una", D, 1), {"days": [[D, [a], 100]], "clashes": []})


if __name__ == "__main__": unittest.main()
