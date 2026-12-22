"""LynkTrace's shipping register (LOCATION UPDATE, master blueprint section 91; catalog/shipping.v1.json)."""
import contextlib
import io
import unittest

from tools import shipping_register as S


class ShippingRegister(unittest.TestCase):
    def test_register_and_typescript_copy_are_current(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = S.main(["--check"])
        self.assertEqual(code, 0, out.getvalue())

    def test_a_broken_register_is_refused(self):
        r = S.load(S.SRC)
        r["exceptions"]["weather"] = []
        r["steps"].append("lost")
        self.assertEqual(len(S.problems(r)), 2)


if __name__ == "__main__":
    unittest.main()
