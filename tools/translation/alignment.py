#!/usr/bin/env python3
"""Finds translations that slipped to a neighbouring key: a text that fits the English of the line before or after it much better than its own.

    python3 tools/translation/alignment.py [<lang>...]        (every language when none is named; about 15 seconds each)

Found 2026-12-25: in 36 languages the labels of LynkCRM's links were moved by one place ("Works at" said "Referred by"). Every other check passed, because
each text was a good translation of something. The tool learns word pairs from all the packs of a language (a small IBM model 1), so it needs no dictionary.
It prints runs of neighbours that fit each other's place; a person reads them."""
import collections
import glob
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GAP = 3.0                                       # how much better another line must fit, in log points


def read(path):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    return data.get("texts", data.get("strings", data))


def words(text):
    text = re.sub(r"\{[^}]*\}", " ", text).lower()
    out = []
    for w in re.findall(r"[^\W_]+", text):
        out += list(w) if re.match(r"[\u0e00-\u0eff\u3040-\u9fff]", w) else [w[:6]]
    return out


def learn(pairs):
    table = collections.defaultdict(lambda: 1e-3)
    for _ in range(5):
        count, total = collections.defaultdict(float), collections.defaultdict(float)
        for a, b in pairs:
            if len(a) > 25:
                continue
            for y in b:
                z = sum(table[x, y] for x in a + ["*"])
                for x in a + ["*"]:
                    p = table[x, y] / z
                    count[x, y] += p
                    total[x] += p
        table = collections.defaultdict(lambda: 1e-6, {q: v / total[q[0]] for q, v in count.items() if v > 1e-3})
    return table


def fit(table, a, b):
    if not a or not b:
        return None
    return (sum(math.log(max(max(table[x, y] for x in a), 1e-6)) for y in b) / len(b)
            + sum(math.log(max(max(table[x, y] for y in b), 1e-6)) for x in a) / len(a))


def slipped(lang):
    packs = {os.path.dirname(p): read(p) for p in glob.glob(os.path.join(ROOT, "web", "**", "strings.en.json"), recursive=True)}
    packs = {d: (en, read(os.path.join(d, "i18n", lang + ".json"))) for d, en in packs.items() if os.path.exists(os.path.join(d, "i18n", lang + ".json"))}
    table = learn([(words(en[k]), words(t[k])) for en, t in packs.values() for k in en])
    for d, (en, t) in sorted(packs.items()):
        found = {}
        for keys in (list(en), sorted(en)):
            row = [(k, words(en[k]), words(t[k])) for k in keys]
            for i, (k, a, b) in enumerate(row):
                own = fit(table, a, b)
                if own is None:
                    continue
                for step in (-2, -1, 1, 2):
                    if 0 <= i + step < len(row) and row[i + step][1] != a and row[i + step][2] != b:
                        there = fit(table, a, row[i + step][2])
                        if there is not None and there > own + GAP and there > found.get(k, (0, -99))[1]:
                            found[k] = (row[i + step][0], there)
        # in a slip, neighbours point at each other; a lone line is only a free translation
        wanted = {other for other, _ in found.values()}
        for k, (other, _) in found.items():
            if other in found or k in wanted:
                yield os.path.relpath(d, ROOT), k, en[k], t[k], t[other]


if __name__ == "__main__":
    langs = sys.argv[1:] or sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(ROOT, "web", "email", "i18n", "*.json")) if not p.endswith("en.json"))
    for one in langs:
        for pack, key, english, now, should in slipped(one):
            print(f"{one} {pack} {key} | {english[:60]} | now: {now[:60]} | fits better: {should[:60]}", flush=True)
        print(f"{one}: done", flush=True)
