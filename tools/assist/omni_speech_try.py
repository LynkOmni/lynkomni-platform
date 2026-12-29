#!/usr/bin/env python3
"""Measures Omnilingual ASR (Meta, Apache 2.0) on the same real recordings and with the same counting as speech_try.py, for African languages the first
reader hears badly. Testing only: the recordings are read while they stream in and never kept.
  python3 tools/assist/omni_speech_try.py MODEL_CARD LANG:CLIPS[,LANG:CLIPS...]"""
import os, sys, time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from core import rian_speech as S  # noqa: E402
from tools.assist.speech_try import recordings  # noqa: E402


def main(card, asked):
    import torch
    from omnilingual_asr.models.inference.pipeline import ASRInferencePipeline
    reader = ASRInferencePipeline(model_card=card, device="cpu", dtype=torch.bfloat16 if "3B" in card else torch.float32)
    for lang, clips in (x.split(":") for x in asked.split(",")):
        got, skipped = recordings(lang, int(clips))
        at, pairs = time.time(), []
        for said, sound in got:
            x = torch.tensor(sound, dtype=torch.float32) / 32768
            pairs.append((said, reader.transcribe([{"waveform": x, "sample_rate": S.SPEECH["rate"]}], batch_size=1)[0] if len(x) < 39 * S.SPEECH["rate"] else ""))
        t, r = time.time() - at, S.score([(S.one_script(a, lang), S.one_script(b, lang)) for a, b in pairs])
        print(f"SPEECH {card} {lang}: {r['errors_bp'] / 100:.1f}% wrong in {r['clips']} recordings, {t / max(1, len(pairs)):.1f} s each, {skipped} not readable", flush=True)
        for a, b in pairs[:3]:
            print("   said :", a[:200], "\n   heard:", b[:200], flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
