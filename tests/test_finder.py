"""LynkGuard's search for lost things through phones of people who chose to help (services/finder.py, core/finder.py; section 7B)."""
import json
import subprocess
import sys
import unittest

from core import finder as R
from services import finder as F

T = 1_800_000_000
FIX = {"t": T - 5, "lat": -1_283_200, "lon": 36_821_900, "acc_m": 12}


def platform():
    from services.platform import Platform
    return Platform()


class Search(unittest.TestCase):
    def setUp(s):
        s.p = platform()
        s.c, s.tag = s.p.finder, F.Tag()
        s.h = F.Helper(lambda n, b, now: s.c.hand_in(n, b, now))
        s.h.on = True
        s.sent = []
        s.p.cloud.signal = lambda m, t, p, now=None, **k: s.sent.append((m, t, p))

    def hear(s, now=T, **k):
        n, pub = s.tag.call(now, True)
        said = s.h.heard(n, pub, True, {**FIX, "t": now - 5}, now, **k)
        if k.get("online", True):
            s.h.hand_in(now + R.RULES["hold_s"])
        return said

    def test_from_the_tag_to_the_owner(s):
        s.assertEqual(s.hear(), "yes")
        s.c.lost("m1", "Drill 12", "grace", "owner", s.tag.numbers(T, T + 7 * R.RULES["apart_s"]), T)
        boxes = s.c.look("m1", "Drill 12", "grace", "owner", s.tag.numbers(T, T), T + 10)
        s.assertEqual([s.tag.open(b) for b in boxes], [FIX])
        s.assertIsNone(F.Tag().open(boxes[0]))                                                  # another tag's owner
        s.assertIsNone(s.tag.open(boxes[0][:-1] + bytes([boxes[0][-1] ^ 1])))                   # changed on the way

    def test_the_cloud_can_read_nothing(s):
        s.hear()
        dump = "".join(str(tuple(r)) for t in ("fnd_boxes", "fnd_lost", "fnd_wait", "fnd_looks") for r in s.c.db.execute(f"select * from {t}").fetchall())
        for secret in ("1283200", "36821900", str(T - 5), s.tag.call(T, True)[0]):
            s.assertNotIn(secret, dump)
        s.assertEqual([r[1] for r in s.c.db.execute("pragma table_info(fnd_boxes)")], ["number", "box", "came"])     # no phone, no person, only the hour

    def test_only_who_may_and_only_when_lost(s):
        with s.assertRaises(PermissionError):
            s.c.look("m1", "Drill 12", "grace", "owner", [], T)
        for role in ("driver", "cashier"):
            with s.assertRaises(PermissionError):
                s.c.lost("m1", "Drill 12", "paul", role, [], T)
        s.assertEqual(s.c.db.execute("select count(*), sum(ok) from fnd_looks").fetchone()[:], (3, 1))
        s.hear()
        s.c.lost("m2", "Mine", "eve", "owner", [], T)                                            # another business asks for a number that is not on its list
        s.assertEqual(s.c.look("m2", "Mine", "eve", "owner", [s.tag.call(T, True)[0]], T), [])

    def test_the_owner_is_told_at_most_once_an_hour_and_never_where(s):
        s.c.lost("m1", "Drill 12", "grace", "owner", s.tag.numbers(T, T), T)
        s.hear(T); s.hear(T + 900); s.hear(T + 3600)
        s.assertEqual(s.sent, [("m1", "LostThingSeen", {"unit": "Drill 12"})] * 2)
        s.c.found("m1", "Drill 12", "grace", "owner", T + 4000)
        s.hear(T + 9000)
        s.assertEqual(len(s.sent), 2)

    def test_the_phone_that_helps(s):
        s.assertEqual(s.hear(follows=True), "travels_with_me")
        s.assertEqual(s.hear(battery=10), "battery")
        s.h.own_place(FIX["lat"], FIX["lon"], 200)
        s.assertEqual(s.hear(), "own_place")
        s.h.private = []
        s.assertEqual([s.hear(), s.hear(T + 60), s.hear(T + 900)], ["yes", "just_sent", "yes"])
        s.assertEqual(s.hear(T + 1800, online=False), "yes")
        s.assertEqual((len(s.h.waiting), s.c.db.execute("select count(*) from fnd_boxes").fetchone()[0]), (1, 2))
        s.h.hand_in(T + 2400)
        s.assertEqual((s.h.waiting, s.c.db.execute("select count(*) from fnd_boxes").fetchone()[0]), ([], 3))
        s.hear(T + 2700, online=False)
        s.h.stop()
        s.assertEqual((s.h.waiting, s.hear(T + 9000)), ([], "off"))
        with s.assertRaises(ValueError):
            s.h.own_place(0, 0, 50)

    def test_nobody_learns_where_a_followed_person_is(s):
        """A tag was hidden in somebody's bag and marked as lost to follow them: about 560 metres on every ten minutes."""
        def at(k):
            n, pub = s.tag.call(T, True)
            return s.h.heard(n, pub, True, {**FIX, "t": T + k * 600, "lat": FIX["lat"] + k * 5000}, T + k * 600)
        s.assertEqual([at(k) for k in range(5)], ["yes", "travels_with_me", "travels_with_me", "travels_with_me", "travels_with_me"])
        s.assertEqual(s.c.db.execute("select count(*) from fnd_boxes").fetchone()[0], 0)          # not even the first place
        s.assertEqual(s.h.warned, s.tag.call(T, True)[0])
        s.assertEqual(s.h.heard(*F.Tag().call(T, True), True, {**FIX, "t": T + 3600}, T + 3600), "travels_with_me")   # it helps nobody until this is looked into
        s.h.looked_into()
        s.assertEqual(s.h.heard(*F.Tag().call(T, True), True, {**FIX, "t": T + 3700}, T + 3700), "yes")
        s.h.on = False                                                                            # the warning is for everybody, helper or not
        s.assertEqual([s.h.notice("ab", True, {**FIX, "t": T + k * 1000, "lat": k * 5000}) for k in range(3)], ["still", "moves", "travels"])

    def test_after_seven_days_nothing_is_left_and_a_flood_is_left_out(s):
        s.hear()
        s.c.tick(T + 6 * 86_400)
        s.assertEqual(s.c.db.execute("select count(*) from fnd_boxes").fetchone()[0], 1)
        s.c.tick(T + 7 * 86_400 + 3600)
        s.assertEqual(s.c.db.execute("select count(*) from fnd_boxes").fetchone()[0], 0)
        n = s.tag.call(T, True)[0]
        s.assertEqual(sum(s.c.hand_in(n, b"x" * 200, T) for _ in range(70)), R.RULES["hour_max"])
        s.assertFalse(s.c.hand_in("nothing", b"x" * 200, T))
        s.assertFalse(s.c.hand_in(n, b"x" * 2000, T + 7200))

    def test_the_number_changes_and_every_box_has_one_length(s):
        near = {s.tag.call(T + i * 900, False)[0] for i in range(4)}
        s.assertEqual((len(near), len({s.tag.call(T + i * 900, True)[0] for i in range(4)})), (4, 1))
        s.hear(); s.h.heard(*s.tag.call(T, True), True, {"t": T + 900, "lat": 1, "lon": 2, "acc_m": 3}, T + 900)
        s.assertEqual(len({len(r[0]) for r in s.c.db.execute("select box from fnd_boxes").fetchall()}), 1)

    def test_vectors_and_register(s):
        for t in ("tools/finder_vectors.py", "tools/protection_register.py"):
            s.assertEqual(subprocess.run([sys.executable, t, "--check"], capture_output=True).returncode, 0, t)
        s.assertIn("never for a person or a child", json.dumps(R.RULES))


if __name__ == "__main__":
    unittest.main()
