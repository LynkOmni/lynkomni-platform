#!/usr/bin/env python3
"""Measures Whisper on real voices, a few recordings for each language, from FLEURS (Google, CC BY 4.0), which people read aloud. Testing only: the
recordings are read while they stream in and never kept.
  python3 tools/assist/speech_try.py MODEL_FILE CLIPS LANG[,LANG...]"""
import array, io, os, sys, tarfile, time, urllib.request, wave

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_speech as S  # noqa: E402
from services.rian_speech import hear  # noqa: E402

FLEURS = "https://huggingface.co/datasets/google/fleurs/resolve/main/data/"
CODES = {"en": "en_us", "fr": "fr_fr", "es": "es_419", "pt": "pt_br", "de": "de_de", "it": "it_it", "nl": "nl_nl", "ro": "ro_ro", "pl": "pl_pl", "sv": "sv_se", "nb": "nb_no", "hu": "hu_hu", "hr": "hr_hr", "bs": "bs_ba", "sr": "sr_rs", "bg": "bg_bg", "ru": "ru_ru", "uk": "uk_ua",
         "be": "be_by", "el": "el_gr", "tr": "tr_tr", "ar": "ar_eg", "fa": "fa_ir", "ur": "ur_pk", "ps": "ps_af", "sd": "sd_in", "he": "he_il", "hi": "hi_in", "bn": "bn_in", "ta": "ta_in", "th": "th_th", "vi": "vi_vn", "id": "id_id", "ms": "ms_my", "fil": "fil_ph", "ja": "ja_jp", "ko": "ko_kr",
         "zh-Hans": "cmn_hans_cn", "sw": "sw_ke", "am": "am_et", "ha": "ha_ng", "yo": "yo_ng"}


def fetch(url):
    for i in range(6):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "lynkomni-test"}), timeout=120)
        except OSError as e:
            print("   waiting:", type(e).__name__, getattr(e, "code", ""), flush=True)
            time.sleep(30 * (i + 1))
    raise SystemExit("the recordings cannot be reached")


def samples(data):
    with wave.open(io.BytesIO(data)) as f:
        if f.getnchannels() != 1 or f.getframerate() != S.SPEECH["rate"] or f.getsampwidth() != 2:
            return None
        return array.array("h", f.readframes(f.getnframes()))


def main(model, clips, langs):
    for lang in langs.split(","):
        base = FLEURS + CODES[lang]
        with fetch(base + "/test.tsv") as f:
            rows = [r.split("\t") for r in f.read().decode("utf-8").split("\n") if r]
        said = {r[1]: r[2] for r in rows}                                      # file name -> the sentence as it was written
        pairs, t, skipped = [], 0, 0
        with fetch(base + "/audio/test.tar.gz") as f, tarfile.open(fileobj=f, mode="r|gz") as tar:
            for m in tar:
                name = os.path.basename(m.name)
                if not m.isfile() or name not in said:
                    continue
                s = samples(tar.extractfile(m).read())
                if s is None:
                    skipped += 1
                    if skipped > 5:
                        break
                    continue
                at = time.time()
                r = hear(s, lang, model, trial=True)
                t += time.time() - at
                pairs.append((said[name], r.get("text", "")))
                if len(pairs) >= clips:
                    break
        r = S.score(pairs)
        print(f"SPEECH {lang}: {r['errors_bp'] / 100:.1f}% wrong in {r['clips']} recordings, {t / max(1, len(pairs)):.1f} s each" + (f", {skipped} not readable" if skipped else ""), flush=True)
        for a, b in pairs[:2]:
            print("   said :", a[:200], "\n   heard:", b[:200], flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(sys.argv[1], int(sys.argv[2]), sys.argv[3])
