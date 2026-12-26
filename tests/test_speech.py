"""Listening to a visit (MED-26): services/speech.py, HealthCloud.listen and catalog/speech.v1.json. The engine itself is measured by
tools/speech/check_visits.py, which needs the model files; here only what holds without them. TST-001: figures worked by hand."""
import io
import json
import math
import os
import struct
import unittest
import wave

from services import speech
from services.health import HealthCloud
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = 1_798_200_000


def tone(seconds, loud=0.3):
    return b"".join(struct.pack("<h", int(32767 * loud * math.sin(i / 8))) for i in range(int(speech.RATE * seconds)))


class Register(unittest.TestCase):
    def test_a_language_is_only_as_open_as_its_measured_result(self):
        g, m = speech.REG["gate"], {x["lang"]: x for x in speech.REG["measured"]["languages"]}
        for lang, x in speech.REG["languages"].items():
            r = m[lang]
            passed = r["words_wrong"] * 10_000 <= g["words_wrong_most_bp"] * r["words"] and r["danger_unseen"] <= g["danger_unseen_most"]
            self.assertEqual(x["state"], "practice" if passed else "closed", lang)
        self.assertNotIn("open", {x["state"] for x in speech.REG["languages"].values()}, "nobody real has been listened to yet")
        self.assertEqual(sum(x["visits"] for x in m.values()), 100)
        with open(os.path.join(ROOT, "tools", "speech", "visits.v1.json"), encoding="utf-8") as f:
            for lang, w in json.load(f)["languages"].items():
                self.assertEqual(speech.REG["languages"][lang]["watch"], w["n"] + w["s"] + w["no"])

    def test_a_practice_language_never_hears_a_real_person(self):
        self.assertTrue(speech.may_listen("en", True))
        self.assertFalse(speech.may_listen("en", False))
        self.assertFalse(speech.may_listen("rw", True), "a language nobody tested is closed")


class Sound(unittest.TestCase):
    def setUp(self):
        try:
            import numpy  # noqa: F401
        except ImportError:
            self.skipTest("numpy is not installed")

    def test_silence_gives_nothing_and_a_pause_cuts(self):
        quiet = b"\0\0" * speech.RATE
        self.assertEqual(speech.pieces(quiet * 3), [])
        self.assertEqual(speech.pieces(b""), [])
        got = speech.pieces(quiet + tone(1) + quiet + tone(2) + quiet)
        self.assertEqual([round(len(x) / speech.RATE) for x in got], [1, 2])                 # with a quarter of a second on each side
        self.assertEqual(len(speech.pieces(quiet + tone(1) + b"\0\0" * (speech.RATE // 4) + tone(1) + quiet)), 1)   # a breath is no pause

    def test_only_plain_sound_is_read(self):
        def f(rate):
            b = io.BytesIO()
            with wave.open(b, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(tone(0.1))
            b.seek(0)
            return b
        self.assertEqual(speech.from_wave(f(speech.RATE)), tone(0.1))
        with self.assertRaises(ValueError):
            speech.from_wave(f(8000))


class Listening(unittest.TestCase):
    SAID = [{"text": "I have no fever."}, {"text": "The pain is in my left knee.", "other": "The pain is in my knee."}]

    def setUp(self):
        self.p = Platform()
        self.h = HealthCloud(self.p, key=b"k" * 32, now=lambda: T, ears=speech.SandboxSpeech(self.SAID))
        self.place = self.h.open_place("m", "RW")
        for who, role in (("own", "owner"), ("ama", "doctor"), ("rex", "reception")):
            self.h.add_staff(self.place, who, role, "own", now=0)
        self.h.add_device(self.place, "tab", "staff", "own", now=0)
        self.h.add_device(self.place, "wall", "kiosk", "own", now=0)

    def test_the_words_go_to_the_clinicians_device_and_stay_nowhere(self):
        self.assertEqual(self.h.listen("tab", "ama", "en", True, tone(90)), self.SAID)
        self.assertEqual(self.h.listen("tab", "ama", "en", True, tone(31)), self.SAID)
        self.assertEqual(self.h.heard_minutes(self.place, "2026-12"), 3)                      # 90 + 31 = 121 s, begun minutes
        self.assertEqual(self.h.heard_minutes(self.place, "2027-01"), 0)
        everything = "\n".join(self.p.c.store.db.iterdump())
        for word in ("fever", "knee", "pain"):
            self.assertNotIn(word, everything)

    def test_who_and_when(self):
        ok = ("tab", "ama", "en", True, tone(1))
        for i, bad, why in ((0, "wall", "role"), (1, "rex", "role"), (2, "rw", "language"), (3, False, "needs_a_yes"), (3, "yes", "needs_a_yes")):
            with self.assertRaisesRegex(PermissionError, why):
                self.h.listen(*(bad if j == i else x for j, x in enumerate(ok)))
        for bad in (b"", b"abc", tone(121)):
            with self.assertRaisesRegex(ValueError, "sound"):
                self.h.listen("tab", "ama", "en", True, bad)

    def test_a_real_place_waits_for_its_country_and_for_real_voices(self):
        law = {"RW": {}}
        h = HealthCloud(self.p, key=b"k" * 32, now=lambda: T, countries=law, first_patient=True, ears=speech.SandboxSpeech(self.SAID))
        h.db.execute("update hc_places set practice=0")
        with self.assertRaisesRegex(PermissionError, "Coming to your country soon."):
            h.listen("tab", "ama", "en", True, tone(1))
        law["RW"]["listening"] = True
        with self.assertRaisesRegex(PermissionError, "language"):
            h.listen("tab", "ama", "en", True, tone(1))


if __name__ == "__main__":
    unittest.main()
