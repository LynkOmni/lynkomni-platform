"""The speaker of a camera (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvement 34): a calm warning tone, or a person who speaks live
from the desk, goes to the camera the way the open ONVIF standard says (RTSP back channel, G.711 at 8,000 a second). Nothing in LynkOmni
records a person's voice (owner, 29 December 2026): what is spoken live is passed on and kept nowhere. Runs on the site's recorder only."""
import math
import struct
import threading
import time

from core import onvif as O
from core.cctv import REG as CCTV
from services.camera_connect import Camera, Stream

MOST_S = CCTV["tools"]["stops_s"]["talk"]
STEP = 160                                               # 20 milliseconds


def mu_law(v):
    """One step of sound (-32768 to 32767) in the telephone's one byte (ITU-T G.711)."""
    sign = 0x80 if v < 0 else 0
    v = min(abs(v), 32_635) + 132
    e = v.bit_length() - 8
    return ~(sign | e << 4 | v >> e + 3 & 15) & 0xFF


def warning():
    """The calm warning: three short tones of 880 a second, each a quarter of a second with a soft beginning and end, as telephone sound."""
    out = bytearray()
    for n in range(3):
        for i in range(2_000):
            soft = min(i, 1_999 - i, 160) / 160
            out.append(mu_law(round(12_000 * soft * math.sin(2 * math.pi * 880 * i / 8_000))))
        if n < 2:
            out += b"\xff" * 1_200                      # 150 milliseconds of silence
    return bytes(out)


class _Speaker(Stream):
    ALSO = {"Require": "www.onvif.org/ver20/backchannel"}

    @staticmethod
    def _pick(sdp, url):
        t = O.speaker(sdp, url)
        if not t:
            raise O.Trouble("no_standard")               # this camera has no speaker, or only its maker's own way to it
        return t


def speak(address, user, password, url, sound, nets=(), stop=None, now=time.time, clock=time.monotonic, sleep=time.sleep):
    """Sends telephone sound to the camera's speaker, as fast as it is spoken. stop: an Event that ends it at once. {"ok": True, "ms": how
    much was said} or {"ok": False, "why"}."""
    stop = stop or threading.Event()
    sound = sound[:MOST_S * 8_000]
    sent = 0
    try:
        with _Speaker(Camera(address, user, password, nets, now), url, MOST_S + 10) as s:
            begun = clock()
            for i in range(0, len(sound), STEP):
                if stop.is_set():
                    break
                p = struct.pack(">BBHII", 0x80, s.track["type"] | (128 if not i else 0), i // STEP & 0xFFFF, i, 0x4C594E4B) + sound[i:i + STEP].ljust(STEP, b"\xff")
                s.s.sendall(b"$\x00" + struct.pack(">H", len(p)) + p)
                sent = min(len(sound), i + STEP)
                wait = begun + (i + STEP) / 8_000 - clock()
                if wait > 0:
                    sleep(wait)
            try:
                s._send("TEARDOWN", url, {"Session": s.talk})
            except OSError:
                pass
    except O.Trouble as e:
        return {"ok": False, "why": e.why}
    except OSError:
        return {"ok": False, "why": "no_answer", "ms": sent // 8}
    return {"ok": True, "ms": sent // 8}
