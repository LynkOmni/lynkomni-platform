"""LynkCCTV's eyes: the register of models, looking only where something moved, one number for one thing, how many cameras a computer can
watch, and accuracy that is measured and never claimed. Every figure is worked by hand. The last class runs the real model when it is
installed on this computer (LYNK_EYES_DIR)."""
import copy
import os
import unittest

from core import eyes as E


class Register(unittest.TestCase):
    def test_the_register_is_sound(self):
        self.assertEqual(E.problems(), [])

    def test_a_model_that_is_not_listed_or_not_freely_licensed_is_refused(self):
        with self.assertRaises(E.Refused):
            E.model("yolo26")
        r = copy.deepcopy(E.REG)
        r["models"][0]["licence"] = "AGPL-3.0"
        self.assertIn("yolox-nano: licence AGPL-3.0 is not allowed", E.problems(r))

    def test_what_nobody_asked_about_is_never_reported(self):
        self.assertEqual([E.kind_of("COCO 2017", c) for c in (0, 2, 7, 15, 24, 60)], ["person", "vehicle", "vehicle", "animal", "bag", None])
        self.assertEqual([E.sub_of("COCO 2017", c) for c in (0, 2, 3, 5, 7)], [None, "car", "motorcycle", "bus", "truck"])


class Looking(unittest.TestCase):
    def test_a_lamp_is_not_a_crowd_and_a_person_is_found_in_its_cells(self):
        dark = [[40] * 32 for _ in range(18)]
        lamp = [[90] * 32 for _ in range(18)]                                              # everything 50 brighter: nothing moved
        self.assertEqual(E.moved(dark, lamp), [])
        lamp[10][4] = lamp[11][4] = 60                                                     # 30 darker than the rest
        self.assertEqual(E.moved(dark, lamp), [(4, 10), (4, 11)])

    def test_the_part_to_look_at(self):
        # 3200 by 1800: a cell is 100 by 100. Cells (4,10) and (4,11): 400..500 by 1000..1200, the longer side 200, room 200 * 35% + 1 = 71
        self.assertEqual(E.look_at([(4, 10), (4, 11)], 3200, 1800), (329, 929, 571, 1271))
        self.assertIsNone(E.look_at([(4, 10)], 3200, 1800))                                # one cell is a leaf
        self.assertEqual(E.look_at([(0, 0), (31, 17)], 3200, 1800), (0, 0, 3200, 1800))

    def test_where_a_thing_stands(self):
        self.assertEqual(E.stands_at((100, 200, 300, 900), 1000, 1000), [2000, 9000])

    def test_two_boxes_on_one_thing_are_one(self):
        a, b, c = {"box": (0, 0, 100, 100), "kind": "person", "sure": 60}, {"box": (10, 0, 110, 100), "kind": "person", "sure": 80}, {"box": (0, 0, 100, 100), "kind": "bag", "sure": 50}
        self.assertEqual(E.overlap_bp(a["box"], b["box"]), 8181)                            # 9000 of 11000
        self.assertEqual(E.one_each([a, b, c]), [b, c])

    def test_one_person_walking_keeps_one_number_and_a_cat_beside_gets_its_own(self):
        k, seen = E.Tracks(), []
        for t in range(6):                                                                 # 60 pixels a second, a person 100 tall
            seen.append([x["track"] for x in k.join([{"box": (t * 60, 0, t * 60 + 40, 100), "kind": "person", "sure": 90}, {"box": (500, 70, 540, 100), "kind": "animal", "sure": 70}], t)])
        self.assertEqual(seen, [[1, 2]] * 6)
        self.assertEqual(k.join([{"box": (300, 0, 340, 100), "kind": "person", "sure": 90}], 12)[0]["track"], 3)      # 7 seconds later: a new one
        self.assertTrue(k.waiting(18))
        self.assertFalse(k.waiting(19))

    def test_a_sight_says_which_model_saw_it(self):
        s = E.sights("cc1", [{"box": (0, 0, 100, 100), "kind": "person", "sure": 91, "track": 4}], 50, 1000, 1000, "yolox-nano 0.1.1rc0")
        self.assertEqual(s, [{"id": "cc1:50:4", "camera": "cc1", "t": 50, "track": "4", "kind": "person", "at": [500, 1000], "sure": 91, "by": "yolox-nano 0.1.1rc0"}])


class Computer(unittest.TestCase):
    def test_how_many_cameras_it_can_watch(self):
        # 4 cores, 30% kept free: 2800 ms of work a second. A look of 100 ms twice a second is 200 ms: 14 cameras
        self.assertEqual(E.cameras_for(100, 4), 14)
        self.assertEqual(E.cameras_for(116, 4), 12)                                        # 2800 / 232 = 12.07
        self.assertEqual(E.cameras_for(100, 4, 5_000), 28)                                 # something moves half of the time
        self.assertEqual(E.cameras_for(2000, 1), 0)
        with self.assertRaises(ValueError):
            E.cameras_for(0, 4)


class Accuracy(unittest.TestCase):
    def test_found_and_right_are_counted_by_group_and_the_weakest_is_named(self):
        one = {"box": (0, 0, 100, 100), "kind": "person"}
        far = {"box": (500, 0, 600, 100), "kind": "person"}
        rows = E.measure([{"group": "day", "truth": [one, far], "found": [{**one, "sure": 90}, {**far, "sure": 80}, {**one, "sure": 50}]}, {"group": "night", "truth": [one, far], "found": [{**one, "sure": 60}]}])
        self.assertEqual([(r["group"], r["found_bp"], r["right_bp"]) for r in rows], [("day", 10_000, 6666), ("night", 5_000, 10_000)])      # by day 2 of 3 calls were right
        self.assertEqual(E.weakest(rows, "person")["group"], "night")
        self.assertIsNone(E.weakest(rows, "bag"))

    def test_a_kind_calls_nobody_before_every_group_passed(self):
        good = [{"group": g, "kind": "person", "there": 100, "found_bp": 9500, "right_bp": 9500} for g in E.BAR["groups"]]
        self.assertEqual(E.may_call(good, "person"), [])
        good[1]["found_bp"] = 8999
        good[2]["there"] = 99
        self.assertEqual(E.may_call(good, "person"), ["night: below the bar", "rain: not measured"])
        self.assertEqual(len(E.may_call(E.REG["measured"], "person")), 5)                   # nothing is measured yet, and the register says so


class RealModel(unittest.TestCase):
    def setUp(self):
        self.dir = os.environ.get("LYNK_EYES_DIR", "")
        if not os.path.exists(os.path.join(self.dir, "yolox_nano.onnx")):
            self.skipTest("no model on this computer (tools/eyes/install_model.py)")

    def test_an_empty_yard_is_empty_and_a_changed_file_is_refused(self):
        import numpy as np
        import shutil
        import tempfile
        from services.camera_eyes import Eyes, Watch
        eyes = Eyes("yolox-nano", self.dir)
        yard = np.full((576, 768, 3), 120, np.uint8)
        w = Watch(eyes, "cc1")
        self.assertEqual([w.frame(yard, t) for t in range(5)], [[]] * 5)
        self.assertEqual((w.frames, w.looks), (5, 1))                                      # nothing moved: it looked once
        with tempfile.TemporaryDirectory() as d:
            shutil.copy(os.path.join(self.dir, "yolox_nano.onnx"), d)
            with open(os.path.join(d, "yolox_nano.onnx"), "ab") as f:
                f.write(b"x")
            with self.assertRaises(E.Refused):
                Eyes("yolox-nano", d)


if __name__ == "__main__":
    unittest.main()
