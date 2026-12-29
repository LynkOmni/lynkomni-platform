#!/usr/bin/env python3
"""Measures how a question finds its ready help answer, in every finished language: LynkOmni's own finder (core/rian_zap.py, no AI) beside small free
models that compare meanings. Every ready answer has several ways of asking; one is taken out of the list and asked, so it was never seen. Then
questions that no ready answer covers are asked, to see how often something is found that should not be. Testing only.
  python3 tools/assist/find_try.py zap | MODEL_NAME [LANG,LANG...]"""
import json, os, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_zap as Z  # noqa: E402
from tools import rian_zap_vectors as V  # noqa: E402

MODELS = {"bekko": ("hotchpotch", "bekko-embedding-v1-a8m", "mit", "", ""), "bekko25": ("hotchpotch", "bekko-embedding-v1-a25m", "mit", "", ""), "granite": ("ibm-granite", "granite-embedding-97m", "apache-2.0", "", ""),
          "e5": ("intfloat", "multilingual-e5-small", "mit", "query: ", "query: "), "gemma2": ("google", "embeddinggemma-2", "apache-2.0", "", "")}
OUT_EACH = 2                                                                  # ways taken out of each answer, one at a time


def cases(lang):
    """[(the question taken out, the id of its answer)] and every (id, way)."""
    e = [x for x in V.pack(lang) if len(x["qs"]) > 1]
    asked = [(q, x["id"]) for x in e for q in x["qs"][1:][-OUT_EACH:]]
    return V.pack(lang), asked


def others(lang):
    """Questions of a shop's chat that no ready answer covers, in this language or in English."""
    names = {"en": "English", "fr": "French", "es": "Spanish", "de": "German", "pt": "Portuguese", "sw": "Swahili", "ar": "Arabic", "hi": "Hindi"}
<<<<<<< HEAD
    out = json.load(open(os.path.join(ROOT, "tools", "assist", "find_other.v1.json"), encoding="utf-8")).get(lang, [])
=======
    out = []
>>>>>>> wk-pct
    for f in ("chat_tasks", "chat_traps"):
        for q in json.load(open(os.path.join(ROOT, "tools", "assist", f + ".v1.json"), encoding="utf-8"))["questions"]:
            if q.get("lang", "English") == names.get(lang):
                out.append(q["says"][0])
    return out


def zap(langs):
    for lang in langs:
        e, asked = cases(lang)
        t, right, near, wrong = time.time(), 0, 0, 0
        for q, who in asked:
            ix = Z.index([{**x, "qs": [w for w in x["qs"] if w != q]} for x in e], True)
            m, same = Z.match(ix, q), next(x["a"] for x in e if x["id"] == who)
            ids = [x for x in m["ids"] if next(y["a"] for y in e if y["id"] == x) == same or x == who]
            right += m["kind"] == "sure" and bool(ids)
            wrong += m["kind"] == "sure" and not ids
            near += m["kind"] == "close" and bool(ids)
        ix = Z.index(e, True)
        o = [Z.match(ix, q)["kind"] for q in others(lang)]
        print(f"FIND {lang} zap: of {len(asked)} asked, sure and right {right}, right among the choices {near}, sure and wrong {wrong}; of {len(o)} not ours, sure {o.count('sure')}, choices {o.count('close')}; {time.time() - t:.0f} s", flush=True)


def meaning(name, langs):
    import numpy
    from huggingface_hub import HfApi
    from sentence_transformers import SentenceTransformer
    who, part, licence, ask_with, ready_with = MODELS[name]
    api = HfApi()
    found = sorted((m.id for m in api.list_models(author=who, search=part) if "gguf" not in m.id.lower() and "onnx" not in m.id.lower()), key=len)
    print("found", found, flush=True)
    i = api.model_info(found[0])
    print(found[0], "licence", i.card_data.get("license"), "gated", i.gated, "version", i.sha, flush=True)
    if i.card_data.get("license") != licence or i.gated:
        sys.exit("refused: its licence is not the one expected, or it asks for an account")
    model = SentenceTransformer(found[0], revision=i.sha, device="cpu", trust_remote_code=False)
    print("million numbers", round(sum(p.numel() for p in model.parameters()) / 1e6), flush=True)
    for lang in langs:
        e, asked = cases(lang)
        answer = {x["id"]: x["a"] if x["a"] is not None else x["id"] for x in e}
        ways = [(x["id"], w) for x in e for w in x["qs"]]
        t = time.time()
        ready = model.encode([ready_with + w for _, w in ways], normalize_embeddings=True, batch_size=32)
        o = others(lang)
        mine = model.encode([ask_with + q for q, _ in asked] + [ask_with + q for q in o], normalize_embeddings=True, batch_size=32)
        near = mine @ ready.T
        rows, off = [], []
        for n in range(len(mine)):
            q = asked[n][0] if n < len(asked) else o[n - len(asked)]
            names, best = Z._names(q), {}
            for k, (who_, w) in enumerate(ways):
                if (n >= len(asked) or w != q) and Z._names(w) == names:       # another product's name is never the same question
                    best[answer[who_]] = max(best.get(answer[who_], -1.0), float(near[n][k]))
            top = sorted(best.items(), key=lambda x: -x[1])[:3]
            if n < len(asked):
                rows.append((top[0][1] if top else 0, (top[0][1] - top[1][1]) if len(top) > 1 else 1, bool(top) and top[0][0] == answer[asked[n][1]], any(a == answer[asked[n][1]] for a, _ in top)))
            else:
                off.append(top[0][1] if top else 0)
<<<<<<< HEAD
        # what is offered as a choice from each score on, and LynkOmni's own finder with the meaning finder filling its empty places
        for line in (0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90):
            print(f"  LINE {lang} {name} {line:.2f}: right among the choices {sum(r[3] and r[0] >= line for r in rows)} of {len(rows)}, not ours but offered {sum(x >= line for x in off)} of {len(off)}", flush=True)
        both = 0
        for n, (q, who) in enumerate(asked):
            m = Z.match(Z.index([{**x, "qs": [w for w in x["qs"] if w != q]} for x in e], True), q)
            both += any(answer[x] == answer[who] for x in m["ids"]) or not m["ids"] and rows[n][3]
        print(f"  BOTH {lang} {name}: {both} of {len(rows)}", flush=True)
=======
>>>>>>> wk-pct
        # the lowest score from which at most 1 of 100 answers is wrong and nothing that is not ours is answered
        good = 0
        for line in sorted({r[0] for r in rows}, reverse=True):
            took = [r for r in rows if r[0] >= line]
            if sum(not r[2] for r in took) * 100 <= len(took) and not any(x >= line for x in off):
                good = max(good, sum(r[2] for r in took))
        print(f"FIND {lang} {name}: of {len(rows)} asked, first place right {sum(r[2] for r in rows)}, among three {sum(r[3] for r in rows)}, could be sure and right {good}; of {len(off)} not ours the highest {max(off, default=0):.2f}, wrong ones up to {max((r[0] for r in rows if not r[2]), default=0):.2f}; {time.time() - t:.0f} s", flush=True)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    every = ["en"] + sorted(f[:-5] for f in os.listdir(os.path.join(ROOT, "web", "rian", "i18n")))
    langs = sys.argv[2].split(",") if len(sys.argv) > 2 else every
    zap(langs) if sys.argv[1] == "zap" else meaning(sys.argv[1], langs)
