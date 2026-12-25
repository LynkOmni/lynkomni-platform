"""Speaking through a camera (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvement 34): the owner's own recorded words, or a person's
voice from the desk, go to the camera's speaker the way the open ONVIF standard says (RTSP back channel, G.711 at 8,000 a second). LynkCCTV has no
made-up voice: the warning is what the owner said and listened to. Runs on the site's recorder only."""
import io
import struct
import threading
import time
import wave

from core import onvif as O
from core.cctv import REG as CCTV
from services.camera_connect import Camera, Stream

MOST_S = CCTV["tools"]["stops_s"]["talk"]
STEP = 160                                               # 20 milliseconds


class BadSound(Exception):
    pass


def mu_law(v):
    """One step of sound (-32768 to 32767) in the telephone's one byte (ITU-T G.711)."""
    sign = 0x80 if v < 0 else 0
    v = min(abs(v), 32_635) + 132
    e = v.bit_length() - 8
    return ~(sign | e << 4 | v >> e + 3 & 15) & 0xFF


def telephone(wav):
    """A recording (WAV, 16 bits, one or two channels) as telephone sound. Anything else, or longer than a person may talk, is refused."""
    try:
        with wave.open(io.BytesIO(wav), "rb") as w:
            ch, bits, rate, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
            if bits != 2 or ch not in (1, 2) or not 8_000 <= rate <= 96_000:
                raise BadSound("not a recording LynkCCTV made")
            if n > MOST_S * rate:
                raise BadSound("too long")
            d = w.readframes(n)
    except (wave.Error, EOFError, struct.error):
        raise BadSound("not a recording") from None
    s = struct.unpack(f"<{len(d) // 2}h", d[:len(d) // 2 * 2])
    if ch == 2:
        s = [(a + b) // 2 for a, b in zip(s[::2], s[1::2])]
    out = bytearray()
    for i in range(len(s) * 8_000 // rate):              # each step is the mean of what it stands for, so high tones do not turn into noise
        a = i * rate // 8_000
        part = s[a:max(a + 1, (i + 1) * rate // 8_000)]
        out.append(mu_law(sum(part) // len(part)))
    if not out:
        raise BadSound("nothing in it")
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
