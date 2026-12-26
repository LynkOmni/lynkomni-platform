#!/usr/bin/env python3
"""Measures Whisper on real voices, a few recordings for each language, from FLEURS (Google, CC BY 4.0), which people read aloud. Testing only: the
recordings are read while they stream in and never kept.
  python3 tools/assist/speech_try.py MODEL_FILE CLIPS LANG[,LANG...]     (languages of one model at a time)"""
import array, os, struct, sys, tarfile, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_speech as S  # noqa: E402
from services.rian_speech import hear  # noqa: E402

FLEURS = "https://huggingface.co/datasets/google/fleurs/resolve/main/data/"
CODES = {"en": "en_us", "fr": "fr_fr", "es": "es_419", "pt": "pt_br", "de": "de_de", "it": "it_it", "nl": "nl_nl", "ro": "ro_ro", "pl": "pl_pl", "sv": "sv_se", "nb": "nb_no", "hu": "hu_hu", "hr": "hr_hr", "bs": "bs_ba", "sr": "sr_rs", "bg": "bg_bg", "ru": "ru_ru", "uk": "uk_ua",
         "be": "be_by", "el": "el_gr", "tr": "tr_tr", "ar": "ar_eg", "fa": "fa_ir", "ur": "ur_pk", "ps": "ps_af", "sd": "sd_in", "he": "he_il", "hi": "hi_in", "bn": "bn_in", "ta": "ta_in", "th": "th_th", "vi": "vi_vn", "id": "id_id", "ms": "ms_my", "fil": "fil_ph", "ja": "ja_jp", "ko": "ko_kr",
         "zh-Hans": "cmn_hans_cn", "sw": "sw_ke", "am": "am_et", "ha": "ha_ng", "yo": "yo_ng", "zu": "zu_za"}


def fetch(url):
    for i in range(6):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "lynkomni-test"}), timeout=120)
        except OSError as e:
            print("   waiting:", type(e).__name__, getattr(e, "code", ""), flush=True)
            time.sleep(30 * (i + 1))
    raise SystemExit("the recordings cannot be reached")


def samples(data):
    """The sound of a WAV file as 16-bit whole samples, or None: these recordings hold 32-bit fractions, which Python's own reader refuses."""
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        return None
    at, kind = 12, None
    while at + 8 <= len(data):
        name, size = data[at:at + 4], struct.unpack_from("<I", data, at + 4)[0]
        if name == b"fmt ":
            code, channels, rate, _, _, bits = struct.unpack_from("<HHIIHH", data, at + 8)
            kind = (code, bits) if channels == 1 and rate == S.SPEECH["rate"] else None
        elif name == b"data":
            body = data[at + 8:at + 8 + size]
            form = {(1, 16): "h", (3, 32): "f", (3, 64): "d"}.get(kind)
            if form is None:
                return None
            x = array.array(form, body[:len(body) // array.array(form).itemsize * array.array(form).itemsize])
            if sys.byteorder == "big":
                x.byteswap()
            return x if form == "h" else array.array("h", (max(-32768, min(32767, round(v * 32767))) for v in x))
        at += 8 + size + size % 2
    return None


def recordings(lang, clips):
    """[(what was written, the sound)] and how many could not be read: all fetched before the first is heard, because a line left waiting closes."""
    for i in range(4):
        got, skipped = [], 0
        try:
            with fetch(FLEURS + CODES[lang] + "/test.tsv") as f:
                rows = [r.split("\t") for r in f.read().decode("utf-8").split("\n") if r]
            said = {r[1]: r[2] for r in rows}                                  # file name -> the sentence as it was written
            with fetch(FLEURS + CODES[lang] + "/audio/test.tar.gz") as f, tarfile.open(fileobj=f, mode="r|gz") as tar:
                for m in tar:
                    name = os.path.basename(m.name)
                    if not m.isfile() or name not in said:
                        continue
                    s = samples(tar.extractfile(m).read())
                    if s is None:
                        skipped += 1
                    else:
                        got.append((said[name], s))
                    if len(got) >= clips or skipped > 5:
                        break
            return got, skipped
        except (OSError, EOFError, tarfile.TarError) as e:
            print("   again:", lang, type(e).__name__, flush=True)
            time.sleep(20 * (i + 1))
    return [], 0


def why(model, code, said, sound):
    """For a model with its own word list that hears nothing: what it writes for one recording, mark by mark, in a few ways of asking."""
    import numpy
    from faster_whisper import WhisperModel
    from faster_whisper.audio import pad_or_trim
    m = WhisperModel(model, device="cpu", compute_type="int8", local_files_only=True)
    words = m.hf_tokenizer
    marks = ["<|startoftranscript|>", f"<|{code}|>", "<|en|>", "<|transcribe|>", "<|notimestamps|>", "<|nospeech|>", "<|nocaptions|>", "<|endoftext|>", "<|0.00|>"]
    print("   said:", said[:120], "\n   marks:", {x: words.token_to_id(x) for x in marks}, "words", words.get_vocab_size(), flush=True)
    seen = m.encode(pad_or_trim(m.feature_extractor(numpy.asarray(sound, dtype=numpy.float32) / 32768)))
    for ask in ([marks[0], marks[1], marks[3], marks[4]], [marks[0], marks[2], marks[3], marks[4]], [marks[0], marks[1], marks[3]], [marks[0], marks[4]], [marks[0]]):
        ids = [words.token_to_id(x) for x in ask]
        if None in ids:
            print("   ", ask, "a mark is missing", flush=True)
            continue
        r = m.model.generate(seen, [ids], beam_size=5, max_length=120, suppress_blank=False, suppress_tokens=[], return_no_speech_prob=True)[0]
        print("   ", ask, "no speech", round(r.no_speech_prob, 3), r.sequences_ids[0][:12], repr(words.decode(r.sequences_ids[0])[:160]), flush=True)


def main(model, clips, langs):
    for lang in langs.split(","):
        got, skipped = recordings(lang, clips)
        at = time.time()
        pairs = [(said, hear(s, lang, {S.reader(lang)[0]: model}, trial=True).get("text", "")) for said, s in got]
        t, r = time.time() - at, S.score([(S.one_script(x, lang), S.one_script(y, lang)) for x, y in pairs])
        print(f"SPEECH {lang}: {r['errors_bp'] / 100:.1f}% wrong in {r['clips']} recordings, {t / max(1, len(pairs)):.1f} s each" + (f", {skipped} not readable" if skipped else ""), flush=True)
        nothing = sum(not b for _, b in pairs)
        if nothing:
            print("   nothing heard in", nothing, flush=True)
        if got and nothing == len(pairs) and os.path.isdir(model):
            why(model, S.reader(lang)[1], *got[0])
        for a, b in pairs[:2]:
            print("   said :", a[:200], "\n   heard:", b[:200], flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(sys.argv[1], int(sys.argv[2]), sys.argv[3])
