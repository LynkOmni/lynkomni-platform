"""LynkGuard's and LynkSentry's register (LOCATION UPDATE, master blueprint section 91; catalog/protection.v1.json)."""
import contextlib
import io
import unittest

from tools import protection_register as P


class ProtectionRegister(unittest.TestCase):
    def test_register_and_typescript_copy_are_current(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = P.main(["--check"])
        self.assertEqual(code, 0, out.getvalue())

    def test_a_dangerous_register_is_refused(self):
        r = P.load(P.SRC)
        r["safe_stop"]["kinds"].append("aircraft")
        r["alarms"]["sos"]["incident"] = None
        self.assertEqual(len(P.problems(r)), 2)


if __name__ == "__main__":
    unittest.main()
