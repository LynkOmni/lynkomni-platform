#!/usr/bin/env python3
"""Listens to 100 invented visits in five languages with the real engine and measures what it gets wrong (MED-26).

    pip install sherpa-onnx numpy piper-tts
    python3 tools/speech/check_visits.py /path/to/engine /path/to/voices out.json [visits a language] [en,fr,...]

The people here are computer voices (Piper; one voice a language, CC0 or CC BY 4.0, used for this test only), half of them with noise
10 dB under the voice. That is easier and also stranger than a real clinic: passing opens a language for practice only, never for real people.
/path/to/voices holds one <language>.onnx and <language>.onnx.json for each. A mistake is dangerous when a number, a no or a side changed;
it is unseen when both listeners made the same one, so nobody would be asked."""
import json
import os
import random
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)


def distance(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1):
            q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1]


def pair(said, heard):
    """Which heard sentence belongs to which said one, in order; None where one is missing or made up."""
    n, m, big = len(said), len(heard), 10**6
    best = [[(0, None)] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        for j in range(m + 1):
            if i or j:
                best[i][j] = min([(best[i - 1][j][0] + len(said[i - 1]), 1) if i else (big, 0), (best[i][j - 1][0] + len(heard[j - 1]), 2) if j else (big, 0),
                                  (best[i - 1][j - 1][0] + distance(said[i - 1], heard[j - 1]), 3) if i and j else (big, 0)])
    out, i, j = [], n, m
    while i or j:
        w = best[i][j][1]
        out.append((i - 1 if w != 2 else None, j - 1 if w != 1 else None))
        i, j = i - (w != 2), j - (w != 1)
    return out[::-1]


def main(engine, voices, out, visits=20, only=None):
    import numpy as np
    from piper import PiperVoice
    from services import speech
    with open(os.path.join(ROOT, "tools", "speech", "visits.v1.json"), encoding="utf-8") as f:
        D = json.load(f)
    E, rnd, noise, rows = speech.OwnSpeech(engine), random.Random(26), np.random.default_rng(26), []
    plan = {}                                                             # who says what is drawn first, so one language alone hears the same visits
    for lang, L in D["languages"].items():
        plan[lang] = [[(L[x["id"]].replace("{n}", L["n"][rnd.randrange(8)]).replace("{s}", rnd.choice(L["s"])), rnd.uniform(0.8, 1.6)) for x in rnd.sample(D["lines"], 5)] for _ in range(visits)]
    for lang, L in D["languages"].items():
        if only and lang not in only:
            continue
        voice, numbers = PiperVoice.load(os.path.join(voices, f"{lang}.onnx")), {str(i + 2): w for i, w in enumerate(L["n"])}
        danger = set(L["n"] + L["s"] + L["no"])

        def words(s):
            return [numbers.get(w, w) for w in speech.plain(s)]
        t = dict(lang=lang, visits=visits, sentences=0, words=0, words_wrong=0, words_wrong_second=0, sentences_wrong=0, asked=0, danger=0, danger_unseen=0, made_up=0, sound_s=0.0, engine_s=0.0, unseen=[])
        for v in range(visits):
            said, parts = [], [np.zeros(8000, np.float32)]
            for s, wait in plan[lang][v]:
                c = list(voice.synthesize(s))
                y = np.concatenate([q.audio_float_array for q in c])
                r = c[0].sample_rate
                y = np.interp(np.arange(0, len(y), r / speech.RATE), np.arange(len(y)), np.convolve(y, np.ones(2) / 2, "same")).astype(np.float32)
                said.append(s)
                parts += [y, np.zeros(int(speech.RATE * wait), np.float32)]
            y = np.concatenate(parts)
            if v % 2:
                z = np.convolve(noise.normal(size=len(y)), np.ones(9) / 9, "same")
                y = y + z * np.sqrt((y[np.abs(y) > 0.01] ** 2).mean() / 10 / (z**2).mean())
            sound = (np.clip(y * 0.7, -1, 1) * 32767).astype("<i2").tobytes()
            t0 = time.time()
            got = E.sentences(sound, lang)
            t["engine_s"] += time.time() - t0
            t["sound_s"] += len(y) / speech.RATE
            S, A = [words(s) for s in said], [words(g["text"]) for g in got]
            t["asked"] += sum("other" in g for g in got)
            for i, j in pair(S, A):
                if i is None:
                    t["made_up"] += 1
                    t["words_wrong"] += len(A[j])
                    continue
                a = A[j] if j is not None else []
                b = words(got[j].get("other", got[j]["text"])) if j is not None else []
                t["sentences"] += 1
                t["words"] += len(S[i])
                t["words_wrong"] += distance(S[i], a)
                t["words_wrong_second"] += distance(S[i], b)
                t["sentences_wrong"] += S[i] != a
                if [w for w in S[i] if w in danger] != [w for w in a if w in danger]:
                    t["danger"] += 1
                    if j is None or "other" not in got[j]:
                        t["danger_unseen"] += 1
                        t["unseen"].append([said[i], got[j]["text"] if j is not None else ""])
        t["sound_s"], t["engine_s"] = round(t["sound_s"]), round(t["engine_s"])
        print(json.dumps(t, ensure_ascii=False), flush=True)
        rows.append(t)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 20, sys.argv[5].split(",") if len(sys.argv) > 5 else None)
