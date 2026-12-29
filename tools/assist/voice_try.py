#!/usr/bin/env python3
"""Measures a free voice for reading aloud: it reads LynkOmni's own sentences (the words of the LynkRian pages) in each language, LynkOmni's own listener
(Whisper) writes down what it hears, and both are compared. A listener that hears a word wrong counts against the voice, so the figure is a
careful one. Only the maker's own ready voice is used; no person's voice is copied. Testing only.
  python3 tools/assist/voice_try.py ZONOS_GGML_FOLDER WHISPER_MODEL SENTENCES LANG[,LANG...]"""
import array, json, os, subprocess, sys, tempfile, time, wave

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_speech as S  # noqa: E402
from services.rian_speech import hear  # noqa: E402


def sentences(lang, many):
    path = os.path.join(ROOT, "web", "rian", "strings.en.json") if lang == "en" else os.path.join(ROOT, "web", "rian", "i18n", lang + ".json")
    with open(path, encoding="utf-8") as f:
        words = json.load(f)
    words = words.get("texts", words)
    good = [v for k, v in sorted(words.items()) if isinstance(v, str) and (20 if lang in ("ja", "zh-Hans", "ko") else 40) <= len(v) <= 220 and "{" not in v and "LynkRian" not in v and "|" not in v and (v[-1] in ".。।؟?" or lang == "th")]
    return good[::max(1, len(good) // many)][:many]


def at_16000(path):
    """The sound of a WAV file as samples at the listener's speed, one channel."""
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(S.SPEECH["rate"]), "-f", "s16le", "-"], capture_output=True, check=True).stdout
    x = array.array("h", out[:len(out) // 2 * 2])
    if sys.byteorder == "big":
        x.byteswap()
    return x


def main(folder, listener, many, langs):
    cli, model, voice = os.path.join(folder, "build", "zonos3-cli"), os.path.join(folder, "gguf", "backbone-ptq.gguf"), os.path.join(folder, "voice-emb.npy")
    ready = os.path.join(folder, "..", "..", "assets", "default_voices", "AmericanFemale.mp3")
    with tempfile.TemporaryDirectory() as box:
        first = subprocess.run([cli, model, "--tts", "Good morning. How can I help you today?", os.path.join(box, "a.wav"), "--clone", ready, "--save-speaker-embedding", voice, "--seed", "1"], capture_output=True, timeout=900)
        print(first.stderr.decode("utf-8", "replace")[-1500:], flush=True)
        if first.returncode:
            sys.exit("the voice could not be made ready")
        for lang in langs.split(","):
            pairs, took, long = [], 0.0, 0.0
            for s in sentences(lang, many):
                path, t = os.path.join(box, "b.wav"), time.time()
                r = subprocess.run([cli, model, "--tts", s, path, "--speaker-embedding", voice, "--seed", "1"], capture_output=True, timeout=900)
                took += time.time() - t
                if r.returncode:
                    print("   not spoken:", s[:80], r.stderr.decode("utf-8", "replace")[-300:], flush=True)
                    pairs.append((s, ""))
                    continue
                x = at_16000(path)
                long += len(x) / S.SPEECH["rate"]
                pairs.append((s, hear(x, lang, {S.reader(lang)[0]: listener}, trial=True).get("text", "")))
                os.remove(path)
            r = S.score([(S.one_script(a, lang), S.one_script(b, lang)) for a, b in pairs])
            print(f"VOICE {lang}: {r['errors_bp'] / 100:.1f}% of the words not heard as written, {r['clips']} sentences, {took:.0f} s of work for {long:.0f} s of speech", flush=True)
            for a, b in sorted(pairs, key=lambda p: -S.wrong(*p)[0])[:2]:
                print("   written:", a[:200], "\n   heard  :", b[:200], flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4])
