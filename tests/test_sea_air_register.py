"""LynkMotion Sea's and Air's registers (LOCATION UPDATE, master blueprint section 91; catalog/voyages.v1.json, catalog/flights.v1.json)."""
import contextlib
import io
import unittest

from tools import sea_air_register as S


class SeaAirRegister(unittest.TestCase):
    def test_registers_and_typescript_copies_are_current(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = S.main(["--check"])
        self.assertEqual(code, 0, out.getvalue())

    def test_a_broken_register_is_refused(self):
        v = S.load("voyages")
        v["roles"]["command"].append("crew")
        v["watch"]["ladder_s"] = [30, 60, 300]
        v["voyage"]["late_tells"] = ["shore", "contacts", "shore"]
        self.assertEqual(len(S.voyage_problems(v)), 3)
        f = S.load("flights")
        f["before"]["needs_reason"].append("grounding_defect")
        f["share"]["progress_step"] = 7
        f["arrival"]["least_flights"] = 2.5
        self.assertEqual(len(S.flight_problems(f)), 3)


if __name__ == "__main__":
    unittest.main()
