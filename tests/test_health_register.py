"""LynkMedix's register (MED, owner 24 December 2026; catalog/health.v1.json)."""
import contextlib
import copy
import io
import os
import re
import unittest

from tools import health_register as H


class HealthRegister(unittest.TestCase):
    def test_register_and_typescript_copy_are_current(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = H.main(["--check"])
        self.assertEqual(code, 0, out.getvalue())

    def test_a_broken_register_is_refused(self):
        good = H.load()
        for change in (lambda r: r["can"]["prescribe"].append("reception"), lambda r: r["roles"]["reception"].append("notes"), lambda r: r["roles"]["owner"].append("tests"),
                       lambda r: r["cover"]["only_insurer"].remove("refused"), lambda r: r["cover"].update(emergency_never_waits=False), lambda r: r["counts"].update(smallest_group=4),
                       lambda r: r["chase"].update(again_minutes=30), lambda r: r["assist"]["never"].remove("diagnose"), lambda r: r["tiers"]["cents"].update(plus=2900),
                       lambda r: r["tiers"]["care"].update(plus=50), lambda r: r["handed_in"].pop("medicine_list"), lambda r: r["roles"]["nurse"].append("locked"), lambda r: r["chase"].update(again_minutes=2.5),
                       lambda r: r["journeys"].pop("recall"), lambda r: r["journeys"]["recall"][0].update({"with": "lynkbet"}), lambda r: r["journeys"]["recall"][0].update(person="stranger"),
                       lambda r: r["journey_may_carry"].append("name"), lambda r: r["listening"].update(hours=48), lambda r: r["assist"]["may_read"]["bills"].append("anyone")):
            r = copy.deepcopy(good)
            change(r)
            self.assertTrue(H.problems(r))

    def test_the_engine_opens_no_connection_and_holds_no_float(self):
        for name in ("medcare", "medlink", "medreach", "medjourney"):
            with open(os.path.join(H.ROOT, "ts", "src", f"{name}.ts"), encoding="utf-8") as f:
                code = re.sub(r"//.*|/\*.*?\*/", "", f.read(), flags=re.S if False else 0)
            self.assertNotRegex(code, r"\bfetch\(|XMLHttpRequest|localStorage|Math\.random", name)
            self.assertNotRegex(code, r"[^\w.]\d+\.\d+", name)
