"""LynkMap's register (MAP, owner 24 December 2026; catalog/map.v1.json)."""
import contextlib
import copy
import io
import unittest

from tools import map_register as M


class MapRegister(unittest.TestCase):
    def test_register_and_typescript_copy_are_current(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = M.main(["--check"])
        self.assertEqual(code, 0, out.getvalue())

    def test_a_broken_register_is_refused(self):
        good = M.load(M.SRC)
        for change in (lambda r: r["styles"].append("sepia"), lambda r: r["learn"].update(min_vehicles=4), lambda r: r["history"].update(starts="on"),
                       lambda r: r["reports"].update(blocks_after=1), lambda r: r["charge"].update(stop_s=1.5), lambda r: r["geo"]["drives_left"].append("GB"),
                       lambda r: r["plans"]["pro"].update(places=10), lambda r: r["kinds"]["street"].pop("car")):
            r = copy.deepcopy(good)
            change(r)
            self.assertTrue(M.problems(r))


if __name__ == "__main__":
    unittest.main()
