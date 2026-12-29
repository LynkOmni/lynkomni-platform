"""LynkCCTV speaks through a camera of the open standard (improvement 34), on the simulator."""
import io
import struct
import threading
import unittest
import wave

from core import onvif as O
from services import camera_connect as C
from services import camera_voice as V
from tests.camera_sim import Sim

NET = ("127.0.0.0/8",)


def wav(samples, rate=16_000, channels=1, bits=2):
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(bits)
        w.setframerate(rate)
        w.writeframes(struct.pack(f"<{len(samples)}h", *samples) if bits == 2 else bytes(samples))
    return b.getvalue()


class Voice(unittest.TestCase):
    def test_the_telephones_own_numbers(self):
        # ITU-T G.711: silence is FF, the loudest 80, minus the loudest 00; 1000 + 132 = 1132 = 100 0110 1100 in binary: step 3, then 0001: ~(0x31) = CE
        self.assertEqual([V.mu_law(x) for x in (0, 32_767, -32_768, 1000, -1000)], [0xFF, 0x80, 0x00, 0xCE, 0x4E])

    def test_a_recording_becomes_telephone_sound(self):
        self.assertEqual(V.telephone(wav([1000] * 1600)), b"\xce" * 800)                                   # a tenth of a second
        self.assertEqual(V.telephone(wav([900, 1100] * 800)), b"\xce" * 800)                               # two steps become their mean
        self.assertEqual(V.telephone(wav([900, 1100] * 4800, 48_000, 2)), b"\xce" * 800)                   # two channels become one
        for bad in (b"", b"RIFF", wav([], 16_000), wav([1] * 100, bits=1), wav([0] * 16_000 * 61)):
            with self.assertRaises(V.BadSound):
                V.telephone(bad)

    def test_the_cameras_speaker_says_it(self):
        sim = Sim(speaker=True)
        self.addCleanup(sim.close)
        url = C.Camera(sim.address, "admin", "right one", NET).about()["wall"]["stream"]
        sound = V.telephone(wav([1000] * 1600 + [-1000] * 1520))                                            # 100 ms and 95 ms: ten steps of 20 ms, the last one filled up
        r = V.speak(sim.address, "admin", "right one", url, sound, NET)
        self.assertEqual(r, {"ok": True, "ms": 195})
        self.assertEqual(len(sim.heard), 10)
        self.assertEqual(b"".join(p[12:] for p in sim.heard), b"\xce" * 800 + b"\x4e" * 760 + b"\xff" * 40)
        self.assertEqual([struct.unpack(">H", p[2:4])[0] for p in sim.heard], list(range(10)))
        self.assertEqual([struct.unpack(">I", p[4:8])[0] for p in sim.heard][:3], [0, 160, 320])

    def test_it_stops_at_once_and_never_talks_too_long(self):
        sim = Sim(speaker=True)
        self.addCleanup(sim.close)
        url = C.Camera(sim.address, "admin", "right one", NET).about()["wall"]["stream"]
        stop, n = threading.Event(), [0]

        def sleep(_):
            n[0] += 1
            if n[0] == 5:
                stop.set()
        r = V.speak(sim.address, "admin", "right one", url, b"\xce" * 80_000, NET, stop, clock=lambda: 0, sleep=sleep)
        self.assertEqual(r, {"ok": True, "ms": 100})                                                       # five steps, then a person pressed stop
        r = V.speak(sim.address, "admin", "right one", url, b"\xce" * 8_000 * 70, NET, clock=lambda: 0, sleep=lambda _: None)
        self.assertEqual(r["ms"], 60_000)                                                                  # a minute at most

    def test_a_camera_without_a_speaker_says_so(self):
        sim = Sim()
        self.addCleanup(sim.close)
        url = C.Camera(sim.address, "admin", "right one", NET).about()["wall"]["stream"]
        self.assertEqual(V.speak(sim.address, "admin", "right one", url, b"\xce" * 160, NET), {"ok": False, "why": "no_standard"})
        self.assertEqual(V.speak(sim.address, "admin", "wrong", url, b"\xce" * 160, NET), {"ok": False, "why": "wrong_password"})
        self.assertIsNone(O.speaker("v=0\r\nm=audio 0 RTP/AVP 97\r\na=rtpmap:97 MPEG4-GENERIC/16000\r\na=sendonly\r\n", "rtsp://10.0.0.4/a"))
        self.assertIsNone(O.speaker("v=0\r\nm=audio 0 RTP/AVP 0\r\na=recvonly\r\n", "rtsp://10.0.0.4/a"))           # its microphone, not its speaker
        t = O.speaker("m=audio 0 RTP/AVP 0\r\na=sendonly\r\na=control:rtsp://203.0.113.9/x\r\n", "rtsp://10.0.0.4/a")
        self.assertTrue(t["control"].startswith("rtsp://10.0.0.4"))                                         # never led off the site


if __name__ == "__main__":
    unittest.main()
