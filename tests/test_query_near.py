"""LynkQuery's branches in LynkMap's own search (task QRY-30), on made-up places kept by LynkMap's real cloud side."""
import json
import os
import sys
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import map_find  # noqa: E402
from core.location import distance_mm  # noqa: E402
from services import query as Q, query_near as N  # noqa: E402
from services.map_cloud import MapCloud  # noqa: E402
from services.query_screen import screen  # noqa: E402
from tests.test_query import platform  # noqa: E402

class Vault:
    """The real vault's table with plain values; the shop's own is tests/test_map_cloud.py's subject."""
    def __init__(s, db): s.db, s.n = db, 0; db.execute("create table pii_vault(ref text primary key, v text)")

    def put(s, owner, kind, v): s.n += 1; s.db.execute("insert into pii_vault values(?,?)", (f"r{s.n}", v)); return f"r{s.n}"

    def get(s, ref): return s.db.execute("select v from pii_vault where ref=?", (ref,)).fetchone()[0]


T, S, AT = 1798156800, "bakery.example", (-1_950_000, 30_060_000)


class Near(unittest.TestCase):
    def setUp(self):
        self.p = platform("pro"); self.p.vault = Vault(self.p.c.store.db); self.q = Q.QueryCloud(self.p, lambda a: None); self.q.add_site("m", f"https://{S}"); self.map = MapCloud(self.p); self.map._tier = lambda o: "max"; self.q.near.places = N.MapDoor(self.map); self.n = 0

    def put(self, owner, name, dlat=0, dlon=0, kind="branch", public=True): return self.map.put(owner, kind, name, (AT[0] + dlat, AT[1] + dlon), public=public, now=T)["place_id"]

    def go(self, word="bread", on=True, role="owner", now=T, site=S):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": now, "kind": "near", "data": {"site": site, "word": word, "on": on}}], now)[0]; return r["why"] or r["state"]

    def test_the_spots_and_places_are_those_of_the_maps_own_search(self):
        """By hand: 49 spots, 500 metres apart; at each the branch's place is where LynkMap's search shows it."""
        l = N.spots(AT); self.assertEqual((len(l), l[24]), (49, AT)); self.assertAlmostEqual(distance_mm(l[24], l[25]) / 1000, 500, delta=3); self.assertGreater(l[0][0], AT[0]); self.assertLess(l[0][1], AT[1])
        me = self.put("m", "Ama's Bread"); self.put("n", "City Bread", 9_000, 9_000); self.put("n", "Sunrise Bread", 9_000, 0); self.put("n", "Bread Hill", -200_000, 0); self.put("n", "Hidden Bread", 100, 100, public=False)
        self.assertEqual(self.go(), "accepted"); b = self.q.near.report("m", S)["words"][0]["branches"][0]; shown = [p for _, p in self.q.near.places.everyone()]
        want = [(i.index(me) + 1 if me in i else 0) for i in (map_find.order("bread", shown, x) for x in l)]; self.assertEqual(b["spots"], want); self.assertEqual(b["spots"][24], 1); self.assertEqual(b["spots"][6], 3, "in the north-east two others are nearer")
        self.assertNotIn("Hidden", json.dumps(self.q.near.report("m", S))); self.assertEqual(set(b["above"]), {"City Bread", "Sunrise Bread"}); self.assertNotIn(str(AT[1]), json.dumps(self.q.db.execute("select * from qy_near").fetchall()), "no position is kept")

    def test_beyond_the_first_ten_is_not_shown_and_a_better_name_stands_above(self):
        self.put("m", "Breat Shop"); [self.put("n", f"Bread {i}", 50_000 + i) for i in range(10)]; self.go("bread"); self.assertEqual(self.q.near.report("m", S)["words"][0]["branches"][0]["spots"], [0] * 49)
        self.go("shop", now=T + 1); self.assertEqual(self.q.near.report("m", S)["words"][0]["branches"][0]["spots"], [1] * 49)

    def test_earlier_days_stay_to_compare_with(self):
        self.put("m", "Ama's Bread"); self.go(); old = lambda: self.q.near.report("m", S)["words"][0]["branches"][0]["older"]; self.assertEqual(old(), []); day = lambda n: time.strftime("%Y-%m-%d", time.gmtime(T + n * 7 * Q.DAY)); self.put("n", "Bread Hill", 1_000)
        for i in range(1, 9): self.q.near.week("m", T + i * 7 * Q.DAY); self.q.near.week("m", T + i * 7 * Q.DAY + 60)
        self.assertEqual([d for d, _ in old()], [day(n) for n in (7, 6, 5, 4, 3, 2)], "six earlier days, today's is not among them"); self.assertEqual(len(old()[0][1]), 49)
        self.go(on=False, now=T + 60 * 7 * Q.DAY); self.assertEqual(self.q.db.execute("select count(*) from qy_near_was").fetchone()[0], 0)

    def test_who_stands_at_each_spot_is_the_maps_own_order(self):
        """Beside LynkMap's own search at every spot; far, better named and hidden places among them."""
        me = self.put("m", "Ama's Bread"); two = self.put("m", "Ama's Bread 2", 20_000); [self.put("n", f"Bread {i}", 3_000 * (i % 5) - 6_000, 2_500 * (i // 5) - 5_000) for i in range(20)]; self.put("n", "Bread", 900_000); self.put("n", "Hidden Bread", 10, public=False)
        ask = lambda b=me, w="bread", site=S: self.q.near.who("m", site, f"{b}:{w}", "near:x", T); self.assertEqual(ask()["kind"], "no", "a word nobody chose is not looked up"); self.go()
        r = ask(); shown = [p for _, p in self.q.near.places.everyone()]; name = {p["place_id"]: p["name"] for p in shown}; self.assertEqual([[r["who"][i] for i in l] for l in r["spots"]], [[name[i] for i in map_find.order("bread", shown, x)[:10]] for x in N.spots(AT)])
        b = self.q.near.report("m", S)["words"][0]["branches"]; mine = next(x["spots"] for x in b if x["id"] == me); at = r["who"].index("Ama's Bread"); self.assertEqual([l.index(at) + 1 if at in l else 0 for l in r["spots"]], mine); self.assertEqual({r["who"][i] for i in r["mine"]} - {"Ama's Bread", "Ama's Bread 2"}, set())
        self.assertNotIn("Hidden", json.dumps(r)); self.assertNotIn(str(AT[1]), json.dumps(r)); self.assertEqual([ask(b=shown[-1]["place_id"] if shown[-1]["place_id"] not in (me, two) else "x")["kind"], ask(b="x")["kind"]], ["no", "no"], "only an own branch")
        with self.assertRaises(PermissionError): self.q.see.table("m", "client", S, [f"near:{me}:bread"], T)
        self.assertEqual(self.q.see.table("m", "viewer", S, [f"near:{me}:bread"], T)[0]["kind"], "near")

    def test_who_may_ask_and_what_is_refused(self):
        self.assertEqual(self.go(), "no_branches"); self.put("m", "My Home", kind="home"); self.assertEqual(self.go(), "no_branches", "a home is never a branch"); self.put("m", "Ama's Bread")
        self.assertEqual(self.go(role="viewer"), "not_allowed"); self.assertEqual(self.go(word=" ?! "), "not_complete"); self.assertEqual(self.go(site="other.example"), "not_found"); self.assertEqual(self.go(), "accepted")
        self.q.db.execute("insert into qy_site(owner, site, front, client) values('m','client.example','https://client.example/','c1')"); self.assertEqual(self.go(site="client.example"), "not_allowed"); self.assertIsNone(self.q.near.report("m", "client.example"))
        self.assertIsNone(screen(self.q, "m", "Bo", "client", "client.example", (), "c1", T)["world"]["near"]); self.assertEqual(screen(self.q, "m", "Ama", "owner", S, (), None, T)["world"]["near"]["branches"], 1)
        self.q.near.places = None; self.assertEqual(self.go(), "no_door"); self.assertIsNone(self.q.near.report("m", S)); self.assertEqual(self.q.near.week("m", T), 0)

    def test_each_week_again_with_the_time_before_and_five_words_at_most(self):
        self.put("m", "Ama's Bread"); self.go(); self.assertIsNone(self.q.near.report("m", S)["words"][0]["branches"][0]["was"]); self.go(now=T + 60); self.assertIsNone(self.q.near.report("m", S)["words"][0]["branches"][0]["was"], "the same day changes nothing before")
        for i in range(3): self.put("n", f"Bread {i}", 3_000 + i)
        a = Q.QueryAutomations(self.p, self.q); self.assertEqual(a.branches("m", {}, T + 7 * Q.DAY), {"words": 1}); w = self.q.near.report("m", S)["words"][0]; self.assertEqual(w["branches"][0]["was"], 49); self.assertLess(w["good"], 49); self.assertEqual((w["all"], w["good"]), (1, N.good(w["branches"][0]["spots"])))
        for i, x in enumerate(("bread", "ama", "loaf", "cake", "rolls", "buns")): self.assertEqual(self.go(x, now=T + 8 * Q.DAY + i), "accepted")
        self.assertEqual([x["word"] for x in self.q.near.report("m", S)["words"]], ["buns", "rolls", "cake", "loaf", "ama"]); self.go("buns", False, now=T + 9 * Q.DAY); self.assertEqual(len(self.q.near.report("m", S)["words"]), 4)
        self.assertIsNone(a.branches("nobody", {}, T)); self.q.forget("m"); self.assertEqual(self.q.db.execute("select count(*) from qy_near").fetchone()[0], 0)

    def test_qry_30_400_branches_at_49_spots(self):
        """19,600 places by hand: 400 x 49. Every second branch has three rivals 300 metres north; the others none within reach."""
        for i in range(400):
            y, x = (i // 20) * 100_000, (i % 20) * 100_000; self.put("m", f"Ama's Bread {i}", y, x)
            if i % 2: [self.put("n", f"Bread {i} {k}", y + 2_700 + k, x) for k in range(3)]
        t = time.time(); self.assertEqual(self.go(), "accepted"); took = time.time() - t; w = self.q.near.report("m", S)["words"][0]; rows = self.q.db.execute("select spots from qy_near").fetchall()
        self.assertEqual((sum(len(json.loads(x)) for x, in rows), w["all"], len(w["branches"])), (19_600, 400, 50)); self.assertLess(took, 60)
        # north of the middle between branch and rivals (150 m) all three stand above: rows 0 to 2 are fourth, rows 3 to 6 first
        self.assertEqual(sorted({tuple(json.loads(x)) for x, in rows}), sorted({(1,) * 49, (4,) * 21 + (1,) * 28})); self.assertEqual(w["good"], 200 * 49 + 200 * 28); print(f"QRY-30: {took:.1f} s", file=sys.stderr)


if __name__ == "__main__": unittest.main()
