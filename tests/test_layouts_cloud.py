"""LynkLayout's keeping place (services/layouts.py on core/layouts.py; SEAT, owner 25 December 2026)."""
import copy
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layouts as LY  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402
from tools.layouts_vectors import BOOKS, NOW  # noqa: E402

M = "m1"


class Cloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.L = self.p.layouts
        for who, role in (("own", "owner"), ("man", "manager"), ("ser", "staff")): self.p.shared.set_role(M, who, role, "own2")
        self.hall, self.bus = copy.deepcopy(BOOKS[0]), copy.deepcopy(BOOKS[3])

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why); return c.exception

    def test_vectors_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "layouts_vectors.py"), "--check"], capture_output=True).returncode, 0)

    def test_only_a_confirmed_sound_layout_and_only_by_an_owner_or_manager(self):
        self.refused("not_allowed", self.L.use, M, "event", "e1", self.hall, "ser")
        self.refused("not_confirmed", self.L.use, M, "event", "e1", {**self.hall, "ok": False}, "own")
        bad = copy.deepcopy(self.hall); bad["parts"][0]["seats"] = [3, "4"]; self.refused("rows", self.L.use, M, "event", "e1", bad, "own")
        self.refused("not_a_layout", self.L.use, M, "event", "e1", {"parts": 3}, "own"); self.assertEqual(self.L.use(M, "event", "e1", self.hall, "man", now=NOW), 1)

    def test_a_sold_place_is_never_lost_unnoticed(self):
        self.L.use(M, "event", "e1", self.hall, "own", now=NOW); small = copy.deepcopy(self.hall); small["parts"][0]["seats"] = [3, 2]
        self.assertEqual(self.refused("sold", self.L.use, M, "event", "e1", small, "own", sold=["A1", "B4"], now=NOW).places, ["B4"])
        self.assertEqual(self.L.use(M, "event", "e1", small, "own", sold=["A1"], now=NOW), 2); self.refused("sold", self.L.use, M, "event", "e1", {**small, "parts": []}, "own", sold=["A1"])
        self.assertEqual(self.L.back(M, "event", "e1", 1, "own", sold=["A1"], now=NOW), 3); self.assertEqual([v["n"] for v in self.L.versions(M, "event", "e1")], [1, 2, 3])

    def test_a_bus_is_entered_once_and_changes_only_with_a_reason(self):
        self.L.use(M, "line", "b1", self.bus, "man", now=NOW); self.refused("locked", self.L.use, M, "line", "b1", self.bus, "ser"); self.refused("reason", self.L.use, M, "line", "b1", self.bus, "man")
        self.L.use(M, "line", "b1", self.bus, "man", why="Two rows of seats taken out", now=NOW); self.L.allow(M, "line", "b1", "ser", "man"); self.L.use(M, "line", "b1", self.bus, "ser", why="A seat repaired", now=NOW)
        self.assertEqual(self.L.versions(M, "line", "b1")[-1]["by"], "ser")

    def test_a_providers_layout_stays_as_it_arrives_and_its_people_are_told_once(self):
        told = []; self.L.on_gone["flight"] = lambda m, ref, places, now: told.append((m, ref, places))
        self.assertEqual(self.L.arrive(M, "flight", "f1", "air", self.hall, now=NOW), []); self.refused("fixed", self.L.use, M, "flight", "f1", self.hall, "own"); self.refused("fixed", self.L.lock, M, "flight", "f1", "own")
        small = copy.deepcopy(self.hall); small["parts"][0]["seats"] = [3]
        self.assertEqual(self.L.arrive(M, "flight", "f1", "air", small, sold=["A1", "B2"], now=NOW), ["B2"]); self.L.arrive(M, "flight", "f1", "air", small, sold=["A1", "B2"], now=NOW); self.assertEqual(told, [(M, "f1", ["B2"])])
        self.assertEqual(self.L.shown(M, "flight", "f1")["set_by"], "air"); self.assertTrue(self.L.withdraw(M, "flight", "f1")); self.assertIsNone(self.L.shown(M, "flight", "f1"))

    def test_guests_are_never_in_the_layout_or_the_public_copy(self):
        party = {**self.hall, "priv": True, "guests": [{"id": "g1", "name": "Ama Osei", "group": "", "need": "", "food": "Vegetarian", "apart": ["g2"]}], "at_table": {"g1": "p2"}}
        self.L.use(M, "party", "w1", party, "own", now=NOW); kept = str([dict(v) for _, v in self.L.t.items()]) + str([dict(v) for _, v in self.L.v.items()]); self.assertNotIn("Ama", kept)
        self.assertNotIn("Ama", str(self.L.shown(M, "party", "w1"))); self.assertEqual(self.L.own(M, "party", "w1", "ser")["guests"][0]["name"], "Ama Osei"); self.refused("not_allowed", self.L.own, M, "party", "w1", "stranger")
        self.assertNotIn("Ama", str([str(e) for e in self.p.c.store.since(0)] if hasattr(self.p.c.store, "since") else "")); self.L.forget(M, "party", "w1"); self.assertEqual(self.L.own(M, "party", "w1", "own")["guests"], [])

    def test_another_business_never_reads_it(self):
        self.L.use(M, "event", "e1", self.hall, "own", now=NOW); self.assertIsNone(self.L.shown("m2", "event", "e1")); self.refused("none", self.L.own, "m2", "event", "e1", "own")

    def test_who_lost_a_place_is_told_once_and_chooses(self):
        L, sent = self.L, []; real = self.p.notifier.notify; self.p.notifier.notify = lambda kind, to, *a, **k: sent.append((kind, to, k["facts"])) or real(kind, to, *a, **k)
        L.arrive(M, "flight", "f1", "air", self.hall, now=NOW); small = copy.deepcopy(self.hall); small["parts"][0]["seats"] = [3, 1]; held = {"A1": "ama", "B2": "kofi", "B3": "kofi"}
        for _ in range(2): L.arrive(M, "flight", "f1", "air", small, sold=list(held), holders=held, now=NOW)
        self.assertEqual(sent, [("booking_place_gone", "kofi", {"places": 2})]); w, = L.waiting(M, "flight", "f1"); i = w["id"]; self.assertEqual(w["places"], ["B2", "B3"])
        with self.assertRaises(KeyError): L.choose("ama", i)
        self.assertEqual(self.refused("taken", L.choose, "kofi", i, ["A1", "A2"], sold=["A1"]).places, ["A1"]); self.refused("taken", L.choose, "kofi", i, ["A2", "B3"]); self.refused("how_many", L.choose, "kofi", i, ["A2"])
        self.assertEqual(L.choose("kofi", i, ["A2", "A3"], sold=["A1"])["state"], "moved"); self.assertEqual(L.choose("kofi", i)["to"], ["A2", "A3"]); self.assertEqual(L.waiting(M, "flight", "f1"), [])
        tiny = copy.deepcopy(small); tiny["parts"][0]["seats"] = [2]; L.arrive(M, "flight", "f1", "air", tiny, sold=["A1", "A3"], holders={"A1": "ama", "A3": "kofi"}, now=NOW)
        self.assertEqual(L.choose("kofi", L.waiting(M, "flight", "f1")[0]["id"])["state"], "refund_due")

    def test_a_basic_phone_is_offered_free_places_together(self):
        s = self.hall["parts"][0]["section"]; self.L.use(M, "event", "e1", self.hall, "own", now=NOW); o = lambda n, t=(): self.L.offers(M, "event", "e1", s, n, t, NOW)      # a row of 3 and a row of 4
        self.assertEqual(o(2), [["A1", "A2"], ["B1", "B2"], ["B3", "B4"]]); self.assertEqual(o(2, ["A2", "B1"]), [["B2", "B3"]]); self.assertEqual((o(5), self.L.offers(M, "event", "none", s, 1)), ([], []))
        self.assertEqual(LY.offers(BOOKS[1], "s1", 1, (), NOW), [["Stalls B2"]] if "Stalls B2" in LY.names(BOOKS[1], NOW).values() else [["B2"]])      # the wheelchair place and its companion are not given out unasked

    def test_friends_choose_their_own_places_and_the_link_ends(self):
        L = self.L; self.refused("together", L.together, M, "event", "e1", "ama", 3, NOW + 600, NOW); L.use(M, "event", "e1", self.hall, "own", now=NOW); c = L.together(M, "event", "e1", "ama", 2, NOW + 600, NOW)
        self.assertNotIn(c, str(list(L.groups.items()))); L.pick(c, "ama", "A1", now=NOW); self.assertEqual(L.join(c, "leo", NOW)["places"], {"ama": "A1"}); self.refused("full", L.join, c, "nia", NOW)
        self.refused("friend", L.pick, c, "leo", "A1", now=NOW); self.refused("taken", L.pick, c, "leo", "A2", ["A2"], NOW); self.refused("taken", L.pick, c, "leo", "Z9", now=NOW); self.assertEqual(L.pick(c, "leo", "A3", now=NOW), {"ama": "A1", "leo": "A3"})
        self.assertEqual(L.pick(c, "ama", "A1", now=NOW), {"leo": "A3"})
        with self.assertRaises(KeyError): L.pick(c, "ama", "A1", now=NOW + 600)

    def test_two_people_and_a_device_without_internet(self):
        L, h = self.L, self.hall; L.use(M, "event", "e1", h, "own", now=NOW); a, b = copy.deepcopy(h), copy.deepcopy(h); a["parts"][0]["x"] = 50; b["name"] = "Big hall"
        self.assertEqual(L.use(M, "event", "e1", a, "man", base=1, now=NOW), 2); self.assertEqual(L.use(M, "event", "e1", b, "own", base=1, now=NOW), 3); x = L.t.get(L._key(M, "event", "e1"))["book"]; self.assertEqual((x["parts"][0]["x"], x["name"]), (50, "Big hall"))
        c = copy.deepcopy(h); c["parts"][0]["x"] = 90; e = self.refused("both", L.use, M, "event", "e1", c, "man", base=1, now=NOW); self.assertEqual(e.places, [{"what": "part", "id": h["parts"][0]["id"], "gone": ""}])
        self.assertEqual(L.use(M, "event", "e1", c, "man", base=1, keep={f"part:{h['parts'][0]['id']}": "mine"}, now=NOW), 4); self.assertEqual(L.t.get(L._key(M, "event", "e1"))["book"]["parts"][0]["x"], 90); self.refused("too_old", L.use, M, "event", "e1", c, "man", base=99, now=NOW)

    def test_the_businesss_own_website_shows_the_same_layout_without_guests(self):
        self.L.use(M, "event", "e1", {**self.hall, "guests": [{"id": "g1", "name": "Ama Osei"}]}, "own", now=NOW); self.L.use("m2", "event", "e9", self.hall, "own", now=NOW) if self.p.shared.set_role("m2", "own", "owner", "x") else None
        l = self.p.developers.routes["bookings:layouts.read"](M, "GET", "/v1/bookings/layouts", None); self.assertEqual([(r["id"], r["places"], r["set_by"]) for r in l["records"]], [("event.e1", 7, None)]); self.assertNotIn("Ama", str(l))
        self.assertEqual(self.p.developers.routes["bookings:layouts.read"](M, "GET", "/v1/bookings/layouts/event.e1", None)["layout"]["parts"], self.hall["parts"])

    def test_public_keeps_what_a_customer_needs(self):
        b = LY.public(BOOKS[5]); self.assertEqual(b["parts"], BOOKS[5]["parts"]); self.assertEqual(b["answers"], {}); self.assertNotIn("kept", b)


if __name__ == "__main__":
    unittest.main()
