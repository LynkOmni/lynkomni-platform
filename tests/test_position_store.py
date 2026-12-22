"""The encrypted, time-limited position store (LOCATION UPDATE, master blueprint section 91; services/location.py)."""
import json
import unittest

from cryptography.exceptions import InvalidTag

from core import location as L
from services.location import DAY, PlanLimit, PositionStore
from services.platform import Platform

T = 1_800_000_000 - 1_800_000_000 % DAY + 12 * 3600          # midday
LAT, LON = 4_050_123, 9_700_456


def fixes(n, start=T, step=60, first=0):
    return [{"seq": first + i, "t": start + i * step, "lat": LAT + i * 3000, "lon": LON, "acc_m": 5} for i in range(n)]


class Store(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.p.register("m1", "RW")
        self.p.register("m2", "RW")
        self.s = self.p.location

    def asset(self, device="t1"):
        u = self.s.add_unit("m1", "asset", "vehicle", T)["unit"]
        self.s.add_device("m1", u, device)
        return u

    def worker(self, device="w1", at=T):
        u = self.s.add_unit("m1", "worker", "person", T)["unit"]
        self.s.add_device("m1", u, device)
        self.s.consent("m1", u, u, at)
        self.s.shift("m1", u, True, at)
        return u

    def rows(self):
        return self.s.db.execute("select count(*) from loc_rows").fetchone()[0], self.s.db.execute("select count(*) from loc_keys").fetchone()[0]

    def test_only_who_may_see_and_only_for_as_long_as_allowed(self):
        u = self.asset()
        self.s.receive("m1", "t1", fixes(5), T + 300)
        for role in ("owner", "manager", "dispatcher"):
            self.assertEqual(len(self.s.look("m1", "a", role, u, T, T + 999, T + 300)), 5)
        for role in ("customer", "customer_served", "support", "staff", "partner", "self", "share_grantee"):
            with self.assertRaises(PermissionError):
                self.s.look("m1", u, role, u, T, T + 999, T + 300)
        with self.assertRaises(PermissionError):
            self.s.look("m2", "x", "owner", u, T, T + 999, T + 300)
        # Free keeps 7 days: at 7 days and 2 minutes the first two of five positions are gone before any cleaning runs.
        later = T + 7 * DAY + 120
        self.assertEqual(len(self.s.look("m1", "a", "owner", u, 0, later, later - 1)), 3)
        self.assertEqual(self.s.tick(T + 7 * DAY), 0, "the day is not over yet")
        self.assertEqual(self.s.tick(T + 8 * DAY), 1)
        self.assertEqual(self.rows(), (0, 0))

    def test_nothing_readable_is_kept_and_a_wrong_key_opens_nothing(self):
        u = self.asset()
        self.s.receive("m1", "t1", fixes(5), T + 300)
        dump = "\n".join(self.s.db.iterdump())
        for plain in (str(LAT), str(LON), '"lat"', LAT.to_bytes(4, "big").hex()):
            self.assertNotIn(plain, dump)
        other = PositionStore(self.p, key=b"\x01" * 32)
        with self.assertRaises(InvalidTag):
            other.look("m1", "a", "owner", u, T, T + 999, T + 300)
        # A row moved to another unit does not open there either: the unit and the day are part of the lock.
        v = self.asset("t2")
        self.s.receive("m1", "t2", fixes(1), T + 300)
        self.s.db.execute("update loc_rows set box=(select box from loc_rows where unit=?) where unit=?", (u, v))
        with self.assertRaises(InvalidTag):
            self.s.look("m1", "a", "owner", v, T, T + 999, T + 300)

    def test_no_event_carries_a_position(self):
        u = self.worker()
        self.s.receive("m1", "w1", fixes(3), T + 200)
        self.s.withdraw("m1", u, u, T + 300)
        log = json.dumps([e["payload"] for e in self.p.c.store.since("m1") if e["type"].startswith("location.")])
        self.assertIn("unit_added", json.dumps([e["type"] for e in self.p.c.store.since("m1")]))
        for word in ("lat", "lon", "acc_m", str(LAT), str(LON)):
            self.assertNotIn(word, log)

    def test_a_worker_counts_only_on_shift_and_with_their_yes(self):
        u = self.worker()
        self.s.shift("m1", u, False, T + 120)
        # Five positions a minute apart: 0 and 60 s are on shift; 120, 180 and 240 s are after it, though they arrive together, late.
        got = self.s.receive("m1", "w1", fixes(5), T + 9000)
        self.assertEqual(got, {"kept": 2, "refused": {"off_shift": 3}})
        with self.assertRaises(PermissionError):
            self.s.consent("m1", self.s.add_unit("m1", "worker", "person", T)["unit"], "manager", T)
        self.assertEqual(self.s.withdraw("m1", u, u, T + 9100), {"erased": True, "days": 1})
        self.assertEqual(self.rows(), (0, 0))
        self.assertEqual(self.s.receive("m1", "w1", fixes(2), T + 9200), {"kept": 0, "refused": {"no_consent": 2}}, "a position still on the phone")
        self.s.consent("m1", u, u, T + 9300)
        self.assertEqual(self.s.receive("m1", "w1", fixes(2), T + 9400), {"kept": 0, "refused": {"no_consent": 2}}, "a new yes never reaches back")

    def test_a_worker_sees_themselves_and_who_looked(self):
        u = self.worker()
        self.s.receive("m1", "w1", fixes(3), T + 200)
        self.assertEqual(len(self.s.look("m1", u, "self", u, T, T + 200, T + 200)), 3)
        self.s.look("m1", "boss", "manager", u, T, T + 200, T + 201)
        with self.assertRaises(PermissionError):
            self.s.look("m1", "nosy", "staff", u, T, T + 200, T + 202)
        self.assertEqual([(r["viewer"], r["outcome"]) for r in self.s.mine("m1", u)], [("nosy", "refused"), ("boss", "seen"), (u, "seen")])
        with self.assertRaises(PermissionError):
            self.s.looks("m1", "staff")

    def test_a_driver_sees_only_their_own_time_with_the_unit(self):
        u = self.asset()
        self.s.assign("m1", u, "d1", True, T + 60)
        self.s.assign("m1", u, "d1", False, T + 180)
        self.s.receive("m1", "t1", fixes(5), T + 300)
        self.assertEqual([x["t"] - T for x in self.s.look("m1", "d1", "assigned_driver", u, T, T + 999, T + 300)], [60, 120])
        self.assertEqual(self.s.look("m1", "d2", "assigned_driver", u, T, T + 999, T + 300), [])

    def test_a_share_shows_only_its_own_time_and_leaves_nothing(self):
        u = self.s.add_unit("m1", "person", "person", T)["unit"]
        self.s.add_device("m1", u, "p1")
        self.assertEqual(self.s.receive("m1", "p1", fixes(1), T)["refused"], {"share_off": 1})
        self.s.share("m1", u, u, "friend", T + 3600, T)
        self.s.receive("m1", "p1", fixes(3, first=10), T + 200)
        self.s.share("m1", u, u, "late", T + 3600, T + 100)
        self.assertEqual(len(self.s.look("m1", "friend", "share_grantee", u, T, T + 999, T + 200)), 3)
        self.assertEqual([x["t"] - T for x in self.s.look("m1", "late", "share_grantee", u, T, T + 999, T + 200)], [120])
        with self.assertRaises(PermissionError):
            self.s.look("m1", "boss", "owner", u, T, T + 999, T + 200)
        self.s.stop_share("m1", u, u, "friend", T + 210)
        with self.assertRaises(PermissionError):
            self.s.look("m1", "friend", "share_grantee", u, T, T + 999, T + 220)
        self.assertEqual(self.rows(), (1, 1), "the other share is still on")
        self.s.tick(T + 3600)
        self.assertEqual(self.rows(), (0, 0))

    def test_late_repeated_and_unknown_devices(self):
        u = self.asset()
        self.s.receive("m1", "t1", fixes(3, first=3, start=T + 180), T + 400)
        self.assertEqual(self.s.receive("m1", "t1", fixes(6), T + 500), {"kept": 3, "refused": {"repeated": 3}})
        self.assertEqual([x["seq"] for x in self.s.look("m1", "a", "owner", u, T, T + 999, T + 500)], [0, 1, 2, 3, 4, 5])
        with self.assertRaises(PermissionError):
            self.s.receive("m1", "never-added", fixes(1), T)
        with self.assertRaises(KeyError):
            self.s.receive("m2", "t1", fixes(1, first=50), T)
        with self.assertRaises(PermissionError):
            self.s.add_device("m1", self.asset("t9"), "t1")

    def test_the_plan_decides_how_many_and_how_long(self):
        for i in range(3):
            self.asset(f"x{i}")
        with self.assertRaises(PlanLimit):
            self.asset("x3")
        self.assertEqual(self.s.allowance("m1", "vehicle"), {"included": 3, "used": 3, "extra_cents": None})
        boat = self.s.add_unit("m1", "asset", "vessel", T)["unit"]                      # Sea has its own places
        self.p.billing.set_plan("m1", "lynkmotion_land", "plus")
        for i in range(7):
            self.assertFalse(self.s.add_unit("m1", "asset", "vehicle", T)["extra"])
        self.assertTrue(self.s.add_unit("m1", "asset", "vehicle", T)["extra"], "the eleventh on Plus is an extra unit")
        self.assertEqual(self.s.allowance("m1", "vehicle")["extra_cents"], 200)
        self.assertEqual(self.s.keep_days("m1", boat), 7)
        self.p.billing.set_plan("m1", "lynkguard", "pro")
        self.assertEqual(self.s.keep_days("m1", boat), 365, "LynkGuard keeps a protected thing's history longer")

    def test_a_child_is_never_added(self):
        for subject in ("child", "pupil", "stranger"):
            with self.assertRaises(PermissionError):
                self.s.add_unit("m1", subject, "person", T)

    def test_a_legal_hold_keeps_and_its_end_lets_go(self):
        u = self.asset()
        self.s.receive("m1", "t1", fixes(2), T + 200)
        self.p.enterprise.held = lambda m, record: record == u
        self.assertEqual(self.s.tick(T + 40 * DAY), 0)
        self.assertEqual(self.s.remove_unit("m1", "owner", u, T)["why"], "legal_hold")
        self.p.enterprise.held = lambda m, record: False
        self.assertEqual(self.s.tick(T + 40 * DAY), 1)
        with self.assertRaises(PermissionError):
            self.s.remove_unit("m1", "staff", u)
        self.assertTrue(self.s.remove_unit("m1", "owner", u)["erased"])

    def test_the_rules_come_only_from_the_register(self):
        self.assertEqual(set(L.REG["views"]["position"]), {"asset", "worker", "person"})


if __name__ == "__main__":
    unittest.main()
