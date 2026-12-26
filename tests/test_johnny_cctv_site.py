"""Johnny's CTV-23 and CTV-30 (LynkCCTV, master blueprint sections 89 and 112), on simulated cameras and a worked queue: nothing here ran on a
real camera or a real shop's computer. Every expected figure is worked by hand beside it."""
import unittest

from core import eyes as E
from services import camera_connect as C
from tests.camera_sim import Sim

NET = ("127.0.0.0/8",)


def behind_ms(cameras, look_ms, cores, seconds):
    """How far the last look has fallen behind. Each camera wants a look every half second; each core gives 70% of its time to looking."""
    free, end = [0] * cores, 0                                         # when each core is free again, in microseconds
    look_us = look_ms * 1000 * 10_000 // (10_000 - E.LOOK["reserve_bp"])
    for r in range(seconds * 1000 // E.LOOK["every_ms"]):
        asked = r * E.LOOK["every_ms"] * 1000
        for _ in range(cameras):
            i = min(range(cores), key=lambda k: free[k])
            free[i] = max(free[i], asked) + look_us
            end = free[i] - asked
    return max(0, end // 1000 - E.LOOK["every_ms"])


class Site(unittest.TestCase):
    def test_ctv_23_an_ordinary_computer_says_12_cameras_and_not_16_and_is_right(self):
        # Four cores, nine looks out of ten within 116 ms, 30% kept free for recording: 2800 ms of looking a second.
        # One camera needs two looks a second: 232 ms. 2800 / 232 = 12.07, so 12.
        self.assertEqual(E.cameras_for(116, 4), 12)
        # 12 cameras: 3 looks for each core in a round of 500 ms, 116 / 0.7 = 165.714 ms each, 497 ms: never behind, after an hour as after a minute
        self.assertEqual((behind_ms(12, 116, 4, 60), behind_ms(12, 116, 4, 3600)), (0, 0))
        # 16 cameras: 4 looks each, 662.856 ms a round: 162.856 ms more behind each round, 120 rounds in a minute: 19,542 ms
        self.assertEqual(behind_ms(16, 116, 4, 60), 19_542)
        self.assertGreater(behind_ms(13, 116, 4, 60), 0)               # not even one more

    def test_ctv_30_twelve_cameras_with_the_habits_of_six_makers(self):
        # The owner types an address and the password on the sticker, nothing else. Two makers sign in the new way, one only the older way with a
        # clock two hours behind, one is an hour ahead, one names an outside address for its pictures, one is old and speaks only the first standard.
        makers = [{"way": "digest"}, {"way": "digest256"}, {"way": "token", "new": False, "clock": -7200}, {"way": "digest", "clock": 3600}, {"way": "digest", "elsewhere": "203.0.113.9"}, {"way": "token", "new": False}]
        sims = [Sim(password=f"sticker {i}", **m) for m in makers for i in (1, 2)]
        for s in sims:
            self.addCleanup(s.close)
        said = []
        for n, s in enumerate(sims):
            word = "sticker 1" if n == 7 else s.password               # on the eighth camera the owner reads the wrong sticker
            r = C.connect(s.address, "admin", word, NET)
            if not r["ok"]:
                said.append((n, r["why"]))
                r = C.connect(s.address, "admin", s.password, NET)
            self.assertTrue(r["ok"], (n, r))
            self.assertTrue(r["keep"]["stream"].startswith("rtsp://127.0.0.1:"))           # never led off the site
        self.assertEqual(said, [(7, "wrong_password")])                # one thing went wrong, and its name was right
        self.assertEqual(sum(s.wrong for s in sims), 1)                # and it was tried once, so no camera locked itself
        clocks = [C.connect(s.address, "admin", s.password, NET)["clock_off_s"] for s in sims]
        self.assertEqual([round(c / 3600) for c in clocks], [0, 0, 0, 0, -2, -2, 1, 1, 0, 0, 0, 0])


if __name__ == "__main__":
    unittest.main()
