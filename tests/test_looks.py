"""What something looks like, and what looks the same (LynkCCTV, improvements 11 and 12). Every figure is worked by hand."""
import os
import unittest

from core import looks as K

try:
    import numpy as np                       # only for the real model, which this class skips without
except ImportError:
    np = None

RED, BLUE, WHITE, GREY, BLACK, SKIN = (200, 20, 20), (20, 40, 180), (240, 240, 240), (128, 128, 128), (20, 20, 20), (224, 172, 105)


class Looks(unittest.TestCase):
    def test_plain_colour_names(self):
        for p, name in ((RED, "red"), (BLUE, "blue"), (WHITE, "white"), (GREY, "grey"), (BLACK, "black"), ((230, 200, 20), "yellow"), ((230, 120, 20), "orange"), ((30, 150, 40), "green"), ((140, 30, 180), "purple"), ((200, 20, 40), "red")):
            self.assertEqual(K.colour(*p), name, p)
        self.assertEqual({K.colour(r, g, b) for r in range(0, 256, 15) for g in range(0, 256, 15) for b in range(0, 256, 15)}, set(K.COLOURS))          # every point has a name

    def test_a_head_is_never_looked_at(self):
        # a person 100 wide and 300 tall: the head is the first 60, so the first row of points is at 60 + 240 * 1 / 60 = 64
        pts = K.points((0, 0, 100, 300), True)
        self.assertEqual((pts[0][0], len(pts), len(pts[0])), ((21, 64), 30, 16))                # 20 of each side left out: 20 + 60 / 32
        self.assertGreaterEqual(min(y for row in pts for _, y in row), 60)
        self.assertEqual(K.points((0, 0, 100, 300), False)[0][0][1], 5)

    def test_a_red_coat_over_blue_trousers(self):
        rows = [[RED] * 16] * 10 + [[RED] * 8 + [BLUE] * 8] * 10 + [[BLUE] * 16] * 10
        x = K.look(rows)
        n = len(K.COLOURS)
        self.assertEqual([sum(x[i * n:(i + 1) * n]) for i in range(3)], [1000] * 3)
        self.assertEqual((x[K.COLOURS.index("red")], x[n + K.COLOURS.index("red")], x[n + K.COLOURS.index("blue")]), (1000, 500, 500))
        self.assertEqual(K.name_of(x, True), "red")                                             # what a person would say of the coat
        other = K.look([[RED] * 16] * 10 + [[BLUE] * 16] * 20)
        self.assertEqual(K.alike_bp(x, other), 8333)                                             # 1000 + 500 + 1000 of 3000
        self.assertEqual(K.alike_bp(x, x), 10_000)
        self.assertEqual(K.alike_bp(x, K.look([[WHITE] * 16] * 30)), 0)

    def test_thirds_that_do_not_divide_still_add_up(self):
        x = K.look([[RED, BLUE, WHITE]] * 3)                                                     # 333 each, one thousandth over
        self.assertEqual(sum(x[:len(K.COLOURS)]), 1000)
        self.assertIsNone(K.name_of(x, False))                                                  # nobody would name one colour

    def test_at_night_there_are_no_colours(self):
        self.assertFalse(K.has_colour([[GREY, BLACK, WHITE] * 10] * 10))
        self.assertTrue(K.has_colour([[GREY, RED, WHITE] * 10] * 10))


class RealPictures(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("LYNK_EYES_DIR"), "the model is not installed here")
    def test_a_person_on_a_plain_wall_has_the_look_of_their_clothes(self):
        from services.camera_eyes import Eyes
        pic = np.full((400, 300, 3), 200, np.uint8)
        pic[80:200, 100:200] = (20, 20, 200)                                                    # blue, green, red: a red coat
        pic[200:320, 100:200] = (180, 40, 20)
        got = Eyes(folder=os.environ["LYNK_EYES_DIR"]).looks(pic, [{"box": (100, 50, 200, 320), "kind": "person", "sure": 90}])
        self.assertEqual(got[0]["colour"], "red")


if __name__ == "__main__":
    unittest.main()
