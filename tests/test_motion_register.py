"""LynkMotion's register (LOCATION UPDATE, master blueprint section 91; catalog/motion.v1.json)."""
import contextlib
import io
import json
import unittest

from tools import motion_register as M


class MotionRegister(unittest.TestCase):
    def test_register_and_typescript_copy_are_current(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = M.main(["--check"])
        self.assertEqual(code, 0, out.getvalue())

    def test_a_broken_register_is_refused(self):
        with open(M.SRC, encoding="utf-8") as f:
            r = json.load(f)
        r["roles"]["read_costs"].append("driver")
        r["fuel"]["high_use_bp"] = 1.3
        self.assertEqual(len(M.problems(r)), 3)


if __name__ == "__main__":
    unittest.main()
