"""LynkLayout's saved layouts in the cloud (services/saved_layouts.py; LL, owner 26 December 2026): the 12 rules with a moved clock."""
import copy
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402
from tools.layouts_vectors import BOOKS  # noqa: E402

M, D, T = "m1", 86400, 1769817600                                    # 31 January 2026


class Saved(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.S = self.p.saved_layouts; self.sent = []; self.level = "free"; self.S.tier = lambda m: self.level
        for who, role in (("own", "owner"), ("man", "manager"), ("ser", "staff")): self.p.shared.set_role(M, who, role, "own2")
        real = self.p.notifier.notify; self.p.notifier.notify = lambda kind, to, *a, **k: self.sent.append((kind, to, k["facts"]["days"])) or real(kind, to, *a, **k); self.book = copy.deepcopy(BOOKS[0])

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def days(self, a, b): return [self.S.tick(T + d * D) for d in range(a, b)]
    def one(self, now, i="L1"): return next((x for x in self.S.shown(M, "own", now) if x["id"] == i), None)

    def test_as_many_as_anybody_wants_and_only_the_people_of_the_business(self):
        for _ in range(300): self.S.save(M, "man", self.book, T)
        self.assertEqual(len(self.S.shown(M, "own", T)), 300); self.refused("not_allowed", self.S.save, M, "ser", self.book, T); self.refused("not_allowed", self.S.shown, M, "ser", T); self.S.save("ama", "ama", self.book, T); self.assertEqual(len(self.S.shown("ama", "ama", T)), 1)

    def test_told_a_week_and_a_day_before_then_deleted_then_put_back_then_gone(self):
        self.S.save(M, "own", self.book, T); self.assertEqual(self.one(T)["date"], T + 30 * D); self.days(0, 23); self.assertEqual(self.sent, []); self.days(23, 29); self.assertEqual(self.sent, [("layout_deletes_soon", M, 7)]); self.days(29, 30); self.assertEqual([x[2] for x in self.sent], [7, 1])
        self.days(30, 31); self.assertEqual(self.one(T + 31 * D)["state"], "deleted"); self.refused("deleted", self.S.use, M, "own", "L1", T + 31 * D); self.S.restore(M, "own", "L1", T + 40 * D); self.assertEqual(self.one(T + 40 * D)["date"], T + 70 * D)
        self.days(40, 71); self.assertEqual(self.one(T + 71 * D)["state"], "deleted"); self.days(71, 100); self.assertIsNotNone(self.one(T + 99 * D)); self.days(100, 101); self.assertIsNone(self.one(T + 100 * D)); self.refused_key()

    def refused_key(self):
        with self.assertRaises(KeyError): self.S.restore(M, "own", "L1", T + 101 * D)

    def test_keep_it_and_every_use_begin_the_period_again(self):
        self.S.save(M, "own", self.book, T); self.days(0, 24); self.S.use(M, "man", "L1", T + 24 * D); self.assertEqual((self.one(T + 24 * D)["state"], self.one(T + 24 * D)["date"]), ("dated", T + 54 * D)); self.days(24, 48); self.assertEqual([x[2] for x in self.sent], [7, 7])

    def test_never_deleted_while_it_is_needed(self):
        for i, _ in enumerate(("sale", "present", "organiser", "coming", "booked", "offline")): self.S.save(M, "own", self.book, T, event_end=T + 800 * D if i == 3 else None)
        self.S.needed = lambda m, i: {"L1": ["sale"], "L2": ["present"], "L3": ["organiser"]}.get(i, []); self.S.booked(M, "L5", T + 700 * D); self.S.on_device(M, "L6"); self.days(0, 799)
        self.assertEqual([x["state"] for x in self.S.shown(M, "own", T + 799 * D)], ["needed"] * 6); self.assertEqual(self.sent, []); self.refused("sale", self.S.drop, M, "own", "L1", T)
        self.S.used_offline(M, "L6", T + 795 * D); self.assertEqual(self.one(T + 799 * D, "L6")["date"], T + 825 * D)

    def test_a_clock_that_stood_still_still_gives_the_whole_week(self):
        self.S.save(M, "own", self.book, T); self.S.tick(T + 200 * D); self.assertEqual((self.sent[-1][2], self.one(T + 200 * D)["date"]), (7, T + 207 * D)); self.days(201, 206); self.assertEqual(self.one(T + 206 * D)["state"], "soon"); self.days(206, 208); self.assertEqual(self.one(T + 208 * D)["state"], "deleted")

    def test_no_deletion_is_one_switch_and_begins_only_when_paid(self):
        for _ in range(3): self.S.save(M, "own", {**self.book, "guests": [{"id": "g1", "name": "Ama Osei"}], "at_table": {}}, T)
        self.refused("not_allowed", self.S.forever, M, "man", now=T); self.assertEqual(self.S.forever(M, "own", now=T)["cents"], 400); self.assertEqual(self.S.forever(M, "own", True, T)["cents"], 4000); self.assertEqual(self.one(T)["state"], "dated"); self.S.paid(M, True, T); self.S.paid(M, True, T)
        self.days(0, 400); self.assertEqual({x["state"] for x in self.S.shown(M, "own", T + 400 * D)}, {"forever"}); self.assertEqual(self.S.use(M, "own", "L1", T + 400 * D)["guests"], [])        # names go at the tier's own time
        self.S.paid(M, False, T + 400 * D); self.assertEqual(self.one(T + 401 * D, "L2")["date"], T + 437 * D); self.S.paid(M, False, T + 420 * D); self.assertEqual(self.one(T + 421 * D, "L2")["date"], T + 437 * D)

    def test_a_higher_tier_helps_at_once_and_a_lower_one_starts_on_its_day(self):
        self.level = "pro"; self.S.save(M, "own", self.book, T); far = self.one(T)["date"]; self.level = "max"; self.assertGreater(self.one(T + D)["date"], far); self.level = "free"; self.assertEqual(self.one(T + 100 * D)["date"], T + 130 * D); self.assertEqual(self.one(T + 110 * D)["date"], T + 130 * D)

    def test_guests_lie_apart_and_the_same_event_next_year_has_none(self):
        self.S.save(M, "own", {**self.book, "guests": [{"id": "g1", "name": "Ama Osei"}], "at_table": {}}, T, folder="Weddings"); self.assertNotIn("Ama Osei", str(self.S.t.items())); self.assertEqual(self.S.use(M, "own", "L1", T)["guests"][0]["name"], "Ama Osei")
        n = self.S.again(M, "own", "L1", "Wedding 2027", T + 365 * D, T); self.assertEqual(self.S.use(M, "own", n, T)["guests"], []); self.assertEqual([x["name"] for x in self.S.shown(M, "own", T, "Weddings", "2027")], ["Wedding 2027"]); self.assertEqual(self.one(T + 50 * D, n)["why"], "coming")

    def test_the_family_chooses_without_an_account_and_without_names(self):
        S = self.S; a = S.save(M, "own", {**self.book, "guests": [{"id": "g1", "name": "Ama Osei"}], "at_table": {}}, T); b = S.save(M, "own", {**self.book, "name": "Garden"}, T); c = S.share(M, "man", [a, b], T); self.assertNotIn(c, str(S.links.items())); me, you = "p" * 20, "q" * 20
        S.vote(c, me, 0, T); S.vote(c, me, 1, T); S.vote(c, you, 1, T); x = S.look(c, T); self.assertEqual((x["votes"], x["made_with"]), ([0, 2], True)); self.assertNotIn("Ama", str(x)); self.level = "plus"; self.assertFalse(S.look(c, T)["made_with"]); self.refused("number", S.vote, c, me, 2, T); self.refused("number", S.vote, c, "x", 0, T)
        with self.assertRaises(KeyError): S.look(c, T + 30 * D)
        with self.assertRaises(KeyError): S.end("m2", "m2", c)
        S.end(M, "own", c)
        with self.assertRaises(KeyError): S.vote(c, me, 0, T)

    def test_branches_and_small_storage(self):
        from services.saved_layouts import large, small
        big = copy.deepcopy(BOOKS[0]); big["parts"] = [{**big["parts"][0], "id": f"p{i}"} for i in range(300)]; self.assertEqual(large(small(big)), big); self.assertLess(len(small(big)) * 10, len(str(big)))
        i = self.S.save(M, "own", {**self.book, "guests": [{"id": "g1", "name": "Ama"}], "at_table": {}}, T); l = self.S.branches(M, "own", i, ["North", "South"], T); self.assertEqual([x["folder"] for x in self.S.shown(M, "own", T) if x["id"] in l], ["North", "South"]); y = self.S.use(M, "own", l[0], T); self.assertEqual((y["ok"], y["guests"], y["parts"]), (False, [], self.book["parts"]))

    def test_a_provider_s_layout_is_outside(self):
        from core import saved_layouts as SV
        self.assertEqual(SV.state({"last": T, "provider": "air"}, {"tier": "free"}, T + 9999 * D), {"state": "provider"})


if __name__ == "__main__":
    unittest.main()
