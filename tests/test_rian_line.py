"""LynkRian Crux's line of jobs on a business's own computers: the hours, a power cut, several computers, and who sees what."""
import os, tempfile, unittest

from core import rian as R
from core.devicedb import open_device_db
from services.rian_line import HOLD_S, Line, open_now

DOCS = [{"name": "Report", "text": "Sales came to 4,850,000 RWF.\nThe goods sold had cost 3,152,500 RWF."}]
NIGHT, DAY = 22 * 60, 10 * 60


def model(p):
    return {"plan": '{"asks":[{"ask":"profit","kind":"number"}]}', "read": '{"facts":[{"name":"sales","value":"4,850,000","passage":1},{"name":"cost","value":"3,152,500","passage":1}]}', "sum": '{"sum":"F1 - F2"}'}[p["kind"]]


class PowerCut(Exception):
    pass


class RianLine(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        self.path = os.path.join(d.name, "line.db"); self.line = self.reopen()
        self.line.accept("owner", "pc1"); self.line.accept("owner", "pc2"); self.line.set_hours("owner", "19:00", "07:00")

    def reopen(self):
        db = open_device_db(self.path, allow_unencrypted=True); self.addCleanup(db.close); return Line(db)

    def add(self, person="ama", now=0, **k): return self.line.add(person, "What is the gross profit?", DOCS, now, **k)["id"]

    def value(self, person="ama", at=0): return self.line.mine(person)[at]["answer"]["asks"][0]["value"]

    def test_hours(self):
        self.assertEqual([open_now(("19:00", "07:00"), m) for m in (1140, 1439, 0, 419, 420, 1139)], [True, True, True, True, False, False])
        self.assertEqual([open_now(("12:00", "13:00"), m) for m in (719, 720, 779, 780)], [False, True, True, False]); self.assertTrue(open_now(None, 5))
        for bad in ("24:00", "7", "10:60"):
            with self.assertRaises(ValueError): self.line.set_hours("owner", bad, "07:00")

    def test_waits_for_the_night_unless_asked_for_now(self):
        self.add(); self.add("eric", 1, urgent=True)
        self.assertEqual(self.line.work("pc1", model, lambda: 5, lambda: DAY), 1)
        self.assertEqual((self.value("eric"), self.line.mine("ama")[0]["state"], self.line.mine("ama")[0]["place"]), ("1697500", "waiting", 1))   # 4,850,000 - 3,152,500
        self.assertEqual(self.line.work("pc1", model, lambda: 6, lambda: NIGHT), 1); self.assertEqual(self.value(), "1697500")

    def test_goes_on_after_a_power_cut(self):
        self.add(); asked = []

        def cut(p):
            if len(asked) == 3: raise PowerCut
            asked.append(p["kind"]); return model(p)
        with self.assertRaises(PowerCut): self.line.work("pc1", cut, lambda: 5, lambda: NIGHT)
        self.line = self.reopen(); after = []
        self.assertEqual(self.line.work("pc1", lambda p: after.append(p["kind"]) or model(p), lambda: 9, lambda: NIGHT), 1)
        self.assertEqual((asked, after, self.value()), (["plan", "read", "sum"], ["sum", "sum"], "1697500"))      # nothing done twice

    def test_the_shop_opens_in_the_middle(self):
        self.add(); times = iter([NIGHT, NIGHT, NIGHT, 7 * 60, 7 * 60])
        self.assertEqual(self.line.work("pc1", model, lambda: 5, lambda: next(times)), 0)
        self.assertEqual(self.line.work("pc1", model, lambda: 6, lambda: NIGHT), 1); self.assertEqual(self.value(), "1697500")

    def test_two_computers_and_one_switched_off(self):
        a, b = self.add(now=0), self.add(now=1)
        other = self.reopen()
        self.assertEqual((self.line.take("pc1", 10, NIGHT)[0], other.take("pc2", 10, NIGHT)[0]), (a, b))
        i, job = other.take("pc2", 11, NIGHT); self.assertEqual(i, b)                                        # keeps its own
        while job["state"] != "done": R.take(job, model(R.ask_model(job)))
        self.assertTrue(other.save("pc2", b, job, 12)); self.assertIsNone(other.take("pc2", 13, NIGHT))      # pc1 still holds the first
        i, job = other.take("pc2", 10 + HOLD_S, NIGHT); self.assertEqual(i, a)                               # pc1 fell silent: pc2 takes over
        self.assertFalse(self.line.save("pc1", a, job, 10 + HOLD_S + 1))                                     # pc1 comes back: its late step is refused

    def test_who_may_do_what(self):
        i = self.add()
        self.assertEqual(self.line.mine("eric"), []); self.assertFalse(self.line.stop("eric", i)); self.assertFalse(self.line.forget("eric", i))
        with self.assertRaises(PermissionError): self.line.take("stranger", 1, NIGHT)
        for f in (lambda: self.line.set_hours("manager", "19:00", "07:00"), lambda: self.line.accept("cashier", "x"), lambda: self.line.remove("manager", "pc1")):
            with self.assertRaises(PermissionError): f()
        self.assertTrue(self.line.stop("ama", i)); self.assertEqual(self.line.mine("ama")[0]["state"], "stopped"); self.assertIsNone(self.line.take("pc1", 1, NIGHT))
        self.assertTrue(self.line.forget("ama", i)); self.assertEqual(self.line.mine("ama"), [])

    def test_a_removed_computer_lets_go(self):
        i = self.add(); self.line.take("pc1", 1, NIGHT); self.line.remove("owner", "pc1")
        self.assertEqual(self.line.take("pc2", 2, NIGHT)[0], i)
        with self.assertRaises(PermissionError): self.line.take("pc1", 3, NIGHT)


if __name__ == "__main__":
    unittest.main()
