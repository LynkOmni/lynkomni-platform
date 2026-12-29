#!/usr/bin/env python3
"""Measures a free voice for reading aloud: it reads LynkOmni's own sentences (the words of the LynkRian pages) in each language, LynkOmni's own listener
(Whisper) writes down what it hears, and both are compared. A listener that hears a word wrong counts against the voice, so the figure is a
careful one. Only the maker's own ready voice is used; no person's voice is copied. Testing only.
  python3 tools/assist/voice_try.py ZONOS_GGML_FOLDER WHISPER_MODEL SENTENCES LANG[,LANG...]"""
import array, json, os, subprocess, sys, tempfile, time, urllib.error, urllib.request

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


CODES = {"en": "en_us", "fr": "fr_fr", "pt": "pt_br", "zh-Hans": "cmn", "fil": "tl", "nb": "no"}                # the maker's own codes where they differ
VOICES = {"fr": "gaspard", "hi": "ananya", "de": "liesel", "es": "ximena", "it": "ginevra", "pt": "leonor", "ko": "seoyeon", "zh-Hans": "meilin"}   # the maker's ready voices; the others read with the English one


def main(folder, listener, many, langs):
    at = "http://127.0.0.1:1919"
    server = subprocess.Popen([os.path.join(folder, "build", "zonos3-server"), os.path.join(folder, "gguf", "backbone-ptq.gguf"), "--tts-default-voices-dir", os.path.join(folder, "..", "..", "assets", "default_voices"), "--port", "1919"])

    def get(path, body=None):
        with urllib.request.urlopen(urllib.request.Request(at + path, json.dumps(body).encode() if body else None, {"Content-Type": "application/json"}), timeout=900) as r:
            return r.read()
    for _ in range(120):
        try:
            voices = json.loads(get("/v2/speakers"))
            break
        except OSError:
            time.sleep(2)
            if server.poll() is not None:
                sys.exit("the voice program stopped")
    voices = voices if isinstance(voices, list) else next(v for v in voices.values() if isinstance(v, list))
    print(json.dumps(voices)[:3000], flush=True)

    def voice(lang):
        for want in (VOICES.get(lang), "americanfemale"):
            for v in voices:
                if want and want in json.dumps(v).replace(" ", "").replace("_", "").lower():
                    return v.get("id") or v.get("speaker_embedding_id"), want
        sys.exit("no ready voice found")
    with tempfile.TemporaryDirectory() as box:
        for lang in langs.split(","):
            pairs, took, long, (who, name) = [], 0.0, 0.0, voice(lang)
            for s in sentences(lang, many):
                path, t = os.path.join(box, "b.wav"), time.time()
                try:
                    said = get("/v2/generate", {"text": s, "language": CODES.get(lang, lang), "speaker_embedding_id": who, "stream": False, "format": "wav", "seed": 1})
                except urllib.error.HTTPError as e:
                    print("   not spoken:", s[:80], e.read()[:300], flush=True)
                    pairs.append((s, ""))
                    continue
                took += time.time() - t
                with open(path, "wb") as f:
                    f.write(said)
                x = at_16000(path)
                long += len(x) / S.SPEECH["rate"]
                pairs.append((s, hear(x, lang, {S.reader(lang)[0]: listener}, trial=True).get("text", "")))
                os.remove(path)
            print("   voice:", name, flush=True)
            r = S.score([(S.one_script(a, lang), S.one_script(b, lang)) for a, b in pairs])
            print(f"VOICE {lang}: {r['errors_bp'] / 100:.1f}% of the words not heard as written, {r['clips']} sentences, {took:.0f} s of work for {long:.0f} s of speech", flush=True)
            for a, b in sorted(pairs, key=lambda p: -S.wrong(*p)[0])[:2]:
                print("   written:", a[:200], "\n   heard  :", b[:200], flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4])
    os._exit(0)                                                              # the voice program ends with the machine
