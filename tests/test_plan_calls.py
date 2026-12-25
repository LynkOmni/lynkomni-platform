"""A clinic's medicine plan by phone call (MED-31; services/plan_calls.py, core/channels.py plan_*). No phone rings here: the sandbox voice
keeps the calls and the test presses the keys. Invented people and medicines only. TST-001: every figure is worked by hand beside it."""
import datetime
import json
import os
import subprocess
import sys
import unittest
import zoneinfo

from services.health import HealthCloud
from services.plan_calls import PlanCalls, SandboxPlanVoice
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KGL = zoneinfo.ZoneInfo("Africa/Kigali")
M8, M14, M20 = 480, 840, 1200


def at(day, hour, minute=0):
    return int(datetime.datetime(2026, 12, day, hour, minute, tzinfo=KGL).timestamp())


class Calls(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.h = HealthCloud(self.p, key=b"k" * 32, now=lambda: at(1, 9))
        self.place = self.h.open_place("m-clinic", "RW")
        for who, role in (("own", "owner"), ("ama", "doctor"), ("pia", "pharmacist"), ("nia", "nurse"), ("rex", "reception")):
            self.h.add_staff(self.place, who, role, "own", now=0)
        self.h.add_device(self.place, "tab", "staff", "own", now=0)
        self.n, self.who = 0, "d1-P1"
        self.add("rex", "patient", {"ref": "v-1"})
        self.add("rex", "field", {"field": "born", "value": "1961-11-02", "on": []})
        self.rx = [self.add("ama", "rx", {"item": f"Sample {x}", "qty": 30, "warned": [], "reason": None, "how": how}) for x, how in (("A", "1 tablet"), ("B", "2 tablets"), ("C", "3 drops"))]
        self.v = SandboxPlanVoice()
        self.c = PlanCalls(self.h, self.v, name=lambda _p: "North Clinic")

    def add(self, by, kind, d, when=None):
        self.n += 1
        e = {"id": f"d1:{self.n}", "at": (when or at(1, 8)) // 60, "by": by, "p": self.who, "kind": kind, "d": d}
        self.assertEqual(self.h.take("tab", [e])["aside"], [])
        return e["id"]

    def write(self, times=((M8, M20), (M8,), (M8, M14, M20)), shared=False, now=None, by="ama", **k):
        lines = [{"rx": r, "times": list(t)} for r, t in zip(self.rx, times)]
        return self.c.write(self.place, by, self.who, k.get("lines", lines), k.get("number", "vault:phone-1"), "en", shared, k.get("yes", True), now=now or at(1, 9))

    def keys(self, keys, now):
        call = self.v.rung[-1][1]
        return [self.c.press(call, x, now=now) for x in keys][-1]

    def say(self, now):
        """Runs the clock and returns how many phones rang."""
        n = len(self.v.rung)
        self.c.tick(now=now)
        return len(self.v.rung) - n

    def understood(self):
        self.write()
        self.assertEqual(self.say(at(1, 9)), 1)
        self.assertTrue(self.keys(["1", "2", "1", "3"], at(1, 9, 5)))

    def doses(self):
        return [op["d"]["taken"] for op in self.h._record(self.place, self.who) if op["kind"] == "dose_said"]

    def test_three_medicines_are_understood_before_the_first_reminder_and_a_week_is_kept(self):
        self.write()
        self.assertEqual(self.say(at(1, 9)), 1)
        self.assertEqual(self.say(at(1, 9)), 0, "the same minute rings nobody twice")
        self.assertEqual(self.c.page(self.v.rung[0][1])[0], ("ch_m_hello", {"place": "North Clinic"}), "nothing about a medicine yet")
        self.assertFalse(self.keys(["1", "2", "1"], at(1, 9, 5)))
        self.assertEqual(self.say(at(1, 9, 30)), 0)
        self.assertTrue(self.keys(["3"], at(1, 9, 31)))
        rang = missed = 0
        for d in range(1, 9):                                              # from the first day, 14:00, to the eighth, 8:00
            for h, due in ((8, 3), (14, 1), (20, 2)):
                if (d == 1 and h == 8) or (d == 8 and h > 8):
                    continue
                self.assertEqual(self.say(at(d, h)), 1, (d, h))            # one call for everything that is due
                rang += 1
                if (d, h) == (4, 14):                                      # nobody answers: rung again at 14:30 and 15:00, then it is missed
                    self.assertEqual([self.say(at(d, 14, 30)), self.say(at(d, 15)), self.say(at(d, 15, 30))], [1, 1, 0])
                    self.assertEqual(self.say(at(d, 16)), 0)
                    missed += 1
                    continue
                self.assertTrue(self.keys(["1"] + ["1"] * due, at(d, h, 2)))
        self.assertEqual(rang, 21)                                         # 2 + 3 x 6 + 1
        self.assertEqual(len(self.doses()), 42)                            # 6 doses a day for 7 whole days
        self.assertEqual((self.doses().count(False), missed), (1, 1))
        self.assertEqual(self.c.to_call(self.place, "nia"), [])

    def test_two_wrong_tries_and_a_person_calls(self):
        self.write()
        self.say(at(1, 9))
        self.assertTrue(self.keys(["1", "2", "3", "3"], at(1, 9, 2)))      # the second medicine is once a day
        self.assertEqual([(x["p"], x["why"]) for x in self.c.to_call(self.place, "nia")], [(self.who, "plan")])
        self.assertEqual([self.say(at(1, 14)), self.say(at(2, 9))], [0, 0], "no reminder and no new machine call before the person was called")
        back = self.c.to_call(self.place, "nia")[0]["id"]
        with self.assertRaises(ValueError):
            self.c.called(self.place, "nia", back, " ")
        with self.assertRaises(PermissionError):
            self.c.called(self.place, "rex", back, "Called")
        self.c.called(self.place, "nia", back, "Went through it with her daughter")
        self.assertEqual(self.c.to_call(self.place, "nia"), [])

    def test_the_calls_stop_when_two_records_are_parted(self):
        """A call never reads one person's medicines to the other."""
        self.understood()
        other = "d1-P2"
        for kind, by, p, d in (("patient", "rex", other, {"ref": "v-2"}), ("joined", "rex", self.who, {"gone": other, "why": "check_in"}), ("parted", "ama", self.who, {"gone": other, "why": "Two people", "gone_too": [], "keep_too": []})):
            self.n += 1
            self.assertEqual(self.h.take("tab", [{"id": f"d1:{self.n}", "at": at(1, 12) // 60, "by": by, "p": p, "kind": kind, "d": d}])["aside"], [])
        self.assertEqual(self.say(at(1, 14)), 0)

    def test_what_staff_finish_on_a_tablet_closes_the_request(self):
        """The tablet may have been without internet; "I'm going" alone does not close it."""
        self.understood()
        self.say(at(1, 14))
        self.keys(["1", "3"], at(1, 14, 1))
        back = self.c.to_call(self.place, "nia")[0]["id"]
        self.assertIn(back, [e["d"]["back"] for e in self.h.give("tab", now=at(1, 15))["entries"] if e["kind"] == "call_back"], "the tablet hears of it")
        self.add("nia", "call_back_answered", {"back": back, "what": "going"}, at(1, 14, 3))
        self.assertEqual(len(self.c.to_call(self.place, "nia")), 1)
        self.add("nia", "call_back_answered", {"back": back, "what": "done", "text": "Sent to the clinic"}, at(1, 14, 9))
        self.assertEqual(self.c.to_call(self.place, "nia"), [])

    def test_i_feel_ill_comes_first(self):
        self.understood()
        self.say(at(1, 14))
        self.assertTrue(self.keys(["1", "3"], at(1, 14, 1)))
        self.assertEqual([x["why"] for x in self.c.to_call(self.place, "ama")], ["ill"])
        said = json.dumps(self.p.c.store.since("m-clinic", 0), default=str)
        self.assertIn("call_back_asked", said)
        self.assertNotIn(self.who, said)

    def test_not_now_is_asked_again_and_two_missed_in_a_row_ask_for_a_person(self):
        self.understood()
        def not_now(h, keys):
            for k, m in enumerate((0, 30, 60)):                            # asked three times, half an hour apart
                self.assertEqual(self.say(at(1, h + m // 60, m % 60)), 1)
                self.assertTrue(self.keys(keys if k == 0 else ["1", "2"], at(1, h + m // 60, m % 60 + 1)))
                self.assertEqual(self.c.page(self.v.rung[-1][1])[0][0], "ch_m_wait" if k < 2 else "ch_m_missed")
        not_now(14, ["1", "2"])
        self.assertEqual(self.c.to_call(self.place, "pia"), [])
        not_now(20, ["1", "1", "2"])                                       # the first medicine is taken, the third is not
        self.assertEqual([x["why"] for x in self.c.to_call(self.place, "pia")], ["missed"])
        self.assertEqual(self.doses(), [False, True, False])

    def test_a_missed_dose_is_never_offered_with_the_next_one(self):
        self.understood()
        self.assertEqual(self.say(at(3, 14)), 1, "the phone was off for two days: only what is due now")
        self.assertEqual(self.c._call(self.v.rung[-1][1])["ctx"]["due"], [self.rx[2]])
        self.assertEqual(set(self.doses()), {False})

    def test_somebody_elses_ears_hear_nothing(self):
        self.write(shared=True)
        self.say(at(1, 9))
        call = self.v.rung[-1][1]
        said = json.dumps(self.c.page(call))
        self.assertFalse(self.c.press(call, "1", now=at(1, 9)))
        said += json.dumps(self.c.page(call))
        self.assertFalse(self.c.press(call, "1970", now=at(1, 9)))
        self.assertTrue(self.c.press(call, "1971", now=at(1, 9)))
        said += json.dumps(self.c.page(call))
        self.assertNotIn("Sample", said)
        self.assertEqual([x["why"] for x in self.c.to_call(self.place, "ama")], ["year"])
        self.write(shared=True, now=at(2, 9))
        self.say(at(2, 9))
        self.assertFalse(self.keys(["1", "1961"], at(2, 9)))
        self.assertEqual(self.c.page(self.v.rung[-1][1])[0][0], "ch_m_line")

    def test_an_answering_machine_and_three_calls_without_an_answer(self):
        self.write()
        self.say(at(1, 9))
        self.assertTrue(self.keys(["", "", ""], at(1, 9)))
        self.assertEqual([self.say(at(1, 11)), self.say(at(1, 13)), self.say(at(1, 15))], [1, 1, 0])
        self.assertEqual([x["why"] for x in self.c.to_call(self.place, "ama")], ["no_answer"])

    def test_nobody_is_called_about_the_plan_at_night(self):
        self.write(now=at(1, 22))
        self.assertEqual([self.say(at(1, 22)), self.say(at(2, 7, 59)), self.say(at(2, 8))], [0, 0, 1])

    def test_a_stopped_medicine_is_never_read_out_and_a_new_plan_is_explained_again(self):
        self.understood()
        self.say(at(1, 14))
        call = self.v.rung[-1][1]
        self.add("ama", "rx_answer", {"rx": self.rx[2], "go": False, "why": "Stopped"}, at(1, 14))
        self.assertTrue(self.c.press(call, "1", now=at(1, 14, 1)))
        self.assertEqual(self.c.page(call), [("ch_bye", {})])
        self.assertEqual(self.say(at(1, 20)), 1)
        self.assertEqual(len(self.c._call(self.v.rung[-1][1])["ctx"]["due"]), 1, "only the first medicine is left in the evening")
        self.write(times=((M8,), (M8,)), now=at(2, 9))
        self.say(at(2, 9))
        self.assertEqual(self.c._call(self.v.rung[-1][1])["state"]["kind"], "plan")
        self.c.stop(self.place, f"person:{self.who}", self.who, now=at(2, 10))
        self.assertEqual(self.say(at(3, 8)), 0)

    def test_the_calls_end_with_the_medicine(self):
        self.rx = [self.add("ama", "rx", {"item": "Sample D", "qty": 2, "warned": [], "reason": None, "how": "1 tablet", "days": 2})]
        self.write(times=((M14,),))
        self.say(at(1, 9)); self.keys(["1", "1"], at(1, 9))
        self.assertEqual([self.say(at(d, 14)) for d in (1, 2, 3, 4)], [1, 1, 0, 0])   # from 9:00 on day 1, two days end at 9:00 on day 3

    def test_what_is_refused(self):
        for more, what in ((dict(yes=False), PermissionError), (dict(by="rex"), PermissionError), (dict(number="+250700000000"), ValueError), (dict(lines=[]), ValueError),
                           (dict(lines=[{"rx": "d1:99", "times": [M8]}]), ValueError), (dict(lines=[{"rx": self.rx[0], "times": [M20, M8]}]), ValueError)):
            with self.assertRaises(what):
                self.write(**more)
        other = self.who
        self.who = "d1-P2"
        self.add("rex", "patient", {"ref": "v-2"})
        r = self.add("ama", "rx", {"item": "Sample E", "qty": 1, "warned": [], "reason": None, "how": "1 tablet"})
        with self.assertRaisesRegex(ValueError, "born"):
            self.write(shared=True, lines=[{"rx": r, "times": [M8]}])
        self.who = other
        real = HealthCloud(self.p, key=b"k" * 32, now=lambda: at(1, 9), countries={"RW": {}}, first_patient=True)
        real.db.execute("update hc_places set practice=0")
        with self.assertRaisesRegex(PermissionError, "Coming to your country soon."):
            PlanCalls(real).write(self.place, "ama", self.who, [{"rx": self.rx[0], "times": [M8]}], "vault:x", "en", False, True, now=at(1, 9))

    def test_nothing_readable_is_left_in_the_tables_or_the_events(self):
        self.understood()
        self.say(at(1, 14)); self.keys(["1", "1"], at(1, 14))
        everything = "\n".join(self.p.c.store.db.iterdump())
        for word in ("Sample", "tablet", "vault:phone-1", "1961-11-02"):
            self.assertNotIn(word, everything)

    def test_the_menu_matches_its_vectors(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "channels_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__":
    unittest.main()
