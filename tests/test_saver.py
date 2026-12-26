"""SAVER: LynkSaver's sum, its locked figures and its shared cases (claude/lynkomni-lynkbundle.md 2c, claude/lynkomni-saver-everywhere-DRAFT.md 10b)."""
import itertools, json, os, random, subprocess, sys, unittest
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import saver as s
from services import billing as b
PLANS = [[2, 1000], [3, 1500], [4, 2000], [5, 2500]]


def every_way(items, steps, least, rules):
    """The second method: every possible split of the counted things, one by one. In ten-thousandths."""
    E = [x for x in items if x.get("counts", True)]
    own = lambda x: x["price"] * (s.U - x.get("deal", 0))
    low = lambda x: min(own(x), max(x.get("min", 0) * s.U, x["price"] * min(least, s.U - x.get("deal", 0))))
    best = 0
    for k in range(len(E) + 1):
        d = s.step_of(steps, k)
        for S in itertools.combinations(range(len(E)), k):
            G, v = [E[i] for i in S], 0
            for i, x in enumerate(E):
                g = max(x.get("deal", 0), s.deal_of(rules, x, G)) if i in S else 0
                v += min(x["price"] * (s.U - g), max(x.get("min", 0) * s.U, x["price"] * (s.U - max(d, g)))) if i in S else low(x)
            best = max(best, v)
    return best + sum(own(x) for x in items if not x.get("counts", True))


class SaverSum(unittest.TestCase):
    def test_the_locked_figures(self):
        r = s.REGISTER
        self.assertEqual(r["own"]["plans"]["steps"], PLANS)
        self.assertEqual(r["least_share_bps"], 2500)
        self.assertEqual(r["cut"]["rates_bps"], {"goods": {"free": 200, "plus": 150, "pro": 100, "max": 50}, "regular": {"free": 100, "plus": 75, "pro": 50, "max": 25}})
        self.assertEqual((r["cut"]["ceiling_usd_cents"], r["cut"]["free_days"]), (2500, 30))
        self.assertEqual({k: v["steps"] for k, v in r["own"].items() if k != "plans"},
                         {"ads_places": [[2, 500], [3, 1000], [4, 1500]], "dev_apis": [[2, 500], [3, 1000], [4, 1500]], "extra_units": [[10, 500], [25, 1000], [50, 1500]], "jobs_featured": [[3, 500], [5, 1000], [10, 1500]]})
        self.assertEqual([k for k, v in r["own"].items() if v["open"]], ["plans"], "the others open only after the cost check")
        for v in r["own"].values():
            self.assertEqual(s.problems(v["steps"]), [])

    def test_the_sum_is_the_highest_of_every_possible_way(self):
        r, plans = random.Random(1), {f: v for f, v in __import__("tools.saver_vectors", fromlist=["x"]).plan_items().items()}
        tied = sorted({f for d in b.PLAN_DEALS for f in (*d["off"], *d["with"])} & set(plans))
        for n in range(1500):
            if n % 2:
                fams = r.sample(tied if n % 4 == 1 else sorted(plans), r.randint(1, 9))
                items, steps, rules = [{"id": f, "price": r.choice(sorted(plans[f].values()))} for f in fams], PLANS, b.PLAN_DEALS
            else:
                items = [{"id": str(i), "price": r.randint(1, 5000), "counts": r.random() > .1, "min": r.choice([0, 0, r.randint(0, 5000)]), "deal": r.choice([0, 0, 0, 2000, 5000])} for i in range(r.randint(0, 9))]
                for x in items:
                    x["min"] = min(x["min"], x["price"])
                steps, rules = r.choice([[[2, 500], [3, 1000]], [[3, 500], [5, 1000]], [[2, 4000], [6, 5000]]]), ()
            want = every_way(items, steps, 2500, rules)
            self.assertEqual(s.price(items, steps, rules=rules)["pay"], (want + s.U // 2) // s.U, items)

    def test_adding_and_giving_back(self):
        r, plans = random.Random(2), __import__("tools.saver_vectors", fromlist=["x"]).plan_items()
        for _ in range(3000):
            items = [{"id": f, "price": r.choice(sorted(plans[f].values()))} for f in r.sample(sorted(plans), r.randint(1, 12))]
            p, was = s.price(items, PLANS, rules=b.PLAN_DEALS), s.price(items[:-1], PLANS, rules=b.PLAN_DEALS)
            extra, own = p["pay"] - was["pay"], items[-1]["price"]
            self.assertTrue(own // 4 <= extra <= own, items)
            self.assertEqual((sum(p["lines"]), p["pay"] <= p["normal"]), (p["pay"], True))
            self.assertTrue(all(0 <= l <= x["price"] for l, x in zip(p["lines"], items)))
            paid = p["pay"]                                                   # everything given back one by one: exact to the end
            for k in range(len(items) - 1, -1, -1):
                kept = s.price(items[:k], PLANS, rules=b.PLAN_DEALS)
                paid -= s.give_back(paid, kept)
            self.assertEqual(paid, 0)

    def test_the_cut_never_rises_after_a_return(self):
        r = random.Random(3)
        for _ in range(2000):
            items = [{"id": str(i), "price": r.randint(50, 90000)} for i in range(r.randint(1, 10))]
            c = None
            while items:
                p = s.price(items, [[2, 500], [3, 1000]])
                now = s.cut(p, "goods", "free", 2500, c)
                self.assertTrue(now <= 2500 and now * s.U <= p["beyond_dearest"] * 200 and (c is None or now <= c))
                self.assertTrue(p["by_saver"] > 0 or now == 0)
                c = now
                items.pop(r.randrange(len(items)))

    def test_deals_come_from_billing_and_name_real_plans(self):
        known = set(b.FAMILIES) | {b.BOOKING_BUSINESS, "lynkstation"}          # LynkStation joins when its family is registered
        for d in b.PLAN_DEALS:
            self.assertLessEqual(set(d["off"]) | set(d["with"]), known)
            self.assertLessEqual(d["bps"] + s.LEAST, s.U)
        q = lambda *f: s.price([{"id": x, "price": 10000} for x in f], [[99, 1]], rules=b.PLAN_DEALS)["pay"]
        self.assertEqual([q("lynkattend", "lynkqueue"), q("lynkhr", "lynkattend"), q("lynkbet", "lynkpos"), q("lynkcctv", "lynkgate"), q("lynkmotion_land", "lynkmotion_sea", "lynkmotion_air"), q("lynktrace", "lynkguard"), q("lynktrace", "lynkguard", "lynksentry")],
                         [16000, 18000, 18000, 18000, 22500, 18500, 26000])

    def test_generated_files_are_current(self):
        files = ["ts/src/saver.generated.ts", "contract/vectors/saver.v1.json", "contract/vectors/plan-clock.v1.json", "ts/src/savertool.generated.ts"]
        old = [open(os.path.join(ROOT, f), encoding="utf-8").read() for f in files]
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "saver_vectors.py")], check=True, capture_output=True)
        self.assertEqual(old, [open(os.path.join(ROOT, f), encoding="utf-8").read() for f in files], "run python3 tools/saver_vectors.py")


if __name__ == "__main__":
    unittest.main()
