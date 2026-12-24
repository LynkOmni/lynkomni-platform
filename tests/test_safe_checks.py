"""LynkSentry's "are you safe?" in the cloud (services/safe_checks.py, section 7B): every figure is worked by hand beside it."""
import unittest
from services.platform import Platform

T = 1_800_014_400                     # 2027-01-15 12:00 UTC


class SafeCheck(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.s = self.p.safe_checks

    def ask(self, **kw):
        return self.s.ask("m1", "Depot 1", ["ana", "ben", "cleo", "ana"], "eric", "manager", ["eric", "grace"], now=T, **kw)

    def sent(self, person, kind):
        return [x for x in self.p.notifier.lines.values() if x["person"] == person and x["kind"] == kind]

    def test_everyone_is_asked_once_and_no_answer_is_never_safe(self):
        with self.assertRaises(PermissionError):
            self.s.ask("m1", "Depot 1", ["ana"], "dora", "cashier", ["eric"], now=T)
        with self.assertRaises(ValueError):
            self.s.ask("m1", "Depot 1", ["ana"], "eric", "manager", [], now=T)       # nobody would hear a call for help
        c = self.ask()
        self.assertEqual([len(self.sent(x, "safe_check")) for x in ("ana", "ben", "cleo")], [1, 1, 1])   # ana, named twice, is asked once
        self.assertEqual(self.sent("ana", "safe_check")[0]["channels"], ["bell", "push", "text"])
        with self.assertRaises(ValueError):
            self.ask()
        self.assertTrue(self.s.answer("m1", c, "ana", "safe", now=T + 10))
        self.assertFalse(self.s.answer("m1", c, "ana", "safe", now=T + 20))          # the same answer changes nothing
        self.assertEqual(self.s.count("m1", c), {"asked": 3, "safe": 1, "need_help": 0, "no_answer": 2})
        self.assertEqual(self.s.silent("m1", c), ["ben", "cleo"])
        with self.assertRaises(KeyError):
            self.s.answer("m1", c, "zoe", "safe", now=T)
        with self.assertRaises(KeyError):
            self.s.count("m2", c)                                                    # another business sees nothing

    def test_needing_help_tells_the_desk_at_once(self):
        c = self.ask()
        self.s.answer("m1", c, "ben", "need_help", now=T + 5)
        self.assertEqual([len(self.sent(x, "protection_alert")) for x in ("eric", "grace")], [1, 1])
        self.assertEqual(self.s.for_person("ben")[0]["answer"], "need_help")
        self.s.spoke("m1", c, "cleo", "safe", "eric", "manager", now=T + 60)
        with self.assertRaises(PermissionError):
            self.s.spoke("m1", c, "ana", "safe", "dora", "cashier", now=T + 60)
        self.assertEqual(self.s.db.execute("select by_who from safe_people where person='cleo'").fetchone()[0], "eric")

    def test_only_the_silent_are_asked_again_and_not_for_ever(self):
        c = self.ask()
        self.s.answer("m1", c, "ana", "safe", now=T + 10)
        again = lambda t: sorted(self.p.notifier.lines[x[1]]["person"] for x in self.p.notifier.tick(t) if x[0] == "repeated")   # noqa: E731
        self.assertEqual(again(T + 299), [])
        self.assertEqual(again(T + 300), ["ben", "cleo"])
        self.assertEqual(again(T + 600), ["ben", "cleo"])                             # the third time of asking
        self.assertEqual(self.s.tick(T + 899), [])
        self.assertEqual(self.s.tick(T + 900), [(c, ["ben", "cleo"])])                # 3 rounds of 300 s
        self.assertEqual(self.s.tick(T + 901), [])
        self.assertFalse({"ben", "cleo"} & set(again(T + 1200)))
        self.assertEqual(self.s.count("m1", c)["no_answer"], 2)

    def test_it_ends_by_a_person_and_the_names_go_after_30_days(self):
        c = self.ask()
        with self.assertRaises(PermissionError):
            self.s.end("m1", c, "operator", now=T + 60)
        self.assertTrue(self.s.end("m1", c, "manager", now=T + 60))
        self.assertEqual(self.s.for_person("ben"), [])
        self.s.answer("m1", c, "ben", "need_help", now=T + 90)                        # help is heard after the end too
        self.assertEqual(len(self.sent("grace", "protection_alert")), 1)
        self.s.tick(T + 60 + 30 * 86400 - 1); self.assertEqual(self.s.db.execute("select count(*) from safe_people").fetchone()[0], 3)
        self.s.tick(T + 60 + 30 * 86400); self.assertEqual(self.s.db.execute("select count(*) from safe_people").fetchone()[0], 0)
        self.assertEqual(self.s.count("m1", c), {"asked": 3, "safe": 0, "need_help": 1, "no_answer": 2})

    def test_it_keeps_no_position(self):
        cols = [r[1] for t in ("safe_checks", "safe_people") for r in self.p.c.store.db.execute(f"pragma table_info({t})")]
        self.assertFalse([c for c in cols if c in ("lat", "lon", "position", "address", "phone", "name")])


if __name__ == "__main__":
    unittest.main()
