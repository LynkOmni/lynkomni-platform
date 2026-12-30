"""A link that always shows a report's newest figures (services/query_show.py): who may make it, what it shows, and that it ends."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_show as S  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, SITE = 1798156800, "bakery.example"                           # 25 December 2026, 00:00 UTC


class Show(unittest.TestCase):
    def setUp(self):
        self.q = Q.QueryCloud(platform("plus")); self.n = 0
        self.go("site", {"address": SITE}); self.go("follow", {"site": SITE, "words": ["rye bread"]}); self.go("fact", {"site": SITE, "name": "Phone", "value": "0788 000 000", "page": f"https://{SITE}/"})

    def go(self, kind, data, role="owner", at=T):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": at, "kind": kind, "data": data}], at)[0]; return r["why"] or r["state"]

    def make(self, role="owner", now=T, **d): return self.q.show.make("m", role, "Ama", SITE, {"parts": ["health", "places"], "name": "Hill Hotel", "note": "Good month", "lang": "en", **d}, now)

    def test_who_may_and_what_is_refused(self):
        for role in ("viewer", "client", ""):
            with self.assertRaises(PermissionError): self.make(role)
        for bad in ({"parts": []}, {"parts": ["health", "health"]}, {"parts": ["secret"]}, {"lang": "xx"}, {"name": "x" * 81}, {"note": 5}):
            with self.assertRaises(ValueError): self.make(**bad)
        for _ in range(S.R["most"]): self.make()
        with self.assertRaises(ValueError): self.make()
        self.make(now=T + 91 * Q.DAY)                           # the old ones have ended by themselves

    def test_the_page_is_the_chosen_parts_and_nothing_else(self):
        code = self.make(); x = self.q.show.page(code, T)
        self.assertEqual((x["title"], x["site"], x["note"], x["lang"], x["until"], [s["heading"] for s in x["sections"]]), ("Hill Hotel", SITE, "Good month", "en", "2027-03-25", ["Website health", "Your place in search results"]))
        self.assertEqual(x["sections"][1]["lines"], ["\u2066rye bread\u2069: No data"]); self.assertNotIn("0788", json.dumps(x)); self.assertEqual(x["look"], {"logo": None, "colour": None})
        self.assertNotIn(code, json.dumps(self.q.db.execute("select * from qy_show").fetchall())); self.assertNotIn(code, json.dumps(self.q.db.execute("select * from qy_log").fetchall()))

    def test_it_shows_the_newest_figures_and_every_language(self):
        code = self.make(parts=["facts"]); fr = self.make(parts=["facts", "goals", "health"], lang="fr", name=""); self.assertEqual(self.q.show.page(code, T)["sections"][0]["lines"], ["Phone: 0788 000 000"])
        self.assertEqual(self.go("fact", {"site": SITE, "name": "Phone", "value": "0788 111 111", "page": f"https://{SITE}/"}, at=T + 60), "accepted")
        self.assertIn("000 000", json.dumps(self.q.show.page(code, T + 3600))); y = self.q.show.page(code, T + 7 * 3600); self.assertIn("111 111", json.dumps(y)); self.assertEqual(y["day"], "2026-12-25")
        z = self.q.show.page(fr, T); self.assertEqual(z["title"], SITE); self.assertNotIn("No data", json.dumps(z)); self.assertIn("déc", z["when"])

    def test_the_business_own_web_address(self):
        self.assertNotIn("host", self.q.show.look("m")); self.q.own_host = lambda owner: "shop.amas.example" if owner == "m" else None; self.assertEqual(self.q.show.look("m")["host"], "shop.amas.example"); self.assertNotIn("host", self.q.show.look("n"))

    def test_a_password_and_the_pause_after_wrong_tries(self):
        """Five wrong tries, then a pause of 15 minutes in which even the right one waits; afterwards it opens and the count begins anew."""
        for bad in ("short", "x" * 129):
            with self.assertRaises(ValueError): self.make(word=bad)
        code = self.make(word="Ama's caf\u00e9 26"); self.assertEqual([x.get("locked") for x in self.q.show.list("m", SITE, T)], [True]); self.assertNotIn("26", str(self.q.db.execute("select word from qy_show").fetchone()[0].split("$")[0])); self.assertNotIn("Ama's caf", str(self.q.db.execute("select * from qy_show").fetchall()))
        go = lambda word=None, at=T: (self.q.show.page(code, at, word) or {}).get("locked", "open"); self.assertEqual([go(), go(""), go(7)], ["asked"] * 3); self.assertEqual(go("Ama's cafe\u0301 26"), "open", "typed with another keyboard")
        self.assertEqual([go("wrong") for _ in range(6)], ["wrong"] * 5 + ["wait"]); self.assertEqual(go("Ama's caf\u00e9 26"), "wait"); self.assertEqual(go("Ama's caf\u00e9 26", T + 901), "open"); self.assertEqual(go("wrong", T + 902), "wrong")
        self.assertEqual(self.q.show.page(self.make(), T).get("locked"), None, "a link without one opens at once")

    def test_it_ends(self):
        a, b = self.make(), self.make(); l = self.q.show.list("m", SITE, T); self.assertEqual([(x["name"], x["by"], x["ends"]) for x in l], [("Hill Hotel", "Ama", "2027-03-25")] * 2)
        self.assertEqual(self.go("show_out", {"id": l[0]["id"]}, "viewer"), "not_allowed"); self.assertEqual(self.go("show_out", {"id": l[0]["id"]}), "accepted"); self.assertIsNone(self.q.show.page(a, T)); self.assertEqual(self.go("show_out", {"id": l[0]["id"]}), "not_found")
        self.assertTrue(self.q.show.page(b, T)); self.assertIsNone(self.q.show.page(b, T + 90 * Q.DAY)); self.q.show.tidy(T + 90 * Q.DAY); self.assertEqual(self.q.show.list("m", SITE, T), [])
        for odd in (None, "", 7, "x" * 40, "../" * 9): self.assertIsNone(self.q.show.page(odd, T))

    def test_the_business_look(self):
        from services.platform import Platform
        from tools.picture_samples import logo, png_bytes
        p = Platform(); p.register("m1", "RW"); self.q.p.images = p.images; self.assertEqual(self.q.show.look("m1"), {"logo": None, "colour": None})
        p.images.add("m1", "logo", png_bytes(logo())); p.images.set_colours("m1", "#8A4B12"); x = self.q.show.look("m1")
        self.assertTrue(x["logo"].startswith("data:image/")); self.assertEqual(x["colour"], "#8A4B12")


if __name__ == "__main__": unittest.main()
