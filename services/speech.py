"""From sound to sentences (MED-26; rules and what each language reached in catalog/speech.v1.json).

LynkOmni's own engine on LynkOmni's own computer: Whisper small and Whisper base (MIT licence, commercial use allowed), run by sherpa-onnx
(Apache 2.0). Nothing goes to another company. Two listeners write down the same sound: where they do not agree a person is asked, because
one listener alone does not say when it is wrong. The sound is only ever in memory: it is never written to a disk, a table or a log.

The model files are installed by tools/speech/install_engine.py into LYNK_SPEECH_DIR, never by a page or a service while it runs."""
import abc
import functools
import json
import os
import re
import unicodedata
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "speech.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
RATE = 16_000


def plain(s):
    """The words of a sentence, without capitals and marks, to compare two of them."""
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", s).lower())


def language_state(lang):
    """'practice' (passed with computer voices: invented people only), 'open' (passed with real people) or 'closed'."""
    return REG["languages"].get(lang, {}).get("state", "closed")


def may_listen(lang, practice):
    return language_state(lang) == "open" or (practice and language_state(lang) == "practice")


class Speech(abc.ABC):
    @abc.abstractmethod
    def sentences(self, sound, lang):
        """sound: 16-bit mono samples at 16 000 a second, as bytes. Returns [{"text": ..., "other": ... only where the two differ}]."""


class SandboxSpeech(Speech):
    """SANDBOX: hears nothing and says so. Tests give it the sentences to answer with."""
    def __init__(self, answers=()):
        self.answers = list(answers)

    def sentences(self, sound, lang):
        return [dict(x) for x in self.answers]


def pieces(sound):
    """Cuts at pauses, so each piece is about one sentence and never longer than the engine listens at once. Silence is left out: an engine
    that is given silence makes words up."""
    import numpy as np
    y = np.frombuffer(sound, dtype="<i2").astype(np.float32) / 32768
    n = RATE // 50                                                      # 20 thousandths of a second
    loud = np.sqrt((y[: len(y) // n * n].reshape(-1, n) ** 2).mean(axis=1)) if len(y) >= n else np.zeros(0)
    if not len(loud) or loud.max() < REG["sound"]["quiet"]:
        return []
    floor = max(REG["sound"]["quiet"], float(np.percentile(loud, 10)) * 2.5, float(loud.max()) * 0.04)
    on, out, start, last = loud > floor, [], None, 0
    pause, most, edge = REG["sound"]["pause_ms"] // 20, REG["sound"]["piece_s"] * 50, 12
    for i, v in enumerate(on):
        if v:
            start, last = (i if start is None else start), i
        if start is not None and (i - last >= pause or i - start >= most or i == len(on) - 1):
            if last - start >= 8:                                       # shorter than 0.16 s is a click, not a word
                out.append(y[max(0, start - edge) * n: (last + edge) * n])
            start = None
    return out


class OwnSpeech(Speech):
    def __init__(self, folder=None):
        self.folder = folder or os.environ.get("LYNK_SPEECH_DIR", "")
        if not os.path.exists(os.path.join(self.folder, "engine.json")):
            raise FileNotFoundError("the speech engine is not installed (tools/speech/install_engine.py)")
        self._made = functools.lru_cache(maxsize=2)(self._make)

    def _make(self, size, lang):
        import sherpa_onnx
        f = os.path.join(self.folder, f"{size}-")
        return sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f + "encoder.int8.onnx", decoder=f + "decoder.int8.onnx", tokens=f + "tokens.txt", language=lang, num_threads=2)

    def _hear(self, size, lang, y):
        r = self._made(size, lang)
        x = r.create_stream()
        x.set_option("max_tokens_per_second", "30")                     # the usual limit cuts the end off fast speech without a word about it
        x.set_option("max_context_tokens", "448")
        x.accept_waveform(RATE, y)
        r.decode_stream(x)
        return x.result.text.strip()

    def sentences(self, sound, lang):
        out = []
        for y in pieces(sound):
            a, b = (self._hear(size, lang, y) for size in REG["listeners"])
            if a or b:
                out.append({"text": a or b, **({} if plain(a) == plain(b) else {"other": b if a else ""})})
        return out


def from_wave(f):
    """The samples of a plain sound file: 16-bit, one channel, 16 000 a second. Anything else is refused."""
    with wave.open(f) as w:
        if (w.getsampwidth(), w.getnchannels(), w.getframerate()) != (2, 1, RATE):
            raise ValueError("sound")
        return w.readframes(w.getnframes())
