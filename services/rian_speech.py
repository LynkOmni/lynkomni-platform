"""Runs Whisper (MIT) through whisper.cpp (MIT) on this computer: a business's own, or LynkOmni's server (catalog/rian-speech.v1.json). The sound
comes in as 16-bit samples at 16,000 a second, one channel; it is written to a private folder only while it is read, and deleted then.
A model with a word list of its own is a folder instead of a file and runs through CTranslate2 (faster-whisper, both MIT), which writes nothing."""
import array, os, shutil, subprocess, sys, tempfile, wave

from core.rian_speech import SPEECH, look_at, louder, reader, written

PROGRAM = "whisper-cli"


_LOADED = {}


def _own_list(samples, code, folder, lang):
    try:
        import numpy
        from faster_whisper import WhisperModel
    except ImportError:
        return {"ok": False, "why": "no_reader"}
    try:
        if folder not in _LOADED:
            _LOADED.clear()                                                   # one of these at a time: each takes about 1 GB of memory
            _LOADED[folder] = WhisperModel(folder, device="cpu", compute_type="int8", local_files_only=True)
        parts, _ = _LOADED[folder].transcribe(numpy.asarray(samples, dtype=numpy.float32) / 32768, language=code, without_timestamps=True, condition_on_previous_text=False,
                                               no_speech_threshold=None)       # silence is decided before (core/rian_speech.py louder), and a longer word list upsets this guess
        text = " ".join(" ".join(p.text for p in parts).split())
    except (OSError, RuntimeError, ValueError):
        return {"ok": False, "why": "machine"}
    if not text:
        return {"ok": False, "why": "nothing"}
    text = written(text, lang)
    return {"ok": True, "text": text, "look": look_at(text)}


def hear(samples, lang, models, program=PROGRAM, trial=False):
    """models: {model id: its file}. {"ok", "text", "look"} or {"ok": False, "why"}: "language" (not opened yet), "too_long", "no_reader", "nothing" or "machine". trial: only the
    measuring workflow, which hears languages that are not open."""
    who = reader(lang)
    if who is None or not trial and lang not in SPEECH["open"]:
        return {"ok": False, "why": "language"}
    if len(samples) > SPEECH["seconds_max"] * SPEECH["rate"]:
        return {"ok": False, "why": "too_long"}
    model = models.get(who[0], "")
    if os.path.isdir(model):
        sound = louder(samples)
        return {"ok": False, "why": "nothing"} if sound is None else _own_list(sound, who[1], model, lang)
    exe = shutil.which(program)
    if not exe or not os.path.isfile(model):
        return {"ok": False, "why": "no_reader"}
    samples = louder(samples)
    if samples is None:                                                       # silence: a model makes words up from it
        return {"ok": False, "why": "nothing"}
    with tempfile.TemporaryDirectory(prefix="lynk-hear-") as box:
        path = os.path.join(box, "a.wav")
        data = array.array("h", samples)
        if sys.byteorder == "big":
            data.byteswap()
        with wave.open(path, "wb") as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(SPEECH["rate"]); f.writeframes(data.tobytes())
        try:
            done = subprocess.run([exe, "-m", model, "-l", who[1], "-f", path, "-nt", "-np", "-t", str(max(1, os.cpu_count() or 1))], capture_output=True, timeout=600)
        except (OSError, subprocess.TimeoutExpired):
            return {"ok": False, "why": "machine"}
    text = " ".join(done.stdout.decode("utf-8", "replace").split())
    if done.returncode or not text:
        return {"ok": False, "why": "machine" if done.returncode else "nothing"}
    text = written(text, lang)
    return {"ok": True, "text": text, "look": look_at(text)}
