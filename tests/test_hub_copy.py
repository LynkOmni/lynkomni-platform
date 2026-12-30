"""LynkHub: an app tried on a practice copy of a business, and the yes to an app's own terms (services/hub_copy.py). Sample data only."""
import json, unittest

from core import developers as D
from tests.test_hub import DAY, INV, SALES, T, Base as Hub



class Copy(unittest.TestCase):
    known, make, list_, live_key = Hub.known, Hub.make, Hub.list_, Hub.live_key
    def setUp(self): Hub.setUp(self); self.c = self.h.copy
    def two(self): b, _ = self.make("Bill Maker", [SALES, INV]); self.list_(b); return b, self.live_key(b)

    def test_the_app_works_for_real_but_on_nothing_real(self):
        b, key = self.two()
        x = self.c.start("shop", b, "owner-shop", [SALES, INV], T); copy = x["copy"]; self.assertEqual(x["ends"], T + 14 * DAY)
        r = self.d.call(key, SALES, copy, "GET", "/v1/pos/sales", now=T + 1); st, out = r["status"], r["body"]
        self.assertEqual(st, 200); self.assertNotEqual(out, {"id": "r1"}, "never the real service's answer")
        from core import api_fields as AF
        st = self.d.call(key, INV, copy, "POST", "/v1/invoicing/invoices", AF.F["samples"][INV], "k-copy", now=T + 2)["status"]; self.assertEqual(st, 200)
        see = self.c.of("shop", T + 3); self.assertEqual([(a["scope"], a["times"], a["refused"]) for a in see[0]["asked"]], [(INV, 1, 0), (SALES, 1, 0)]); self.assertEqual([(d["kind"], d["did"]) for d in see[0]["did"]], [("invoicing.invoices", "made")])
        self.assertFalse(self.h.in_(b, "shop")); self.assertEqual(self.d.allowed("shop", b), set()); self.assertEqual(self.d.call(key, SALES, "shop", now=T + 4)["status"], 403, "the real business stays shut")
        self.assertEqual(self.h.figures(b, "dev", T + 5)["joined"], 0); self.assertEqual(self.d.db.execute("select count(*) from dv_log where app=? and env='live' and status<400", (b,)).fetchone()[0], 0, "practice never counts towards checked quality")

    def test_who_what_and_how_long(self):
        b, key = self.two()
        with self.assertRaises(PermissionError): self.c.start("shop", b, "stranger", [SALES], T)
        with self.assertRaisesRegex(ValueError, "needed"): self.c.start("shop", b, "owner-shop", [INV], T)
        copy = self.c.start("shop", b, "owner-shop", [SALES], T)["copy"]
        with self.assertRaisesRegex(ValueError, "already"): self.c.start("shop", b, "owner-shop", [SALES], T)
        self.assertEqual(self.d.call(key, INV, copy, "POST", "/v1/invoicing/invoices", {}, "k1", now=T + 1)["status"], 403, "only what was ticked")
        other, k2 = self.app, None; self.list_(); k2 = self.live_key(other); self.assertEqual(self.d.call(k2, SALES, copy, now=T + 1)["status"], 403, "another app never")
        self.assertEqual(self.d.call(key, SALES, copy, now=T + 14 * DAY)["status"], 403, "over on its last day"); self.h.tick(T + 14 * DAY); self.assertEqual(self.c.of("shop", T), []); self.assertIsNone(self.d.db.execute("select 1 from dv_places where place=?", (copy,)).fetchone())
        self.c.start("shop", b, "owner-shop", [SALES], T + 15 * DAY); self.c.end("shop", b, "owner-shop", T + 15 * DAY); self.assertEqual(self.c.of("shop", T + 15 * DAY), [])

    def test_the_developer_never_learns_whose_copy_it_is(self):
        b, key = self.two(); copy = self.c.start("shop", b, "owner-shop", [SALES], T)["copy"]
        self.assertNotIn("shop", json.dumps(self.c.inside(b, "dev", T))); self.assertEqual([p["name"] for p in self.d.places.of(b, "dev")], ["P"])
        for f in (lambda: self.d.places.reset(copy, "dev"), lambda: self.d.places.fill(copy, "dev", []), lambda: self.d.places.delete(copy, "dev"), lambda: self.d.new_key(b, "dev", "test", now=T, place=copy)):
            with self.assertRaises(D.ApiError): f()
        said = [json.dumps(e) for e in self.p.c.store.since("lynkomni", 0)] if hasattr(self.p.c.store, "since") else []; self.assertFalse([e for e in said if "hub.copy" in e and ("shop" in e or "owner-shop" in e)])

    def test_a_removed_app_leaves_every_copy(self):
        b, key = self.two(); self.c.start("shop", b, "owner-shop", [SALES], T); self.h.remove(b, "staff8", "unsafe", "x", T); self.h.remove(b, "staff9", "unsafe", "x", T); self.assertEqual(self.c.of("shop", T), [])

    def test_terms_need_their_own_yes(self):
        at = "https://example.com/terms"; more = {"logo": "", "shots": [], "langs": [], "texts": {}, "plans": [], "terms": at, "video": "", "demo": ""}
        self.assertEqual(self.h.write(self.app, "dev", {**self.page, "more": more}, T), []); self.list_()
        for said in (None, "https://example.com/other"):
            with self.assertRaisesRegex(ValueError, "terms"): self.h.join("shop", self.app, "owner-shop", [SALES], now=T, terms=said)
        self.assertFalse(self.h.in_(self.app, "shop")); self.h.join("shop", self.app, "owner-shop", [SALES], now=T, terms=at); self.assertEqual(self.c.agreed("shop", self.app), [{"version": 1, "address": at, "by": "owner-shop", "at": T}])


if __name__ == "__main__": unittest.main()
